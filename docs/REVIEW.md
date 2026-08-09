# 코드 리뷰 & 로드맵

작성일: 2026-06-28 / 대상 커밋: `0a4a391` (v0.1.0)

코드 전반을 리뷰한 결과를 기록한다. 전체 구조는 깔끔하고 책임 분리가 잘 되어 있다(매니저 추상화, IPC 래퍼, MCP/UI가 `SessionManager`를 공유하는 설계). 아래는 개발을 이어가기 전 알아두면 좋은 이슈와 다음 작업 후보다.

## 🔴 우선 처리 권장 (정확성/기능 결함)

### 1. MCP가 만든 세션이 UI 탭에 나타나지 않음
AI 에이전트가 `create_session` 도구로 세션을 만들면 `SessionManager`에는 세션이 생기지만, 렌더러는 탭을 만들지 않는다. `App.tsx`의 `session:status` 리스너는 **기존 탭만** `prev.map`으로 갱신하므로(`App.tsx:42-55`), 새 세션은 화면에 보이지 않고 사용자가 제어할 수 없다.

> 개선: 메인이 "세션 생성됨" 이벤트를 별도로 브로드캐스트하고, 렌더러가 미지의 sessionId를 받으면 탭을 자동 생성하도록. 양방향(UI↔AI) 세션 공유를 완성하는 핵심 작업.

### 2. 출력 버퍼의 줄 분할이 청크 경계를 무시함
`SessionManager.handleData()`(`session-manager.ts:178`)는 `data.toString().split('\n')`으로 버퍼에 누적한다. 문제 두 가지:
- TCP/SSH 청크 경계에서 한 줄이 둘로 쪼개져 `outputBuffer`에 별개 줄로 들어간다. 다음 청크의 앞부분과 이어 붙지 않는다.
- `data.toString()`이 UTF-8 멀티바이트 문자를 청크 경계에서 깨뜨린다.

MCP의 `read_output`/`exec`가 이 버퍼를 그대로 반환하므로 AI가 받는 텍스트가 깨질 수 있다.

> 개선: 미완성 줄(마지막 `\n` 이후 잔여분)을 보류 버퍼에 들고 있다가 다음 청크와 이어 붙인다. 멀티바이트는 `StringDecoder`(node `string_decoder`)로 처리.

### 3. macOS에서 MCP 서버가 되살아나지 않음
`window-all-closed`에서 `mcpHost.stop()`을 호출하지만(`index.ts:102-105`), macOS는 앱이 종료되지 않고 살아있다. Dock에서 다시 윈도우를 열면(`activate`) MCP 서버는 이미 멈춘 상태다.

> 개선: MCP 시작/정지를 `app.whenReady`/`before-quit` 기준으로 옮기거나, `activate` 시 서버 상태를 확인해 재시작.

## 🟡 견고성 / 보안

### 4. MCP 서버에 인증이 없음
`127.0.0.1:7337`에 인증 없이 떠 있고 CORS가 `*`다(`mcp-server.ts:42-43`). 로컬 한정이지만, 같은 머신의 임의 프로세스나 브라우저(localhost fetch / DNS rebinding)가 SSH 세션을 제어하고 명령을 실행할 수 있다. 터미널 제어 권한이라는 민감도를 감안하면 위험.

> 개선: 시작 시 무작위 토큰 발급 → UI에 표시 → MCP 요청 헤더 검증. 또는 CORS를 명시적 origin으로 제한, `Origin` 헤더 화이트리스트.

### 5. `sandbox: false`
`webPreferences.sandbox: false`(`index.ts:30`). preload에서 Node API를 쓰기 위한 선택이지만 렌더러 격리를 약화한다. 현재 preload는 ipcRenderer만 쓰므로 sandbox를 켜는 것을 검토할 수 있다.

### 6. Telnet은 ZMODEM 업로드 불가
`sendInputBytes`가 SSH 매니저에만 연결되어 있다(`session-manager.ts:99-101`). Telnet 세션에서 rz 업로드는 동작하지 않는다. (Telnet에서 ZMODEM은 드물지만 명시적으로 막거나 지원 결정 필요.)

### 7. 연결 끊김 후 재연결 수단 없음
세션이 끊기면 탭이 `disconnected`로 표시되지만 재연결 버튼이 없다. 사용자는 탭을 닫고 다시 접속해야 한다.

## 🟢 사소 / 정리

- **`listDirectory` 파싱 취약성**(`session-manager.ts:127`): `ls -la` 정규식이 로케일별 날짜 포맷(`.{12,15}`)에 의존하고, 심볼릭 링크의 `name -> target`에서 화살표까지 이름에 포함된다. `ls --time-style=long-iso` 고정이나 별도 파싱 보강 권장.
- **상태 이벤트 중복 emit**: SSH 생성 시 `connected`를 즉시 emit하고(`session-manager.ts:77`) sz/rz 체크 후 또 emit한다. 동작엔 무해하나 의도를 주석으로 남기거나 정리.
- **`createSession` 에러 전파**: 연결 실패 시 `sessions` 맵에 `connecting` 상태 세션이 남을 수 있다(예외가 위로 던져지지만 맵 정리 없음). 실패 시 맵에서 제거 필요.
- **자동화 테스트 부재**: 최소한 Telnet IAC 협상, `ls` 파싱, `stripAnsi`, 버퍼 줄 분할 같은 순수 로직은 단위 테스트하기 좋다.
- **타입 중복**: `env.d.ts`의 `termAPI` 타입이 `preload`와 수동 동기화된다. 한쪽 변경 시 누락 위험.

## 다음 작업 우선순위(제안)

1. **#1 MCP↔UI 세션 양방향 동기화** — 앱의 핵심 가치(AI 터미널 제어)를 완성하는 작업
2. **#2 출력 버퍼 줄/인코딩 정리** — MCP 출력 신뢰성 직결
3. **#4 MCP 토큰 인증** — 출시 전 보안 최소선
4. **#3 macOS MCP 재시작** — 크로스 플랫폼 안정성
5. **#7 재연결** + **#5 sandbox** — UX/보안 마감

각 항목의 위치는 본문 파일 경로·라인을 참고. 구조 전반은 `ARCHITECTURE.md`, 개발 셋업은 `DEVELOPMENT.md` 참고.
