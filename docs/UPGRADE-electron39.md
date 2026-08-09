# Electron 32 → 39 업그레이드 재검토

작성일: 2026-06-29 / 브랜치: `rebrand-justterm`

Node 20 EOL(2026-04)에 대응해 런타임을 Electron 39(Node 22.20 / Chromium 142 번들)로 올린다. 전체 프로젝트를 재검토한 결과와 적용·후속 작업을 기록한다.

## 버전 결정 근거

| 후보 | 판단 |
|------|------|
| Node 20 | EOL. 제외 |
| Node 22 | LTS 유지보수(2027-04까지). **Electron 37~39가 번들하는 런타임.** 채택 |
| Node 24 | 현 Active LTS이나 이를 번들하는 Electron이 아직 없음 → 러너로 쓰면 앱 런타임(22)과 다시 어긋남. 제외 |

**Electron은 39(최신 stable)로 고정.** Electron 37이 하한이지만 39가 Chromium/보안이 최신이고 동일하게 Node 22 계열이라 채택.

| 패키지 | Before | After | 비고 |
|--------|--------|-------|------|
| electron | ^32.2.6 | ^39.0.0 | Node 22.20 / Chromium 142 |
| electron-vite | ^2.3.0 | ^5.0.0 | Vite 7 기반 |
| electron-builder | ^25.1.8 | ^26.0.0 | Electron 39 패키징 지원 |
| vite | ^5.4.10 | ^7.0.0 | electron-vite 5 peer |
| @vitejs/plugin-react | ^4.3.3 | ^4.4.0 | Vite 7 호환 |
| @types/node | ^20.17.0 | ^22.10.0 | 런타임 일치 |
| typescript | ^5.6.3 | ^5.8.0 | |
| appId | com.term.app | **net.noizze.justterm.app** | |

React 18, @xterm/*, ssh2 등 나머지는 유지(현 버전이 Electron 39와 호환).

## 코드 영향 분석 — 앱 소스 변경 없음

Electron API 사용처를 전수 점검한 결과, **이 프로젝트는 32→39 구간에서 깨지는 API를 쓰지 않는다.**

| 위치 | 사용 API | 결과 |
|------|---------|------|
| `main/index.ts` | `app` 생명주기, `BrowserWindow`, `ipcMain.handle/on`, `dialog.showSaveDialog`, `webContents.send`, `webPreferences.preload`, `sandbox:false` | 전부 안정 API. 변경 없음 |
| `main/profile-manager.ts` | `app.getPath('userData')`, `safeStorage` | 안정. 변경 없음 |
| `preload/index.ts` | `contextBridge`, `ipcRenderer` | 안정. 변경 없음 |
| `renderer/*` | xterm 5.5 + 표준 웹 API | Chromium 128→142, 회귀 없음 |
| `main/mcp-server.ts` | Node `http`, MCP SDK | Node 22에서 동작 |
| `main/telnet-manager.ts` | Node `net` | 안정 |

즉 마이그레이션은 **의존성/설정 변경**이며, 손대야 할 유일한 런타임 리스크는 네이티브 모듈 리빌드다(아래 §검증).

## ⚠️ 후속 필수 작업 (이 환경에서는 Node 미설치로 미실행)

1. **lockfile 재생성** — `package.json`을 바꿨으므로 `package-lock.json`이 현재 어긋나 있다. CI는 `npm ci`를 쓰므로 그대로면 **빌드 실패**한다.
   ```bash
   npm install        # package-lock.json 재생성 → 반드시 함께 커밋
   ```
2. **peer dependency 확인** — `npm install` 출력에서 vite 7 ↔ plugin-react, electron-vite 5 peer 경고가 없는지 확인. 경고가 나오면 해당 패키지 버전을 맞춘다.
3. **빌드 검증**
   ```bash
   npm run build      # 타입체크 + 번들
   npm run dev        # 앱 기동 확인
   ```
4. **네이티브 모듈(ssh2) 검증** — Electron 39 ABI로 리빌드 후 실제 SSH 접속 확인. 문제가 있으면 `electron-builder`의 native rebuild 또는 `@electron/rebuild`를 점검.
5. **packaging 확인**
   ```bash
   npm run package    # Windows portable / macOS dmg 산출 확인
   ```

## ⚠️ appId 변경의 부작용

`com.term.app` → `net.noizze.justterm.app` 로 바뀌면서 Electron `userData` 경로가 달라진다. **기존 사용자의 `profiles.json`(저장된 접속 프로파일/암호화 비밀번호)이 새 경로에서 보이지 않게 된다.** 첫 정식 배포 전이라 무방하나, 이미 배포된 사용자가 있다면 구 경로 → 신 경로 마이그레이션이 필요하다.

## 검증 체크리스트

- [ ] `npm install` 후 lockfile 커밋, peer 경고 없음
- [ ] `npm run build` 성공
- [ ] `npm run dev`로 앱 기동, 멀티탭/터미널 정상
- [ ] SSH 접속(비밀번호/키) — 네이티브 모듈 정상
- [ ] sz/rz 파일 전송
- [ ] MCP `127.0.0.1:7337` 도구 호출
- [ ] `npm run package` 산출물 실행
