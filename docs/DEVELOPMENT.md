# 개발 가이드

## 요구사항

- **Node.js 22** (`.nvmrc` 참조). Electron 39가 번들하는 런타임과 일치시킨다. Node 20은 EOL(2026-04), Node 24는 아직 Electron이 번들하지 않으므로 22가 타깃.
- Windows 또는 macOS (현재 빌드 타깃)

## 설치 및 실행

```bash
npm install        # 의존성 설치
npm run dev        # 개발 모드 (HMR, ELECTRON_RENDERER_URL 사용)
npm run build      # 타입 체크 + 프로덕션 번들 (out/)
npm run preview    # 빌드 결과 미리보기
npm run package    # build + electron-builder 패키징 (dist/)
```

- `npm run dev`는 `electron-vite dev`로 메인/프리로드/렌더러를 함께 빌드하고 Electron을 띄운다. 렌더러는 `ELECTRON_RENDERER_URL`(개발 서버)에서 로드된다.
- 프로덕션에서는 `out/renderer/index.html`을 파일로 로드한다.

## 디렉토리 구조

```
src/
  main/                  Electron 메인 프로세스 (Node.js)
    index.ts             진입점: 윈도우, IPC, 앱 생명주기
    session-manager.ts   세션 상태/버퍼 관리 (SSH/Telnet 추상화)
    ssh-manager.ts       ssh2 래퍼 (PTY 셸 + exec 채널)
    telnet-manager.ts    net 소켓 기반 Telnet (IAC 협상 처리)
    mcp-server.ts        MCP HTTP/SSE 서버 + 도구 등록
    profile-manager.ts   프로파일 영속화 + safeStorage 암호화
  preload/
    index.ts             contextBridge로 window.termAPI 노출
  renderer/              React 앱
    App.tsx              루트: 탭/세션/패널 상태
    main.tsx             React 진입점
    components/          UI 컴포넌트 (각각 *.module.css 동반)
    styles/              전역/앱 스타일
    env.d.ts             window.termAPI 타입 정의
    zmodem.d.ts          zmodem.js 타입 선언
docs/                    이 문서들
```

## 코드 컨벤션

- **언어**: 주석·UI 문자열은 한국어. 식별자는 영어.
- **스타일**: 세미콜론 없음, 2-space 들여쓰기, 함수형 React 컴포넌트 + 훅.
- **CSS**: 컴포넌트별 CSS Modules (`*.module.css`). 색상 테마는 Catppuccin 계열.
- **타입**: 공유 타입은 정의처(`session-manager.ts`의 `SessionConfig`, `FileEntry` 등)에서 `import type`으로 가져온다. 렌더러용 타입은 `env.d.ts`에 미러링되어 있으니 한쪽을 바꾸면 동기화 필요.

## 새 기능을 추가하는 흐름

### 새 IPC 기능 추가

1. `main/index.ts`에 `ipcMain.handle`/`ipcMain.on` 핸들러 등록
2. `preload/index.ts`의 `termAPI`에 래퍼 함수 추가
3. `renderer/env.d.ts`의 `termAPI` 타입에 시그니처 추가
4. 렌더러에서 `window.termAPI.xxx()` 호출

### 새 MCP 도구 추가

`mcp-server.ts`의 `registerTools()`에 `this.mcpServer.tool(name, desc, zodSchema, handler)` 추가. 핸들러는 `this.sessionManager`를 통해 세션을 제어하고 `{ content: [{ type: 'text', text }] }`를 반환한다.

### 새 프로토콜/매니저 추가

`SshManager`/`TelnetManager`와 같은 인터페이스(`connect`, `write`, `disconnect`, `data`/`close`/`error` 이벤트)를 구현하고 `SessionManager.createSession()`의 분기에 연결한다.

## 디버깅 팁

- 메인 프로세스 로그는 `npm run dev`를 띄운 터미널에 출력된다.
- 렌더러는 Electron 윈도우에서 DevTools(F12 / `Ctrl+Shift+I`)로 확인.
- MCP 서버 동작 확인: 앱 실행 후 `curl http://127.0.0.1:7337/sse`로 SSE 스트림이 열리는지 확인.
- SSH 연결이 안 되면 `ssh-manager.ts`의 `readyTimeout`(20초)과 인증 방식(password/privateKey)을 확인.

## 테스트

현재 자동화된 테스트가 없다. 수동 검증 체크리스트:

- [ ] SSH 비밀번호 / 개인키 접속
- [ ] Telnet 접속
- [ ] 멀티탭 전환 시 각 터미널 크기 재조정(fit)
- [ ] 프로파일 저장/불러오기/삭제, 비밀번호 복호화
- [ ] sz/rz 설치 서버에서 드래그 업로드 / 우클릭 다운로드
- [ ] OSC 7 CWD 추적 → 디렉토리 패널 자동 갱신
- [ ] MCP 도구 7종 (list/create/close/send_input/exec/read_output/get_session_info)
