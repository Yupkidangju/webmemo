# WebMemo Pro 구현 요약 및 핸드오프 (IMPLEMENTATION_SUMMARY.md)

- **문서 상태:** 현행 기준선 (Baseline)
- **프로젝트 버전:** `v3.0.3`
- **문서 동기화 일자:** `2026-12-08`
- **적용 표준:** `AI_IMPLEMENTATION_DOC_STANDARD.md` §6, `AI_CODING_STANDARD.md` §6
- **연계 문서:** `spec.md`, `designs.md`, `DESIGN_DECISIONS.md`, `BUILD_GUIDE.md`
- **참조 소스 파일:** `index.html` (282줄), `app.js` (3,962줄), `styles.css` (1,394줄), `sw.js` (141줄), `manifest.json` (52줄), `privacy.html` (95줄), `fonts/fonts.css` (39줄 + 5 WOFF2), `vendor/cm6-bundle.js` (76줄, 1,770,271B)

---

## 1. 전체 런타임 흐름 (Runtime Lifecycle)

`index.html`이 파싱되면 `<head>`의 동기 CDN 스크립트(`marked`, `DOMPurify`, `localForage`)와 `defer` 스크립트(`mermaid`, `katex`), 자체 호스팅 폰트(`fonts/fonts.css`), `Phosphor Icons`가 로드된 뒤, `<body>` 하단의 `app.js`가 실행된다.

```mermaid
sequenceDiagram
    participant Browser as Browser / DOM
    participant Boot as bootstrap()
    participant CM6 as loadCM6() [vendor/cm6-bundle.js]
    participant Init as initApp()
    participant IDB as localForage [IndexedDB]
    participant Events as Event & Search Controllers

    Browser->>Boot: readyState !== 'loading' 또는 DOMContentLoaded
    Boot->>CM6: await loadCM6() (자체 호스팅 번들 로드 + Ex 브릿지 + 6 Compartment)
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
| **부트스트랩 / CM6 로더** | 자체 호스팅 `vendor/cm6-bundle.js` 로드, Ex 명령 바인딩, 6개 `Compartment` 생성 | `cm`, `languageConf`, `readOnlyConf`, `themeConf`, `fontConf`, `wrapConf`, `vimConf` | `bootstrap()`, `loadCM6BundleScript()`, `loadCM6()`, `initApp()` |
| **에디터 코어 / 확장** | 확장팩 조합, 상태 변경/커서 리스너, 스크롤 동기화, 미니맵 | `appData`, `window.markdownPreviewTimer`, `window.saveTimer` | `getEditorExtensions()`, `initCodeMirror()` |
| **탭 관리자** | 탭 생성/전환/닫기/복구/인라인 이름변경/마우스+터치+키보드 재정렬/상태 캐시 | `appData.tabs`, `appData.activeTabId`, `tabEditorStates`, `closedTabs`, `pendingCloseTabId` | `renderTabs()`, `switchTab()`, `startTabRename()`, `requestCloseTab()`, `closeTab()`, `addTab()`, `addTabsBatch()`, `undoCloseTab()`, `loadActiveTabContent()` |
| **영속성 / 타임머신** | 직렬 코얼레싱 저장 큐, 일시/복제/용량 오류 복구, 포그라운드 복구 배너, 탭당 10개 스냅샷 FIFO | `STORAGE_KEY`, `SNAPSHOTS_KEY`, `saveInFlight`, `pendingEmergencyOffer` | `saveToStorage()`, `enqueueSave()`, `flushPendingSave()`, `loadFromStorage()`, `backupWorkspace()` |
| **마크다운 / Mermaid / KaTeX / TOC** | 코드/수식 분리 파이프라인, 이중 살균, CJK 전처리, LRU(50) 캐시, 레이스 토큰, TOC 정확 줄 이동 | `renderToken`, `mermaidSvgCache`, `forcedPreviewTabIds`, `#preview`, `#md-toc` | `updateMarkdownPreview()`, `extractMathAndCodeForPreview()`, `extractSourceHeadings()`, `tocEl` click 위임 |
| **Vim & 한글 IME 프록시** | Opt-in Vim, `:w`/`:wq` 브릿지, Mac Enter 방어, `keyCode 229` 두벌식 변환 | `appData.vimMode`, `Vim`, `getCM` | `loadCM6()`, `getEditorExtensions()`, `initCodeMirror()` |
| **파일 I/O & DropZone** | Native FS API + Fallback, `getAsFileSystemHandle()`, `dragCounter`, 닷파일/다중 드롭 지원 | `fileOptions`, `TEXT_EXTENSIONS`, `dragCounter`, `draggingTabId`, `tab.handle` | `handleOpenFile()`, `handleSaveFile()`, `document` capture `drop` 리스너 |
| **검색 / 치환** | `SearchCursor` 매칭 캐시, 순환 이동, 단건/전체 오프셋 시프트 치환 | `window.searchLastQuery`, `window.searchMatchIndex`, `window.searchAllMatches` | `setupSearchController()`, `doSearch()` |
| **i18n / 테마 / 뷰** | 5개국어×101키 딕셔너리, 5종 AA 대비 CSS 테마, 스플리터, 글꼴(`10..40px`), 젠 모드, 인쇄 | `i18nDict`, `appData.uiLang`, `appData.theme`, `appData.fontSize` | `detectInitialLanguage()`, `t()`, `applyLanguage()`, `setTheme()`, `setFontSize()`, `showStatus()` |
| **PWA / 오프라인** | 앱 쉘(14개, 자체 호스팅 CM6/폰트 포함) + 28개 CDN Network-First 캐싱, `new URL()` allowlist, 개인정보 안내 | `CACHE_NAME = 'webmemo-v3.0.3'` | `sw.js`, `manifest.json`, `privacy.html`, `registerServiceWorker()` |

---

## 3. 파일별 책임 매트릭스

| 파일 | 줄수 / 크기 | 역할 및 책임 | 비고 |
| --- | --- | --- | --- |
| `index.html` | 282줄 / 17,577B | 앱 쉘 마크업(정적 74 DOM ID, WAI-ARIA 탭/모달/리사이저/TOC토글), `<meta>` CSP(`form-action 'none'`), 7종 CDN+SRI, `fonts/fonts.css` | `file://` 직접 더블클릭 실행 호환, 인라인 `<script>`/`style` 0건 |
| `app.js` | 3,962줄 / 163,392B | 전역 상태 `appData`, 5개국어 × 101키 `i18nDict`, 85개 최상위 함수(탭 DnD/터치/상태캐시/인라인이름변경, 마크다운/KaTeX/Mermaid/TOC), `window.WebMemo` 심 | 단일 JS 엔트리 (`esm.sh` 의존 0건) |
| `styles.css` | 1,394줄 / 30,932B | 5종 테마 변수(AA 대비), `:focus-visible`, 탭 DnD/인라인/스크롤, TOC 드로어, 리사이저, 백드롭 모달, `@media print`, `@media (max-width: 768px)` | CSS 변수 기반 즉시 테마 전환 |
| `sw.js` | 141줄 / 5,850B | `install`(앱 쉘 14 + CDN 28종(`KaTeX_*.woff2` 20종 포함) 캐싱), `activate`, `fetch`(`new URL()` allowlist + `isCacheableResponse`) | `CACHE_NAME = 'webmemo-v3.0.3'` |
| `fonts/fonts.css` + 5 WOFF2 | 39줄 / 116,279B 합계 | 자체 호스팅 UI/에디터 폰트 (`Inter` 400/500/600, `JetBrains Mono` 400/500) | Google Fonts 무SRI 예외 제거 |
| `vendor/cm6-bundle.js` | 76줄 / 1,770,271B | `@codemirror/*` 6종 + `language-data` + `minimap` + `vim` IIFE 번들(`WebMemoCM6`) | `esm.sh` 동적 무SRI 의존 제거 |
| `manifest.json` | 52줄 / 1,512B | PWA 메타(`id: "/webmemo/"`, `name/short_name: "WebMemo Pro"`, 아이콘 `any`/`maskable`, 스크린샷 `1264x705`, shortcut) | PWABuilder/Store 규격 준수 |
| `privacy.html` | 95줄 / 4,830B | 한국어/영어 개인정보처리방침 (자체 호스팅 CM6/폰트 및 3개 SRI-pinned CDN 고지) | 개발사 `YupSoft`, `yupkidangju@gmail.com` |
| `icons/icon-512.png` | 156,678B | 512×512 PNG 앱 아이콘 | `manifest.json` & `apple-touch-icon` |
| `icons/screenshot-desktop.png` | 122,516B | 1264×705 PNG 데스크톱 스크린샷 | `manifest.json` `screenshots` |

---

## 4. `app.js` 85개 최상위 함수 요약 레퍼런스

| 모듈 그룹 | 주요 최상위 함수 목록 | 핵심 책임 |
| --- | --- | --- |
| **부트 / CM6 로드 (2)** | `loadCM6BundleScript()`, `loadCM6()` | `./vendor/cm6-bundle.js` 로드·검증·실패 시 `<script>` 정리, `:w`/`:wq` `Vim.defineEx` 등록, 6개 `Compartment` 생성 |
| **유틸 / i18n (7)** | `createTabId()`, `detectInitialLanguage()`, `getDefaultTabTitle()`, `escapeRegExp()`, `isDefaultTabTitle()`, `t()`, `tf()` | 고유 탭 ID, 브라우저 언어 감지, 5개국어 기본 제목, 5개국어 × 101키 `i18nDict` 조회 및 보간 |
| **영속성 / 복구 (16)** | `createStorageInstance()`, `createDefaultAdapters()`, `classifyStorageError()`, `buildPersistableState()`, `sanitizeWorkspaceData()`, `showRecoveryBanner()`, `hideRecoveryBanner()`, `downloadEmergencyBackupManual()`, `shrinkSnapshotsForQuota()`, `updateTimeMachineSnapshots()`, `saveMainDataWithRecovery()`, `executeSaveWithRecovery()`, `enqueueSave()`, `saveToStorage()`, `flushPendingSave()`, `loadFromStorage()` | `localForage` 인스턴스·DI 어댑터, 직렬화 코얼레싱 큐(`enqueueSave`), `InvalidState`/`Abort`/`TransactionInactive`/`DataClone`/`QuotaExceeded` 복구, 스냅샷 축소(`hasOwnProperty` + `Object.create(null)`), 복원 상한 검증(`50MB`/`200`탭) |
| **UI 동기화 / 구문 / 에디터 (19)** | `getActiveTab()`, `syncDirtyVisual()`, `syncUndoTabState()`, `syncTocVisibility()`, `applySplitLayout()`, `syncMarkdownModeUI()`, `applyLanguage()`, `detectLanguageNameFromFilename()`, `ensureLangOption()`, `reconfigureEditorLanguage()`, `autoDetectSyntax()`, `getEditorExtensions()`, `initCodeMirror()`, `updateStats()`, `applyFontSizeVisual()`, `setFontSize()`, `configureMermaidForTheme()`, `applyThemeVisual()`, `setTheme()` | 탭별 `markdownMode`·스플리터·TOC 토글 동기화, 101키 ARIA/라벨 적용, `transactionFilter` ReadOnly 가드, 0-나눗셈 방지 스크롤 동기화, 한글 IME Vim 프록시 |
| **탭 관리 (16)** | `clearTabDragIndicators()`, `isUntouchedEmptyDefaultTab()`, `updateTabScrollButtons()`, `scrollActiveTabIntoView()`, `saveActiveTabViewState()`, `startTabRename()`, `renderTabs()`, `switchTab()`, `openConfirmModal()`, `closeConfirmModal()`, `requestCloseTab()`, `closeTab()`, `addTab()`, `addTabsBatch()`, `undoCloseTab()`, `loadActiveTabContent()` | 마우스+터치(Pointer Events)+키보드 탭 재정렬, `tabEditorStates` 캐시 및 인플레이스 `switchTab()`, 인라인 이름변경(`handle` 분리), 백드롭 모달 포커스 트랩/`Escape`, 일괄 오픈·중복 체크 |
| **마크다운 / KaTeX / Mermaid / TOC (12)** | `sanitizeMermaidDirectives()`, `preprocessMermaidCJK()`, `slugifyHeading()`, `extractSourceHeadings()`, `setMermaidCache()`, `cleanupLeakedMermaidElements()`, `splitFencedBlocksForPreview()`, `extractMathAndCodeForPreview()`, `restoreEscapedDollarsInDom()`, `getCleanHeadingText()`, `updateActiveTocItem()`, `enqueueMermaidTask()`, `async updateMarkdownPreview()` | 코드/틸드/다중백틱/`\$`/통화 분리 및 단일·다중행 인라인 KaTeX 추출, 사용자 `<style>`/`style` 및 `id` 차단, Mermaid 직렬화 큐·LRU(50) 캐시·`%%` 주석 보호·DOM 누수 정리, `sourceLine` 기반 `button.md-toc-item` |
| **파일 I/O / 라이프사이클 (12)** | `showStatus()`, `handleOpenFile()`, `handleSaveFile()`, `downloadFile()`, `backupWorkspace()`, `setupEventListeners()`, `setupSearchController()`, `initApp()`, `registerServiceWorker()`, `showBootError()`, `hideBootError()`, `bootstrap()` | ReadOnly 선차단 저장, 동기 `DataTransferItem` 파일 드롭, `beforeprint`/`afterprint` 다크 Mermaid 라이트 스왑, `DOMPurify.addHook`(`href`+`xlink:href`) 1회 등록, `./sw.js` 등록 |

---

## 5. 경계 계약 요약 (`spec.md` §11 매핑)

- `AppData` ↔ `app.js` 전역 `appData` (직렬화 저장 키 `STORAGE_KEY = 'webmemo_data'`)
- `TabItem` ↔ `app.js` `appData.tabs[i]` (`id`, `title`, `content`, `lang`, `markdownMode`, `readonly`, `isModified`, `handle`, `scrollTop`, `previewScrollTop`, `selection`)
- `SnapshotStore` ↔ IndexedDB `'webmemo_snapshots'` (`Record<tabId, {content, title, timestamp}[]>`)
- `I18nKey` ↔ `i18nDict[lang][key]` (5개국어 동일 키 집합, `t(key, fallback)`로 조회)
- `SearchMatch` ↔ `window.searchAllMatches` (`Array<{from, to}>`)

---

## 6. 핵심 알고리즘 상세 노트

1. **자체 호스팅 CM6 번들 & 6종 Compartment:** `loadCM6()`가 `./vendor/cm6-bundle.js`를 클래식 `<script>`로 로드해 `window.WebMemoCM6`를 바인딩한 뒤 `languageConf`, `readOnlyConf`, `themeConf`, `fontConf`, `wrapConf`, `vimConf`를 생성한다. Word Wrap·Vim·ReadOnly·Syntax 변경 시 에디터 DOM을 파괴하지 않고 `cm.dispatch({ effects: conf.reconfigure(...) })`로 즉시 반영한다.
2. **탭별 `EditorState` 캐시 + `cm.setState()`:** `switchTab()`은 현재 탭의 `EditorState`와 스크롤(`scrollTop`, `previewScrollTop`)을 `tabEditorStates` `Map`에 저장하고, `loadActiveTabContent()`는 대상 탭의 캐시된 `EditorState` 또는 `EditorState.create()`를 `cm.setState()`에 전달한다. 이로써 탭 A의 Undo/Redo 히스토리가 탭 B로 누출(History Bleed)되는 현상을 차단하며, 동시에 `#search-status`와 `window.searchLastQuery`/`window.searchAllMatches`를 초기화해 이전 탭 좌표로 인한 `RangeError`를 방지한다.
3. **마크다운 9단계 이중 살균 + 레이스 가드:** `150ms` 디바운스로 호출되는 `updateMarkdownPreview()`는 진입 시 `const currentToken = ++renderToken`을 캡처하고, `extractMathAndCodeForPreview()`(`splitFencedBlocksForPreview()`, 다중 백틱/틸드(`~~~`)/들여쓰기/`\$`/통화 보호 + 단일·다중행 인라인/블록 수식 추출, `() => codePhs[i].content` 함수형 복원)를 거쳐 `marked.parse` + `DOMPurify` 1차 살균(`FORBID_TAGS: ['style']`, `FORBID_ATTR: ['style']`, `SANITIZE_NAMED_PROPS: true`, `id` 미허용) 후 `enqueueMermaidTask()` 직렬화 Mermaid 렌더·LRU(50) 캐시·2차 살균·KaTeX(`trust: false`, `<annotation>` 허용)·TOC(`extractSourceHeadings()`) 갱신 순으로 수행한다.
4. **Mermaid CJK 전처리 분기:** CJK 문자 포함 블록에서 선행 빈 줄/`%%` 주석/`%%{...}%%` 지시어를 건너뛴 첫 유효 줄로 `xychart` 여부를 판별(`isXYChart`)하여, `xychart`만 `title`과 `x-axis [...]` 항목에 따옴표를 추가하고, `quadrantChart`는 `title` 따옴표 없이 `[xy]-axis A --> B` 및 `quadrant-1~4` 라벨만 따옴표로 감싼다.
5. **Vim 한글 키맵 프록시 (`keyCode === 229`):** 한글 IME 조합 중에는 CM6 내부 `domEventHandlers`가 `keyCode 229` 이벤트를 소비하므로, `initCodeMirror()`에서 `cm.dom.addEventListener('keydown', ..., true)`(capture 단계)를 사용한다. `appData.vimMode`가 켜져 있고 `!vimState.insertMode` (Normal 또는 Visual)일 때 `e.code`를 `codeToVim`(49키)/`shiftCodeToVim`(47키)로 매핑해 `Vim.handleKey(cmAdapter, mapped)`를 직접 호출한다.
6. **File System API + DropZone 핸들 유지:** `handleOpenFile()`, `handleSaveFile()`, `drop` 핸들러 모두 `FileSystemFileHandle`을 `tab.handle`에 저장한다. 드롭 시 동기 스냅샷으로 모든 `item.getAsFileSystemHandle()` 프로미스를 먼저 수집한 뒤 `file.type.startsWith('text/') || TEXT_EXTENSIONS.has(ext) || isDotFile || isNoExt`로 텍스트 여부를 판정하고 `addTabsBatch()`(`isSameEntry` 중복 차단 + 단독 빈 초기 탭 대체)를 호출한다.
7. **IndexedDB 타임머신 & 복구 배너 (`DR-14`):** `enqueueSave()` 직렬 코얼레싱 큐가 `webmemo_data` 저장 후 `webmemo_snapshots`에서 마지막 스냅샷과 내용이 달라진 탭만 `{ content, title, timestamp }`를 push하고 `while (history.length > 10) history.shift()`로 자르며 삭제된 탭 키를 정리한다(`shrinkSnapshotsForQuota()`는 `Object.prototype.hasOwnProperty.call`로 프로토타입 오염 키를 차단). 저장 실패 시 자동 `a.click()`은 전면 금지되며, 일시 오류 재시도·`DataCloneError` 핸들 정제 폴백·`QuotaExceededError` 스냅샷 축소에도 복구가 불가능할 때만 포그라운드(`visible`) 전용 `#recovery-banner`를 통해 사용자 클릭으로 백업을 내려받는다.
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
