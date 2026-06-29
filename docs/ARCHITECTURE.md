# 아키텍처

JustTerm은 Electron 기반 SSH/Telnet 터미널 앱이다. 내장 MCP 서버를 통해 AI 에이전트가 터미널 세션을 직접 제어할 수 있다.

## 기술 스택

| 영역 | 사용 기술 |
|------|-----------|
| 런타임 | Electron 39 (Node 22.20 / Chromium 142 번들) |
| 빌드 | electron-vite 5 (Vite 7), electron-builder 26 |
| 렌더러 | React 18 + TypeScript, CSS Modules |
| 터미널 UI | @xterm/xterm 5.5 + fit / web-links 애드온 |
| SSH | ssh2 1.16 |
| Telnet | Node `net` 소켓 직접 구현 |
| 파일 전송 | zmodem.js (sz/rz) |
| AI 연동 | @modelcontextprotocol/sdk (SSE 트랜스포트), zod |
| 비밀번호 저장 | Electron `safeStorage` (OS 키체인) |

## 프로세스 모델

Electron 표준 3계층 구조다.

```
┌─────────────────────────────────────────────────────────────┐
│ Main Process (Node.js)            src/main/                   │
│                                                               │
│  index.ts ── IPC 핸들러 등록, 윈도우 생성, 앱 생명주기        │
│     │                                                         │
│     ├── SessionManager ── 세션 상태/출력버퍼 관리 (EventEmitter)│
│     │      ├── SshManager (세션당 1개)                        │
│     │      └── TelnetManager (세션당 1개)                     │
│     │                                                         │
│     ├── McpServerHost ── 127.0.0.1:7337 HTTP/SSE 서버         │
│     │      └── SessionManager 를 공유해 세션 제어             │
│     │                                                         │
│     └── profile-manager ── profiles.json + safeStorage 암호화 │
└─────────────────────────────────────────────────────────────┘
        ▲                                    │
        │ ipcRenderer.invoke/send/on         │ webContents.send
        │                                    ▼
┌─────────────────────────────────────────────────────────────┐
│ Preload (contextBridge)           src/preload/index.ts        │
│   window.termAPI 로 안전한 IPC 래퍼만 노출 (sandbox: false)   │
└─────────────────────────────────────────────────────────────┘
        ▲                                    │
        │ window.termAPI.*                   ▼
┌─────────────────────────────────────────────────────────────┐
│ Renderer (React)                  src/renderer/               │
│   App ── 탭/세션/패널 상태 관리                               │
│    ├── TabBar          ── 탭 전환/생성/닫기                   │
│    ├── TerminalPane    ── xterm + ZMODEM Sentry + OSC7 파싱   │
│    ├── DirectoryPanel  ── 원격 파일 목록, 드래그 업로드/다운로드│
│    └── ConnectDialog   ── 접속 폼 + 프로파일 선택/저장        │
└─────────────────────────────────────────────────────────────┘
```

핵심 설계 포인트: **`SessionManager` 인스턴스 하나를 IPC 핸들러와 MCP 서버가 공유한다.** 따라서 사용자가 UI에서 만든 세션을 AI 에이전트가 그대로 제어하고, 반대로 AI가 만든 세션도 UI 탭에 (현재는 부분적으로) 반영된다.

## 세션 수명주기

1. **생성** — `ConnectDialog` → `termAPI.createSession()` → IPC `session:create` → `SessionManager.createSession()`
   - SSH면 `SshManager`, Telnet이면 `TelnetManager` 생성 후 연결
   - SSH는 연결 직후 별도 exec 채널로 `which sz/rz`를 확인해 `szrzAvailable` 플래그를 비동기 갱신하고 `session:status` 이벤트로 알림
2. **입출력**
   - 출력: manager `data` 이벤트 → `SessionManager.handleData()` → (a) 텍스트 `outputBuffer`에 누적(최대 5000줄, MCP용) (b) `session:data` 이벤트로 렌더러에 Buffer 전송
   - 입력: `term.onData` → `terminal:input`(문자열) 또는 `terminal:inputbytes`(ZMODEM 바이너리)
3. **종료** — `closeSession()`이 manager disconnect + 맵에서 제거 + `session:status: disconnected`

## SSH 연결 상세 (`ssh-manager.ts`)

- 인터랙티브 셸은 `client.exec(initCmd, { pty })` 로 PTY를 붙여 기동한다.
- `initCmd`는 셸 기동 **전에** `PROMPT_COMMAND`를 설정해 매 프롬프트마다 OSC 7 시퀀스(`ESC ] 7 ; file://host/path BEL`)로 현재 작업 디렉토리(CWD)를 내보낸다. 이렇게 하면 명령 에코 없이 CWD를 추적할 수 있다.
- **인터랙티브 셸 채널과 명령 실행 채널이 분리되어 있다.** `exec(command)`는 PTY 없는 별도 채널을 새로 열어 출력을 오염시키지 않고 결과만 수집한다. `DirectoryPanel`의 `ls`, sz/rz 가용성 체크가 이 채널을 쓴다.

## CWD 추적 (OSC 7)

`TerminalPane`의 ZMODEM Sentry `to_terminal` 콜백에서 정규식 `/\x1b\]7;file:\/\/[^/]*(\/.+?)\x07/g`으로 OSC 7을 파싱해 `onCwdChange`로 끌어올린다. App은 `sessionCwds` Map에 저장하고 `DirectoryPanel`에 전달한다. CWD가 바뀌면 패널이 자동으로 `ls`를 다시 실행한다.

## 파일 전송 (ZMODEM)

xterm 출력 스트림 전체가 zmodem.js `Sentry`를 통과한다.

- **다운로드(sz)**: 우클릭 → `sz -e "path"` 입력 → 서버가 ZMODEM 송신 시작 → Sentry가 감지 → `transfer.accept()`로 payload 수집 → `termAPI.saveFile()`이 메인에서 저장 다이얼로그를 띄워 디스크에 기록
- **업로드(rz)**: 파일 드래그 → `pendingUpload` ref에 FileList 저장 + `rz -e` 입력 → 서버가 ZMODEM 수신 시작 → Sentry 감지 → `Browser.send_files()`로 송신. 대기 파일이 없으면 `abort()`

`szrzAvailable`이 false면 패널에 "sz/rz 미설치" 힌트를 표시하고 업로드/다운로드를 막는다.

## MCP 서버 (`mcp-server.ts`)

- `127.0.0.1:7337`에서 HTTP 서버를 띄우고 `GET /sse`로 SSE 트랜스포트, `POST /message?sessionId=...`로 클라이언트 메시지를 받는다.
- CORS는 `*`로 전면 허용 (localhost 전용이라는 전제).
- 제공 도구: `list_sessions`, `create_session`, `close_session`, `send_input`, `exec`, `read_output`, `get_session_info`
- `exec`는 **델타 캡처** 방식이다. 명령 전송 전 버퍼 길이를 기록 → 명령+`\r` 전송 → `timeout`(기본 3초) 대기 → 그 사이 늘어난 줄만 반환. ANSI 이스케이프는 `stripAnsi()`로 제거.

## 프로파일 저장 (`profile-manager.ts`)

- `userData/profiles.json`에 평문 JSON으로 저장하되 비밀번호만 `safeStorage`(OS 키체인)로 암호화해 base64로 보관.
- `listProfiles()`는 `encryptedPassword`를 제외하고 반환한다. 비밀번호는 `getPassword(id)`로만 복호화해 가져온다.
- `safeStorage`를 못 쓰는 환경에서는 비밀번호를 저장/복호화하지 않는다(조용히 생략).

## IPC 채널 목록

| 채널 | 종류 | 설명 |
|------|------|------|
| `session:create` | invoke | 세션 생성, sessionId 반환 |
| `session:close` | invoke | 세션 종료 |
| `session:list` | invoke | 세션 목록 |
| `session:execsilent` | invoke | PTY 외 채널에서 명령 실행 |
| `session:listdir` | invoke | 원격 디렉토리 목록 (`ls -la` 파싱) |
| `terminal:input` | send | 문자열 입력 |
| `terminal:inputbytes` | send | 바이너리 입력 (ZMODEM) |
| `terminal:resize` | send | PTY 윈도우 크기 변경 |
| `session:data` | (메인→렌더) | 출력 Buffer 푸시 |
| `session:status` | (메인→렌더) | 상태/szrz 변경 알림 |
| `profiles:list/save/delete/getPassword` | invoke | 프로파일 CRUD |
| `file:save` | invoke | 저장 다이얼로그 + 디스크 기록 |
| `mcp:port` | invoke | MCP 포트(7337) 조회 |
