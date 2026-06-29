# JustTerm v2 추가 기능 명세

## 1. 타이틀바 버전 표시

- `app.getVersion()` (package.json version 기반)으로 창 제목 설정
- 형식: `JustTerm v0.1.0`

---

## 2. 세션 프로파일 저장

### 저장소
- `app.getPath('userData')/profiles.json`
- 패스워드는 Electron `safeStorage`로 암호화 저장 (OS 키체인 연동)

### 프로파일 구조
```ts
interface Profile {
  id: string        // uuid
  name: string      // 표시 이름 (예: "운영서버")
  type: 'ssh' | 'telnet'
  host: string
  port: number
  username?: string
  password?: string      // safeStorage 암호화 후 base64
  privateKey?: string
}
```

### UI 변경 (ConnectDialog)
- 상단에 저장된 프로파일 목록 드롭다운
- 프로파일 선택 시 폼 자동 채움
- 연결 전 "저장" 체크박스 → 프로파일 저장
- 프로파일 삭제 버튼

### IPC 채널 추가
| 채널 | 설명 |
|------|------|
| `profiles:list` | 프로파일 목록 (패스워드 제외) |
| `profiles:save` | 저장/수정 |
| `profiles:delete` | 삭제 |
| `profiles:getPassword` | 복호화된 패스워드 반환 (연결 시) |

---

## 3. 좌측 디렉토리 패널

### 레이아웃
```
┌──────────────────────────────────┐
│ TabBar                           │
├─────────┬────────────────────────┤
│ Dir     │                        │
│ Panel   │  TerminalPane          │
│ (180px) │                        │
│ resizable│                       │
└─────────┴────────────────────────┘
```

### 기능
- 현재 경로 표시 (상단)
- 파일/디렉토리 목록 (`ls -la --color=never`)
- 디렉토리 클릭 → 해당 경로로 이동 (터미널에 `cd` 입력)
- 새로고침 버튼
- SSH 전용 (Telnet은 패널 비표시)

### 구현 방식
- `SshManager`에 `exec(cmd)` 메서드 추가 (별도 exec 채널, PTY 아님)
- 세션 연결 시 `pwd && ls -la --color=never` 실행
- 이후 터미널 프롬프트 변경 감지 (OSC 7 또는 커맨드 입력 후 자동 갱신)

---

## 4. sz/rz 파일 전송 (ZMODEM)

### 전제 조건
- 서버에 `sz`, `rz` 설치 여부 확인 (`which sz rz`)
- 미설치 시 패널에 안내 메시지만 표시

### 업로드 (로컬 → 서버, rz)
1. 로컬 파일을 디렉토리 패널에 드래그앤드롭
2. 현재 디렉토리로 `cd` 후 `rz -e` 실행
3. ZMODEM 프로토콜로 파일 전송

### 다운로드 (서버 → 로컬, sz)
1. 패널에서 파일 우클릭 → "다운로드"
2. `sz -e <filename>` 실행
3. ZMODEM 프로토콜로 수신 → 로컬 저장 다이얼로그

### 구현 방식
- `zmodem.js` 라이브러리 사용
- PTY 스트림에 `Sentry`를 붙여 ZMODEM 시작 시퀀스 감지
- ZMODEM 세션 중 xterm 입력/출력 일시 중단
- 전송 완료 후 디렉토리 패널 자동 갱신

### 추가 파일
- `src/renderer/components/DirectoryPanel.tsx`
- `src/renderer/components/DirectoryPanel.module.css`
- `src/main/profile-manager.ts`

---

## 변경되는 기존 파일
| 파일 | 변경 내용 |
|------|----------|
| `main/index.ts` | 타이틀 설정, 프로파일 IPC 핸들러 추가 |
| `main/ssh-manager.ts` | `exec()` 메서드 추가 |
| `main/session-manager.ts` | `execSilent()` 추가, sz/rz 가용 여부 플래그 |
| `renderer/App.tsx` | DirectoryPanel 레이아웃 통합 |
| `renderer/components/ConnectDialog.tsx` | 프로파일 저장/불러오기 UI |
| `renderer/components/TerminalPane.tsx` | zmodem.js Sentry 통합 |
| `renderer/env.d.ts` | 새 IPC API 타입 추가 |
| `preload/index.ts` | 새 IPC 채널 노출 |
