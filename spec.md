# Term - Electron SSH/Telnet Terminal with MCP Server

## 목표
Terminus 벤치마크 기반의 Electron 터미널 앱. SSH/Telnet 연결 지원, 내장 MCP 서버로 AI Agent 제어 가능.

## 기술 스택

| 레이어 | 선택 |
|--------|------|
| 빌드 | electron-vite + TypeScript |
| UI 프레임워크 | React 18 |
| 터미널 렌더러 | xterm.js + xterm-addon-fit + xterm-addon-web-links |
| SSH | ssh2 |
| Telnet | Node.js net (직접 구현) |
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
│   │   ├── index.ts              # Electron main process
│   │   ├── ssh-manager.ts        # SSH 연결 관리
│   │   ├── telnet-manager.ts     # Telnet 연결 관리
│   │   ├── session-manager.ts    # 세션 통합 관리
│   │   └── mcp-server.ts         # MCP HTTP/SSE 서버
│   ├── preload/
│   │   └── index.ts              # contextBridge API 노출
│   └── renderer/
│       ├── index.html
│       ├── main.tsx
│       ├── App.tsx
│       ├── components/
│       │   ├── TabBar.tsx         # 탭 목록 + 신규 탭 버튼
│       │   ├── TerminalPane.tsx   # xterm.js 래퍼
│       │   └── ConnectDialog.tsx  # SSH/Telnet 연결 설정 다이얼로그
│       └── styles/
│           ├── global.css
│           └── *.module.css
```

## 기능 명세

### 1. 터미널 탭 시스템
- 다중 탭 지원 (SSH, Telnet, Local Shell)
- 탭 닫기 / 이름 변경
- 탭 재연결 (연결 끊김 시)

### 2. SSH
- 호스트, 포트, 사용자명, 비밀번호 / 개인키 인증
- PTY 할당 (xterm ↔ ssh2 양방향 스트림)
- keepalive 설정

### 3. Telnet
- 호스트, 포트 연결
- RFC 854 기본 협상 처리 (WILL/WONT/DO/DONT)
- 원시 바이트 스트림을 xterm에 전달

### 4. MCP 서버 (내장)
포트: 기본 **7337** (설정 가능)
Transport: HTTP + SSE (`@modelcontextprotocol/sdk/server/sse`)

#### 노출 Tools

| Tool | 설명 | 파라미터 |
|------|------|----------|
| `list_sessions` | 활성 세션 목록 | - |
| `create_session` | 새 SSH/Telnet 세션 생성 | `type`, `host`, `port`, `username?`, `password?`, `privateKey?` |
| `close_session` | 세션 종료 | `sessionId` |
| `exec` | 세션에 명령 전송 후 출력 반환 | `sessionId`, `command`, `timeout?` |
| `send_input` | raw 입력 전송 | `sessionId`, `data` |
| `read_output` | 버퍼링된 출력 읽기 | `sessionId`, `lines?` |
| `get_session_info` | 세션 상세 정보 | `sessionId` |

### 5. 설정 (JSON 파일 저장)
- MCP 서버 포트
- 저장된 연결 프로파일 목록
- 테마 (dark/light)
- 폰트 크기

## IPC 채널 (main ↔ renderer)

| 채널 | 방향 | 설명 |
|------|------|------|
| `session:create` | renderer→main | 세션 생성 요청 |
| `session:close` | renderer→main | 세션 종료 |
| `session:list` | renderer→main | 세션 목록 조회 |
| `session:data` | main→renderer | 터미널 출력 데이터 |
| `session:status` | main→renderer | 연결 상태 변경 이벤트 |
| `terminal:input` | renderer→main | 키 입력 전달 |
| `terminal:resize` | renderer→main | PTY 크기 변경 |
| `mcp:port` | renderer→main | MCP 포트 조회 |

## 구현 순서

1. electron-vite 프로젝트 초기화 + 의존성 설치
2. main process: session-manager, ssh-manager, telnet-manager
3. main process: MCP 서버
4. preload: contextBridge IPC 래퍼
5. renderer: 기본 레이아웃 (TabBar + TerminalPane)
6. renderer: ConnectDialog
7. renderer: 설정 패널
