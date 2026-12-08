# WebMemo Pro 개발 교훈 및 회귀 방지 기록 (LESSONS_LEARNED.md)

- **문서 상태:** 현행 기준선 (Baseline)
- **프로젝트 버전:** `v3.0.1`
- **기준 Git 커밋:** `fe3d1c1`
- **문서 동기화 일자:** `2026-12-08`
- **적용 표준:** `AGENTS.md` §12.2, §15
- **연계 문서:** `DESIGN_DECISIONS.md`, `audit_roadmap.md`, `spec.md`

---

## 1. 에디터 엔진 및 상태 관리 (CodeMirror 6)

### L-01. 단일 `EditorView`에서 `cm.dispatch`로 탭 전환 시 History Bleed 발생
- **증상:** 탭 A에서 입력 후 탭 B로 전환하여 `Ctrl+Z`를 누르면 탭 B의 내용이 사라지고 탭 A의 이전 상태가 복원됨.
- **원인:** `cm.dispatch({ changes })`는 문서 내용만 교체할 뿐 `history()` 상태 필드를 유지하기 때문.
- **수정:** `getEditorExtensions()`를 추출하고 `loadActiveTabContent()`에서 `cm.setState(EditorState.create({ doc, extensions: getEditorExtensions() }))`로 상태를 완전 재생성 (`app.js:1097-1109`).
- **회귀 방지 불변식:** 탭 전환 시에는 반드시 새 `EditorState`를 `cm.setState()`에 주입하고, 동시에 `window.searchLastQuery`/`window.searchAllMatches`를 초기화해야 한다.

### L-02. CM6 `EditorState.readOnly`만으로는 프로그래매틱 변경이 차단되지 않음
- **증상:** 읽기 전용 잠금(`🔒`) 상태에서 키보드 입력은 막히지만, 툴바 잘라내기/붙여넣기 및 검색 모달 바꾸기 버튼으로는 문서가 수정됨.
- **원인:** CM6 `readOnly` 패싯은 사용자 입력 트랜잭션만 필터링하고 `cm.dispatch()` 직접 호출은 허용함.
- **수정:** `btn-cut`, `btn-paste`, `btn-replace`, `btn-replace-all` 핸들러 선두에 `if (activeTab && activeTab.readonly)` 가드 추가 (`app.js:1744, 1764, 2071, 2094`).
- **회귀 방지 불변식:** 향후 추가되는 모든 프로그래매틱 `cm.dispatch()` 변경 경로에는 `activeTab.readonly` 가드를 함께 배치한다.

### L-03. 탭 전환 시 `setTheme()`/`setFontSize()` 재호출의 부수 효과 (`GAP-07`)
- **발견:** `setState()` 후 테마·폰트를 재적용하기 위해 호출한 `setTheme()`/`setFontSize()`가 내부적으로 `saveToStorage()`와 `showStatus('글꼴 크기: ...')`를 호출해 탭 전환마다 저장·스냅샷 기록 및 상태바 덮어쓰기를 유발함. 또한 `loadActiveTabContent()`가 `isModified`를 확인하지 않고 `.modified` 클래스를 제거함.
- **재발 방지 불변식:** DOM 스타일 적용 함수(`applyThemeVisual`, `applyFontSizeVisual`)와 상태 영속화 함수(`saveToStorage`)는 분리 설계해야 하며, 탭 UI `.modified` 클래스는 항상 `activeTab.isModified` boolean과 동기화한다.

---

## 2. 보안 및 살균 (XSS · SRI · DOM Clobbering)

### L-04. Mermaid `securityLevel: 'strict'` 전환, 지시어 차단 및 SVG/KaTeX 살균
- **증상/위험:** `mermaid.initialize({ securityLevel: 'loose' })`는 `mermaid.render()` 내부 DOM 측정 단계에서 `DOMPurify` 2차 살균 실행 **이전에** 비살균 HTML/이벤트 핸들러가 실행될 수 있는 Pre-Sanitize XSS 경계를 남기며, `%%{init}%%` 지시어로 보안 수준이 재정의될 수 있고, `DOMPurify@3.0.8` + `ADD_TAGS: ['foreignObject']` 및 비살균 `KaTeX@0.16.28` 출력도 우회 경계를 가진다.
- **수정:** `securityLevel: 'strict'` 및 `secure` 설정으로 전환하고 `%%{init:...}%%` 보안 오버라이드 지시어를 사전 제거하며, `DOMPurify@3.5.1` 및 `KaTeX@0.19.1`(`trust: false` + `DOMPurify.sanitize()` 통과)으로 업그레이드한다.
- **회귀 방지 불변식:** 외부 렌더러가 동적 생성한 HTML/SVG/수식 마크업을 DOM에 넣기 전에는 예외 없이 `securityLevel: 'strict'` / `trust: false` + `DOMPurify.sanitize()`를 통과시킨다.

### L-05. 고정 Placeholder ID의 DOM Clobbering 및 비동기 훅 누적
- **증상/위험:** `mermaid-0` 같은 예측 가능한 ID는 문서 내 악의적 `id`/`name` 속성과 충돌할 수 있고, `updateMarkdownPreview()`마다 `DOMPurify.addHook`/`removeHook`을 반복하면 예외 발생 시 훅이 누수되며, 백업 복원 시 `initApp()` 재호출로도 훅이 누적된다.
- **수정:** 난수 기반 ID(`mermaid-ph-${Math.random().toString(36).substring(2, 11)}-${i}`) 사용 및 `purifyHookRegistered` 가드로 생명주기 1회 훅 등록(`target="_blank"` → `rel="noopener noreferrer"`).

### L-06. 탭 제목·모달·TOC·에러·인쇄 `<pre>`에서 `innerHTML` 보간 금지 및 복원 JSON 스키마 검증
- **원인:** 파일명에 `<img onerror=...>`가 포함되거나 백업 JSON의 `tab.id`가 변조되면 `innerHTML` 문자열 보간 시 저장형 DOM-XSS가 실행된다.
- **수정:** `renderTabs()`, `#confirm-msg`, `#md-toc`, `.mermaid-error`/`.katex-error`, 평문 인쇄 `<pre>` 모두 `textContent`와 `document.createElement()`로 DOM을 구성하고, `sanitizeWorkspaceData()`로 복원 JSON 및 저장소 로드의 화이트리스트/ID 패턴을 검증한다.

---

## 3. 마크다운 · Mermaid · KaTeX 렌더링 파이프라인

### L-07. 코드블록 보호 없이 KaTeX 정규식을 적용하면 코드 내 `$$`가 오염됨
- **증상:** `` ```bash `` 내부의 `echo $$` 같은 셸 변수가 KaTeX 블록 수식 `$$...$$`로 잘못 추출됨.
- **수정:** 0단계에서 펜스 코드블록과 인라인 코드를 `<!--cb-ph-N-->`, `<!--ic-ph-N-->`로 먼저 치환한 뒤 `$$...$$`를 추출하고, 2단계에서 코드를 복원해 `marked`가 정상 파싱하도록 순서를 고정 (`app.js:1185-1216`).

### L-08. 빠른 타이핑 시 비동기 `mermaid.render()` 레이스 컨디션
- **증상:** 이전 키 입력의 느린 Mermaid 렌더링이 최신 입력의 프리뷰 결과를 뒤늦게 덮어씀.
- **수정:** `150ms` 디바운스(`window.markdownPreviewTimer`) + 단조 증가 `renderToken` 패턴을 도입해 `await mermaid.render()` 전후로 `if (currentToken !== renderToken) return;` 검증 (`app.js:739-742, 1155-1303`).

### L-09. Mermaid 차트 타입별 CJK 따옴표 규칙 및 설정 키 함정
- **증상:** `quadrantChart`와 `xychart-beta`에 동일한 따옴표 규칙을 적용하면 `quadrantChart` 제목에 `"`가 그대로 출력되고, `quadrant:` 설정 키 오타로 축/사분면 라벨이 경계선과 겹침.
- **수정:** `firstLine.startsWith('xychart')`로 분기(`app.js:1246-1282`)하고, config 키를 `quadrantChart`로 수정 + `quadrantTextTopPadding: 15`, `xAxisLabelPadding: 20`, `yAxisLabelPadding: 20` 및 SVG `overflow: visible` + 패딩 확대(`styles.css:693-710`) 적용.

---

## 4. IME · Vim · 크로스 플랫폼 단축키

### L-10. 한글 IME 상태(`keyCode === 229`)에서 CM6 내부 키 핸들러는 동작하지 않음
- **증상:** 한영 전환 없이 Vim Normal 모드에서 `ㅓ`(j), `ㅏ`(k) 등을 누르면 CM6 `domEventHandlers`가 `229` 이벤트를 소비해 명령이 실행되지 않음.
- **수정:** `cm.dom.addEventListener('keydown', ..., true)`(capture 단계)에서 CM6보다 먼저 가로채고, `!vimState.insertMode`일 때만 `e.code`를 영문으로 매핑해 `Vim.handleKey(cmAdapter, mapped)`를 직접 호출 (`app.js:790-853`).

### L-11. 브라우저 예약 단축키 충돌 및 Mac 지원
- **교훈:** `Ctrl+Tab`은 브라우저 탭 전환 예약 키이므로 에디터 내 탭 전환에는 `Ctrl/Cmd+PageUp`/`PageDown`을 사용해야 한다. 또한 모든 단축키는 `e.ctrlKey || e.metaKey`로 통합해야 macOS에서 자연스럽게 동작한다.

---

## 5. 파일 I/O · DropZone · 영속성

### L-12. DropZone 잔상(Ghost), 닷파일 누락, 파일 핸들 손실
- **교훈 1 (잔상):** 자식 요소 경계마다 `dragenter`/`dragleave`가 발생하므로 boolean 플래그 대신 `dragCounter` 증감 카운터를 사용해야 한다 (`app.js:1887-1907`).
- **교훈 2 (CM6 충돌 & 닷파일):** `drop` 리스너는 `capture: true` + `e.stopPropagation()`으로 CM6 기본 삽입을 차단해야 하며, `.cursor`/`.gitignore`/`Makefile`을 허용하려면 `startsWith('.') || !includes('.')` 판별이 필요하다 (`app.js:1903-1957`).
- **교훈 3 (핸들 유지):** `item.getAsFileSystemHandle()`로 드롭 시에도 `FileSystemFileHandle`을 보존하고, `saveToStorage()`에서 `handle`을 버리지 않아야 새로고침 및 드롭 후에도 `Ctrl+S` 덮어쓰기가 유지된다.

### L-13. Chrome 백그라운드 `InvalidStateError` + 무가드 자동 비상 다운로드 장애 (`DBG-F001`)
- **증상:** 사용자가 WebMemo 탭을 열어둔 채 다른 사이트를 이용하는 중 갑자기 `webmemo_emergency_*.json` 파일이 반복 자동 다운로드됨.
- **원인:** (1) `initApp()`/`loadActiveTabContent()` 등의 비직렬 다중 `saveToStorage()` 경합 + `2000ms` 디바운스 타이머 이월, (2) Chrome 백그라운드 타이머 스로틀링 및 Tab Freezing/Memory Saver에 의한 유휴 `IDBDatabase` 커넥션 종료, (3) `localForage 1.10.0` stale `_dbInfo.db` 캐시의 `InvalidStateError`, (4) `catch` 블록이 `err.name`·`document.visibilityState` 검사 없이 `a.click()`을 실행하고 저장 성공 시 `emergencyTriggered`를 리셋해 반복 루프 유발.
- **수정:** 자동 `a.click()` 비상 다운로드를 전면 폐지하고, 직렬화 코얼레싱 큐(`enqueueSave`), `localforage.createInstance()` 재초기화 재시도(`dropInstance()` 절대 금지), `DataCloneError` 시 `handle: null` 사본 폴백(메모리 핸들 보존), `QuotaExceededError` 시 `webmemo_snapshots` 정리 재시도, `visibilitychange`/`pagehide`/`freeze`/`resume` 선제 플러시 및 포그라운드 전용 인앱 복구 배너(`#recovery-banner`)로 전환.
- **타임머신 FIFO:** `if (history.length > 10)` 대신 `while (history.length > 10)`을 사용해 기존 초과 데이터도 항상 정리하며, `snapshots` 객체는 `Object.create(null)`로 프로토타입 오염을 차단한다.

### L-17. 코드블록 `$$` 복원 시 `String.prototype.replace` 특수 치환 패턴 함정 (`DBG-F007`)
- **증상:** 마크다운 코드블록 내 `echo $$`가 2단계 복원 후 `echo $`로 축약됨.
- **원인:** `String.prototype.replace(search, replacementString)`은 두 번째 인자가 문자열일 때 `$$`를 단일 `$`로 해석한다.
- **회귀 방지 불변식:** 동적 텍스트 복원 `replace()` 두 번째 인자에는 반드시 함수(`() => ph.content`)를 전달한다.

---

## 6. UI · 레이아웃 · 인쇄 · PWA

### L-14. TOC `scrollIntoView()`의 레이아웃 붕괴 및 쌍둥이 헤딩 오이동
- **원인:** `element.scrollIntoView()`는 `overflow: hidden`인 상위 레이아웃까지 스크롤시켜 툴바/탭바가 화면 밖으로 밀려나고, 텍스트 문자열 첫 매칭은 동일 제목 헤딩의 두 번째 이후 항목으로 이동하지 못함.
- **수정:** `#preview`에 `position: relative`와 `padding-bottom: 50vh`를 두고 `offsetParent` 체인으로 누적 `offsetTop`을 계산해 `previewEl.scrollTo()`로 내부 스크롤만 실행하며, `targetOccurrence` 카운터로 n번째 헤딩 라인에 커서를 맞춘다 (`app.js:1653-1685`).

### L-15. SPA 인쇄 1페이지 잘림 및 평문 백지 인쇄
- **수정:** `@media print`에서 `html, body, .app-container, .content-area`에 `height: auto !important; overflow: visible !important`를 강제하고, `beforeprint`/`afterprint` 훅으로 평문 모드에서도 전체 텍스트를 `<pre>`로 주입해 인쇄한다 (`styles.css:582-588`, `app.js:1866-1882`).

### L-16. `file://` 모드 호환성을 해치지 않는 PWA 전환
- **교훈:** `file://`에서는 Service Worker 등록이 실패하므로 `location.protocol === 'https:'` 가드로 보호해야 기존 무설치 더블 클릭 실행이 깨지지 않는다. 또한 PWABuilder/Microsoft Store 패키징을 위해서는 `manifest.json`의 `short_name`·`name` 일치, `any`/`maskable` 아이콘 분리, 정확한 픽셀 크기의 PNG 아이콘(512×512) 및 스크린샷(1264×705), `privacy.html` 제공이 필수다.
