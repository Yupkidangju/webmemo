# WebMemo Pro 구현 요약 및 핸드오프 (IMPLEMENTATION_SUMMARY.md)

- **문서 상태:** 현행 기준선 (Baseline)
- **프로젝트 버전:** `v3.0.1`
- **기준 Git 커밋:** `fe3d1c1`
- **문서 동기화 일자:** `2026-12-08`
- **적용 표준:** `AI_IMPLEMENTATION_DOC_STANDARD.md` §6, `AI_CODING_STANDARD.md` §6
- **연계 문서:** `spec.md`, `designs.md`, `DESIGN_DECISIONS.md`, `BUILD_GUIDE.md`
- **참조 소스 파일:** `index.html` (268줄), `app.js` (2,835줄), `styles.css` (1,112줄), `sw.js` (120줄), `manifest.json` (52줄), `privacy.html` (98줄)

---

## 1. 전체 런타임 흐름 (Runtime Lifecycle)

`index.html`이 파싱되면 `<head>`의 동기 CDN 스크립트(`marked`, `DOMPurify`, `localForage`)와 `defer` 스크립트(`mermaid`, `katex`, `auto-render`) 및 `Phosphor Icons`가 로드된 뒤, `<body>` 하단의 `app.js`가 실행된다.

```mermaid
sequenceDiagram
    participant Browser as Browser / DOM
    participant Boot as bootstrap()
    participant CM6 as loadCM6() [esm.sh]
    participant Init as initApp()
    participant IDB as localForage [IndexedDB]
    participant Events as Event & Search Controllers

    Browser->>Boot: readyState !== 'loading' 또는 DOMContentLoaded
    Boot->>CM6: await loadCM6() (9개 ESM 모듈 + Ex 브릿지 + 6 Compartment)
    CM6-->>Boot: 완료
    Boot->>Init: await initApp()
    Init->>Init: createInstance / marked.setOptions / mermaid.initialize(strict) / DOMPurify 1회 훅
    Init->>IDB: await loadFromStorage() ('webmemo_data' + sanitizeWorkspaceData)
    IDB-->>Init: appData 복원
    Init->>Init: initCodeMirror() + Vim 한글 IME capture 리스너 등록
    Init->>Init: applyThemeVisual() / applyFontSizeVisual() / applyLanguage() / renderTabs() / loadActiveTabContent()
    Init-->>Boot: 완료
    Boot->>Events: setupEventListeners() + setupSearchController()
    Note over Browser,Events: app.js registerServiceWorker()가 HTTPS/localhost에서 ./sw.js 등록
```

---

## 2. 시스템 분해표 (System Decomposition)

| 서브시스템 | 책임 | 주요 상태 / 저장소 | 핵심 진입점 |
| --- | --- | --- | --- |
| **부트스트랩 / CM6 로더** | ESM 동적 로딩, Ex 명령 바인딩, 6개 `Compartment` 생성 | `cm`, `languageConf`, `readOnlyConf`, `themeConf`, `fontConf`, `wrapConf`, `vimConf` | `bootstrap()`, `loadCM6()`, `initApp()` |
| **에디터 코어 / 확장** | 확장팩 조합, 상태 변경/커서 리스너, 스크롤 동기화, 미니맵 | `appData`, `window.markdownPreviewTimer`, `window.saveTimer` | `getEditorExtensions()`, `initCodeMirror()` |
| **탭 관리자** | 탭 생성/전환/닫기/복구/이름변경/DnD 재정렬/스크롤 보존 | `appData.tabs`, `appData.activeTabId`, `closedTabs`, `pendingCloseTabId` | `renderTabs()`, `switchTab()`, `requestCloseTab()`, `closeTab()`, `addTab()`, `undoCloseTab()`, `loadActiveTabContent()` |
| **영속성 / 타임머신** | 직렬 코얼레싱 저장 큐, 일시/복제/용량 오류 복구, 포그라운드 복구 배너, 탭당 10개 스냅샷 FIFO | `STORAGE_KEY`, `SNAPSHOTS_KEY`, `saveInFlight`, `pendingEmergencyOffer` | `saveToStorage()`, `enqueueSave()`, `flushPendingSave()`, `loadFromStorage()`, `backupWorkspace()` |
| **마크다운 / Mermaid / KaTeX / TOC** | 9단계 파이프라인, 이중 살균, CJK 전처리, 레이스 토큰, TOC 이벤트 위임 | `renderToken`, `#preview`, `#md-toc` | `updateMarkdownPreview()`, `tocContainer` click 위임 |
| **Vim & 한글 IME 프록시** | Opt-in Vim, `:w`/`:wq` 브릿지, Mac Enter 방어, `keyCode 229` 두벌식 변환 | `appData.vimMode`, `Vim`, `getCM` | `loadCM6()`, `getEditorExtensions()`, `initCodeMirror()` |
| **파일 I/O & DropZone** | Native FS API + Fallback, `getAsFileSystemHandle()`, `dragCounter`, 닷파일 지원 | `fileOptions`, `dragCounter`, `tab.handle` | `handleOpenFile()`, `handleSaveFile()`, `document` drop 리스너 |
| **검색 / 치환** | `SearchCursor` 매칭 캐시, 순환 이동, 단건/전체 오프셋 시프트 치환 | `window.searchLastQuery`, `window.searchMatchIndex`, `window.searchAllMatches` | `setupSearchController()`, `doSearch()` |
| **i18n / 테마 / 뷰** | 5개국어 다국어 딕셔너리, 5종 CSS 테마, 글꼴(`10..40px`), 젠 모드, 인쇄 | `i18nDict`, `appData.uiLang`, `appData.theme`, `appData.fontSize` | `detectInitialLanguage()`, `t()`, `applyLanguage()`, `setTheme()`, `setFontSize()`, `showStatus()` |
| **PWA / 오프라인** | 앱 쉘 + CDN + `esm.sh` Network-First 캐싱, `new URL()` allowlist, 스토어 매니페스트, 개인정보 안내 | `CACHE_NAME = 'webmemo-v3.0.2'` | `sw.js`, `manifest.json`, `privacy.html`, `registerServiceWorker()` |

---

## 3. 파일별 책임 매트릭스

| 파일 | 줄수 / 크기 | 역할 및 책임 | 비고 |
| --- | --- | --- | --- |
| `index.html` | 289줄 / 18,171B | 앱 쉘 마크업(WAI-ARIA 탭/모달/리사이저/TOC토글), `<meta>` CSP, 8개 CDN 리소스(SRI 고정), Google Fonts | `file://` 직접 더블클릭 실행 호환, 인라인 `<script>`/`style` 0건 |
| `app.js` | 3,853줄 / 158,848B | 전역 상태 `appData`, 5개국어 × 101키 `i18nDict`, 탭 DnD/상태캐시/인라인이름변경, 마크다운/KaTeX/Mermaid/TOC, `window.WebMemo` 심 | 단일 JS 엔트리 |
| `styles.css` | 1,392줄 / 30,881B | 5종 테마 변수(AA 대비), `:focus-visible`, 탭 DnD/인라인/스크롤, TOC 드로어, 리사이저, 백드롭 모달, `@media print`, `@media (max-width: 768px)` | CSS 변수 기반 즉시 테마 전환 |
| `sw.js` | 139줄 / 5,702B | `install`(앱 쉘 7 + CDN 29종(`KaTeX_*.woff2` 20종 포함) 캐싱), `activate`, `fetch`(`new URL()` allowlist + `isCacheableResponse` + `event.waitUntil`) | `CACHE_NAME = 'webmemo-v3.0.2'` |
| `manifest.json` | 52줄 / 1,512B | PWA 메타(`id: "/webmemo/"`, `name/short_name: "WebMemo Pro"`, 아이콘 `any`/`maskable`, 스크린샷 `1264x705`, shortcut) | PWABuilder/Store 규격 준수 |
| `privacy.html` | 98줄 / 4,792B | 한국어/영어 개인정보처리방침 (자사 서버 무전송 + 제3자 CDN 정적 요청 고지) | 개발사 `YupSoft`, `yupkidangju@gmail.com` |
| `icons/icon-512.png` | 156,678B | 512×512 PNG 앱 아이콘 | `manifest.json` & `apple-touch-icon` |
| `icons/screenshot-desktop.png` | 122,516B | 1264×705 PNG 데스크톱 스크린샷 | `manifest.json` `screenshots` |

---

## 4. `app.js` 56개 최상위 함수 레퍼런스

| 줄번호 | 함수명 | 핵심 책임 |
| --- | --- | --- |
| 28 | `async loadCM6()` | `esm.sh`에서 버전/의존성 고정 CM6 9개 모듈 동적 import, `:w`/`:wq` `Vim.defineEx` 등록, 6개 `Compartment` 초기화 |
| 91, 98, 107, 113, 117 | `createTabId()`, `detectInitialLanguage()`, `getDefaultTabTitle()`, `escapeRegExp()`, `isDefaultTabTitle()` | 고유 탭 ID 생성, 브라우저 언어 감지, 5개국어 기본 탭 제목 생성·판별 |
| 614, 619 | `t()`, `tf()` | 5개국어 × 101키 `i18nDict` 조회 및 플레이스홀더 치환 |
| 667, 677 | `createStorageInstance()`, `createDefaultAdapters()` | `localforage.createInstance()` 및 DI 어댑터(`storage`/`lifecycle`/`download`/`confirm`) 생성 |
| 737, 761, 783 | `classifyStorageError()`, `buildPersistableState()`, `sanitizeWorkspaceData()` | 저장소 오류 분류, 직렬화 가능 상태 생성, 복원/로드 JSON 화이트리스트 스키마 검증 |
| 850, 857, 862 | `showRecoveryBanner()`, `hideRecoveryBanner()`, `downloadEmergencyBackupManual()` | 포그라운드 전용 복구 배너 제어 및 사용자 클릭 기반 수동 백업 다운로드 |
| 871, 891, 925, 968 | `shrinkSnapshotsForQuota()`, `updateTimeMachineSnapshots()`, `saveMainDataWithRecovery()`, `executeSaveWithRecovery()` | `QuotaExceededError` 스냅샷 축소, 10개 FIFO 타임머신 갱신(`Object.create(null)`), 일시/복제 오류 복구 저장 |
| 993, 1009, 1013, 1023 | `enqueueSave()`, `saveToStorage()`, `flushPendingSave()`, `loadFromStorage()` | 직렬화 코얼레싱 큐, 백그라운드 전환 선제 플러시, 저장소 로드+정제 |
| 1035, 1132 | `applyLanguage()`, `autoDetectSyntax()` | 101키 UI/드롭존/TOC/배너/ARIA 다국어 반영, 구문+탭별 `markdownMode` 감지 |
| 1183, 1277, 1349 | `getEditorExtensions()`, `initCodeMirror()`, `updateStats()` | CM6 확장팩(`transactionFilter` ReadOnly 코어 가드 포함), 한글 IME Vim 프록시, 통계 갱신 |
| 1359, 1369, 1375, 1394, 1406 | `applyFontSizeVisual()`, `setFontSize()`, `configureMermaidForTheme()`, `applyThemeVisual()`, `setTheme()` | 순수 시각 반영과 영속화 분리, Mermaid `securityLevel: 'strict'` 설정 |
| 1412, 1506, 1519, 1533, 1565, 1590, 1604 | `renderTabs()`, `switchTab()`, `requestCloseTab()`, `closeTab()`, `addTab()`, `undoCloseTab()`, `loadActiveTabContent()` | DOM API 전용 탭 렌더, `EditorState` 재생성, `.modified` 조건부 동기화 |
| 1663, 1672, 1715 | `sanitizeMermaidDirectives()`, `preprocessMermaidCJK()`, `async updateMarkdownPreview()` | `%%{init}%%` 보안 지시어 차단, CJK 전처리, 코드블록 `$$` 함수형 복원, 이중 살균+KaTeX `trust: false` |
| 1867, 1888, 1920, 2002, 2006 | `showStatus()`, `handleOpenFile()`, `handleSaveFile()`, `downloadFile()`, `backupWorkspace()` | 상태 알림, 파일 열기/저장(`boolean` 반환), 워크스페이스 JSON 백업 |
| 2014, 2510 | `setupEventListeners()`, `setupSearchController()` | 수명주기(`visibilitychange`/`pagehide`/`freeze`/`resume`)·UI·검색/치환·DropZone·확인 모달 등록 |
| 2652, 2707, 2718, 2733, 2740 | `initApp()`, `registerServiceWorker()`, `showBootError()`, `hideBootError()`, `bootstrap()` | 1회 `DOMPurify` 훅 등록, 양방향 토글 동기화, HTTPS/`localhost` SW 등록, 부팅 오류 배너 복구 |

---

## 5. 경계 계약 요약 (`spec.md` §11 매핑)

- `AppData` ↔ `app.js` 전역 `appData` (직렬화 저장 키 `STORAGE_KEY = 'webmemo_data'`)
- `TabItem` ↔ `app.js` `appData.tabs[i]` (`id`, `title`, `content`, `lang`, `markdownMode`, `readonly`, `isModified`, `handle`, `scrollTop`, `previewScrollTop`, `selection`)
- `SnapshotStore` ↔ IndexedDB `'webmemo_snapshots'` (`Record<tabId, {content, title, timestamp}[]>`)
- `I18nKey` ↔ `i18nDict[lang][key]` (5개국어 동일 키 집합, `t(key, fallback)`로 조회)
- `SearchMatch` ↔ `window.searchAllMatches` (`Array<{from, to}>`)

---

## 6. 핵심 알고리즘 상세 노트

1. **CM6 ESM 동적 로딩 & 6종 Compartment:** `loadCM6()`가 `esm.sh`에서 9개 패키지를 비동기 import한 뒤 `languageConf`, `readOnlyConf`, `themeConf`, `fontConf`, `wrapConf`, `vimConf`를 생성한다. Word Wrap·Vim·ReadOnly·Syntax 변경 시 에디터 DOM을 파괴하지 않고 `cm.dispatch({ effects: conf.reconfigure(...) })`로 즉시 반영한다.
2. **`cm.setState()` 기반 탭 전환:** `loadActiveTabContent()`는 `cm.dispatch`로 텍스트만 바꾸지 않고 `EditorState.create({ doc, extensions: getEditorExtensions() })`를 `cm.setState()`에 전달한다. 이로써 탭 A의 Undo/Redo 히스토리가 탭 B로 누출(History Bleed)되는 현상을 차단하며, 동시에 `window.searchLastQuery`/`window.searchAllMatches`를 초기화해 이전 탭 좌표로 인한 `RangeError`를 방지한다.
3. **마크다운 9단계 이중 살균 + 레이스 가드:** `150ms` 디바운스로 호출되는 `updateMarkdownPreview()`는 진입 시 `const currentToken = ++renderToken`을 캡처한다. 0단계(펜스/인라인 코드 치환) → 1단계(`$$` 블록 추출) → 2단계(코드 복원) → 3단계(`` ```mermaid `` 추출) → 4단계(`marked.parse` + `DOMPurify` 1차 살균) → 5단계(Mermaid 렌더) → 6단계(`currentToken !== renderToken` 검증 후 SVG `DOMPurify` 2차 살균) → 7단계(`katex.renderToString`) → 8단계(`renderMathInElement`) → 9단계(TOC 갱신) 순으로 수행한다.
4. **Mermaid CJK 전처리 분기:** CJK 문자 포함 블록에서 첫 비공백 줄이 `xychart`인지 확인(`isXYChart`)하여, `xychart`만 `title`과 `x-axis [...]` 항목에 따옴표를 추가하고, `quadrantChart`는 `title` 따옴표 없이 `[xy]-axis A --> B` 및 `quadrant-1~4` 라벨만 따옴표로 감싼다.
5. **Vim 한글 키맵 프록시 (`keyCode === 229`):** 한글 IME 조합 중에는 CM6 내부 `domEventHandlers`가 `keyCode 229` 이벤트를 소비하므로, `initCodeMirror()`에서 `cm.dom.addEventListener('keydown', ..., true)`(capture 단계)를 사용한다. `appData.vimMode`가 켜져 있고 `!vimState.insertMode` (Normal 또는 Visual)일 때 `e.code`를 `codeToVim`(49키)/`shiftCodeToVim`(47키)로 매핑해 `Vim.handleKey(cmAdapter, mapped)`를 직접 호출한다.
6. **File System API + DropZone 핸들 유지:** `handleOpenFile()`, `handleSaveFile()`, `drop` 핸들러 모두 `FileSystemFileHandle`을 `tab.handle`에 저장한다. 드롭 시 `item.getAsFileSystemHandle()`로 핸들을 획득하고 `file.type.startsWith('text/') || textExtensions.includes(ext) || file.name.startsWith('.') || !file.name.includes('.')`로 텍스트 여부를 판정한다.
7. **IndexedDB 타임머신 & 복구 배너 (`DR-14`):** `enqueueSave()` 직렬 코얼레싱 큐가 `webmemo_data` 저장 후 `webmemo_snapshots`에서 마지막 스냅샷과 내용이 달라진 탭만 `{ content, title, timestamp }`를 push하고 `while (history.length > 10) history.shift()`로 자르며 삭제된 탭 키를 정리한다. 저장 실패 시 자동 `a.click()`은 전면 금지되며, 일시 오류(`InvalidStateError` 등) 재시도·`DataCloneError` 핸들 정제 폴백·`QuotaExceededError` 스냅샷 축소에도 복구가 불가능할 때만 포그라운드(`visible`) 전용 `#recovery-banner`를 통해 사용자 클릭으로 백업을 내려받는다.
8. **Floating TOC 위임 + 코드블록 제외 라인 매칭:** `#md-toc`에 클릭 리스너를 1회만 등록하고 `button.md-toc-item`의 `dataset.sourceLine`·`dataset.tocIdx`로 프리뷰 스크롤 및 에디터 커서를 동기화한다.
9. **검색 오프셋 시프트:** `btn-replace-all`은 전체 `SearchCursor` 매치를 한 번의 `cm.dispatch({ changes })`로 적용하면서 `diff = replacement.length - query.length`, `newFrom = m.from + i * diff` 공식으로 다중 선택 범위를 동기 재계산한다.
10. **평문 인쇄 주입:** `beforeprint`에서 평문 모드(및 강제 프리뷰 미활성 대용량 문서)일 때 `<pre>` 요소를 `textContent`로 안전하게 생성해 `#preview`에 표시하고, `afterprint`에서 비우고 숨긴다.
11. **Service Worker Network-First:** `sw.js`는 로컬 오리진 및 `ALLOWED_CDN_HOSTS`(`esm.sh`, `cdn.jsdelivr.net`, `cdnjs.cloudflare.com`, `unpkg.com`, `fonts.googleapis.com`, `fonts.gstatic.com`) GET 요청에 대해 `new URL()` 정확 일치 판별 후 네트워크 우선 시도·응답 검증 캐싱·캐시 fallback을 수행한다.

---

## 7. 최초 동작 버전(MVP) 범위 및 권장 구현 순서

만약 이 문서를 기준으로 처음부터 재구축한다면 아래 순서를 따른다:
1. **1단계 (앱 쉘 & 테마):** `index.html` DOM 골격 + `styles.css` 5종 테마 변수 및 Flexbox/모달 레이아웃.
2. **2단계 (영속성 & 에디터 코어):** `createStorageInstance()` + `loadCM6()` + `getEditorExtensions()` + `initCodeMirror()`.
3. **3단계 (다중 탭 & 파일 I/O):** `renderTabs()`, `switchTab()`, `addTab()`, `closeTab()`, `handleOpenFile()`, `handleSaveFile()`.
4. **4단계 (마크다운 시각 파이프라인):** `marked` + `DOMPurify` + `mermaid` + `katex` 9단계 파이프라인 + `#md-toc` 이벤트 위임.
5. **5단계 (고급 UX & i18n):** `i18nDict` + `applyLanguage()`, `setupSearchController()`, Vim + 한글 키맵 프록시, DropZone, 인쇄, PWA(`manifest.json`, `sw.js`).

---

## 8. 유지보수 규칙 및 검증 상태

- **문서 동기화 규칙:** 함수 추가/삭제, DOM ID 변경, CDN 버전/SRI 변경, `i18nDict` 키 변경 시 본 문서의 §3, §4, `spec.md` §11, `designs.md` §6, `BUILD_GUIDE.md`를 함께 갱신한다.
- **검증 상태 (`2026-12-08` 기준):**
  - 본 문서는 `index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.json`, `privacy.html`, `git log` 정적 분석을 통해 검증되었다.
  - `tests/` 내 Node `node:test` + 무의존성 Chrome CDP 자동화 회귀 테스트(`static-contracts.test.mjs`, `sw.test.mjs`, `e2e.chrome.test.mjs`)를 통해 정적 계약, SW 보안, 실브라우저 회귀 검증을 수행한다.
