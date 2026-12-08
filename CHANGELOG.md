# CHANGELOG

모든 프로젝트의 변경 사항은 이 파일에 기록됩니다. 본 프로젝트는 [Semantic Versioning](https://semver.org/lang/ko/) 규격을 따릅니다.

## [Unreleased]

## [v3.0.3] - 2026-12-08
### Security & Self-Hosting (Turn 3 Accepted Risks 2건 해소 · 마크다운/SVG 강화)
- **CodeMirror 6 & 폰트 자체 호스팅 (`DR-01`, `Accepted Risks #2, #3` 해소):** `esm.sh` 동적 ESM import 및 Google Fonts 외부 요청을 완전 제거하고 `vendor/cm6-bundle.js`(1.7MB IIFE, 9개 CM6 패키지 고정 번들) 및 `fonts/fonts.css` + `Inter`/`JetBrains Mono` WOFF2 5종을 저장소에 자체 호스팅. 미사용 `katex auto-render` 제거 및 `<meta>` CSP에서 `esm.sh`/`fonts.googleapis.com`/`fonts.gstatic.com` 삭제 + `form-action 'none'` 추가.
- **사용자 마크다운 CSS 차단 & Mermaid SVG 링크 보호 (`SEC-F010`, `Accepted Risk #1` 경계 축소):** 1차 `DOMPurify.sanitize`에 `FORBID_TAGS: ['style']`, `FORBID_ATTR: ['style']` 적용. `DOMPurify.addHook`이 `href`뿐 아니라 Mermaid SVG `xlink:href`까지 검사해 모든 외부 SVG 링크에 `target="_blank" rel="noopener noreferrer"` 부여. `privacy.html`/`README.md` 고지 최신화 및 GitHub Pages 무가공 배포용 `.nojekyll` 추가.

### Fixed (Turn 3 잔여 Minor & 테스트 커버리지 공백 전수 해소)
- **모바일 터치 탭 순서 변경 (`TAB-F002`):** `renderTabs()`에 `PointerEvent` 터치 길게 누르기(`220ms`) 드래그 재정렬 및 `Shift+Alt+ArrowLeft`/`Right` 키보드 재정렬 추가, `closeTab()`/`initApp()` `scrollActiveTabIntoView()` 보완.
- **다중행 인라인 수식 & 앵커 방어 (`MD-F008`, `MD-F004`):** `extractMathAndCodeForPreview()`에서 빈 줄 없는 다중행 인라인 `$a \n+ b$` KaTeX 렌더링 지원(통화 `$10\n$20` 제외) 및 `#slug` `decodeURIComponent` `try/catch` 가드 적용.
- **회귀 테스트 & 문서 동기화 (`DBG-F010`, `IMP-F015`):** `sw.js` `CACHE_NAME = 'webmemo-v3.0.3'` (`APP_SHELL` 14종 + `CDN_RESOURCES` 28종). `e2e.chrome.test.mjs`에 `Page.addScriptToEvaluateOnNewDocument` 초기 CSP 감시, `saveTimer` 수명주기 플러시, `#restore-input` `change`, 5개 테마 전체 단언, 터치 PointerEvent, Mermaid `xlink:href`, 다중행 KaTeX 검증 추가 및 `sw.test.mjs` `activate` 구캐시 삭제 단언 추가.

## [v3.0.2] - 2026-12-08
### Security & Robustness (Turn 2 재감사 보안/안정화)
- **DOM Clobbering · 링크 보안 · 백업 크기 경계 (`SEC-F009`, `SEC-F010`, `SEC-F011`):** Marked 1차 `DOMPurify` 살균에서 `id` 속성을 제거하고 `SANITIZE_NAMED_PROPS: true`와 `data-katex-*`/`data-mermaid-id` 속성을 사용해 `id="md-toc"` 클로버링을 차단. `DOMPurify.addHook`으로 비앵커 `<a>` 링크에 무조건 `target="_blank" rel="noopener noreferrer"` 강제, `#slug` 내부 앵커 스무스 스크롤 지원. `#restore-input` `50MB`(`MAX_RESTORE_FILE_BYTES`), `200`탭(`MAX_RESTORE_TABS`), `title<=255`/`lang<=64`, 배열 탭 거부, `shrinkSnapshotsForQuota` `hasOwnProperty` 프로토타입 가드 적용.

### Fixed (Turn 2 탭 · 마크다운 · 접근성 · PWA 전수 수정)
- **`TAB-F001`~`TAB-F014` & `DBG-F010`:** `document` capture `drop`이 `draggingTabId !== null`일 때 `stopPropagation()`/`preventDefault()`를 건너뛰도록 `DR-11` 분리해 탭 드래그 재정렬 복구 및 방향별 `.drag-over-left`/`.drag-over-right`·잔상 정리. 탭 바 스크롤 버튼(`#btn-tab-scroll-left`/`right`)·마우스 휠, 탭별 `markdownMode` 격리, `tabEditorStates` `EditorState` Undo/스크롤 보존, 인라인 `dblclick` 이름 변경(확장자 구문 감지 및 `handle` 분리 정책), 동기 `DataTransferItem` 스냅샷+단일 `addTabsBatch()` 및 빈 초기 탭 교체, `#confirm-backdrop` 포커스 트랩/`Escape` 닫기 및 `#btn-confirm-save` 저장 실패 상태 보존(`DBG-F010`), ReadOnly 저장 사전 차단, `btnUndoTab` disabled 동기화, 미들클릭/`Alt+W` 닫기, WAI-ARIA `tablist`/`tab` 키보드 내비게이션 구현.
- **`MD-F001`~`MD-F009`:** `sw.js` `CDN_RESOURCES`에 KaTeX 0.19.1 `KaTeX_*.woff2` 20종 추가. `#panel-resizer` 드래그/키보드 폭 조절, `#btn-toc-toggle` 및 모바일 `<=768px` 세로 스택·접힘형 오버레이 TOC 드로어 구현. `@media print` 및 다크 테마 `beforeprint`/`afterprint` 라이트 Mermaid SVG 스왑, `extractMathAndCodeForPreview()`로 코드블록/틸드펜스/다중백틱/`\$`/통화(`$10 and $20`) 분리 및 `<annotation>` 보존, Mermaid LRU(50) 캐시·`%%` 주석 보호·누수 DOM 정리, `extractSourceHeadings()` 기반 `button.md-toc-item` 정확 줄 이동(`.katex-mathml` 노이즈 제외), `100,000`자 초과 `#btn-force-preview` 및 `<pre>` 인쇄 폴백, `i18nDict` 5개국어 101키 확장 및 WCAG AA 대비/포커스링 보완.

### Security (보안 - Turn 1)
- **저장형 DOM-XSS 차단 (`SEC-F001`, `IMP-F012`, `DBG-F003`):** `renderTabs()`의 `tabEl.innerHTML` 보간을 완전 제거하고 DOM API(`createElement`, `textContent`, `dataset`)로 전환. `#restore-input` 및 `loadFromStorage()`에 화이트리스트 스키마 검증(`sanitizeWorkspaceData`)을 도입해 악성 `tab.id`·프로토타입 키(`__proto__`)·비정상 필드를 차단하고 `CSS.escape()` 및 `Object.create(null)` 적용. `DOMPurify.addHook` 1회 가드 및 복원 시 `await initApp({ skipStorageLoad: true })`·토글 양방향 동기화 적용.
- **Mermaid `strict` 및 살균 파이프라인 강화 (`SEC-F002`):** Mermaid `securityLevel: 'strict'` 및 `secure` 설정 전환, `%%{init}%%` 보안 오버라이드 지시어 사전 차단(`sanitizeMermaidDirectives`). `DOMPurify` `3.5.1` 및 `KaTeX` `0.19.1` 업그레이드(SRI 재계산), KaTeX `trust: false` 명시 및 출력 `DOMPurify.sanitize()` 통과 후 DOM 삽입.
- **공급망 무결성 · CSP · ReadOnly 경계 강화 (`SEC-F003`, `SEC-F004`, `SEC-F006`, `SEC-F007`, `SEC-F008`):** `esm.sh` 9개 모듈 semver+`?deps=` 고정, `@phosphor-icons/web@2.1.1` 정적 CSS + SRI 전환, `index.html` 인라인 `<script>`/`style` 제거 및 `<meta http-equiv="Content-Security-Policy">` 적용. `sw.js`의 `includes()` URL 판별을 `new URL()` 정확 `origin`/`hostname` allowlist와 `response.type`/`Content-Type` 검증으로 교체. `EditorState.transactionFilter` 및 메타데이터(`dblclick`, `#lang-select`, `btn-undo`/`redo`) ReadOnly 잠금 가드 적용.

### Fixed (수정됨)
- **Chrome 백그라운드 `emergency backup` 자동 다운로드 장애 근본 해결 (`DBG-F001`, `XPF-F001`):** 비직렬 다중 `saveToStorage()`를 `enqueueSave()` 직렬화 코얼레싱 큐로 통합하고, `applyThemeVisual`/`applyFontSizeVisual` 순수 시각 헬퍼 분리로 초기화·전환 시 중복 저장 제거. `InvalidStateError`/`AbortError` 시 `localforage.createInstance()` 재초기화+백오프 재시도(`dropInstance()` 미사용), `DataCloneError` 시 `handle: null` 사본 폴백, `QuotaExceededError` 시 스냅샷 축소 재시도, `visibilitychange`/`pagehide`/`freeze`/`resume` 선제 플러시 적용. 자동 `a.click()` 다운로드를 전면 폐지하고 포그라운드 전용 인앱 복구 배너(`#recovery-banner`)로 전환.
- **탭 상태·저장·부팅·코드블록 정합성 (`IMP-F002`~`IMP-F009`, `DBG-F002`~`DBG-F007`):** `.modified` 클래스 조건부 동기화, `'Plain Text'` 통일, 5개국어 기본 제목 저장 프롬프트(`isDefaultTabTitle`), `bootstrap()` 오류 배너(`#boot-error`)·저장 취소 시 탭 보존(`handleSaveFile()` boolean 반환)·`createTabId()` 유일성 보장, 코드블록 `$$` 복원 함수형 `replace()`, `--btn-hover` 수정, `Ctrl+Plus`/`Minus` 및 Fullscreen API 연동, 90개 키 5개국어 i18n 완결, 데드코드(`fileInput`, `updateActiveTabContent`) 제거.
- **PWA 동기화 및 테스트 인프라 (`IMP-F005`, `DBG-F004`, `DBG-F008`, `DBG-F009`):** `sw.js` `CACHE_NAME = 'webmemo-v3.0.2'`·`unpkg.com`·`privacy.html` 반영 및 `localhost`/`127.0.0.1` 등록 허용. `window.WebMemo` 진단/DI 어댑터 심 및 무의존성 `tests/` 회귀 테스트 스위트 도입.

### Documentation (문서화 및 코드 동기화)
- `privacy.html` 및 `README.md`(5개국어) 제3자 CDN 정적 리소스 요청 정직 고지 및 타임머신 UI Phase 6 예정 고지 추가 (`SEC-F005`, `IMP-F001`).
- `spec.md`, `DESIGN_DECISIONS.md`, `LESSONS_LEARNED.md`, `designs.md`, `IMPLEMENTATION_SUMMARY.md`, `BUILD_GUIDE.md`, `audit_roadmap.md` 동기화.
- **D3D Protocol v1.4 및 `AI_IMPLEMENTATION_DOC_STANDARD.md` 기준 전체 문서 체계 구축 (`2026-12-08`, 커밋 `fe3d1c1` 기준):**
  - 마스터 명세서 `spec.md`, UI/UX 설계서 `designs.md`, 구현 핸드오프 `IMPLEMENTATION_SUMMARY.md`, 설계 의사결정 `DESIGN_DECISIONS.md`, 감사·로드맵 `audit_roadmap.md`, 회귀 방지 교훈 `LESSONS_LEARNED.md` 작성 (`.gitignore` 정책상 로컬 전용).
  - `BUILD_GUIDE.md` 코드 동기화: 버전 `v3.0.1` 갱신, `dompurify@3.0.8` 및 7개 CDN SRI 해시 실측값 반영, 미존재 `sri_hash.ps1` 제거, `sw.js`/`manifest.json`/`privacy.html`/`icons/*` 및 PWABuilder 요건 추가.
  - `README.md` 코드 동기화: 5개국어 모두 실제 테마 개수(**5종** — White, Dark, Monokai, Solarized Light, Solarized Dark)로 정정, PWA/개인정보처리방침(`privacy.html`)/`getAsFileSystemHandle()` 드롭 저장 반영.
  - `CHANGELOG.md` 보강: `v3.0.0`~`v3.0.1` 사이 Git 이력에 존재하나 누락되었던 PWA·한글 Vim·Mac Cmd·드롭 핸들 유지 내역 동기화.

## [v3.0.1] - 2026-02-28
### Fixed (수정됨)
- **파일 드래그앤드롭 이벤트 충돌 및 확장자 인식 개선 (`fe3d1c1`)**: `.cursor`, `.gitignore` 등 닷파일과 확장자가 없는 파일(예: `Makefile`)의 드롭을 정상 텍스트로 인식하도록 조건 개선(`isDotFile || isNoExt`). `document` 드롭 이벤트 리스너에 `e.stopPropagation()` 및 캡처링(`true`)을 적용해 CodeMirror 기본 삽입 동작과의 충돌 방어.
- **과도한 중복 렌더링(State Thrashing) 제거 (`fe3d1c1`)**: 드롭 핸들러 내부의 중복된 `switchTab`, `autoDetectSyntax` 호출을 제거하여 `addTab` 단일 경로로 정리.
- **드래그&드롭 원본 파일 위치 기억 (`005353d`, 2026-02-24)**: `item.getAsFileSystemHandle()` 지원 시 `FileSystemFileHandle`을 획득해 `addTab(..., handle)`에 전달함으로써, 드롭으로 연 파일도 `Ctrl+S` / `Cmd+S`로 즉시 원본 파일에 덮어쓰기 저장 가능 (디렉토리 드롭 무시, 미지원 브라우저 Fallback 유지).

## [v3.0.0] - 2026-02-22 (후속 패치 포함: 2026-02-23)
### Added (추가됨) - 시각 렌더링 엔진 · PWA · 크로스플랫폼 · Vim 한글 키맵
- **Mermaid 다이어그램 렌더링 (`562d171`, `0e33f57`)**: `mermaid.js` v11.12.3 CDN 로딩(SRI 고정). 마크다운 프리뷰에서 ` ```mermaid ` 코드블록을 13종+ 다이어그램으로 실시간 SVG 렌더링. `securityLevel: 'loose'`로 `classDef` 스타일링을 허용하되 **이중 살균(Double Sanitize) 보안 패턴**(HTML 1차 + SVG `USE_PROFILES`/`FORBID_ATTR` 2차) 적용. 테마 전환 시 다크/라이트 자동 연동 및 즉시 재렌더링.
- **KaTeX 수학 공식 렌더링 (`562d171`, `339b24e`)**: `katex` v0.16.28 JS/CSS/`auto-render` CDN 로딩(SRI 고정). 인라인(`$E=mc^2$`) 및 블록(`$$...$$`) 수식 렌더링.
- **i18n 헬퍼 함수 `t(key)` (`164b7fc`)**: 5개 언어 딕셔너리 `i18nDict`를 확장하고 `t(key, fallback)` 헬퍼 도입 (현행 101개 키).
- **Mac `Cmd` 키 지원 & 모바일 툴바 터치 UX (`9784968`, `0b1f1b6`)**: `modKey = e.ctrlKey || e.metaKey`로 단축키 및 `Ctrl/Cmd+F` 통합, Mac Vim Normal 모드 Enter 방어, `.toolbar`에 `touch-action: pan-x` 적용, 미니맵 뷰포트 오버레이 투명도(`0.3` / 다크 `0.25`) 강화.
- **Vim 한글 키맵 프록시 (`89a0d3b`, `63d2fae`)**: `cm.dom` capture 리스너에서 한글 IME(`keyCode === 229`) 상태의 Normal/Visual 모드 입력을 `codeToVim`(49키)/`shiftCodeToVim`(47키)으로 변환해 `Vim.handleKey()` 직접 호출.
- **PWA 전환 및 스토어 등록 자산 (`5461db9`, `5c34c9d`, `0433016`, `808fbad`, `732d63b`)**:
  - `manifest.json` (`id: "/webmemo/"`, `name/short_name: "WebMemo Pro"`, `any`/`maskable` 512×512 PNG 아이콘, 1264×705 데스크톱 스크린샷, `New Document` shortcut).
  - `sw.js` (`CACHE_NAME = 'webmemo-v3.0.0'`, Network First + Cache Fallback) 및 `index.html` HTTPS 전용 SW 등록(`file://` 호환 100% 유지).
  - `privacy.html`: 한/영 개인정보처리방침 추가.

### Fixed (수정됨) — Mermaid CJK 전처리기 · TOC · 3차/외부 보안 감사
- **CJK 전처리기 차트 타입별 분기 (`922a8a5`, `ce1a1d4`)**: `quadrantChart`와 `xychart-beta`의 따옴표 규칙 차이를 반영하여 차트 타입 자동 감지(`isXYChart`) 및 분기 처리.
- **quadrantChart 라벨-선 겹침 및 SVG 잘림 해결 (`8993ab6`, `6fd7e05`)**: `mermaid.initialize()` config 키를 `quadrantChart`로 수정하고 패딩(`quadrantTextTopPadding: 15`, `xAxisLabelPadding: 20`, `yAxisLabelPadding: 20`, `quadrantPadding: 10`, `titlePadding: 15`) 및 SVG `overflow: visible` + 컨테이너 패딩(`20px 30px 32px 40px`) 적용.
- **외부/3차 보안·비동기 감사 패치 (`339b24e`, `810ca44`)**: DOM Clobbering 방지 난수 placeholder ID, Mermaid/KaTeX SRI 해시 추가, 테마 전환 시 즉시 재렌더링, CommonMark 0~3 스페이스 펜스 정규식 지원, 코드블록/인라인코드 선행 보호, `renderToken` + `150ms` 디바운스 레이스 컨디션 방어.
- **Floating TOC 스크롤 정확도 개선 (`0dac6dd`, `986be13`)**: `scrollIntoView()` 대신 `#preview` `position: relative` + `offsetParent` 체인 누적 좌표 계산 기반 `previewEl.scrollTo()` 내부 스크롤 적용 및 하단 패딩 `50vh` 확보.

### Changed (변경됨)
- **`updateMarkdownPreview()`를 `async`로 전환**: Mermaid의 비동기 SVG 렌더링(`await mermaid.render()`) 지원.
- **버전 점프 v2.9.0 → v3.0.0**: 마크다운 렌더링에 다이어그램 엔진 통합은 에디터의 핵심 기능 패러다임 변경에 해당하므로 메이저 버전 업.

## [v2.8.0] - 2026-02-21
### Added (추가됨) - 킬러 기능
- **Vim 모드 (Opt-in)**: `@replit/codemirror-vim`을 esm.sh로 동적 로딩. Normal/Insert/Visual 모드, `:w`, `:q` 등 Vim 커맨드 완벽 지원. 툴바 Vim 토글 스위치로 활성화/비활성화. `Compartment` 패턴으로 런타임 동적 on/off 가능. 기본값 OFF(일반 사용자 보호). IndexedDB에 상태 저장되어 다음 접속 시 자동 복원.

### Fixed (수정됨) - 6차 감사 패치
- **Vim `:w`/`:wq` 커맨드 브릿지**: `Vim.defineEx()`로 `:w` → `handleSaveFile()`, `:wq` → 저장 후 탭 닫기 연결. Vim 유저의 습관적 저장 명령이 네이티브 저장과 동기화.
- **로컬 타임머신 FIFO 방어 강화**: `if (history.length > 10)` → `while (history.length > 10)` 변경. push 수행 여부와 무관하게 항상 최대 개수 검사.
- **DropZone 오버레이 잔상(Ghost) 해결**: `dragenter`/`dragleave` 카운터 패턴 적용. 자식 요소 버블링에 의한 잔상 완벽 방지.
- **TOC 이벤트 위임(Event Delegation)**: 개별 아이템 `addEventListener` → 부모 컨테이너 1회 등록. `dataset.tocIdx`로 클릭된 헤딩 식별. 매 키입력 시 리스너 누적 방지.

### Fixed (수정됨) - 7차 감사 패치
- **읽기 전용 모드 백도어 차단**: Cut/Paste/Replace/Replace All 버튼에 `if (activeTab.readonly) return;` 방어 가드 추가. CM6 `readOnly`는 키보드만 막고 `cm.dispatch()` 프로그래매틱 변경은 차단 못하는 구조적 허점 보완.
- **다중 파일 드롭 레이스 컨디션 방지**: `addTab()` 반환값(tabId)을 캡처하여 `switchTab(newTabId)` 후 구문 감지. 비동기 `FileReader.onload` 동시 폭격 시 `activeTabId` 불일치로 인한 구문 색상 오적용 방지.
- **쌍둥이 헤딩 TOC 스크롤 함정 해결**: 동일 텍스트 헤딩(예: `## 결론` 2개)이 있을 때, 문자열 첫 매칭이 아닌 프리뷰 DOM 인덱스 기반 n번째 출현 위치로 정확히 이동.

## [v2.7.0] - 2026-02-21
### Added (추가됨) - Gemini 제안 기능
- **파일 드래그&드롭 오픈 (File DropZone)**: 탐색기/바탕화면에서 텍스트 파일을 브라우저에 드래그하면 새 탭으로 즉시 열림. 드롭 시 반투명 오버레이 + "📂 파일을 여기에 놓으세요" 시각 피드백. 30개 이상의 텍스트 확장자(`.txt`, `.md`, `.js`, `.py` 등) 자동 인식.
- **마크다운 Floating TOC (목차)**: 마크다운 모드에서 프리뷰 우측에 `h1~h6` 헤딩 기반 목차 자동 생성. 클릭 시 프리뷰 스크롤 + 에디터 커서 동시 이동. 헤딩 레벨별 들여쓰기로 계층 구조 시각화.
- **로컬 타임머신 (리비전 자동 백업)**: 저장 시 탭별 최근 10개 스냅샷을 별도 IndexedDB 키(`webmemo_snapshots`)에 자동 보관. 내용 변경된 탭만 스냅샷 추가하여 저장소 효율 유지. 삭제된 탭의 스냅샷은 자동 정리.

## [v2.6.0] - 2026-02-21
### Added (추가됨)
- **탭 드래그&드롭 순서 변경**: HTML5 Drag API로 외부 라이브러리 없이 네이티브 구현. 드래그 시 반투명 + 드롭 대상에 accent 보더 시각적 피드백.
- **탭별 스크롤 위치 저장**: 탭 전환 시 현재 스크롤 위치를 `tab.scrollTop`에 저장하고, 돌아올 때 `requestAnimationFrame`으로 복원. 대형 파일 작업 시 UX 대폭 향상.
- **Ctrl+PageDown / Ctrl+PageUp 탭 전환**: VS Code 표준 에디터 단축키. 순환(Circular) 방식으로 마지막↔첫번째 탭 이동 가능. (Ctrl+Tab은 브라우저 시스템 단축키 충돌로 사용 불가)

### Fixed (수정됨)
- **showStatus() i18n 버그 수정**: 2초 후 하드코딩된 한국어 '준비됨'으로 복귀하던 문제 해결. 현재 UI 언어에 맞는 `status-ready` 딕셔너리 값 참조.
- **select 드롭다운 명도 대비 버그 수정**: 다크 테마에서 `background: transparent`로 인해 하얀 배경에 밝은 글자가 겹치는 문제 해결. `var(--bg-toolbar)` + `option` 태그 명시적 스타일 적용.

## [v2.5.4] - 2026-02-21
### Fixed (수정됨) - 5차 최종 감사 (아키텍처/상태관리)
- **Undo/Redo 역사 출혈(History Bleed) 수정**: `loadActiveTabContent()`에서 `cm.dispatch()` 대신 `cm.setState()`로 EditorState를 완전 재생성. 탭 전환 시 History 스택이 초기화되어 탭간 Undo/Redo 데이터 혼선 원천 차단.
- **검색 인덱스 Out of Bounds 크래시 방지**: 탭 전환 시 `window.searchAllMatches`와 `window.searchLastQuery`를 명시적으로 초기화. 짧은 문서로 전환 후 이전 좌표로 셀렉션 이동 시 RangeError 방지.
- **DOMPurify 훅 메모리 누수 해결**: `updateMarkdownPreview()`마다 `addHook`/`removeHook`하던 패턴을 `initApp()`에서 1회 등록으로 변경. 키 입력마다 훅을 붙였다 떼는 성능 낭비와 에러 시 누수 위험 제거.
- **`getEditorExtensions()` 함수 분리**: `initCodeMirror()`와 `loadActiveTabContent()`에서 공유하는 확장팩 배열 생성 로직을 독립 함수로 추출. 코드 중복 제거 및 유지보수성 향상.

### Improved (개선됨)
- **새 탭 제목 i18n 연동**: `addTab()` 및 `renderTabs()`의 기본 타이틀을 5개국어 딕셔너리에 연동. 한국어 '새 문서' 고정 → 언어 설정에 따라 Untitled/新規/新檔案/新文件 자동 적용.

## [v2.5.3] - 2026-02-21
### Fixed (수정됨) - 4차 감사
- **다중 페이지 인쇄 1페이지 잘림 해결**: `@media print`에서 `html, body, .app-container, .content-area`의 `height: auto`, `overflow: visible` 강제 적용. SPA 전형적 인쇄 버그 수정.
- **ESC 키 이벤트 버블링 충돌 해결**: 젠 모드에서 검색/확인 모달이 열려있을 때 ESC를 누르면 모달만 닫히고 젠 모드는 유지되도록 예외 처리 추가.
- **확인 모달 논블로킹 레이스 컨디션 방지**: 모달이 이미 떠 있을 때 다른 탭 닫기 요청을 무시하여 `pendingCloseTabId` 덮어쓰기 방지.
- **비상 백업 플래그 미초기화 수정**: 저장 성공 시 `emergencyTriggered`를 `false`로 리셋하여, 용량 확보 후 재차 용량 초과 시 비상 백업이 다시 동작하도록 보장.

## [v2.5.2] - 2026-02-21
### Security (보안) - 3차 감사
- **탭 이름 DOM-XSS 취약점 차단**: `renderTabs()`에서 `innerHTML` 직접 보간을 제거하고 `textContent`로 안전하게 삽입. 악의적 파일명이나 변조된 백업 JSON을 통한 스크립트 주입 원천 차단.

### Fixed (수정됨) - 3차 감사
- **일반 텍스트 모드 백지 인쇄 해결**: `beforeprint`/`afterprint` 이벤트 훅으로 마크다운 모드가 아닌 경우에도 전체 텍스트를 프리뷰 영역에 `<pre>` 태그로 주입하여 정상 인쇄 가능.
- **젠 모드 탈출 불가 UX 함정 해결**: ESC 키로 젠 모드 해제 가능. `fullscreenchange` 이벤트 리스너 추가로 브라우저 네이티브 전체화면 종료 시 `zen-mode` 클래스 자동 동기화.

## [v2.5.1] - 2026-02-21
### Fixed (수정됨) - 2차 감사
- **비상 백업 무한 다운로드 스팸 방지**: `emergencyTriggered` 플래그로 비상 JSON 다운로드를 세션당 1회로 제한. 저장소 용량 초과 시 자동저장 트리거에 의한 무한 다운로드 루프 원천 차단.
- **FileHandle UX 퇴행 복구**: `saveToStorage()`에서 FileHandle을 `null`로 치환하던 과잉 방어 코드 제거. IndexedDB의 structured clone이 FileHandle 직렬화를 공식 지원하므로, 새로고침 후에도 파일 연결 상태가 유지됨.

### Security (보안) - 2차 감사
- **DOMPurify target=_blank 보안 강화**: `afterSanitizeAttributes` 훅으로 마크다운 프리뷰의 모든 `target="_blank"` 링크에 `rel="noopener noreferrer"`를 자동 부여. `window.opener` 취약점을 통한 외부 페이지 조작 공격 방지.

## [v2.5.0] - 2026-02-21
### Security (보안)
- **CDN Subresource Integrity(SRI) 적용**: `marked.js`, `DOMPurify`, `localForage` 3종 CDN 스크립트에 SHA-384 해시(`integrity` 속성) 추가. CDN 침해 시 변조된 스크립트 실행 원천 차단.
- **Phosphor Icons CDN 버전 고정**: `@phosphor-icons/web@2.1.1`로 버전 고정하여 자동 업데이트 방지.
- **innerHTML XSS 벡터 제거**: 확인 모달의 `innerHTML` 대입을 `textContent` + DOM API(`createElement('br')`)로 교체하여 잠재적 XSS 벡터 원천 제거.

### Fixed (수정됨)
- **IndexedDB 저장 실패 시 비상 복구**: `saveToStorage()` 실패 시 자동으로 비상 JSON 백업 파일을 다운로드 유도하여 데이터 유실 방지.
- **FileHandle 직렬화 안전성 강화**: `saveToStorage()` 호출 시 FileHandle 객체를 명시적으로 `null`로 전처리하여 직렬화 정합성 확보.
- **자동/수동 저장 경쟁 조건 해결**: `handleSaveFile()` 시작 시 `clearTimeout(window.saveTimer)` 선행 호출로 동시 I/O 충돌 방지.
- **파일명 특수문자 자동 치환**: 파일 저장 시 OS 금지 특수문자(`\ / : * ? " < > |`)를 자동으로 `_`로 대체하여 `AbortError` 방지.
- **대용량 문서 프리뷰 보호**: 100KB 초과 문서에서 마크다운 프리뷰 자동 비활성화하여 UI 프리징 방지.

## [v2.4.0] - 2026-02-21
### Added (추가됨)
- **[신규] Word Wrap(자동 줄바꿈) 토글 스위치**: 상단 툴바에 iOS/Android 스타일 슬라이딩 토글 스위치를 배치하여, 에디터의 자동 줄바꿈을 실시간으로 ON/OFF 전환 가능. CM6 `Compartment.reconfigure()` 패턴으로 에디터 재생성 없이 즉시 적용. 설정값은 IndexedDB에 저장되어 재실행 시 마지막 상태 유지. 5개국어(한/영/일/중번/중간) 레이블 지원.

## [v2.3.0] - 2026-02-21
### Added (추가됨)
- **[신규] 미니맵(Scroll Miniview) 탑재**: `@replit/codemirror-minimap` 확장을 ESM 동적 로딩(`esm.sh`)으로 통합하여, 에디터 우측에 VS Code 스타일의 축소 코드 미니뷰를 표시. 블록 모드(`displayText: 'blocks'`)로 코드 구조를 추상화하여 표현하며, 반투명 뷰포트 오버레이(`showOverlay: 'always'`)로 현재 보이는 영역을 실시간 표시. 5종 테마 모두에서 배경색과 오버레이 색상이 자동으로 조화되며, 마우스 호버 시 선명도가 향상되는 미세 인터랙션 적용.

## [v2.2.0] - 2026-02-21
### Fixed (수정됨)
- **[핵심] 마크다운 렌더링 줄바꿈 무시 문제 해결**: `marked.js` 전역 옵션에 `breaks: true`를 적용하여, 에디터에서 엔터(단일 줄바꿈)를 입력하면 프리뷰에서도 즉각 `<br>` 태그로 반영되도록 수정. 이전에는 기본값(`breaks: false`)으로 인해 `# 제목` 앞뒤의 줄바꿈이 무시되어 제목이 본문과 합쳐 보이거나, 사용자가 `---`를 입력해야만 크기가 커지는 (Setext 헤딩 혼선) 이상 현상이 발생하였음.
- **[안정성] marked.js CDN 버전 고정**: `https://cdn.jsdelivr.net/npm/marked/marked.min.js` (무한정 최신 자동) → `marked@15.0.6`으로 고정하여, CDN의 자동 업데이트로 인해 예기치 않게 마크다운 파싱 규칙이 바뀌는 사태를 원천 차단.

## [v2.1.0] - 2026-02-21
### Added (추가됨)
- **미저장 탭 닫기 경고 모달**: 내용이 변경(`*` 표시)된 탭을 실수로 닫을 경우, 브라우저가 사용자에게 [저장/저장 안함/닫기 취소] 3가지 옵션을 물어 실수를 방지하는 안전장치 탑재.
- **i18n 브라우저 언어 자동 감지**: 앱 최초 구동 시 `navigator.language`를 파싱하여 글로벌 사용자 환경에 맞게 UI 언어 자동 설정 추가.
- **모바일 반응형(Mobile Responsive) UI**: 좁은 화면(`max-width: 768px`) 접속 시 툴바 스와이프 기능 및 검색 모달 폭 유동적 크기 변경 지원.
- **검색 시각 하이라이트**: CodeMirror `drawSelection` 및 `allowMultipleSelections` 모듈을 도입하여 찾기/바꾸기 시 파란색 블록으로 정밀하게 시각적 표시 추가.

### Fixed (수정됨)
- **[보안]** 마크다운 렌더링 시 XSS (크로스 사이트 스크립팅) 보안 취약점을 방어하기 위해 DOMPurify를 통한 HTML Sanitization 검역 로직 추가.
- **[버그]** 문서 내용이 변경될 때 검색 결과가 무효화되지 않고 과거의 캐시(Stale State) 위치로 잘못 이동하던 인덱싱 불일치 버그 해결.
- 다국어 드롭다운 변경 시 하단 상태표시줄(글자, 단어, 줄, 열)이 즉각 번역되지 않고 커서 이동 후에 갱신되던 디버깅 완료.
- 커스텀 검색창이 열린 상태에서 `Esc` 키를 눌렀을 때 닫히지 않고 에디터로 포커스가 잃어버리던 UX 데드존 해결.

## [v2.0.0] - 2026-02-21
### Changed (변경됨)
- **CodeMirror 6 전면 마이그레이션**: 에디터 코어 엔진을 모바일 환경과 모던 뷰 아키텍처에 적합한 CodeMirror 6로 전면 교체. ES Module(`esm.sh`) 동적 로딩 체계를 역설계하여 번들러 및 로컬 서버 없이 **순수 HTML 더블 클릭만으로 오프라인 네이티브 구동** 유지.
- 지원 구문 강조(Syntax Highlighting) 언어를 CM6 `language-data`가 지원하는 수십 종으로 확장 및 `autoDetectSyntax` 자동 매핑 연동.
- 자체 플로팅 검색창을 CM6 `SearchCursor` 스코프와 신규 통합.

### Fixed (수정됨)
- 백업 복원 시 리스너 다중 바인딩으로 인한 메모리 누수 및 비정상 동작 버그 해결.
- 잘라내기, 복사, 붙여넣기 툴바 버튼을 `navigator.clipboard` 및 CM6 Dispatch API와 직결하여 기능 활성화.
- 닫기 및 새로고침 후에도 `verifyPermission()` 권한 검사를 통해 원본 FileHandle 연결 유지.

## [v1.4.0] - 2026-02-20
### Added (추가)
- 다국어 지원(i18n) 프레임워크 탑재 및 5개국어(한국어, 영어, 일본어, 번체, 간체) 번역 반영. 
- 상단 툴바에 전역 인터페이스 언어 선택 다이얼로그 추가. (IndexedDB 캐싱 연동)
- CodeMirror 기본 검색창을 대체하는 독립형 고급 검색/바꾸기 플로팅 팝업 모달 추가.

## [v1.3.0] - 2026-02-20
### Changed (변경됨)
- **무제한 워크스페이스 저장소 (IndexedDB 마이그레이션)**: 브라우저 기본 `localStorage`의 5MB 용량 한계를 극복하기 위해 `localForage` 라이브러리를 도입하여 수 기가바이트(GB) 단위의 대용량 텍스트 오프라인 영구 저장이 가능해졌습니다.
- 자동 저장 주기(Debouncing)를 최적화하여 초대용량 문서를 편집할 때도 멈춤 현상(Freezing)이 발생하지 않도록 비동기 아키텍처로 개선되었습니다.

## [v1.2.0] - 2026-02-20
### Added (추가됨)
- File System Access API 탑재 (`showOpenFilePicker`, `showSaveFilePicker`)를 통해 네이티브 형태의 파일 열기/저장 창 지원
- **새 이름으로 저장 (Save As)** 버튼 추가 및 Ctrl+Shift+S 단축키 연동 지원
- **자동 언어 인식 엔진 도입 (Auto-Syntax Detection)**: 파일을 열거나 저장할 때 파일 확장자(`.py`, `.js` 등)를 식별하여 CodeMirror의 구문 강조 모드가 알아서 변경되도록 지원
- 탭에 미저장 변경 사항이 있을 때 파일 제목 뒤에 `*` 별표(Modified Indicator)가 표시되는 UI 추가 (저장 시 사라짐)

## [v1.1.0] - 2026-02-20
### Added (추가됨)
- CodeMirror 5 구문 강조(Syntax Highlighting) 및 괄호/들여쓰기 지원 (Python, C, Rust, JS 등 10개 언어 추가)
- 젠 모드 (Zen Mode / 집중 모드) 기능 (F11 단축키 연동)
- 글꼴 확대/축소 (Zoom In/Out) 기능 및 설정 로컬 저장 연동
- 실시간 글자 수 및 단어 수(Characters & Words) 측정 기능
- 마크다운 프리뷰 시 동기화 스크롤(Sync Scroll) 지원
- 전체 탭 상태 및 설정 데이터를 `.json`으로 파일 백업/복원(Workspace Backup & Restore) 기능
- 방금 닫은 탭(최대 20개) 복구(Undo Close Tab) 기능 (Ctrl+Shift+T 연동)
- 전체 텍스트 클립보드 원클릭 복사 체계
- 활성 탭 읽기 전용 모드 잠금 (Read-Only Lock) 기능 지원
- CSS `@media print` 쿼리를 사용한 깔끔한 PDF 인쇄 지원

## [v1.0.0] - 2026-02-20
### Added (추가됨)
- 프로젝트 DNA, 전역 룰셋에 기반한 초기 문서 구조 (README, CHANGELOG, DESIGN_DECISIONS, DESIGN, SPEC 등)
- 시스템 초기 설계 (Architecture Setup)
- 웹 기반 에디터 UI 및 다중 탭 기능
- `localStorage` 기반 상태 저장 기능 (자동 탭 텍스트 복구)
- 파일 내보내기/가져오기 기능
- 마크다운 파싱 렌더링 (`marked.js` 연동)
- 5종(White, Dark, Monokai, Solarized Light, Solarized Dark) 테마 스위칭 기능
