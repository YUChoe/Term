# JustTerm - Electron SSH/Telnet Terminal with MCP Server

## 목표
AI Agent가 MCP를 통해 SSH/Telnet 세션을 제어하고 출력을 조회할 수 있는 Electron 터미널 앱.
사용자는 UI에서 서버에 접속하고, AI Agent는 MCP tools로 해당 세션에 명령을 실행한다.

## 기술 스택

| 레이어 | 선택 |
|--------|------|
| 빌드 | electron-vite + TypeScript |
| UI 프레임워크 | React 18 |
| 터미널 렌더러 | xterm.js + xterm-addon-fit + xterm-addon-web-links |
| SSH | ssh2 |
| Telnet | Node.js net (직접 구현, RFC 854) |
| MCP 서버 | @modelcontextprotocol/sdk (HTTP/SSE transport) |
| 스타일 | CSS Modules |

## 프로젝트 구조

```
term/
├── package.json
├── electron.vite.config.ts
├── tsconfig.json
├── tsconfig.node.json
├── tsconfig.web.json
├── src/
│   ├── main/
│   │   ├── index.ts              # Electron main process, IPC 핸들러
│   │   ├── ssh-manager.ts        # SSH 연결 (ssh2, PTY)
│   │   ├── telnet-manager.ts     # Telnet 연결 (RFC 854 협상)
│   │   ├── session-manager.ts    # 세션 통합 관리, 출력 버퍼
│   │   └── mcp-server.ts         # MCP HTTP/SSE 서버
│   ├── preload/
│   │   └── index.ts              # contextBridge API 노출
│   └── renderer/
│       ├── index.html
│       ├── main.tsx
│       ├── App.tsx
│       ├── components/
│       │   ├── TabBar.tsx
│       │   ├── TerminalPane.tsx
│       │   └── ConnectDialog.tsx
│       └── styles/
```

## 기능 명세

### 1. 터미널 탭 시스템
- 다중 탭 지원 (SSH, Telnet)
- 탭 닫기
- 상태바에 MCP 포트 및 연결 상태 표시

### 2. SSH
- 호스트, 포트, 사용자명, 비밀번호 / 개인키 인증
- PTY 할당 (xterm ↔ ssh2 양방향 스트림)
- keepalive 10초

### 3. Telnet
- 호스트, 포트 연결
- RFC 854 협상 처리 (WILL/WONT/DO/DONT) — 모든 옵션 거부
- 원시 바이트 스트림을 xterm에 전달

### 4. MCP 서버 (내장)
포트: **7337** (고정)
Transport: HTTP + SSE

#### Tools

| Tool | 설명 | 주요 파라미터 |
|------|------|--------------|
| `list_sessions` | 활성 세션 목록 반환 | - |
| `create_session` | 새 SSH/Telnet 세션 생성 | `type`, `host`, `port`, `username?`, `password?`, `privateKey?` |
| `close_session` | 세션 종료 | `sessionId` |
| `exec` | 명령 전송 후 delta 출력 반환 (ANSI 제거) | `sessionId`, `command`, `timeout?` |
| `send_input` | raw 입력 전송 | `sessionId`, `data` |
| `read_output` | 버퍼링된 출력 N줄 반환 (ANSI 제거) | `sessionId`, `lines?` |
| `get_session_info` | 세션 상세 정보 | `sessionId` |

#### 출력 처리
- `exec`, `read_output` 반환값에서 ANSI/VT 이스케이프 시퀀스 제거
- `exec`는 명령 전송 시점의 버퍼 인덱스를 기록, timeout 후 해당 시점 이후 출력만 반환 (delta 방식)
- 출력 버퍼 최대 5000줄 유지

## IPC 채널 (main ↔ renderer)

| 채널 | 방향 | 설명 |
|------|------|------|
| `session:create` | renderer→main | 세션 생성 |
| `session:close` | renderer→main | 세션 종료 |
| `session:list` | renderer→main | 세션 목록 조회 |
| `session:data` | main→renderer | 터미널 출력 데이터 |
| `session:status` | main→renderer | 연결 상태 변경 이벤트 |
| `terminal:input` | renderer→main | 키 입력 전달 |
| `terminal:resize` | renderer→main | PTY 크기 변경 |
| `mcp:port` | renderer→main | MCP 포트 조회 |
