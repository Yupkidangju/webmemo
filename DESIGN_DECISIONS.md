# WebMemo Pro 설계 의사결정 기록 (DESIGN_DECISIONS.md)

- **문서 상태:** 현행 기준선 (Baseline)
- **프로젝트 버전:** `v3.0.3`
- **문서 동기화 일자:** `2026-12-08`
- **적용 표준:** `AI_IMPLEMENTATION_DOC_STANDARD.md` §7
- **연계 문서:** `spec.md` §5, `IMPLEMENTATION_SUMMARY.md`, `LESSONS_LEARNED.md`

---

## DR-01: 무번들러·무서버 정적 실행 + 자체 호스팅 CM6 번들 및 로컬 폰트 (`v3.0.3` 리스크 해소)
- **맥락 (Context):** 별도 Node.js 설치나 사용자 빌드 단계 없이 `index.html` 더블 클릭(`file://`)과 GitHub Pages 정적 웹 호스팅 모두에서 즉시 실행되는 로컬 메모장을 구축해야 했으며, Turn 3에서 `esm.sh` 동적 ESM 무SRI 예외와 Google Fonts CSS UA별 무SRI 예외(`Accepted Risks #2, #3`)까지 완전히 해소하기로 결정했다.
- **결정 (Decision):** 루트 무설치·무빌드 정적 파일 실행 구조(`index.html`, `app.js`, `styles.css`, `sw.js`)를 유지하되, CodeMirror 6 9개 핀드 패키지는 `vendor/cm6-bundle.js`(1,770,271B IIFE `WebMemoCM6`)로 사전 번들링해 커밋하고 UI/에디터 폰트(`Inter`, `JetBrains Mono`)는 `fonts/fonts.css` + 5종 `.woff2`로 자체 호스팅한다. 보조 라이브러리 7종(`marked`, `DOMPurify`, `localForage`, `mermaid`, `KaTeX` CSS+JS, `Phosphor Icons` CSS)은 `index.html`에서 `sha384` SRI 해시가 고정된 CDN으로 로드한다.
- **대안 및 기각 사유:**
  - *런타임 빌드 파이프라인(Webpack/Vite) 강제:* `npm install` 없이는 실행 불가능해지므로 기각.
  - *`esm.sh` 및 Google Fonts 유지:* 무SRI 외부 실행 및 제3자 UA 메타데이터 요청이 남으므로 `v3.0.3`에서 자체 호스팅으로 대체해 리스크를 완전 해소.
- **결과 (Consequences):**
  - 런타임 외부 `esm.sh`·Google Fonts 요청 `0`건 달성, `Accepted Risks` 중 Google Fonts 무SRI 및 `esm.sh` 무SRI 2건이 완전 소멸했으며, `file://`·GitHub Pages `/webmemo/`·오프라인 PWA 모두 동일 출처 자산을 즉시 로드한다.

## DR-02: CodeMirror 5 → CodeMirror 6 마이그레이션 및 6종 `Compartment`
- **맥락 (Context):** v1.x에서 사용한 CodeMirror 5는 모바일 터치·IME 처리·모듈 확장에서 한계가 있었고, Word Wrap/Vim/언어/읽기전용을 에디터 재생성 없이 토글해야 했다.
- **결정 (Decision):** v2.0.0에서 CodeMirror 6로 전면 이전하고, `languageConf`, `readOnlyConf`, `themeConf`, `fontConf`, `wrapConf`, `vimConf` 6개 `Compartment`를 도입해 `reconfigure()`로 동적 전환한다 (`app.js:16-23, 70-77`).
- **대안 및 기각 사유:**
  - *CM5 유지:* 모바일 가상 키보드·다중 커서·모던 확장(`@replit/codemirror-minimap`, `@replit/codemirror-vim`) 지원 부족으로 기각.
  - *설정 변경 시 `EditorView` 재생성:* 커서/스크롤/히스토리 초기화 및 화면 깜빡임을 유발하므로 기각.
- **결과 (Consequences):** 런타임 즉시 설정 전환이 가능해졌으나, `loadActiveTabContent()`가 `setTheme`/`setFontSize`를 재호출할 때 부수 효과가 발생하는 주의점이 생겼다(`GAP-07`).

## DR-03: 탭별 `EditorState` 캐시 + `cm.setState()`로 History Bleed 차단 및 편집 상태 보존
- **맥락 (Context):** 단일 `EditorView` 인스턴스에서 `cm.dispatch()`로 문서 내용만 교체할 경우 탭 간 Undo/Redo 역사 출혈(History Bleed)이 발생하고, 반대로 매 전환마다 `EditorState.create()`로 상태를 초기화하면 탭별 Undo 히스토리·커서/선택영역이 소실된다(`TAB-F006`).
- **결정 (Decision):** 메모리 내 `tabEditorStates = new Map<tabId, EditorState>()`로 탭별 `EditorState`를 보존(닫기/복원 시 정리)하되, 탭 전환 시 반드시 `cm.setState()`로 탭 전용 상태를 통째로 교체해 탭 간 History Bleed를 원천 차단하고, 동시에 `window.searchLastQuery`/`window.searchAllMatches`/`#search-status`를 초기화한다.
- **대안 및 기각 사유:**
  - *`cm.dispatch({ changes })`:* Undo 시 이전 탭 내용으로 되돌아가 데이터 혼선이 발생하므로 기각.
  - *매 전환마다 `EditorState.create()` 강제:* 동일 탭 내 작업 이력과 커서 위치가 매번 끊기므로 `Map` 캐시 방식으로 개선.
- **결과 (Consequences):** 탭 간 Undo/Redo 오염을 차단하면서도 탭별 커서·선택영역·실행취소 이력을 온전히 유지한다.

## DR-04: `localStorage` → IndexedDB(`localForage`) + `FileSystemFileHandle` 보존
- **맥락 (Context):** `localStorage`는 약 5MB 용량 제한과 동기 블로킹 I/O 한계가 있고, `FileSystemFileHandle` 객체를 직렬화할 수 없다.
- **결정 (Decision):** `localforage@1.10.0`을 통해 IndexedDB(`WebMemoPro` / `workspace_data`)로 이전하고, Structured Clone으로 `tab.handle`을 그대로 저장하며(`app.js:487`), JSON 백업/비상 다운로드 시에만 `handle: null`로 정제한다.
- **대안 및 기각 사유:**
  - *`localStorage` 유지:* 대용량 텍스트 저장 실패 및 UI 프리징 발생으로 기각.
  - *`saveToStorage()`에서 `handle: null` 강제:* 새로고침 후 `Ctrl+S` 직접 덮어쓰기 UX가 깨져 v2.5.1에서 원복·기각.
- **결과 (Consequences):** 대용량 문서 및 새로고침 후 파일 핸들 재사용(`queryPermission`/`requestPermission`)이 가능해졌다.

## DR-05: `marked@15.0.6` (`breaks: true, gfm: true`) 고정 및 DOMPurify 1회 훅 등록
- **맥락 (Context):** CDN 버전 미고정 시 파싱 규칙 변동 위험이 있고, `breaks: false` 기본값은 단일 줄바꿈을 무시해 `# 제목` 앞뒤 렌더링 혼선을 유발했다. 또한 매 렌더마다 `DOMPurify.addHook`/`removeHook` 호출은 누수 위험이 있었다.
- **결정 (Decision):** `marked@15.0.6`에 SRI 해시를 고정하고 `marked.setOptions({ breaks: true, gfm: true })`를 적용한다. `DOMPurify.addHook('afterSanitizeAttributes', ...)`는 `initApp()`에서 1회 등록한다 (`app.js:2150-2184`).
- **대안 및 기각 사유:**
  - *최신 태그(`marked/marked.min.js`) 사용:* 공급망 변조 및 파서 파괴적 변경 위험으로 기각.
- **결과 (Consequences):** 일관된 GFM/줄바꿈 렌더링 및 `target="_blank"` `rel="noopener noreferrer"` 강제를 확보했다. 워크스페이스 복원 시 `initApp()` 재호출에 대비해 `purifyHookRegistered` 가드로 정확히 1회만 등록한다.

## DR-06: Mermaid `securityLevel: 'strict'` + 지시어 차단 + DOMPurify 2차 살균 + KaTeX `trust: false`
- **맥락 (Context):** `mermaid`의 `securityLevel: 'loose'`는 `mermaid.render()` 내부 DOM 측정 단계에서 `DOMPurify` 2차 살균 이전에 비살균 HTML/이벤트 핸들러가 실행될 수 있는 Pre-Sanitize XSS 경계(`SEC-F002`)를 가진다. 또한 `DOMPurify@3.0.8` 구버전과 비살균 `KaTeX@0.16.28` `outerHTML` 삽입 역시 우회 위험이 있었다.
- **결정 (Decision):** `mermaid.initialize()`를 `securityLevel: 'strict'` 및 `secure: ['secure', 'securityLevel', 'startOnLoad', 'maxTextSize']`로 상향하고, 렌더 전 `%%{init:...}%%` 내 보안 수준 오버라이드 지시어를 제거한다. `DOMPurify@3.5.1`로 업그레이드하여 Markdown 1차 살균에서는 `FORBID_TAGS: ['style']`, `FORBID_ATTR: ['style']`, `SANITIZE_NAMED_PROPS: true`(`id` 미허용)를 적용해 사용자 CSS 주입과 DOM Clobbering(`SEC-F009`)을 차단하며, Mermaid SVG 2차 살균은 `{ USE_PROFILES: { html: true, svg: true, svgFilters: true }, FORBID_TAGS: ['script', 'iframe', 'object', 'embed'] }`로 처리한다. `KaTeX@0.19.1`에 `trust: false`를 명시하고 `katex.renderToString()` 결과도 `DOMPurify.sanitize(..., { USE_PROFILES: { html: true, mathMl: true, svg: true }, ADD_TAGS: ['annotation'], ADD_ATTR: ['encoding'] })` 통과 후 DOM에 삽입한다. Placeholder는 `data-mermaid-id`/`data-katex-block`/`data-katex-inline` 속성을 사용한다.
- **대안 및 기각 사유:**
  - *`securityLevel: 'loose'` 유지:* Pre-Sanitize DOM 실행 위험으로 기각(`XPF-F002`).
  - *외부 `iframe sandbox` 전면 격리:* 테마 CSS 변수·KaTeX/TOC 연동을 과도하게 복잡화하므로 `'strict'` + 지시어 제거 + 최신 DOMPurify 2차 살균 조합을 채택.
- **결과 (Consequences):** Pre-Sanitize 스크립트 실행과 `%%{init}%%` 탈옥을 차단하며 `DOMPurify`/`KaTeX` 최신 보안 패치를 반영했다. 일부 `loose` 전용 HTML 라벨/클릭 바인딩은 보안상 차단된다.

## DR-07: 코드블록 선행 보호 → KaTeX/Mermaid 분리 다중 패스 + `renderToken`
- **맥락 (Context):** 코드블록 내부 `$$`를 KaTeX 정규식이 수식으로 오인하고, `marked.parse()`가 멀티라인 `$$...$$`를 `<p>`로 쪼개며, 빠른 타이핑 중 비동기 `mermaid.render()` 완료 순서가 뒤집히는 레이스 컨디션이 발생했다.
- **결정 (Decision):** `updateMarkdownPreview()`를 9단계 파이프라인(0: 코드블록/인라인코드 placeholder 치환 → 1: `$$...$$` 추출 → 2: 코드 복원 → 3: `mermaid` 추출 → 4: Marked+1차 살균 → 5~6: Mermaid+2차 살균 → 7~8: KaTeX 블록/인라인 → 9: TOC)으로 구성하고, `150ms` 디바운스와 `renderToken` 세대 검증을 결합한다 (`app.js:739-742, 1155-1357`).
- **대안 및 기각 사유:**
  - *단일 패스 DOM 치환:* 코드블록 내 달러 기호 손상 및 멀티라인 수식 파손으로 기각.
- **결과 (Consequences):** 코드·수식·다이어그램 간 구문 충돌과 비동기 덮어쓰기 레이스를 해소했다.

## DR-08: Mermaid CJK 전처리기 차트 타입 분기 및 `quadrantChart` 패딩 보정
- **맥락 (Context):** Mermaid v11에서 한국어/일본어/중국어 라벨을 따옴표 없이 쓰면 파싱 오류가 발생하나, `quadrantChart`의 `title`은 따옴표를 쓰면 따옴표 자체가 출력되고 `xychart-beta`의 `title`과 배열 항목은 따옴표가 필수다. 또한 `quadrantChart` 설정 키가 `quadrant`가 아니라 `quadrantChart`여야 라벨 겹침이 해소된다.
- **결정 (Decision):** 첫 비공백 줄이 `xychart`인지 판별(`isXYChart`)해 `title`/`x-axis [...]`/`[xy]-axis -->`/`quadrant-1~4` 따옴표 규칙을 분기하고(`app.js:1244-1282`), `mermaid.initialize()`에 `quadrantChart: { quadrantTextTopPadding: 15, xAxisLabelPadding: 20, yAxisLabelPadding: 20, quadrantPadding: 10, titlePadding: 15 }`를 적용하며 SVG CSS에 `overflow: visible`과 확대 패딩(`20px 30px 32px 40px`)을 준다.
- **대안 및 기각 사유:**
  - *일괄 따옴표 치환:* `quadrantChart` 제목에 리터럴 `"`가 노출되어 기각.
- **결과 (Consequences):** CJK 다이어그램 파싱 성공률과 축/사분면 라벨 가독성이 개선되었다.

## DR-09: Vim 모드 Opt-in 기본 OFF + `:w`/`:wq` 브릿지 + 한글 키맵 capture 프록시
- **맥락 (Context):** Vim 모드는 일반 메모 사용자에게 혼란을 줄 수 있고, 한국어 IME 상태에서는 브라우저가 `keyCode === 229`를 발생시켜 CM6가 Normal/Visual 모드 명령을 인식하지 못한다. Mac에서는 Normal 모드 Enter가 기본 줄바꿈과 충돌한다.
- **결정 (Decision):** `appData.vimMode` 기본값을 `false`로 두고, `Vim.defineEx`로 `:w`/`:wq`를 `handleSaveFile`에 연결하며, `cm.dom.addEventListener('keydown', ..., true)`(capture 단계)에서 `keyCode === 229` 및 Normal/Visual 모드일 때 `e.code`를 49/47키 테이블로 영문 변환해 `Vim.handleKey()`를 직접 호출한다 (`app.js:61-68, 711-722, 790-853`).
- **대안 및 기각 사유:**
  - *`domEventHandlers` 내부에서 키맵 처리:* CM6가 `229` 이벤트를 선소비하여 동작하지 않아 기각.
  - *Insert 모드까지 변환:* 한글 타이핑이 영문으로 바뀌므로 `!vimState.insertMode` 가드로 제외.
- **결과 (Consequences):** 한/영 전환 없이 Vim 탐색·편집 명령과 저장 명령(`:w`, `:wq`)이 동작한다.

## DR-10: `Ctrl+PageUp`/`Ctrl+PageDown` 탭 전환 + Mac `Cmd` 키 통합
- **맥락 (Context):** `Ctrl+Tab`은 브라우저 시스템 단축키로 JS `preventDefault()` 오버라이딩이 불가능하며, macOS 사용자는 `Ctrl` 대신 `Cmd`(`metaKey`)를 사용한다.
- **결정 (Decision):** VS Code 표준에 맞춰 `modKey + PageUp`/`PageDown` 순환 전환을 채택하고, 모든 전역 단축키와 검색 단축키에 `const modKey = e.ctrlKey || e.metaKey`를 적용한다 (`app.js:1799, 1827-1840, 2001`).
- **대안 및 기각 사유:**
  - *`Ctrl+Tab` 강제 바인딩:* 브라우저 탭이 전환되어 UX 파손으로 기각.
- **결과 (Consequences):** Windows/Linux/macOS에서 일관된 단축키 동작을 제공한다.

## DR-11: DropZone `dragCounter` + `draggingTabId` 분기 `stopPropagation` + `getAsFileSystemHandle()`
- **맥락 (Context):** 자식 요소 경계마다 `dragenter`/`dragleave`가 발생해 오버레이가 깜빡이거나 남고, CodeMirror 기본 `drop` 핸들러가 파일 내용을 에디터에 삽입한다. 그러나 `document` capture `drop`에서 무조건 `e.stopPropagation()`을 호출하면 `.tab` 드래그 재정렬 `drop` 이벤트까지 차단되는 결함(`TAB-F001`, `XPF-F007`)이 발생했다. 또한 다중 드롭 시 `DataTransferItemList`가 비동기 `await` 이후 만료될 수 있다.
- **결정 (Decision):** 모듈 스코프 `draggingTabId`를 도입해 `document` capture `drop`은 `draggingTabId === null && hasFiles`일 때만 `e.preventDefault(); e.stopPropagation();`을 실행하고, `.tab` 드래그 시에는 즉시 반환해 `.tab` 버블 `drop`을 허용한다. 파일 드롭 시에는 동기 루프에서 `getAsFileSystemHandle()`/`getAsFile()`을 모두 수집해 `addTabsBatch()`로 단일 렌더·저장을 수행하고, `isDotFile || isNoExt || textExtensions(32종) || text/*` 조건 및 `isSameEntry` 중복 방지를 적용한다.
- **대안 및 기각 사유:**
  - *무조건 capture `stopPropagation()`:* `.tab` 드래그 순서 변경을 불능화하므로 기각(`TAB-F001`).
  - *`item.getAsFile()`만 사용:* 원본 파일 덮어쓰기 불가로 v3.0.1에서 개선·대체.
- **결과 (Consequences):** 탭 드래그 재정렬과 다중 파일·닷파일 드롭 및 `Ctrl+S` 덮어쓰기가 충돌 없이 공존한다.

## DR-12: Floating TOC 이벤트 위임 + `offsetParent` 내부 스크롤 + 쌍둥이 헤딩 매칭
- **맥락 (Context):** 매 입력마다 TOC 아이템에 리스너를 달면 메모리 누수가 발생하고, `scrollIntoView()`는 `body`까지 스크롤시켜 레이아웃을 깨뜨리며, 동일 제목 헤딩(예: `## 결론` 2개)은 첫 번째 위치로만 점프했다.
- **결정 (Decision):** `#md-toc` 부모 1회 클릭 위임(`dataset.tocIdx`), `#preview` `position: relative` + `padding-bottom: 50vh` + `offsetParent` 누적 계산 기반 `previewEl.scrollTo({ top: Math.max(0, top - 16), behavior: 'smooth' })`, 그리고 동일 헤딩 `targetOccurrence`번째 출현 라인 매칭을 적용한다 (`app.js:1643-1687`, `styles.css:731-738`).
- **대안 및 기각 사유:**
  - *`element.scrollIntoView()`:* 상위 레이아웃 컨테이너 스크롤 왜곡으로 기각.
- **결과 (Consequences):** 레이아웃 보존, 문서 최하단 헤딩 상단 정렬, 중복 헤딩 정확 이동을 달성했다.

## DR-13: `app.js` 내 HTTPS/`localhost` Service Worker 등록 + `new URL()` 정확 allowlist 캐싱
- **맥락 (Context):** `file://` 더블 클릭 호환을 깨지 않으면서 `https:` 및 로컬 검증 환경(`http://localhost`, `http://127.0.0.1`)에서 PWA 오프라인 캐싱을 검증할 수 있어야 한다. 또한 `index.html` 인라인 `<script>`는 CSP에서 `'unsafe-inline'` 제거에 방해가 되며, `sw.js`의 `includes()` 문자열 검사는 호스트 스푸핑 위험(`SEC-F004`)이 있다.
- **결정 (Decision):** SW 등록 로직을 `app.js`(`registerServiceWorker()`)로 이관하고 `location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1'` 조건으로 등록한다. `sw.js`는 `CACHE_NAME = 'webmemo-v3.0.2'`로 동기화하고 `APP_SHELL`에 `./privacy.html`, `CDN_RESOURCES`에 `@phosphor-icons/web@2.1.1` CSS/woff2 및 최신 `DOMPurify`/`KaTeX`를 포함한다. `fetch` 핸들러는 `new URL(request.url)` 기반 정확 `origin`/`hostname` allowlist와 `response.type`/`Content-Type` 검증, `event.waitUntil(cache.put)`을 사용한다.
- **대안 및 기각 사유:**
  - *`index.html` 인라인 스크립트 유지:* CSP `script-src` 강화를 위해 기각(`SEC-F006`).
  - *`request.url.includes()` 유지:* URL 쿼리/서브도메인 스푸핑 위험으로 기각(`SEC-F004`).
- **결과 (Consequences):** `file://` 호환을 유지한 채 `localhost`/HTTPS PWA 오프라인 동작 및 캐시 무결성을 확보했다.

## DR-14: 100KB 마크다운 프리뷰 제한 + 직렬 저장 복구 큐 & 포그라운드 전용 복구 배너
- **맥락 (Context):** 수백 KB 이상의 로그/코드 파일을 마크다운 모드로 열면 메인 스레드가 정지될 수 있다. 또한 기존 `saveToStorage()`의 `catch` 블록 자동 `a.click()` 비상 다운로드는 최신 Chrome 백그라운드 타이머 스로틀링·Tab Freezing 환경에서 `localForage` stale 커넥션(`InvalidStateError`) 및 비직렬 다중 저장 경합과 결합해 사용자가 다른 사이트를 이용하는 중 `webmemo_emergency_*.json`을 반복 무단 다운로드하는 장애(`DBG-F001`, `XPF-F001`)를 유발했다.
- **결정 (Decision):** `docText.length > 100000` 프리뷰 차단은 유지한다. 영속성 계층에서는 **(1) 자동 `a.click()` 비상 다운로드를 전면 폐지**하고, (2) 순수 시각 헬퍼(`applyThemeVisual`/`applyFontSizeVisual`) 분리 및 직렬화 코얼레싱 큐(`enqueueSave()`)로 중복 IDB 트랜잭션을 제거하며, (3) `InvalidStateError`/`AbortError`/`TransactionInactiveError` 시 `localforage.createInstance()` 재초기화(`dropInstance()` 절대 금지) + `150ms`/`300ms` 백오프 2회 재시도, `DataCloneError` 시 `handle: null` 사본 폴백 저장(메모리 `tab.handle` 보존), `QuotaExceededError` 시 `webmemo_snapshots` 정리 후 재시도를 수행한다. (4) `visibilitychange`/`pagehide`/`freeze`/`resume` 생명주기 훅으로 선제 플러시·헬스체크를 수행하며, 최종 실패 시에는 `pendingEmergencyOffer = true`만 기록하고 **포그라운드(`visibilityState === 'visible'`)에서만** 비차단 인앱 복구 배너(`#recovery-banner`)를 표시해 사용자 클릭으로만 JSON 백업을 다운로드한다.
- **대안 및 기각 사유:**
  - *Web Worker 오프로드:* `file://` 환경에서 외부 Worker 스크립트 로드 제약(`Origin 'null'`) 때문에 기각.
  - *기존 1회 자동 `a.click()` 플래그 유지:* 백그라운드 탭 무단 다운로드 및 저장 성공 후 재발 루프를 유발하므로 전면 폐기(`XPF-F001`).
- **결과 (Consequences):** 대용량 문서 프리징과 백그라운드 무단 다운로드를 모두 차단하고, 일시적 Chrome IDB 커넥션 종료를 자동 복구한다.

## DR-16: `<meta>` CSP 적용 및 정적 인라인 스크립트/스타일 제거 (`SEC-F006`)
- **맥락 (Context):** XSS 또는 제3자 자원 변조 시 임의 인라인 스크립트 실행과 임의 외부 도메인 데이터 유출(`connect-src`)을 막기 위한 브라우저 심층 방어가 필요하다.
- **결정 (Decision):** `index.html`의 인라인 SW 등록 `<script>`를 `app.js`로 이관하고 정적 `style="..."` 속성을 `styles.css` 클래스로 이동한 뒤, `<meta http-equiv="Content-Security-Policy">`에 `script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com`, `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`, 3개 허용 CDN(self-hosted CM6·폰트 포함) `connect-src`/`font-src` allowlist를 적용한다. 또한 Markdown 프리뷰 1차 `DOMPurify` 단계에서 `FORBID_TAGS: ['style']`, `FORBID_ATTR: ['style']`를 적용해 사용자 마크다운 CSS 주입 표면을 제거한다.
- **대안 및 기각 사유:**
  - *`style-src 'unsafe-inline'` 완전 제거:* 정적 GitHub Pages `<meta>` CSP에는 응답별 nonce를 동적으로 삽입할 서버가 없고, CM6(`style-mod`/`crelt`)·KaTeX·Mermaid SVG가 런타임에 동적 인라인 `<style>` 및 `style="..."` 속성을 생성하므로(Headless Chrome 무-`'unsafe-inline'` 실측 시 부팅 7건·렌더 36건 위반 발생) 라이브러리 런타임 표현용 `'unsafe-inline'` 바닥선만 최소 잔존 Accepted Risk로 유지하고 사용자 마크다운 입력 CSS는 DOMPurify로 차단한다.
- **결과 (Consequences):** HTML 인라인 `<script>`/`style="..."` 0건, 사용자 마크다운 `<style>`/`style` 주입 0건 달성 및 비인가 외부 통신/인라인 스크립트 실행을 브라우저 정책 차원에서 차단한다.

## DR-17: 프로덕션 무번들러 유지 + 분리 회귀 테스트(`tests/`) 및 얇은 DI 심 (`XPF-F004`)
- **맥락 (Context):** 프로덕션 무번들러·0의존성 정적 실행 원칙(`DR-01`)을 훼손하지 않으면서도 Chrome 백그라운드 IDB 오류, XSS, 복원 멱등성 등 핵심 실패 모드를 결정적으로 검증해야 한다.
- **결정 (Decision):** 프로덕션 파일(`index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.json`, `privacy.html`)에는 빌드 도구나 npm 런타임 의존성을 두지 않고, `app.js`에 얇은 `runtimeAdapters` 심과 `window.WebMemo.getDiagnostics()` 진단 인터페이스를 노출하며, 별도 `tests/` 디렉토리에 Node 내장 `node:test` + 무의존성 Chrome CDP 기반 회귀 테스트 스위트를 구축한다.
- **대안 및 기각 사유:**
  - *Playwright/Jest npm 프로젝트화:* 저장소 루트 무번들러 정체성(`package.json`/`node_modules` 부재)을 유지하기 위해 Node 24 내장 `node:test` + 순수 CDP 클라이언트 선택.
- **결과 (Consequences):** `index.html` 단독 실행성과 자동화된 결정적 회귀 검증을 양립한다.

## DR-15: 평문 인쇄 `<pre>` 주입 + SPA `@media print` 높이 해제
- **맥락 (Context):** CM6는 가상 스크롤(Viewport Virtualization)을 사용하므로 DOM 전체 텍스트가 렌더링되지 않아 `Ctrl+P` 시 보이지 않는 줄이 누락되고, `html, body { height: 100%; overflow: hidden; }` 때문에 1페이지에서 인쇄가 잘린다.
- **결정 (Decision):** `@media print`에서 최상위 컨테이너에 `height: auto !important; overflow: visible !important`를 적용하고(`styles.css:582-588`), `beforeprint`에서 평문 모드일 때 `<pre>`(`textContent`)를 `#preview`에 주입한 뒤 `afterprint`에서 복원한다(`app.js:1866-1882`).
- **대안 및 기각 사유:**
  - *`.cm-editor` 직접 인쇄:* 가상 스크롤 미렌더 영역 누락으로 기각.
- **결과 (Consequences):** 마크다운/평문 모두 다중 페이지 온전한 인쇄가 가능하다.
