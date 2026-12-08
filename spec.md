# WebMemo Pro 마스터 명세서 (spec.md)

- **문서 상태:** 현행 기준선 (Baseline)
- **프로젝트 버전:** `v3.0.3`
- **문서 동기화 일자:** `2026-12-08`
- **적용 표준:** `AGENTS.md` (D3D Protocol v1.4), `AI_IMPLEMENTATION_DOC_STANDARD.md`, `AI_CODING_STANDARD.md`
- **참조 소스 파일:** `index.html` (282줄), `app.js` (3,962줄), `styles.css` (1,394줄), `sw.js` (141줄), `manifest.json` (52줄), `privacy.html` (95줄), `fonts/fonts.css` (39줄 + 5 WOFF2), `vendor/cm6-bundle.js` (76줄, 1,770,271B), `icons/icon-512.png`, `icons/screenshot-desktop.png`, `tests/` (3종 회귀 테스트)

---

## 1. 문서 운영 규칙

1. **규칙 우선순위 (`AGENTS.md` §0):**
   1) 플랫폼·시스템·보안·법적 제약
   2) 현재 작업에 대한 사용자의 명시적 요청
   3) 본 `spec.md` 및 승인된 설계 문서 (`designs.md`, `DESIGN_DECISIONS.md`)
   4) `AGENTS.md`
   5) 코드베이스 관례 및 도구 제약
2. **단일 진실 원천 (Single Source of Truth):** 본 `spec.md`는 WebMemo Pro의 승인된 범위, 데이터 계약, 보안 경계, 수치 기준의 마스터 기준선이다. 코드 변경으로 계약이 바뀌면 본 문서와 연계 문서(`designs.md`, `IMPLEMENTATION_SUMMARY.md`, `DESIGN_DECISIONS.md`, `audit_roadmap.md`, `BUILD_GUIDE.md`, `README.md`, `CHANGELOG.md`)를 동일 작업 단위 내에서 동기화한다.
3. **추론 및 미확인 항목 표기:** 소스 코드에서 직접 확인되지 않은 운영·배포·외부 메타데이터는 `Assumption` 또는 `Unconfirmed` 라벨로 명시한다.
4. **모호한 표현 금지:** 모든 타이밍, 임계치, ID, 플래그, API 계약, DOM 연결은 실제 코드의 확정 값과 조건식으로 기술한다.

---

## 2. 프로젝트 정체성

| 항목 | 값 | 비고 / 근거 |
| --- | --- | --- |
| **프로젝트명** | WebMemo Pro (`WebMemo`) | `manifest.json:2-3`, `index.html:9, 69` |
| **버전** | `v3.0.3` | `CHANGELOG.md`, `sw.js` (`webmemo-v3.0.3`) |
| **개발사 / 문의** | `YupSoft` / `yupkidangju@gmail.com` | `privacy.html:48, 56` |
| **실행 환경** | 브라우저 기반 무서버·무설치 정적 SPA / PWA | `index.html`, `sw.js`, `manifest.json` |
| **저장소 유형** | 단일 루트 정적 웹 프로젝트 (`node_modules`/번들러 없음) | `.gitignore`, `BUILD_GUIDE.md` |
| **문서화 프로파일** | D3D Extended (`spec.md`, `designs.md`, `IMPLEMENTATION_SUMMARY.md`, `DESIGN_DECISIONS.md`, `audit_roadmap.md`, `LESSONS_LEARNED.md`, `BUILD_GUIDE.md`, `README.md`, `CHANGELOG.md`, `docs/audit/*`) | `AGENTS.md` §7·§12 (전체 프로젝트 문서 및 감사 보고서 Git 추적) |
| **사용자 지원 언어 (UI i18n)** | `ko`, `en`, `ja`, `zh-TW`, `zh-CN` (5개국어 × 101키) | `app.js` `i18nDict` |
| **문서 작성 언어** | 한국어 (단, `README.md`는 5개국어 병기, `privacy.html`은 한/영 병기) | `AGENTS.md` §6.4 |
| **대상 브라우저 (`Assumption`)** | Chromium 계열(Chrome/Edge 86+) 권장, Firefox/Safari 호환(Fallback 경로) | `FileSystemFileHandle` / `showOpenFilePicker` / `getAsFileSystemHandle()` 사용 (`app.js:1385, 1440, 1924`) |
| **배포 채널 (`Unconfirmed`)** | GitHub 정적 호스팅 및 PWABuilder 기반 Microsoft Store 패키징 추정 | `privacy.html` 및 `manifest.json` 커밋 메시지 근거 (`732d63b`, `5c34c9d`) |

---

## 3. 목표 및 성공 기준

### 3.1 핵심 목표
1. **무설치 로컬 우선 실행:** Node.js, Webpack, Vite, 백엔드 서버 없이 `index.html` 단독 실행(`file://`) 및 정적 웹 서버/PWA(`http://`, `https://`)에서 동일한 편집 기능을 제공한다.
2. **네이티브급 에디터 경험:** CodeMirror 6 기반 다중 탭 편집, 100+ 언어 자동 구문 강조, 미니맵, 자동 줄바꿈, Vim 모드(한글 두벌식 IME 명령어 프록시 포함), 다중 커서/검색·치환을 제공한다.
3. **고신뢰 로컬 영속성:** `localStorage`의 5MB 한계를 우회하는 IndexedDB(`localForage`) 자동 저장, File System Access API 기반 직접 파일 덮어쓰기, 드래그&드롭 파일 핸들 유지, JSON 워크스페이스 백업/복원, 탭별 최근 10개 스냅샷(타임머신) 기록을 보장한다.
4. **시각 마크다운 워크스페이스:** 실시간 마크다운 프리뷰, 13종+ Mermaid 다이어그램(CJK 전처리 포함), KaTeX 인라인/블록 수식, Floating TOC 및 동기화 스크롤을 제공한다.
5. **보안 경계 준수:** HTML/SVG 이중 살균(Double-Sanitize), SRI 해시 고정, DOM Clobbering 방지, XSS 안전 DOM API 사용을 유지한다.

### 3.2 정량 성공 기준
- **외부 빌드 파이프라인 없음 (`0`개):** 프로덕션 런타임(`index.html`, `app.js`, `styles.css`, `sw.js`)은 `node_modules`·번들러 없이 즉시 실행 가능하며, `tests/` 내 회귀 테스트 스위트는 Node 내장 테스트 러너와 headless Chrome CDP로 분리 실행한다 (`DR-17`).
- `appData` 자동 저장 디바운스 **`2000ms`**, 마크다운 프리뷰 디바운스 **`150ms`**, 상태 메시지 복귀 **`2000ms`**.
- 대용량 문서 **`100,000`자 초과** 시 마크다운 프리뷰를 기본 차단하되 세션 한정 `#btn-force-preview` 강제 미리보기 및 인쇄 폴백을 제공해 UI 프리징을 방지.
- IndexedDB 저장 호출은 직렬화 코얼레싱 큐(`enqueueSave`)로 실행되며, 일시 오류(`InvalidStateError` 등) 시 `localforage.createInstance()` 재초기화 + 최대 **`2`회**(`150ms`/`300ms`) 재시도로 자동 복구한다. 자동 `a.click()` 비상 다운로드는 **전면 금지**하며, 최종 실패 시 포그라운드(`visible`) 전용 인앱 복구 배너에서 사용자 클릭으로만 JSON 백업을 다운로드한다.
- 탭별 스냅샷 **`10`개 FIFO**, 닫은 탭 복구 스택 **`20`개 FIFO** 유지.
- `i18nDict` 5개 언어(`ko`, `en`, `ja`, `zh-TW`, `zh-CN`) 모두 동일한 키 집합 보유 (`101`키).

---

## 4. 비목표 (Non-Goals)

현재 `v3.0.3` 코드베이스 기준 명시적 비목표:
1. **백엔드 서버 및 클라우드 동기화 없음:** 계정 로그인, 원격 DB 저장, 실시간 협업 편집은 제공하지 않는다 (`privacy.html` 무수집 정책).
2. **프로덕션 번들러/트랜스파일러 파이프라인 없음:** npm 패키지 설치, Webpack/Vite/Rollup 빌드, TypeScript 컴파일 단계를 두지 않는다. *(단, 프로덕션 런타임과 분리된 `tests/` 회귀 테스트 스위트는 허용한다 — `DR-17`)*
3. **로컬 타임머신 복원 UI 미구현:** `webmemo_snapshots` 키에 탭별 최근 10개 스냅샷을 자동 기록·정리하나, 사용자가 과거 리비전을 탐색·복원하는 UI 모달은 현재 범위 밖이다 (`audit_roadmap.md` Phase 6 후보).
4. **단일 탭 내 이중 에디터 분할 뷰 없음:** 한 탭에서는 에디터 1개 + (마크다운 모드 시) 프리뷰 1개 + TOC 1개 구조만 제공한다. *(데스크톱에서는 `#panel-resizer`로 에디터-프리뷰 비율 조절이 가능하며, `#btn-toc-toggle`로 TOC를 접고 펼칠 수 있다.)*
5. **정규표현식(Regex) / 대소문자 구분 검색 토글 없음:** `SearchCursor`는 기본 문자열 매칭(`query` 리터럴)만 수행한다 (`app.js`).
6. **PWA `file://` 모드 Service Worker 등록 없음:** `file://` 프로토콜에서는 브라우저 사양상 Service Worker가 등록되지 않는다 (`app.js` `registerServiceWorker()`).

---

## 5. 확정된 핵심 의사결정 요약

| ID | 결정 내용 | 근거 문서 |
| --- | --- | --- |
| `DR-01` | 번들러·서버 없는 순수 정적 실행 + 자체 호스팅 CodeMirror 6 클래식 번들(`vendor/cm6-bundle.js`) 및 로컬 폰트(`fonts/`) | `DESIGN_DECISIONS.md#dr-01` |
| `DR-02` | CodeMirror 6 채택 및 6종 `Compartment`(`languageConf`, `readOnlyConf`, `themeConf`, `fontConf`, `wrapConf`, `vimConf`) 런타임 재구성 | `DESIGN_DECISIONS.md#dr-02` |
| `DR-03` | 탭 전환 시 `tabEditorStates` 메모리 캐시(`Map`) 또는 `EditorState.create()`로 탭별 Undo·커서 격리 및 History Bleed 차단 | `DESIGN_DECISIONS.md#dr-03` |
| `DR-04` | `localForage`(IndexedDB `'WebMemoPro'/'workspace_data'`) 사용 및 `FileSystemFileHandle` Structured Clone 저장 | `DESIGN_DECISIONS.md#dr-04` |
| `DR-05` | `marked@15.0.6` (`breaks: true, gfm: true`) 버전 고정 및 `DOMPurify` `afterSanitizeAttributes` 1회 훅 등록 | `DESIGN_DECISIONS.md#dr-05` |
| `DR-06` | Mermaid `securityLevel: 'strict'` + `%%{init}%%` 차단 + `DOMPurify@3.5.1` 2차 살균 + `KaTeX@0.19.1` `trust: false` & 살균 | `DESIGN_DECISIONS.md#dr-06` |
| `DR-07` | 코드블록 선행 보호 → KaTeX `$$` 추출 → Mermaid 추출 다중 패스 + `renderToken` 레이스 방지 + `150ms` 디바운스 | `DESIGN_DECISIONS.md#dr-07` |
| `DR-08` | Mermaid CJK 전처리기 차트 타입 분기(`quadrantChart` vs `xychart-beta`) 및 `quadrantChart` 패딩 보정 | `DESIGN_DECISIONS.md#dr-08` |
| `DR-09` | Vim 모드 Opt-in(기본 `false`) + `:w`/`:wq` 브릿지 + `capture: true` `Vim.handleKey()` 한글 두벌식 프록시 | `DESIGN_DECISIONS.md#dr-09` |
| `DR-10` | `Ctrl+Tab` 대신 `Ctrl+PageUp`/`Ctrl+PageDown` 순환 전환 + Mac `Cmd`(`metaKey`) 통합 | `DESIGN_DECISIONS.md#dr-10` |
| `DR-11` | DropZone `dragCounter` + `draggingTabId` 분기(`document` capture `drop`은 외부 파일 드롭에만 `stopPropagation()`) + `getAsFileSystemHandle()` + 닷파일/무확장자 허용 | `DESIGN_DECISIONS.md#dr-11` |
| `DR-12` | Floating TOC 이벤트 위임 + `offsetParent` 체인 내부 스크롤 + `50vh` 하단 패딩 + 쌍둥이 헤딩 출현 카운터 | `DESIGN_DECISIONS.md#dr-12` |
| `DR-13` | `app.js` 내 HTTPS/`localhost` Service Worker(`sw.js`) 등록 + `new URL()` 정확 allowlist 캐싱 | `DESIGN_DECISIONS.md#dr-13` |
| `DR-14` | `100,000`자 초과 마크다운 프리뷰 차단 + 직렬 저장 복구 큐 + 백그라운드 자동 다운로드 전면 금지 & 포그라운드 복구 배너 | `DESIGN_DECISIONS.md#dr-14` |
| `DR-15` | `beforeprint`/`afterprint` `<pre>` 주입 평문 인쇄 + `@media print` `height: auto; overflow: visible` | `DESIGN_DECISIONS.md#dr-15` |
| `DR-16` | `<meta>` CSP(`form-action 'none'` 포함) 적용, HTML 인라인 `<script>`/`style` 제거, 마크다운 사용자 `<style>`/`style` 차단 | `DESIGN_DECISIONS.md#dr-16` |
| `DR-17` | 프로덕션 무번들러 유지 + 분리 회귀 테스트(`tests/`) 및 얇은 DI 어댑터/진단 심 (`window.WebMemo`) | `DESIGN_DECISIONS.md#dr-17` |

---

## 6. 기술 스택 및 아키텍처 원칙

### 6.1 기술 스택 (코드 실측)
- **마크업 / 스타일 / 로직:** HTML5, CSS3 (CSS Custom Properties, Flexbox), Vanilla ES2020+ JavaScript
- **에디터 엔진 (`esm.sh` 동적 ESM import, 버전 및 `?deps=` 고정):**
  - `@codemirror/state@6.7.6`: `EditorState`, `Compartment`, `StateEffect`, `EditorSelection`
  - `@codemirror/view@6.44.2`: `EditorView`, `keymap`, `lineNumbers`, `highlightActiveLineGutter`, `drawSelection`
  - `@codemirror/commands@6.11.2`: `defaultKeymap`, `history`, `historyKeymap`, `indentWithTab`, `undo`, `redo`
  - `@codemirror/language-data@6.5.2`: `languages` (100+ 언어 정의 및 동적 로더)
  - `@codemirror/search@6.7.3`: `SearchCursor`
  - `@codemirror/language@6.13.1`: `syntaxHighlighting`, `defaultHighlightStyle`, `bracketMatching`
  - `@codemirror/autocomplete@6.20.4`: `closeBrackets`
  - `@replit/codemirror-minimap@0.5.2`: `showMinimap`
  - `@replit/codemirror-vim@6.4.0`: `vim`, `Vim`, `getCM`
- **CDN 정적 스크립트/스타일 (`index.html`):**
  - `marked@15.0.6` (SRI 고정)
  - `dompurify@3.5.1` (SRI 고정)
  - `mermaid@11.12.3` (`defer`, SRI 고정)
  - `katex@0.19.1` JS + CSS + `contrib/auto-render` (`defer`, 3개 모두 SRI 고정)
  - `localforage@1.10.0` (SRI 고정)
  - `@phosphor-icons/web@2.1.1` regular CSS (`src/regular/style.css`, SRI 고정, 실행 `<script>` 미사용)
  - Google Fonts: `Inter` (`400;500;600`), `JetBrains Mono` (`400;500`) (UA별 동적 CSS 특성상 SRI 예외)
- **오프라인 PWA:** Web App Manifest (`manifest.json`), Service Worker (`sw.js`)

### 6.2 아키텍처 원칙
1. **단일 상태 객체 중앙 관리:** 전역 `appData` 객체가 탭 목록, 활성 탭 ID, 테마, 마크다운 모드, 폰트 크기, UI 언어, Word Wrap, Vim 모드 상태를 보유한다.
2. **에디터 인스턴스 재사용 + 상태 교체:** 단일 `EditorView` 인스턴스(`cm`)를 유지하되 탭 전환 시 `cm.setState()`로 `EditorState`를 교체하고, 설정 토글은 6종 `Compartment.reconfigure()`로 무재생성 반영한다.
3. **비동기 안전성:** `renderToken` 단조 증가 카운터와 `150ms`/`2000ms` 디바운스 타이머로 비동기 렌더링 및 저장 경쟁 조건을 차단한다.
4. **방어적 UX 및 Graceful Fallback:** File System Access API 미지원/거부 시 `<input type="file">` 및 Blob 다운로드로 폴백하고, IndexedDB 실패 시 JSON 비상 다운로드를 제공한다.

---

## 7. 런타임 및 배포/실행 파이프라인

| 실행 모드 | 진입점 | CodeMirror/CDN | 파일 열기/저장 | Service Worker (`sw.js`) |
| --- | --- | --- | --- | --- |
| **로컬 파일 (`file://`)** | `index.html` 더블 클릭 | 최초 온라인 시 CDN 로드 / 브라우저 HTTP 캐시 | `showOpenFilePicker`·`showSaveFilePicker`는 브라우저 정책에 따라 Fallback (`<input type="file">` / Blob 다운로드) 동작 가능 | 미등록 (`app.js` `registerServiceWorker()`에서 `file:` 스킵) |
| **로컬 HTTP (`http://localhost` / `127.0.0.1`)** | 정적 서버(`python -m http.server`, `npx serve`) | 온라인 로드 + `sw.js` 오프라인 캐싱 | Chromium에서 File System Access API 또는 Fallback 동작 | 활성 (`localhost`/`127.0.0.1` 허용, `Network First`) |
| **HTTPS / PWA 설치형** | HTTPS 호스팅 URL 또는 설치된 PWA(`start_url: "./index.html"`) | 최초 로드 후 `sw.js` Cache Storage(`webmemo-v3.0.2`) 저장 | `showOpenFilePicker`, `showSaveFilePicker`, `getAsFileSystemHandle()` 전체 동작 | 활성 (`Network First + Cache Fallback`) |

### Service Worker (`sw.js`) 수명주기
1. `install`: `CACHE_NAME = 'webmemo-v3.0.3'` 오픈 → `APP_SHELL` 14개(`privacy.html`, `vendor/cm6-bundle.js`, `fonts/fonts.css`, 5종 `fonts/*.woff2` 포함) 필수 캐싱(`addAll`) → `CDN_RESOURCES` 28개(`dompurify@3.5.1`, `katex@0.19.1` 및 `.woff2` 20종, `@phosphor-icons/web@2.1.1` CSS/woff2 포함) 병렬 캐싱(`Promise.allSettled`) → `self.skipWaiting()`.
2. `activate`: `CACHE_NAME`과 다른 이전 캐시 키 전부 삭제 → `self.clients.claim()`.
3. `fetch`: `request.method === 'GET'`이고 `new URL(request.url)` 기준 `url.origin === self.location.origin` 또는 `url.protocol === 'https:' && ALLOWED_CDN_HOSTS.has(url.hostname)`(`cdn.jsdelivr.net`, `cdnjs.cloudflare.com`, `unpkg.com`)인 요청에 대해 `fetch(request)` 시도 → `isCacheableResponse()`(`response.ok`, `type === 'basic'|'cors'`, 스크립트/CSS/폰트 요청 시 `text/html` 차단) 통과 시 `event.waitUntil(cache.put(request, clone))` 수행 후 반환, 네트워크 실패 시 `caches.match(request)` 반환, 캐시 미스 시 `503 Service Unavailable` (`'Offline - Resource not found'`) 반환.

---

## 8. 디렉토리 및 파일 구조

```text
d:\web\webmemo\
├── index.html                  # 282줄 (17,577B) - 앱 쉘 HTML, <meta> CSP, 7종 CDN+SRI, WAI-ARIA 탭/모달/리사이저
├── app.js                      # 3,962줄 (163,392B) - 85개 최상위 함수, i18n(5×101), 탭 DnD(마우스+터치)/인라인이름/상태캐시, 마크다운/KaTeX/Mermaid/TOC, 직렬 저장 큐/복구, SW 등록
├── styles.css                  # 1,394줄 (30,932B) - 5종 테마 AA 대비/포커스링/인쇄/모바일 스택/TOC 드로어/확인모달 백드롭
├── sw.js                       # 141줄 (5,850B) - PWA Service Worker (webmemo-v3.0.3, APP_SHELL 14 + CDN 28, new URL() allowlist)
├── fonts/                      # 자체 호스팅 Inter(400/500/600) & JetBrains Mono(400/500) fonts.css + 5 WOFF2
├── vendor/cm6-bundle.js        # 76줄 (1,770,271B) - 자체 호스팅 CodeMirror 6 + language-data + Vim + Minimap IIFE 번들
├── .nojekyll                   # GitHub Pages Jekyll 비활성화 마커
├── manifest.json               # 52줄 (1,512B) - PWA 매니페스트 (PWABuilder/Store 규격)
├── privacy.html                # 98줄 (4,792B) - 한/영 개인정보처리방침 (제3자 CDN 고지 포함)
├── tests/                      # 무의존성 회귀 테스트 스위트 (static-contracts, sw, e2e.chrome)
├── icons/
│   ├── icon-512.png            # 512×512 PNG (156,678B) - 앱 아이콘 (any + maskable)
│   └── screenshot-desktop.png  # 1264×705 PNG (122,516B) - 데스크톱 와이드 스크린샷
├── .gitignore                  # 비밀정보(.env, *.pem, *.key 등), 압축파일, 캐시/임시파일 제외 (AGENTS.md §7)
├── README.md                   # Git 추적 - 5개국어 사용자 문서
├── CHANGELOG.md                # Git 추적 - SemVer 변경 이력
├── BUILD_GUIDE.md              # Git 추적 - 빌드/실행/배포 가이드
├── spec.md                     # Git 추적 - 마스터 명세서 (본 파일)
├── designs.md                  # Git 추적 - UI/UX 및 구조 설계서
├── IMPLEMENTATION_SUMMARY.md   # Git 추적 - 구현 구조 및 핸드오프
├── DESIGN_DECISIONS.md         # Git 추적 - 의사결정 기록 (ADR)
├── audit_roadmap.md            # Git 추적 - 감사 및 로드맵 프레임워크
├── LESSONS_LEARNED.md          # Git 추적 - 마일스톤 교훈 및 회귀 방지
├── docs/audit/                 # Git 추적 - D3D 3-Pass 감사 보고서 (`audit_report_*.md`)
├── AGENTS.md                   # 프로젝트 거버넌스 규칙 (D3D Protocol v1.4)
├── AI_IMPLEMENTATION_DOC_STANDARD.md
├── AI_CODING_STANDARD.md
└── AI_AUDIT_DOC_STANDARD.md
```

---

## 9. 핵심 동작 정의

1. **부트스트랩 순서:**
   - `document.readyState === 'loading'`이면 `DOMContentLoaded`에서, 아니면 즉시 `bootstrap()` 실행.
   - `bootstrap()` 전체를 `try/catch`로 감싸 `await loadCM6()` → `await initApp()` → `setupEventListeners()` → `setupSearchController()` → `registerServiceWorker()` 순으로 실행하며, 실패 시 `#boot-error` 배너(`#btn-boot-retry` 포함) 및 상태바 오류를 표시한다.
2. **초기화 순서 (`initApp({ skipStorageLoad = false } = {})`):**
   - `marked.setOptions({ breaks: true, gfm: true })`
   - `configureMermaidForTheme(appData.theme)` (`startOnLoad: false, securityLevel: 'strict', secure: ['secure', 'securityLevel', 'startOnLoad', 'maxTextSize']`)
   - `purifyHookRegistered` 가드로 `DOMPurify.addHook('afterSanitizeAttributes', ...)` **정확히 1회**만 등록 (`target="_blank"` → `rel="noopener noreferrer"`).
   - `!skipStorageLoad`일 때만 `await loadFromStorage()` 실행 → `initCodeMirror()` → 순수 시각 헬퍼(`applyThemeVisual`, `applyFontSizeVisual`) 적용(저장/상태바 부수효과 없음) → `themeSelect.value = appData.theme` → `applyLanguage(appData.uiLang)` → 마크다운/WordWrap/Vim 토글 양방향(`true`/`false` 모두) 동기화 → `renderTabs()` → `loadActiveTabContent()`.
3. **탭 생명주기:**
   - **생성 (`addTab`):** `createTabId()`로 `tab_${Date.now()}_${++tabIdSeq}` 고유 ID 발급. `title` 미지정 시 `newTabTitles[appData.uiLang]`(fallback `'Untitled'`), 기본 `lang = 'Plain Text'`, 활성 탭 설정 후 `renderTabs()` → `loadActiveTabContent()` → `saveToStorage()`(title 지정 시 `autoDetectSyntax(title, { skipSave: true })`로 단일 저장 사이클 유지).
   - **전환 (`switchTab`):** 기존 활성 탭에 `cm.scrollDOM.scrollTop` 저장 → `appData.activeTabId = id` → `renderTabs()` → `loadActiveTabContent()` → `saveToStorage()` (단일 직렬 사이클).
   - **닫기 요청 (`requestCloseTab`):** `#confirm-modal`이 이미 열려 있으면 무시 → `tab.isModified === true`이면 `pendingCloseTabId = id` 저장 후 모달 표시, 아니면 즉시 `closeTab(id)`. `#btn-confirm-save`는 `const saved = await handleSaveFile(false)`가 `true`일 때만 `closeTab()`을 실행하며, 취소/실패 시 탭을 유지한다.
   - **닫기 실행 (`closeTab`):** `closedTabs`에 `{ ...tabToClose }` push (20개 초과 시 `shift()`) → 마지막 1개 탭이었으면 `getDefaultTabTitle(1)` + `lang: 'Plain Text'` 새 빈 탭으로 대체, 아니면 필터링 제거 후 인접 탭(`Math.max(0, index - 1)`) 활성화.
   - **복구 (`undoCloseTab`):** `closedTabs.pop()` 후 탭 목록 끝에 추가 및 활성화.
   - **드래그 재정렬 (`renderTabs`):** HTML5 Drag API (`dataTransfer`에 `tab.id` 저장)로 `splice` 이동 후 재렌더링 및 저장. (`renderTabs()`는 `innerHTML` 없이 DOM API만 사용).
4. **편집 및 자동저장 (`getEditorExtensions` `updateListener`):**
   - `update.docChanged` 시 검색 캐시(`searchLastQuery`, `searchAllMatches`) 무효화.
   - `activeTab.content !== cm.state.doc.toString()`인 경우 `activeTab.content` 갱신 → `150ms` 디바운스 후 `updateMarkdownPreview()` → `updateStats()` → `CSS.escape(activeTab.id)`로 조회한 `.tab-title.modified` 클래스 및 `activeTab.isModified = true` 설정 → 상태바 `status-saving` 표시 → `2000ms` 디바운스 후 `saveToStorage()`.
   - `update.selectionSet || update.docChanged` 시 상태바 줄/열(`Ln: X | Col: Y`) 즉시 갱신.

---

## 10. 서브시스템별 상세 명세

### 10.1 마크다운 + Mermaid + KaTeX 9단계 렌더링 파이프라인 (`updateMarkdownPreview`)
- **사전 가드:** `currentToken = ++renderToken`. 활성 탭 `markdownMode === false`이면 `#preview`/`#panel-resizer`/`#md-toc` 숨김 후 종료. `docText.length > 100000`이고 해당 탭이 강제 미리보기(`forcedPreviewTabIds`) 미활성 상태이면 `.preview-large-warning` 안내 카드와 `#btn-force-preview` 버튼을 표시하고 TOC를 숨긴다.
- **0단계 (코드블록/인라인코드/`\$` 보호):** 펜스 코드블록(`` ``` `` 및 `~~~`), 4칸 들여쓰기 코드블록, 다중 백틱 인라인 스팬(`` (`+)([\s\S]*?)\1 ``)을 `<!--cb-ph-{i}-->`/`<!--ic-ph-{i}-->`로 치환하고, 이스케이프 달러 `\$`를 `WEBMEMO_ESC_DOLLAR_TOKEN`으로 치환해 보호한다.
- **1단계 (KaTeX 블록·인라인 수식 분리):** `marked.parse()` 이전에 `$$...$$`(인용문 `> ` 접두사 제거 포함)를 `<div data-katex-block="{idx}" class="katex-placeholder"></div>`로, 통화 표기(`$10 and $20`, `$10\n$20`)를 제외한 단일행·다중행(빈 줄 제외) `$...$` 인라인 수식을 `<span data-katex-inline="{idx}" class="katex-inline-placeholder"></span>`로 추출해 `breaks: true`의 `<br>` 삽입을 원천 차단한다.
- **2단계 (코드 복원):** 인라인 코드 → 코드블록 순으로 함수형 치환(`() => inlinePhs[i].content`, `() => codePhs[i].content`)을 사용해 코드 내 `$$` 리터럴이 단일 `$`로 축약되지 않고 온전히 보존되도록 복원.
- **3단계 (Mermaid 블록 분리):** 펜스 스캐너 `splitFencedBlocksForPreview()`로 추출한 Mermaid 블록을 순번 속성 `<div data-mermaid-id="{idx}" class="mermaid-placeholder"></div>`로 배치(`mermaidBlocks`).
- **4단계 (Marked + DOMPurify 1차 살균):** `marked.parse(processedText)` 결과를 `DOMPurify.sanitize(parsedHtml, { ADD_TAGS: ['div', 'span', 'input'], ADD_ATTR: ['class', 'data-katex-block', 'data-katex-inline', 'data-mermaid-id', 'type', 'checked', 'disabled'], FORBID_TAGS: ['style'], FORBID_ATTR: ['style'], SANITIZE_NAMED_PROPS: true })`로 살균 후 `preview.innerHTML` 삽입 (사용자 마크다운 CSS 주입 및 `id` 충돌 기반 앱 UI DOM 섀도잉 차단).
- **5단계 (Mermaid 지시어 차단 + CJK 전처리 + LRU 캐시 + `strict` SVG 렌더링):** `sanitizeMermaidDirectives()`로 `%%{init:...}%%` 내 `securityLevel`/`secure` 재정의 지시어를 제거하고, `%%` 선행 주석·지시어를 건너뛴 `preprocessMermaidCJK()` 적용 후 LRU 캐시(`mermaidSvgCache`, 최대 50건) 조회. 미스 시 `mermaid.render('mermaid-svg-' + block.id, processedCode)` 실행 후 `try/finally`에서 `document.body`에 남은 임시 `dmermaid-svg-*`/`mermaid-svg-*` 요소 즉시 제거.
- **6단계 (레이스 검증 + DOMPurify 2차 살균):** `if (currentToken !== renderToken) return;` 검증 후 `DOMPurify.sanitize(svg, { USE_PROFILES: { html: true, svg: true, svgFilters: true }, FORBID_TAGS: ['script', 'iframe', 'object', 'embed'] })`로 2차 살균. 오류 시 DOM API(`document.createElement` + `textContent`)로 `.mermaid-error` 박스 출력.
- **7단계 (KaTeX 블록·인라인 복원):** `if (currentToken !== renderToken) return;` 후 `katex.renderToString(..., { throwOnError: false, trust: false })` 결과를 `DOMPurify.sanitize(..., { USE_PROFILES: { html: true, mathMl: true, svg: true }, ADD_TAGS: ['annotation'], ADD_ATTR: ['encoding'] })`로 살균해 `placeholder.replaceWith(...)`로 교체. 이후 텍스트 노드 내 `WEBMEMO_ESC_DOLLAR_TOKEN`을 리터럴 `$`로 복원.
- **8단계 (외부 링크 보호 및 내부 앵커 슬러그):** `DOMPurify.addHook`(`tagName.toUpperCase() === 'A'`)으로 모든 외부 링크(`!href.startsWith('#')`)에 `target="_blank" rel="noopener noreferrer"`를 강제하며, 헤딩에 `dataset.headingSlug`를 부여한다.
- **9단계 (Floating TOC 생성):** `extractSourceHeadings(docText)`(코드블록 제외, ATX/Setext 줄번호 추출)와 매칭하고 `.katex-mathml`을 제외한 텍스트로 `<button type="button" class="md-toc-item md-toc-h{1..6}">` (`dataset.sourceLine`, `dataset.tocIdx`) 생성. 헤딩 0개면 숨김.

### 10.2 Mermaid CJK 전처리 규칙 (`preprocessMermaidCJK()`)
선행 빈 줄·`%%` 주석·`%%{...}%%` 지시어를 건너뛴 첫 유효 선언 줄로 차트 타입(`isXYChart = firstLine.startsWith('xychart')`)을 판별한 뒤 CJK 포함 시 줄 단위 변환:
1. `isXYChart === true`이고 `/^title\s+[^"]/`이며 CJK 포함 시 → `title "..."`
2. `/^[xy]-axis\s+[^"\[]/`이고 `-->` 및 CJK 포함 시 → `x-axis "A" --> "B"`
3. `/^quadrant-[1-4]\s+[^"]/`이며 CJK 포함 시 → `quadrant-N "..."`
4. `isXYChart === true`이고 `/^\s*x-axis\s+\[/`이며 CJK 포함 시 → 배열 각 항목 중 따옴표 미포함 CJK 항목만 `"항목"`으로 감쌈.

### 10.3 Vim 모드 및 한글 두벌식 키맵 프록시 (`app.js`)
- **Ex 명령 브릿지:** `Vim.defineEx('write', 'w', () => handleSaveFile(false))`, `Vim.defineEx('wq', 'wq', async () => { const saved = await handleSaveFile(false); if (saved) requestCloseTab(appData.activeTabId); })`.
- **Mac Vim Enter 방어 (`getEditorExtensions` `domEventHandlers`):** `appData.vimMode`가 켜져 있고 `!vimState.insertMode`이며 `e.key === 'Enter'`일 때 `e.preventDefault()` 호출.
- **한글 IME keyCode 229 우회 프록시 (`initCodeMirror` `capture: true`):**
  - 조건: `appData.vimMode && Vim && e.keyCode === 229 && !e.ctrlKey && !e.metaKey && !e.altKey`.
  - 모드 판별: `const vimState = getCM(cm)?.state?.vim;` → `isNormal = !vimState.insertMode && !vimState.visualMode`, `isVisual = !!vimState.visualMode`. Insert 모드에서는 즉시 `return`하여 한글 입력 유지.
  - Normal/Visual 모드에서는 `e.shiftKey ? shiftCodeToVim[e.code] : codeToVim[e.code]` 조회 후 매핑이 있으면 `e.preventDefault(); e.stopImmediatePropagation(); Vim.handleKey(cmAdapter, mapped);`.

### 10.4 파일 I/O, 탭 이름 변경, 구문 자동 감지 및 Drag & Drop
- **열기 (`handleOpenFile`) 및 초기 빈 탭 대체:** `window.showOpenFilePicker(fileOptions)` 지원 시 `multiple: true` 또는 핸들 포함 오픈(`handle.isSameEntry` 중복 파일은 기존 탭으로 전환, 수정 없는 유일한 초기 빈 기본 탭은 첫 파일 오픈 시 대체). 미지원 시 동적 `<input type="file" multiple accept=".txt,.md,.json,.js,.html,.css,.py,.c,.cpp,.rs,.cs,.java,.sql">` + `FileReader`. (`fileOptions` 13종은 파일 선택기 필터 기본 목록으로 유지하고, DropZone의 32종 `textExtensions`는 드래그&드롭 포용 범위로 의도적 분리 유지.)
- **구문 자동 감지 (`autoDetectSyntax(filename, { skipSave = false, tab = null } = {})`):** 닷파일(`.gitignore`, `.cursor`) 또는 무확장자(`Makefile`)는 확장자 토큰 매칭 실패 시 `'Plain Text'`로 안전 fallback하며, `#lang-select`와 `loadActiveTabContent()`는 `l.alias`까지 허용한다. 비활성 탭 이름 변경 시에도 해당 `tab.lang` 및 `tab.markdownMode`를 동기화한다.
- **인라인 탭 이름 변경 및 `tab.handle` 분리 (`TAB-F010`, `TAB-F011`):** 비활성/활성 `.tab` 더블클릭(`.tab-close` 제외) 시 인라인 `<input>`으로 이름을 변경하며 OS 금지문자(`[\\/:*?"<>|]`)를 `_`로 치환한다. `tab.handle`이 연결된 탭의 이름이 `tab.handle.name`과 달라지면 `tab.handle = null`, `tab.isModified = true`로 분리하여 다음 저장 시 `showSaveFilePicker`로 새 파일 저장을 유도한다.
- **저장 (`handleSaveFile(saveAs)` → `Promise<boolean>`):** `activeTab.readonly === true`이면 `clearTimeout`·프롬프트·파일 피커·상태 변경 없이 즉시 `msg-readonly-locked`를 표시하고 `false`를 반환한다. `clearTimeout(window.saveTimer)` 후 `isDefaultTabTitle(suggestedName)` 일치 시 `prompt(t('prompt-save-name'), 'untitled.txt')` 및 OS 금지문자 치환. `showSaveFilePicker` 지원 시 기존 `handle`의 `typeof handle.queryPermission === 'function'` 가드 후 `queryPermission`/`requestPermission` 확인 및 `createWritable()` 덮어쓰기. 미지원 시 `downloadAdapter`로 Blob 다운로드. 실제 저장/다운로드 완료 시 `true`, 사용자 취소/오류 시 `false` 반환.
- **DropZone vs 탭 DnD (`document` capture `drop` + `.tab` DnD):**
  - `draggingTabId !== null`이거나 `e.dataTransfer.types`에 `'Files'`가 없으면 `document` capture `drop`이 `stopPropagation()` 없이 즉시 반환해 `.tab` 드래그 재정렬이 정상 동작한다.
  - 파일 드롭 시 동기 루프에서 모든 `item.getAsFileSystemHandle()`/`getAsFile()`을 선행 수집한 뒤 `Promise.all`로 일괄 로드하고, `isSameEntry` 중복 체크 및 `addTabsBatch()`로 단일 렌더·단일 저장 사이클만 실행한다.

### 10.5 검색 및 바꾸기 (`setupSearchController`)
- `SearchCursor(cm.state.doc, query)`로 전체 매치 좌표(`{ from, to }`)를 `window.searchAllMatches`에 캐싱.
- `doSearch(reverse)`: 현재 커서 위치(`cm.state.selection.main.head`) 기준 다음(`from > pos`) 또는 이전(`from >= pos` 인덱스 `- 1`, 순환) 매치로 이동 및 `EditorView.scrollIntoView(found.from, { y: "center" })`.
- `btn-replace`: `activeTab.readonly` 가드 후 현재 선택 텍스트가 `query`와 일치하면 치환, 아니면 `doSearch(false)`.
- `btn-replace-all`: `activeTab.readonly` 가드 후 전체 매치 일괄 치환 및 다중 선택 범위(`EditorSelection.create(ranges)`) 재계산.

---

## 11. 경계 타입 및 계약

### 11.1 핵심 데이터 구조 (TypeScript 표기 계약)

```ts
type ThemeId = 'white' | 'dark' | 'monokai' | 'solarized-light' | 'solarized-dark';
type UiLangCode = 'ko' | 'en' | 'ja' | 'zh-TW' | 'zh-CN';

interface TabItem {
  id: string;                              // 'tab_' + Date.now() + '_' + (++tabIdSeq)
  title: string;                           // 탭 표시 제목 (확장자 포함 시 구문 감지)
  content: string;                         // 문서 본문 전체 문자열
  lang: string;                            // 언어명 또는 'Plain Text' (구 'text/plain' 로드 시 마이그레이션)
  markdownMode?: boolean;                  // 탭별 마크다운 프리뷰 활성 여부 (미지정 시 lang === 'Markdown' 기반)
  readonly: boolean;                       // 읽기 전용 잠금 여부 (본문·제목·언어 모두 불변)
  isModified?: boolean;                    // 미저장 변경 여부
  handle: FileSystemFileHandle | null;     // File System Access API 핸들 (IndexedDB Structured Clone)
  scrollTop?: number;                      // 탭 전환 시 보존되는 cm.scrollDOM.scrollTop
  previewScrollTop?: number;               // 탭 전환 시 보존되는 #preview.scrollTop
  // 주: 커서/선택 영역 및 Undo/Redo 히스토리는 인메모리 tabEditorStates Map(DR-03)으로만 보존(IndexedDB 직렬화 제외)
}

interface AppData {
  tabs: TabItem[];
  activeTabId: string | null;
  theme: ThemeId;
  markdownMode: boolean;
  fontSize: number;                        // 10 ~ 40 (기본 14)
  uiLang: UiLangCode;
  wordWrap: boolean;                       // 기본 false
  vimMode: boolean;                        // 기본 false
}

interface SnapshotEntry {
  content: string;
  title: string;
  timestamp: string;                       // ISO-8601 (new Date().toISOString())
}

type SnapshotStore = Record<string, SnapshotEntry[]>; // key: TabItem.id, 최대 10개 FIFO

interface SearchMatch {
  from: number;
  to: number;
}
```

### 11.2 `I18nKey` 전체 계약 (101개 키)
`btn-new`, `btn-open`, `btn-save`, `btn-save-as`, `btn-backup`, `btn-restore`, `btn-print`, `btn-undo`, `btn-redo`, `btn-search`, `btn-cut`, `btn-copy`, `btn-paste`, `btn-copy-all`, `btn-readonly`, `btn-zoom-out`, `btn-zoom-in`, `btn-zen`, `btn-markdown`, `btn-toc-toggle`, `label-toc-toggle`, `btn-tab-scroll-left`, `btn-tab-scroll-right`, `label-close-tab`, `label-tabs`, `label-preview`, `label-resizer`, `btn-add-tab`, `btn-undo-tab`, `ui-lang-select`, `lang-select`, `theme-select`, `wrap-toggle-container`, `vim-toggle-container`, `status-ready`, `status-saving`, `status-saved`, `status-error`, `search-title`, `search-placeholder`, `replace-placeholder`, `btn-search-prev`, `btn-search-next`, `btn-replace`, `btn-replace-all`, `stats-char`, `stats-word`, `stats-line`, `stats-col`, `confirm-msg`, `btn-confirm-save`, `btn-confirm-discard`, `btn-confirm-cancel`, `label-wordwrap`, `prompt-rename`, `msg-tab-renamed`, `msg-tab-renamed-detached`, `msg-tab-reordered`, `msg-tab-closed`, `msg-tab-restored`, `msg-no-tab-restore`, `msg-file-opened`, `msg-file-opened-name`, `msg-file-saved`, `msg-file-downloaded`, `msg-file-save-failed`, `msg-backup-done`, `msg-backup-restored`, `msg-backup-invalid`, `msg-clipboard-copied`, `msg-clipboard-denied`, `msg-readonly-locked`, `msg-zen-toggle`, `msg-zen-exit`, `msg-vim-on`, `msg-vim-off`, `msg-text-only`, `prompt-save-name`, `toc-title`, `msg-drop-files`, `msg-font-size`, `msg-lang-changed`, `msg-preview-too-large`, `msg-mermaid-error`, `msg-katex-error`, `msg-replaced-one`, `msg-replaced-count`, `msg-search-no-results`, `msg-cut-done`, `msg-copy-done`, `msg-paste-done`, `msg-recovery-banner`, `btn-recovery-retry`, `btn-recovery-download`, `btn-recovery-dismiss`, `msg-recovery-downloaded`, `msg-boot-failed`, `btn-boot-retry`, `btn-force-preview`, `msg-restore-too-large`, `confirm-restore`.

### 11.3 브릿지 / 외부 API 계약

```ts
interface StorageBridge {
  ensureInstance(): LocalForage; // name: 'WebMemoPro', storeName: 'workspace_data'
  reset(): LocalForage;          // createInstance() 재초기화 (dropInstance 절대 금지)
  loadFromStorage(): Promise<void>;
  saveToStorage(): Promise<void>; // enqueueSave() 코얼레싱 큐
  flushPendingSave(): Promise<void>;
}

interface FileSystemBridge {
  handleOpenFile(): Promise<void>;               // showOpenFilePicker || <input type="file">
  handleSaveFile(saveAs?: boolean): Promise<boolean>; // 저장 완료 시 true, 취소/실패 시 false
  backupWorkspace(): void;                       // webmemo_ws_YYYY-MM-DD.json Blob 다운로드
}

interface VimExBridge {
  defineEx(fullName: 'write', shortName: 'w', fn: () => void): void;
  defineEx(fullName: 'wq', shortName: 'wq', fn: () => Promise<void>): void;
  handleKey(cmAdapter: unknown, key: string): void;
}
```

### 11.4 DOM ID 레퍼런스 계약 (Turn 2 갱신)
- **루트/레이아웃 (7):** `app`, `toolbar`, `tab-bar`, `tab-container`, `content-area`, `panel-resizer`, `status-bar`
- **파일/편집/뷰 버튼 (18):** `btn-new`, `btn-open`, `btn-save`, `btn-save-as`, `btn-backup`, `btn-restore`, `btn-print`, `btn-undo`, `btn-redo`, `btn-search`, `btn-cut`, `btn-copy`, `btn-paste`, `btn-copy-all`, `btn-readonly`, `btn-zoom-out`, `btn-zoom-in`, `btn-zen`
- **셀렉트/모드 토글/탭 스크롤 (17):** `ui-lang-select`, `lang-select`, `theme-select`, `btn-markdown`, `label-markdown`, `btn-toc-toggle`, `label-toc-toggle`, `wrap-toggle-container`, `label-wordwrap`, `toggle-wordwrap`, `vim-toggle-container`, `label-vim`, `toggle-vim`, `btn-tab-scroll-left`, `btn-tab-scroll-right`, `btn-add-tab`, `btn-undo-tab`
- **복구/부팅 배너 (8):** `recovery-banner`, `recovery-banner-msg`, `btn-recovery-retry`, `btn-recovery-download`, `btn-recovery-dismiss`, `boot-error`, `boot-error-msg`, `btn-boot-retry`
- **에디터/프리뷰/TOC/히든 입력 (4+1 동적):** `editor`, `preview`, `md-toc`, `restore-input` (동적 `btn-force-preview`)
- **검색 모달 (10):** `search-modal`, `search-title`, `btn-search-close`, `search-input`, `btn-search-prev`, `btn-search-next`, `replace-input`, `btn-replace`, `btn-replace-all`, `search-status`
- **확인 모달 (6):** `confirm-backdrop`, `confirm-modal`, `confirm-msg`, `btn-confirm-save`, `btn-confirm-discard`, `btn-confirm-cancel`
- **상태바 (4):** `status-msg`, `char-count`, `word-count`, `cursor-pos`

### 11.5 플래그 및 상태 정의표

| 플래그/변수명 | 위치 | 의미 | 생성/변경 조건 | 소비자 |
| --- | --- | --- | --- | --- |
| `appData.markdownMode` | `app.js:102` | 마크다운 프리뷰 활성 여부 | `#btn-markdown` 클릭, `Ctrl+M`, `#lang-select`에서 `'Markdown'` 선택, `autoDetectSyntax`에서 `.md`/`.markdown` 감지 | `updateMarkdownPreview()`, `scroll` 동기화, `beforeprint`/`afterprint`, `initApp()` |
| `appData.wordWrap` | `app.js:105` | 자동 줄바꿈 활성 여부 | `#toggle-wordwrap` `change` 이벤트 | `getEditorExtensions()`, `wrapConf.reconfigure()`, `initApp()` |
| `appData.vimMode` | `app.js:106` | Vim 에뮬레이터 활성 여부 | `#toggle-vim` `change` 이벤트 | `getEditorExtensions()`, `vimConf.reconfigure()`, 한글 키맵 리스너, Mac Enter 방어 |
| `tab.readonly` | `app.js` | 활성 탭 전체 불변 잠금 여부 (본문·제목·구문 언어 변경 차단) | `#btn-readonly` 클릭 | `readOnlyConf`, `transactionFilter`, `btn-undo`, `btn-redo`, `btn-cut`, `btn-paste`, `btn-replace`, `btn-replace-all`, 탭 `dblclick`, `#lang-select`, 한글 Vim 프록시, `renderTabs()` |
| `tab.isModified` | `app.js` | 미저장 변경 상태 (`*` 표시) | `docChanged` 시 `true`, 저장 완료 시 `false` | `requestCloseTab()`, `renderTabs()`, `loadActiveTabContent()` |
| `saveInFlight` / `saveQueued` | `app.js` | 직렬화 저장 코얼레싱 큐 상태 | `enqueueSave()` 진입/종료 | `saveToStorage()`, `flushPendingSave()`, `getDiagnostics()` |
| `pendingEmergencyOffer` | `app.js` | 복구 불가 저장 실패 시 포그라운드 배너 대기 플래그 | 최종 저장 실패 시 `true`, 저장 성공/해제 시 `false` | `visibilitychange`/`resume`, `#recovery-banner` |
| `purifyHookRegistered` | `app.js` | `DOMPurify` 1회 훅 등록 완료 여부 | `initApp()` 최초 1회 `true` | `DOMPurify.addHook()`, `getDiagnostics()` |
| `closedTabs` | `app.js` | 닫은 탭 복구 FIFO 스택 (최대 20개) | `closeTab()` push, `undoCloseTab()` pop, 복원 시 `[]` | `#btn-undo-tab`, `modKey+Shift+T` |
| `statusTimeout` / `window.saveTimer` / `window.markdownPreviewTimer` | `app.js` | 상태바 복귀(`2000ms`), 자동저장(`2000ms`), 프리뷰(`150ms`) 타이머 핸들 | `showStatus()`, `updateListener`, `flushPendingSave()` | 타이머 취소/즉시 플러시 |
| `window.searchLastQuery` / `window.searchMatchIndex` / `window.searchAllMatches` | `app.js` | 검색 캐시 및 현재 매치 인덱스 | `doSearch()`, `docChanged`, `loadActiveTabContent()` | `setupSearchController()`, `btn-replace`, `btn-replace-all` |
| `renderToken` | `app.js` | 마크다운 비동기 렌더 세대 토큰 | `updateMarkdownPreview()` 진입 시 `++renderToken` | `mermaid.render()` 직후 및 KaTeX 블록 복원 직전 |
| `pendingCloseTabId` | `app.js` | 미저장 확인 모달 대상 탭 ID | `requestCloseTab()`에서 `tab.isModified`일 때 설정, 모달 버튼 클릭 시 `null` | `#btn-confirm-save`, `#btn-confirm-discard`, `#btn-confirm-cancel` |
| `dragCounter` | `app.js` | DropZone 중첩 요소 `dragenter`/`dragleave` 균형 카운터 | `dragenter` 시 `++`, `dragleave` 시 `--`, `drop` 시 `0` | `#content-area.file-drop-active` |
| `isXYChart` | `app.js` | Mermaid 코드 첫 비공백 줄의 `xychart` 시작 여부 | `firstLine.startsWith('xychart')` | CJK 전처리기 `title`/`x-axis [...]` 분기 |

### 11.6 단축키 및 Vim 키맵 계약
- **전역 단축키 (`modKey = e.ctrlKey || e.metaKey`, `app.js`):**
  - `modKey + S`: 저장 (`handleSaveFile(false)`)
  - `modKey + Shift + S`: 다른 이름으로 저장 (`handleSaveFile(true)`)
  - `modKey + N`: 새 탭 (`addTab()`)
  - `modKey + O`: 파일 열기 (`handleOpenFile()`)
  - `modKey + M`: 마크다운 모드 토글 (`btnMarkdown.click()`)
  - `modKey + P`: 인쇄 (`window.print()`)
  - `modKey + F`: 검색 모달 열기 및 `#search-input` 포커스·전체 선택
  - `modKey + Shift + T`: 닫은 탭 복구 (`undoCloseTab()`)
  - `Alt + W` (및 `display-mode: standalone` PWA 환경의 `modKey + W`): 현재 탭 닫기 요청 (`requestCloseTab(appData.activeTabId)`)
  - `modKey + PageUp` / `modKey + PageDown`: 이전/다음 탭 순환 전환
  - `modKey + '+'` / `'='` / `'-'`: 에디터 및 프리뷰 글꼴 확대/축소 (`±2px`, `e.preventDefault()`)
  - `F11` / `#btn-zen`: 젠 모드 토글 (CSS `zen-mode` + 네이티브 `requestFullscreen()`/`exitFullscreen()` 연동 및 실패 시 CSS 폴백, `msg-zen-toggle`/`msg-zen-exit` 상태 출력)
  - `Escape`: 검색 모달 → 확인 모달(`#confirm-backdrop`) → 젠 모드 순으로 최상위 오버레이만 닫음. (`Shift+T`, `Shift+S`, `PageUp`/`PageDown`이 `switch(e.key)`보다 선행 평가됨)
- **Vim 한글 키맵 프록시 (`app.js`):**
  - `codeToVim`: **49키** (`KeyA`~`KeyZ` 26, `Digit0`~`Digit9` 10, `Semicolon`, `Quote`, `Comma`, `Period`, `Slash`, `Minus`, `Equal`, `BracketLeft`, `BracketRight`, `Backslash`, `Backquote`, `Space`, `Escape`)
  - `shiftCodeToVim`: **47키** (`KeyA`~`KeyZ` 26, `Digit0`~`Digit9` 10, `Semicolon`/`:`, `Quote`/`"`, `Comma`/`<`, `Period`/`>`, `Slash`/`?`, `Minus`/`_`, `Equal`/`+`, `BracketLeft`/`{`, `BracketRight`/`}`, `Backslash`/`|`, `Backquote`/`~`)

---

## 12. 영속성·설정·복구 정책

1. **주 저장소 (`IndexedDB` via `localForage`):**
   - DB: `'WebMemoPro'`, Store: `'workspace_data'`, Key: `'webmemo_data'`.
   - 구버전 문자열 JSON 호환: `typeof data === 'string' ? JSON.parse(data) : data`.
   - `FileSystemFileHandle`은 Structured Clone으로 직접 저장되어 새로고침 후에도 `queryPermission`→`requestPermission` 후 동일 파일 덮어쓰기 가능.
2. **스냅샷 저장소 (로컬 타임머신):**
   - Key: `'webmemo_snapshots'`.
   - 마지막 스냅샷과 `tab.content`가 다를 때만 `{ content, title, timestamp }` 추가.
   - 탭당 최대 `10`개 FIFO 유지 (`while (history.length > 10) history.shift()`).
   - 현재 `appData.tabs`에 없는 탭 ID의 스냅샷은 저장 시 자동 삭제.
3. **영속성 복구 및 백그라운드 다운로드 억제 정책 (`DR-14`):**
   - `saveToStorage()`는 `enqueueSave()` 직렬 코얼레싱 큐를 통해 실행되며, `visibilitychange(hidden)`/`pagehide`/`freeze` 시 pending `saveTimer`를 즉시 플러시한다.
   - `InvalidStateError`/`AbortError`/`TransactionInactiveError` 발생 시 `localforage.createInstance()` 재초기화(`dropInstance()` 절대 금지) + `150ms`/`300ms` 백오프 최대 2회 재시도; `DataCloneError` 시 메모리 핸들을 유지한 채 `handle: null` 사본 1회 폴백 저장; `QuotaExceededError` 시 `webmemo_snapshots` 정리 후 1회 재시도.
   - **자동 `a.click()` 백그라운드/포그라운드 다운로드는 전면 금지**한다. 복구 불가 실패 시 `pendingEmergencyOffer = true`를 설정하고 `document.visibilityState === 'visible'`일 때만 인앱 복구 배너(`#recovery-banner`)를 표시하여 사용자 클릭으로만 JSON 백업을 다운로드한다.
4. **수동 백업/복원 및 스키마 검증 (`sanitizeWorkspaceData`):**
   - 백업(`backupWorkspace`): `handle: null` 정제 후 `webmemo_ws_YYYY-MM-DD.json` 다운로드.
   - 복원(`#restore-input`): JSON 파싱 후 `sanitizeWorkspaceData(parsed, { preserveHandles: false, requireTabs: true })`로 `tabs` 비어있지 않은 배열·`/^tab_[a-zA-Z0-9_-]{1,64}$/` ID(위반 시 재발급 및 `activeTabId` 재매핑)·허용 필드 화이트리스트·`theme`/`uiLang`/`fontSize` 범위·`handle: null` 강제·`'text/plain'`→`'Plain Text'` 마이그레이션·`__proto__` 차단 적용. 현재 워크스페이스에 `readonly` 또는 `isModified` 탭이 있으면 확인 후 덮어쓴다. 통과 시 `await saveToStorage()` → `cm.destroy()` → `closedTabs = []` → `await initApp({ skipStorageLoad: true })`. (동일 정제 함수를 `loadFromStorage()`에서도 `preserveHandles: true`로 적용한다.)

---

## 13. 확정 수치·공식·임계치 표

| 항목 | 확정 값 / 공식 | 근거 위치 |
| --- | --- | --- |
| 자동 저장 디바운스 | `2000` ms | `app.js` `getEditorExtensions` |
| 마크다운 프리뷰 디바운스 | `150` ms | `app.js` `getEditorExtensions` |
| 상태 메시지 자동 복귀 | `2000` ms | `app.js` `showStatus` |
| Blob URL 해제 지연 | `100` ms | `app.js` `downloadAdapter` |
| 글꼴 크기 범위 / 기본 / 증감 | `10px <= fontSize <= 40px`, 기본 `14px`, 증감 `±2px` | `app.js` `applyFontSizeVisual` |
| 프리뷰 대용량 보호 임계치 | `docText.length > 100000` (세션 강제 렌더 `#btn-force-preview` 예외 허용) | `app.js` `updateMarkdownPreview` |
| 백업 복원 상한 | 파일 `50MB`, 최대 `200`탭, `title <= 255`자, `lang <= 64`자 | `app.js` `sanitizeWorkspaceData` |
| 탭별 스냅샷 / 닫은 탭 한도 | 스냅샷 `10`개 FIFO / 닫은 탭 `20`개 FIFO | `app.js` `updateTimeMachineSnapshots`, `closeTab` |
| 단어 수 계산 공식 | `text.trim() ? text.trim().split(/\s+/).length : 0` | `app.js` `updateStats` |
| 스크롤 동기화 공식 | `maxScroll = scrollHeight - clientHeight; maxScroll > 0`일 때 비율 동기화 (`[0, 1]` 클램프) | `app.js` `getEditorExtensions` |
| 순환 탭 이동 공식 | 이전: `(currentIdx - 1 + n) % n`, 다음: `(currentIdx + 1) % n` | `app.js` `setupEventListeners` |
| Replace All 오프셋 시프트 | `diff = replacement.length - query.length; newFrom = m.from + i * diff; newTo = newFrom + replacement.length` | `app.js` `setupSearchController` |
| TOC 스크롤 목표 Y | `top = Σ(el.offsetTop until el === previewEl); target = Math.max(0, top - 16)` | `app.js` `setupEventListeners` |
| 프리뷰 하단 패딩 | `padding: 16px 32px 50vh 32px` (모바일 `12px 16px 25vh 16px`, 인쇄 `0`) | `styles.css` `.markdown-preview` |
| `quadrantChart` 패딩 | `quadrantTextTopPadding: 15, xAxisLabelPadding: 20, yAxisLabelPadding: 20, quadrantPadding: 10, titlePadding: 15` | `app.js` `configureMermaidForTheme` |
| `fileOptions` / DropZone 확장자 | `fileOptions` 13종 / DropZone 32종 + 닷파일 + 무확장자 | `app.js` `fileOptions`, `drop` |
| 모바일 브레이크포인트 | `@media (max-width: 768px)` | `styles.css` |
| 레이어 z-index | TOC Drawer(모바일) `900`, DropZone `999`, Search Modal `1000`, Confirm Modal Backdrop `2000` | `styles.css` |

---

## 14. 실제 데이터 샘플

### 14.1 초기 `appData` 실측 JSON 구조 (`app.js`)
```json
{
  "tabs": [
    {
      "id": "tab_1700000000000_1",
      "title": "새 문서 1",
      "content": "",
      "lang": "Plain Text",
      "markdownMode": false,
      "readonly": false,
      "isModified": false,
      "handle": null,
      "scrollTop": 0
    }
  ],
  "activeTabId": "tab_1700000000000_1",
  "theme": "white",
  "markdownMode": false,
  "fontSize": 14,
  "uiLang": "ko",
  "wordWrap": false,
  "vimMode": false
}
```

### 14.2 `webmemo_snapshots` 실측 데이터 샘플 (`app.js`)
```json
{
  "tab_1700000000000": [
    {
      "content": "# 회의 메모\n- 항목 1",
      "title": "notes.md",
      "timestamp": "2026-02-28T07:04:50.000Z"
    }
  ]
}
```

### 14.3 `manifest.json` 실측 데이터
`id: "/webmemo/"`, `name: "WebMemo Pro"`, `short_name: "WebMemo Pro"`, `start_url: "./index.html"`, `display: "standalone"`, `background_color: "#1e1e1e"`, `theme_color: "#0078d4"`, `orientation: "any"`, `categories: ["productivity", "utilities"]`, `prefer_related_applications: false`, `icons` (`512x512`, `any` & `maskable`), `screenshots` (`1264x705`, `wide`), `shortcuts` (`New Document` → `./index.html`).

---

## 15. 단계별 로드맵

| 단계 | 버전 범위 | 상태 | 핵심 내용 |
| --- | --- | --- | --- |
| Phase 1 | `v1.0.0` ~ `v1.4.0` | 완료 | 초기 아키텍처, CM5 구문 강조, File System Access API, IndexedDB(`localForage`), 5개국어 i18n, 검색 모달 |
| Phase 2 | `v2.0.0` ~ `v2.4.0` | 완료 | CM6 ESM 전면 마이그레이션, DOMPurify/모바일 UI/확인 모달, `marked@15.0.6` (`breaks: true`), 미니맵, Word Wrap 토글 |
| Phase 3 | `v2.5.0` ~ `v2.9.0` | 완료 | SRI 해시, 7차 AI 감사 패치, 탭 DnD/스크롤 저장/`Ctrl+PageUp/Down`, DropZone/TOC/타임머신, Vim 모드, `t()` i18n 완전체 |
| Phase 4 | `v3.0.0` ~ `v3.0.1` | 완료 | Mermaid 11.12.3 + KaTeX 0.16.28 이중 살균 파이프라인, CJK 전처리, Vim 한글 키맵, Mac Cmd, PWA(`sw.js`/`manifest.json`), `privacy.html`, 드롭 핸들 기억, 닷파일/무확장자 지원 |
| Phase 5 | `v3.0.2` (진행/적용) | 완료 | 감사(`audit_report_1.md`) P0~P2 전체 반영 (`DBG-F001`~`DBG-F009`, `SEC-F001`~`SEC-F008`, `IMP-F001`~`IMP-F013`, `XPF-F001`~`XPF-F006` 해소 및 `tests/` 회귀 테스트 구축) |
| Phase 6 | `v3.1.0` (예정) | 대기 | 로컬 타임머신 스냅샷 열람/복원 UI (`GAP-11`) |

---

## 16. 검증 명령 및 수동 검증 기준

### 16.1 자동 실행 가능한 정적·회귀 점검 (`node --test`)
```powershell
# 1. 정적 계약, Service Worker 보안/라우팅, Headless Chrome E2E 회귀 테스트 일괄 실행
node --test tests/static-contracts.test.mjs tests/sw.test.mjs tests/e2e.chrome.test.mjs

# 2. 로컬 HTTP 서버 수동 검증용
python -m http.server 8080
```

### 16.2 수동 기능/회귀 검증 체크리스트
1. `index.html` 더블 클릭(`file://`) 및 `http://localhost:8080`에서 콘솔 오류 없이 첫 탭 입력 가능.
2. 마크다운 모드에서 코드블록 내 `$$` 미변환, 블록/인라인 KaTeX 렌더링, Mermaid `quadrantChart`/`xychart-beta` 한글 렌더링, `<script>`/`onerror=` payload 살균 확인.
3. Vim 모드 ON + 한국어 IME 상태에서 Normal 모드 `j`/`k`/`dd`/`i`/`Escape` 동작 및 `:w`, `:wq` 저장 브릿지 확인.
4. 탐색기에서 `.gitignore`, `Makefile`, `test.md` 드래그&드롭 시 새 탭 열림 및 `Ctrl+S` 덮어쓰기 동작 확인.
5. 미저장(`*`) 탭 닫기 시 `#confirm-modal` 3버튼 동작, 다중 탭 전환 시 Undo/Redo 히스토리 미혼선, `Ctrl+P` 평문/마크다운 다중 페이지 인쇄 확인.

---

## 17. 보안 및 구현 경계

1. **SRI (Subresource Integrity), 자체 호스팅 및 CSP (`DR-01`, `DR-16`):**
   - `marked@15.0.6`, `dompurify@3.5.1`, `mermaid@11.12.3`, `katex@0.19.1` JS/CSS, `localforage@1.10.0`, `@phosphor-icons/web@2.1.1/src/regular/style.css` **7개 활성 정적 CDN 리소스**에 `sha384` 해시 + `crossorigin="anonymous"` 적용 (`auto-render` 제거).
   - CodeMirror 6(9모듈) 및 `Inter`/`JetBrains Mono` WOFF2 폰트(`fonts/`)는 `vendor/cm6-bundle.js`와 `fonts/fonts.css`로 자체 호스팅하여 외부 `esm.sh`·`fonts.googleapis.com`·`fonts.gstatic.com` 의존성 및 무SRI 예외를 제거했다.
   - `index.html` 내 인라인 `<script>` 0건, 정적 인라인 `style="..."` 0건, `<meta http-equiv="Content-Security-Policy">`에 `script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com`, `object-src 'none'`, `base-uri 'self'`, `form-action 'none'` 적용.
2. **이중 살균 (Double-Sanitize) 및 Mermaid `strict` 경계 (`DR-06`):**
   - 1차: `marked.parse()` HTML을 `DOMPurify.sanitize(..., { ADD_TAGS: ['div', 'span', 'input'], ADD_ATTR: ['class', 'data-katex-block', 'data-katex-inline', 'data-mermaid-id', 'type', 'checked', 'disabled'], FORBID_TAGS: ['style'], FORBID_ATTR: ['style'], SANITIZE_NAMED_PROPS: true })`로 살균(`id` 속성 미허용으로 DOM Clobbering 차단 + 사용자 CSS 주입 차단).
   - Mermaid: `securityLevel: 'strict'`, `secure: ['secure', 'securityLevel', 'startOnLoad', 'maxTextSize']` 적용 및 `sanitizeMermaidDirectives()`로 `%%{init}%%` 보안 오버라이드 사전 제거.
   - 2차: Mermaid가 생성한 SVG를 `DOMPurify.sanitize(svg, { USE_PROFILES: { html: true, svg: true, svgFilters: true }, FORBID_TAGS: ['script', 'iframe', 'object', 'embed'] })`로 재살균.
   - KaTeX: `trust: false` 명시 및 `katex.renderToString()` 출력을 `DOMPurify.sanitize(..., { USE_PROFILES: { html: true, mathMl: true, svg: true }, ADD_TAGS: ['annotation'], ADD_ATTR: ['encoding'] })`로 살균 후 DOM 삽입.
   - 에러 메시지(`err.message`, `e.message`)는 `document.createElement` + `textContent`로 안전 삽입.
3. **외부 링크 `window.opener` 차단 (`SEC-F010`):** `DOMPurify.addHook('afterSanitizeAttributes', ...)`를 `purifyHookRegistered` 가드로 생명주기 1회만 등록해 `href`뿐 아니라 Mermaid SVG `xlink:href`까지 포함한 모든 비-`#` 외부 `<a>` 링크에 `target="_blank" rel="noopener noreferrer"` 강제.
4. **DOM Clobbering 방지 (`SEC-F009`):** `id` 속성 허용을 제거하고 `data-mermaid-id`, `data-katex-block`, `data-katex-inline`, `data-heading-slug` 속성 및 `SANITIZE_NAMED_PROPS: true`로 전환해 `#md-toc`·`window` 전역 프로퍼티 섀도잉을 차단한다.
5. **DOM-XSS 차단:** `renderTabs()`, `#confirm-msg`, `#md-toc`, 평문 인쇄 `<pre>`, 에러 박스에 `innerHTML`/`outerHTML` 보간 대신 `textContent` 및 `document.createElement` 사용. CSS 셀렉터 조회는 `CSS.escape()`, `snapshots`는 `Object.create(null)` 사용.
6. **ReadOnly 경계 보강 (`SEC-F007`):** Core `EditorState.transactionFilter`로 `activeTab.readonly` 상태에서 모든 `docChanged` 트랜잭션을 차단하며, `btn-undo`, `btn-redo`, `btn-cut`, `btn-paste`, `btn-replace`, `btn-replace-all`, 탭 이름 변경(`dblclick`), `#lang-select` 변경, 한글 Vim 프록시에 앱 수준 가드 적용.

---

## 18. 잔여 리스크 및 코드 실측 갭

본 절은 `audit_report_1.md`에서 식별되어 `v3.0.2`에서 해소된 14개 갭의 최종 상태를 기록한다.

| ID | 심각도 | 위치 | 상태 및 해결 요약 |
| --- | --- | --- | --- |
| `GAP-01` | 중 | `sw.js` | **해소됨:** `CACHE_NAME = 'webmemo-v3.0.2'` 동기화 |
| `GAP-02` | 중 | `sw.js`, `index.html` | **해소됨:** `@phosphor-icons/web@2.1.1` 정적 CSS + SRI 전환 및 `CDN_RESOURCES`·`ALLOWED_CDN_HOSTS`에 `unpkg.com` 포함 |
| `GAP-03` | 하 | `app.js` | **해소됨:** `registerServiceWorker()`로 이관 후 `https:`·`localhost`·`127.0.0.1` 허용 |
| `GAP-04` | 하 | `index.html`, `styles.css` | **해소됨:** `.confirm-btn-cancel`에서 `--btn-hover` 참조 및 인라인 스타일 제거 |
| `GAP-05` | 하 | `app.js` | **해소됨:** 미사용 `fileInput` 및 도달 불가 `search-status` 분기·고아 `updateActiveTabContent()` 제거 |
| `GAP-06` | 중 | `app.js`, `index.html` | **해소됨:** `'Plain Text'` 통일 및 구 `'text/plain'` 자동 마이그레이션 |
| `GAP-07` | 중 | `app.js` | **해소됨:** `applyThemeVisual`/`applyFontSizeVisual` 분리 및 `activeTab.isModified` 조건부 `.modified` 동기화 |
| `GAP-08` | 중 | `app.js` | **해소됨:** 5개국어 `isDefaultTabTitle()` 및 `handleSaveFile()` `boolean` 반환 적용 |
| `GAP-09` | 하 | `app.js`, `styles.css`, `sw.js` | **해소됨:** 101개 키 5개국어 i18n 완비 및 `data-drop-label` 적용 |
| `GAP-10` | 중 | `app.js` | **해소됨:** `purifyHookRegistered` 1회 가드 및 `await initApp({ skipStorageLoad: true })` 적용 |
| `GAP-11` | 하 | `app.js`, `README.md` | **부분 보류(Phase 6):** `README.md` 5개국어에 스냅샷 백그라운드 저장 제약 고지 완료, 복원 UI는 Phase 6 이관 |
| `GAP-12` | 하 | `app.js` | **해소됨:** `modKey + '+'/'='`/`'-'` 글꼴 확대/축소 단축키 구현 |
| `GAP-13` | 하 | `app.js` | **해소됨:** `#btn-zen`에서 `requestFullscreen()`/`exitFullscreen()` + CSS 폴백 및 `msg-zen-toggle`/`msg-zen-exit` 분기 적용 |
| `GAP-14` | 중 | `app.js`, `index.html`, `tests/` | **해소됨(예외 관리):** `esm.sh` 9모듈 semver+`?deps=` 고정, 정적 8종 SRI, `tests/` 3종 회귀 스위트 도입 (Google Fonts CSS는 UA별 동적 응답 특성상 Accepted Risk 유지) |
