# D3D Final Release-Gate Audit Report — WebMemo Pro (Turn 3)

- **감사 대상:** WebMemo Pro (`d:\web\webmemo`)
- **기준 버전:** `v3.0.1` 기반 Turn 3 릴리스 게이트 작업본 (SW 캐시 `webmemo-v3.0.2`, 미커밋 작업 트리 상태)
- **기준 Git HEAD:** `fe3d1c1` (`fix(v3.0.1): improve drag&drop extension support and eliminate UI thrashing`) + 수정 9파일 및 신규 `tests/` 3파일
- **감사 일자:** `2026-12-08`
- **적용 감사 표준:** `AI_AUDIT_DOC_STANDARD.md` (§3, §6~13, §16, §18 — 3-Pass Cooperative Final Release-Gate Audit)
- **직전 감사 보고서:** [audit_report_1.md](file:///d:/web/webmemo/docs/audit/audit_report_1.md) (Turn 1 판정: `HOLD`), [audit_report_2.md](file:///d:/web/webmemo/docs/audit/audit_report_2.md) (Turn 2 판정: `HOLD`)
- **작업 공간 기준선 메모:** 본 Turn 3 감사 수행 중 소스 코드, 테스트, 기존 문서는 단 한 줄도 수정하지 않았으며, 오직 본 보고서([audit_report_3.md](file:///d:/web/webmemo/docs/audit/audit_report_3.md))만 신규 작성함.
- **검사 문서 목록 (13종):**
  - 거버넌스/표준: `AGENTS.md`, `AI_AUDIT_DOC_STANDARD.md`, `AI_IMPLEMENTATION_DOC_STANDARD.md`, `AI_CODING_STANDARD.md`
  - 프로젝트 기준 문서: `spec.md` (535줄), `designs.md` (286줄), `IMPLEMENTATION_SUMMARY.md` (139줄), `DESIGN_DECISIONS.md` (139줄), `audit_roadmap.md`, `LESSONS_LEARNED.md`, `BUILD_GUIDE.md` (118줄), `CHANGELOG.md` (213줄), `README.md` (126줄)
- **검사 소스 및 테스트 파일 목록 (11종):**
  - 코어 소스: `index.html` (289줄, 18,171B), `app.js` (3,859줄 / `Get-Content` 3,853줄, 158,848B), `styles.css` (1,392줄, 30,881B)
  - PWA / 정책 / 설정: `sw.js` (139줄, 5,702B), `manifest.json` (52줄, 1,512B), `privacy.html` (98줄, 4,792B), `.gitignore`
  - 자동화 테스트 (`tests/`): `tests/static-contracts.test.mjs` (156줄, 9,185B), `tests/sw.test.mjs` (228줄, 8,587B), `tests/e2e.chrome.test.mjs` (1,186줄, 64,273B)

---

## 감사 요약 (Executive Summary)

본 Turn 3 최종 통과 감사는 [audit_report_2.md](file:///d:/web/webmemo/docs/audit/audit_report_2.md)(Turn 2)에서 식별된 **`Critical` 1건(`TAB-F001`), `Major` 15건(`TAB-F003/4/5/8/10/11/12/14`, `MD-F001~007`), `Minor` 12건, `Info` 1건, Cross-Pass 4건(`XPF-F007~010`), `§10` 명세 확정 6건**의 해소 여부와 Turn 1 핵심 항목 무회귀, 공개 GitHub 웹 자동 게시(`origin: git@github.com:Yupkidangju/webmemo.git`) 배포 호환성·비밀정보 유출 여부를 3-Pass 독립 감사 및 실제 명령 실행으로 전수 검증한 결과이다.

- **최종 Gate 판정:** **`PASS WITH KNOWN RISKS`**
- **웹 자동 게시(커밋·푸시) 승인 여부:** **`승인(GO)`**
- **핵심 결론:**
  1. Turn 2의 **`Critical` 1건(`TAB-F001`) 및 `Major` 15건 전수가 코드와 회귀 테스트에서 100% 해소(`Verified`)**되었고, Turn 2 `§10` 명세 미확정 6건과 `XPF-F007~010` 4건도 모두 확정·해소되었다.
  2. `node --check app.js; node --check sw.js`가 종료 코드 `0`으로 통과했고, `node --test tests\static-contracts.test.mjs tests\sw.test.mjs tests\e2e.chrome.test.mjs`가 **25/25 전수 통과(`fail 0, skipped 0`, `20,525.3692ms`)**하였다.
  3. GitHub Pages 서브경로(`/webmemo/`), 루트(`/`), 로컬(`file://`) 경로 일관성 및 Service Worker 캐시 무효화(`webmemo-v3.0.2`)·29종 CDN/폰트 오프라인 안전성이 확인되었으며, 공개 저장소 푸시 대상 파일에서 비밀정보·토큰·로컬 절대경로 유출이 **0건**임을 검증하였다.
  4. 잔존/신규 결함은 `Critical` **0건**, 미해결 `Major` **0건**이며, 비차단 **`Minor` 5건**(`TAB-F002` 모바일 터치 드래그, `MD-F008` 여러 줄 인라인 수식, `IMP-F015` 문서-코드 동기화 잔여분, `DBG-F010` 회귀 테스트 커버리지 공백, `SEC-F010` Mermaid SVG `xlink:href` 엣지 케이스) 및 **`Accepted Risks` 3건**은 §9에 공식 등재하였다.

### Turn 2 → Turn 3 해소 현황표

| 감사 영역 | Turn 2 건수 | `Verified` | `Needs Fix` (`Minor` 잔존/신규) | `Accepted Risk` / `Info` | 비고 |
| --- | --- | --- | --- | --- | --- |
| **Deep Dive #1: 탭 UI/UX (`TAB-F001`~`14`)** | 14 (`Critical` 1, `Major` 8, `Minor` 5) | **13** | **1** (`TAB-F002` `Minor`) | - | `Critical` 1·`Major` 8 전수 해소, `TAB-F002` 모바일 터치 드래그만 잔존 |
| **Deep Dive #2: 마크다운·수식·Mermaid·TOC (`MD-F001`~`09`)** | 9 (`Major` 7, `Minor` 2) | **8** | **1** (`MD-F008` `Minor`) | - | `Major` 7 전수 해소, `MD-F008` 다중행 인라인 `$a \n+ b$`만 잔존 |
| **Pass 1 (`IMP-F014` → 신규 `IMP-F015`)** | 1 (`Minor` 1) | **1** (`IMP-F014`) | **1** (신규 `IMP-F015` `Minor`) | - | `IMP-F014` 지적 구수치 해소, Turn 2 리팩터링 후속 문서 드리프트 `IMP-F015` 분리 |
| **Pass 2 (`DBG-F010`)** | 1 (`Minor` 1) | **부분 해소** | **1** (`DBG-F010` `Minor`) | - | `#btn-confirm-save` 런타임 결함·SW `install` 폰트 검증 해소, 테스트 5개 공백 잔존 |
| **Pass 3 (`SEC-F009`~`12`)** | 4 (`Minor` 3, `Info` 1) | **2** (`SEC-F009`, `011`) | **1** (`SEC-F010` `Minor`) | `SEC-F012` (`Info`) | `SEC-F010` `tagName` 수정 완료, SVG `xlink:href` 미조회 엣지 케이스 잔존 |
| **Turn 2 Cross-Pass (`XPF-F007`~`10`)** | 4 | **4** | 0 | - | 신규 Cross-Pass 상충 0건 |
| **Turn 2 `§10` Clarifications** | 6 | **6** | 0 | - | Turn 3 신규 차단 명세 미확정 0건 |
| **Turn 1 회귀 & 보안 `Accepted Risks`** | 36 (+3 AR) | **35** (`IMP-F001` `Deferred`) | 0 | **3 (`Accepted Risk`)** | `DBG-F001`, `SEC-F001`~`08` 등 Turn 1 전 항목 무회귀 확인 |
| **Turn 3 Gate 합계** | **Critical 0 / Major 0** | - | **`Minor` 5건 (`Known Issues`)** | **`Accepted Risk` 3건 + `Info` 1건** | **`PASS WITH KNOWN RISKS` / 웹 자동 게시 `승인(GO)`** |

---

## 1. Audit Scope

### 1.1 검사 범위 및 작업 트리 현황 (`git status -sb`)
- **원격 저장소(`git remote -v`):** `origin git@github.com:Yupkidangju/webmemo.git`
- **Git 추적 수정 파일 (9종):** `BUILD_GUIDE.md`, `CHANGELOG.md`, `README.md`, `app.js`, `index.html`, `manifest.json`, `privacy.html`, `styles.css`, `sw.js`
- **Git 추적 예정 신규 파일 (`tests/`, 3종):**
  1. [static-contracts.test.mjs](file:///d:/web/webmemo/tests/static-contracts.test.mjs) (156줄): `<meta>` CSP, HTML 인라인 `<script>`/`style` 0건, 8종 SRI 해시, 9종 `esm.sh` semver+`?deps=`, Mermaid `strict`, `KaTeX` `trust: false`, `SANITIZE_NAMED_PROPS: true`, `ADD_TAGS: ['annotation']`, `ADD_ATTR: ['encoding']`, `MAX_RESTORE_*` 상한, `i18nDict` 5×101키, Turn 2 마크업·CSS 계약, `IMP-F014` 구문구 0건, `privacy.html`/`README.md`/`manifest.json` 정직 고지 검증.
  2. [sw.test.mjs](file:///d:/web/webmemo/tests/sw.test.mjs) (228줄): `CACHE_NAME === 'webmemo-v3.0.2'`, `privacy.html`/`unpkg.com` 포함, `.includes()` 제거, 스푸핑 URL 차단, `text/html`·`opaque` 캐시 차단, 503 중립 응답, `install` 이벤트 내 20종 `KaTeX_*.woff2` 프리캐시 검증.
  3. [e2e.chrome.test.mjs](file:///d:/web/webmemo/tests/e2e.chrome.test.mjs) (1,186줄): Node 정적 HTTP 서버 + Headless Edge/Chrome CDP 기반 1 suite / 13 subtests 회귀 검증(클린 부트, `DBG-F001` 5단계 시나리오, `.modified`·History 격리, 복원 정제·3회 `initApp`, Mermaid/KaTeX, CSP·5테마 `--btn-hover`, 영어 기본제목·저장취소·ReadOnly·줌·젠·i18n, `esm.sh` 차단 `#boot-error`, `file://` 스모크, 탭 DnD·다중 파일 드롭, 탭별 `markdownMode`·`EditorState`·인라인 이름변경·핸들 분리·닫기 제스처·확인 모달, KaTeX 통화/인라인·Mermaid 정리/CJK·TOC `sourceLine`·외부링크/앵커·100KB 강제렌더·DOM Clobbering, 모바일 `375×812`·`@media print`·다크 Mermaid 스왑·복원 상한).
- **`.gitignore` 제외 로컬 전용 문서 (10종 + `docs/`):** `AGENTS.md`, `AI_AUDIT_DOC_STANDARD.md`, `AI_CODING_STANDARD.md`, `AI_IMPLEMENTATION_DOC_STANDARD.md`, `DESIGN_DECISIONS.md`, `IMPLEMENTATION_SUMMARY.md`, `LESSONS_LEARNED.md`, `audit_roadmap.md`, `designs.md`, `spec.md`, `docs/`.

### 1.2 실제 실행한 명령 및 검증 수치 (직접 실행 교차 확인)

1. **JavaScript 구문 검사 (`node --check`):**
   - 명령: `node --check app.js; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; node --check sw.js`
   - 결과: **exit code `0`** (`app.js` 0, `sw.js` 0)
2. **전체 자동화 테스트 실행 (`node --test`):**
   - 명령: `node --test tests\static-contracts.test.mjs tests\sw.test.mjs tests\e2e.chrome.test.mjs`
   - 실행 환경: Windows / Node.js / Headless Chrome(Edge) CDP
   - 보고자 교차 실행 결과: **exit code `0`, `tests 25`, `pass 25`, `fail 0`, `cancelled 0`, `skipped 0`, `todo 0`, `duration_ms 20525.3692`**
     - `tests/static-contracts.test.mjs`: `6/6 pass`
     - `tests/sw.test.mjs`: `5/5 pass`
     - `tests/e2e.chrome.test.mjs`: `1 suite / 13 subtests` (`14/14 pass` — 러너 합산 `25/25 pass`)
     *(Pass 2 감사자 독립 실행에서도 동일하게 `25/25 pass`, exit code `0`, `23306.0286ms` 확인)*
3. **정적 유출·계약·라인 교차 검증:**
   - `git status -sb`, `git status --ignored --short`, `git remote -v`, `Select-String` 기반 위험 싱크(`outerHTML`/`insertAdjacentHTML`/`eval`/`new Function`/`innerHTML`) 및 민감정보·로컬 경로(`C:\Users\`, `d:\web\`, 토큰 패턴) 스캔, `index.html` 정적 ID(`74`개)·`app.js` 최상위 함수(`84`개) 실측 대조, Headless Chrome/Edge 실측(테마 대비, Mermaid SVG `xlink:href`, DOM Clobbering, KaTeX `<annotation>`).

---

## 2. Excluded Scope

| 제외 대상 | 제외 사유 (`AI_AUDIT_DOC_STANDARD.md` §5) | 비고 |
| --- | --- | --- |
| `node_modules/`, `dist/`, `target/`, `build/` | 무번들러 순수 정적 웹 SPA/PWA 구조로 해당 디렉토리 미존재 | `tests/` 포함 외부 npm 의존성 0개 유지 |
| `.git/` 내부 개체 및 `git` 훅 | 버전 관리 내부 메타데이터로 런타임과 무관 | `git status`/`git log`/`git remote`만 참조 |
| `icons/icon-512.png`, `icons/screenshot-desktop.png` 바이너리 해부 | 바이너리 이미지 자산으로 존재 여부·크기(`156,678B`, `122,516B`) 및 `manifest.json` 경로/대소문자 정합만 확인 | 픽셀/청크 단위 해부 제외 |
| 로컬 백엔드/IPC 바인딩 검증 (`SEC-003`, `SEC-007`) | 백엔드 서버나 로컬 데몬이 없는 클라이언트 전용 정적 SPA/PWA | N/A 처리 |
| 실 Chrome Tab Freezing / Memory Saver 장시간 유휴 실측 | OS/브라우저 스케줄러 단위 장시간 동결은 자동화 테스트 범위 밖 | DI 어댑터(`InvalidStateError`/`DataCloneError`/`QuotaExceededError`/`visibilityState === 'hidden'`) 및 E2E로 대체 검증 |

---

## 3. Turn 2 Findings Re-Audit Matrix (Re-audit #2)

### 3.1 Deep Dive #1: 탭 기능군 (`TAB-F001` ~ `TAB-F014`, 총 14건)

| ID | Turn 2 심각도 | Re-audit #2 판정 | 검증 근거 (`file:line` & 실행 결과) | 비고 |
| --- | --- | --- | --- | --- |
| `TAB-F001` | `Critical` | **`Verified`** | `app.js:728, 1825, 1833, 1839, 1859-1865, 3426-3437`, `spec.md:88` (`DR-11`), `tests/e2e.chrome.test.mjs:750-802` | `draggingTabId !== null || !hasFiles` 조기 반환으로 `.tab` `drop` 정상 동작 및 `clearTabDragIndicators()` 정리 완료 |
| `TAB-F002` | `Minor` | **`Needs Fix`** *(부분 해소 — 잔여 `Minor`)* | `styles.css:372-382`, `app.js:1823, 1846-1880` | 좌/우 인디케이터·`insertIdx`·`box-shadow`·`dragleave` 자식 가드는 해소됐으나 HTML5 `draggable="true"`만 사용해 터치 드래그 미지원 (§4 상세) |
| `TAB-F003` | `Major` | **`Verified`** | `index.html:179-189`, `styles.css:461-491`, `app.js:1614-1632, 1918, 2026, 2104, 2124, 2890-2896` | 좌/우 스크롤 버튼·`flex-shrink: 0`·`scrollIntoView()`·마우스 휠 가로 스크롤 구현 완료 *(경미 메모: `closeTab`/`initApp`에서 `scrollActiveTabIntoView` 미호출)* |
| `TAB-F004` | `Major` | **`Verified`** | `styles.css:1315-1338`, `designs.md:132-134`, `tests/e2e.chrome.test.mjs:1098-1120` | 모바일 `.tab-bar` `40px`, `.tab` `min-width: 112px`, `.tab-close` `28×28px`, `.add-tab` `32×32px (margin: 4px 2px)` 실측 통과 |
| `TAB-F005` | `Major` | **`Verified`** | `app.js:145, 855, 918-927, 1183-1194, 1355, 2161-2178, 2960-2965, 2981-2990`, `spec.md:261` | `TabItem.markdownMode` 탭별 격리 및 비마크다운 전환 시 `syncMarkdownModeUI()`로 `#preview`/`#panel-resizer`/`#md-toc` 동시 숨김 |
| `TAB-F006` | `Minor` | **`Verified`** | `app.js:732, 1634-1643, 1972, 2070, 2134-2156, 2196-2203, 3166`, `DESIGN_DECISIONS.md:30-36` | `tabEditorStates` `Map`으로 탭별 `EditorState`(Undo/선택영역)·`scrollTop`·`previewScrollTop` 보존 및 `#search-status` 초기화 *(문서 `selection` 영속화 표기는 `IMP-F015`)* |
| `TAB-F007` | `Minor` | **`Verified`** | `app.js:1745-1756, 2762-2765`, `styles.css:405-422`, `tests/e2e.chrome.test.mjs:877, 944` | `.tab-dirty-indicator`(`flex-shrink: 0`) 분리 및 `handleSaveFile()` 최상단 `activeTab.readonly` 차단 완료 |
| `TAB-F008` | `Major` | **`Verified`** | `index.html:254-266`, `styles.css:1223-1288`, `app.js:1925-1947, 3263-3286, 3484-3520` | `#confirm-backdrop` 중앙 모달·백드롭 클릭/`Escape` 닫기·포커스 트랩·`pendingCloseTabId` 선행 소비 완료 |
| `TAB-F009` | `Minor` | **`Verified`** | `app.js:1152-1156, 1604-1612, 1967-1971, 1996, 2122, 2129, 2181`, `styles.css:487-491` | `syncUndoTabState()` disabled 동기화 및 `isUntouchedEmptyDefaultTab()` 빈 마지막 탭 스택 적재 제외 완료 |
| `TAB-F010` | `Major` | **`Verified`** | `app.js:1645-1727, 1816-1820, 1906-1916`, `tests/e2e.chrome.test.mjs:829-856` | `switchTab()` DOM 유지 인플레이스 클래스/ARIA 갱신, `.tab-close`/`.tab-rename-input` 가드, 인라인 `<input>` 및 OS 금지문자 정제 완료 |
| `TAB-F011` | `Major` | **`Verified`** | `app.js:1687-1706`, `spec.md:234`, `tests/e2e.chrome.test.mjs:838-856` | `tab.handle && cleaned !== tab.handle.name` 시 `tab.handle = null; tab.isModified = true` 분리 및 비활성 탭 `lang`/`markdownMode` 동기화 |
| `TAB-F012` | `Major` | **`Verified`** | `app.js:2033-2110, 2719-2757, 3439-3480`, `tests/e2e.chrome.test.mjs:753-797` | 동기 `DataTransferItem` 스냅샷 + `Promise.all` + 단일 `addTabsBatch()` + `isSameEntry` 중복 방지 + 빈 초기 탭 대체 완료 |
| `TAB-F013` | `Minor` | **`Verified`** | `app.js:1778-1787, 3300-3310`, `spec.md:362` | 마우스 중클릭(`auxclick` `button===1`) 닫기, `Alt+W` 및 standalone PWA `modKey+W` 구현 완료 |
| `TAB-F014` | `Major` | **`Verified`** | `index.html:178-196, 255-256`, `app.js:1225-1233, 1739-1813, 3271-3285`, `styles.css:79-87` | `tablist`/`tab`/`aria-selected`/roving `tabindex`/방향키·Home·End, `.tab-close` `aria-label`, `dialog`/`aria-modal`, 전역 `:focus-visible` 구현 완료 |

### 3.2 Deep Dive #2: 마크다운 · KaTeX · Mermaid · TOC (`MD-F001` ~ `MD-F009`, 총 9건)

| ID | Turn 2 심각도 | Re-audit #2 판정 | 검증 근거 (`file:line` & 실행 결과) | 비고 |
| --- | --- | --- | --- | --- |
| `MD-F001` | `Major` | **`Verified`** | `styles.css:17-75, 954-1025` | GFM 전 요소(`ul`/`ol`/체크박스/`table`/`th`/`td`/`a`/`hr`/`img`/`del`) 스타일 추가, `--link-color` 신설, `solarized-dark` `--border-color: #164c5a` 분리 및 5테마 텍스트/링크/muted 대비 AA(≥4.86:1) 충족 |
| `MD-F002` | `Major` | **`Verified`** | `index.html:245-250`, `styles.css:693-708, 1341-1373`, `app.js:729-730, 1158-1181, 2993-3038`, `tests/e2e.chrome.test.mjs:1081-1124` | 모바일 세로 스택 + 기본 접힘 오버레이 TOC 드로어 + 데스크톱 `#panel-resizer`·`#btn-toc-toggle` 구현 완료 |
| `MD-F003` | `Major` | **`Verified`** | `styles.css:646-690`, `app.js:2591-2609, 3355-3401`, `tests/e2e.chrome.test.mjs:1125-1176` | `@media print` `.md-toc`/`.panel-resizer`/배너/백드롭 숨김·라이트 변수·`pre` 줄바꿈·`table`, 다크 테마 `beforeprint`/`afterprint` 라이트 SVG 스왑 완료 |
| `MD-F004` | `Major` | **`Verified`** | `app.js:2261-2285, 2671, 3040-3061, 3683-3695`, `tests/e2e.chrome.test.mjs:964, 994-996, 1015-1019, 1057-1058, 1075` | HTML `<a>` 외부 링크 `target="_blank" rel="noopener noreferrer"` 강제 및 `data-heading-slug` 내부 스크롤 구현 완료 *(SVG `xlink:href`는 `SEC-F010` 추적; `decodeURIComponent` 비정상 `%` 방어 부재는 경미 메모)* |
| `MD-F005` | `Major` | **`Verified`** | `app.js:100, 2342-2468, 2629-2655`, `styles.css:842-851`, `sw.js:28-47`, `tests/sw.test.mjs:193-228`, `tests/e2e.chrome.test.mjs:968-975, 1000-1002, 1061-1065` | `~~~`/4칸 들여쓰기/다중 백틱/`\$`/통화(`$10 and $20`)/`> $$` 처리, `<annotation>`/`encoding` 허용, `.katex-error` 스타일, `sw.js` 20종 `KaTeX_*.woff2` 프리캐싱 완료 |
| `MD-F006` | `Major` | **`Verified`** | `app.js:94, 733, 2216-2259, 2323-2340, 2504-2623`, `tests/e2e.chrome.test.mjs:979-987, 1003-1007, 1066-1070` | `MERMAID_CACHE_LIMIT = 50` LRU 캐시(`setMermaidCache`), `finally` 내 `cleanupLeakedMermaidElements()`, `%%` 주석 스킵 CJK 전처리 완료 |
| `MD-F007` | `Major` | **`Verified`** | `app.js:1452-1457, 2270-2321, 2470-2500, 2658-2685, 3063-3070, 3108-3134`, `tests/e2e.chrome.test.mjs:1009-1014, 1071-1074` | `extractSourceHeadings()` 펜스 제외 줄번호 추출, `getCleanHeadingText()` `.katex-mathml` 제거, `updateActiveTocItem()` 스크롤 하이라이트, `maxEditorScroll > 0 && maxPreviewScroll > 0` 가드 완료 |
| `MD-F008` | `Minor` | **`Needs Fix`** *(부분 해소 — 잔여 `Minor`)* | `app.js:2437, 2521-2543, 2629-2655, 3359-3368`, `styles.css:853-864` | `>100,000`자 경고 카드·`#btn-force-preview`·인쇄 `<pre>` 폴백 구현 완료. 단 `2437`행 인라인 수식 정규식이 `\n`을 제외해 다중행 인라인 `$a \n+ b$` 미지원 (§4 상세) |
| `MD-F009` | `Minor` | **`Verified`** | `index.html:247-250`, `app.js:1227-1228, 2673-2675`, `styles.css:79-82, 741-752`, `tests/e2e.chrome.test.mjs:1044, 1071` | `#preview` `tabindex="0" role="region" aria-label`, `button.md-toc-item`, `applyLanguage()` 동기화 및 `:focus-visible` 적용 완료 |

### 3.3 Pass 1~3 및 Cross-Pass (`IMP-F014`, `DBG-F010`, `SEC-F009` ~ `012`, `XPF-F007` ~ `010`)

| ID | Pass | Turn 2 심각도 | Re-audit #2 판정 | 검증 근거 (`file:line` & 실행 결과) | 비고 |
| --- | --- | --- | --- | --- | --- |
| `IMP-F014` | Pass 1 | `Minor` | **`Verified`** *(후속 드리프트 `IMP-F015` 분리)* | `tests/static-contracts.test.mjs:131-138` (`65키`/`58 DOM`/`emergencyTriggered`/`index.html:257`/`localforage.config`/`(인라인 오버라이드)` 0건), `spec.md:429` `'Plain Text'` | Turn 2 지적 구수치는 전수 해소됨. 단 Turn 2 대규모 리팩터링 이후 신규 기준/보조 문서 불일치는 `IMP-F015`로 분리 추적 |
| `DBG-F010` | Pass 2 | `Minor` | **`Needs Fix`** *(부분 해소 — 잔여 `Minor`)* | 해소: `app.js:3493-3506`, `tests/sw.test.mjs:193-228` / 잔여: `tests/e2e.chrome.test.mjs:212-221, 284-392, 431-446, 512-653`, `tests/sw.test.mjs:33-34` | `#btn-confirm-save` 런타임 오류 덮어쓰기·SW `install` 20 `.woff2` 프리캐싱 해소. 테스트 5개 커버리지 공백만 잔존 (§5 상세) |
| `SEC-F009` | Pass 3 | `Minor` | **`Verified`** | `app.js:2404, 2433, 2442, 2549-2553`, `tests/static-contracts.test.mjs:85-86`, `tests/e2e.chrome.test.mjs:966, 997-998, 1059-1060` | `data-mermaid-id`/`data-katex-*` 전환, 1차 `DOMPurify` `'id'` 제거 + `SANITIZE_NAMED_PROPS: true`, Chrome 클로버링 차단 확인 |
| `SEC-F010` | Pass 3 | `Minor` | **`Needs Fix`** *(부분 해소 — 잔여 `Minor`)* | `app.js:3684-3692` vs Chrome 실측(`click A "..." _blank` → `xlink:href`) | `node.tagName.toUpperCase() === 'A'` 및 HTML `<a>` 처리는 완료. 단 `3686`행이 `href`만 읽어 Mermaid SVG `xlink:href` 링크 `target`/`rel` 누락 (§6 상세) |
| `SEC-F011` | Pass 3 | `Minor` | **`Verified`** | `app.js:89-92, 874-935, 972-985, 3148-3157`, `tests/static-contracts.test.mjs:89-91`, `tests/e2e.chrome.test.mjs:1147-1180` | `50MB`·`200탭`·`title 255`·`lang 64` 상한, 비배열 검사, `shrinkSnapshotsForQuota()` `hasOwnProperty` 적용 확인 |
| `SEC-F012` | Pass 3 | `Info` | **`Verified`** *(유지)* | `app.js:3774-3853`, `spec.md:94` (`DR-17`) | 무번들러 E2E 테스트 심(`DR-17`) 유지, 게이트 비차단 `Info` |
| `XPF-F007` | Cross-Pass | - | **`Verified`** | `app.js:1825, 1859, 3429`, `spec.md:88` (`DR-11`), `e2e.chrome.test.mjs:765-801` | `DR-11` 및 `TAB-F001` 동시 해소 |
| `XPF-F008` | Cross-Pass | - | **`Verified`** | `index.html:254-266`, `styles.css:1223-1288`, `designs.md:89` | 인라인 스타일 0건 유지 + 백드롭 중앙 모달 복구 및 `designs.md` 동기화 |
| `XPF-F009` | Cross-Pass | - | **`Verified`** | `app.js:2404-2443, 2549-2553, 2640-2644, 3684-3692` | `SANITIZE_NAMED_PROPS`, `<annotation>`, HTML 외부 링크 동시 해결 *(단 `spec.md` §17 구설명은 `IMP-F015`, SVG `xlink:href`는 `SEC-F010`)* |
| `XPF-F010` | Cross-Pass | - | **`Verified`** | `spec.md:68, 261`, `designs.md:86, 135-136`, `app.js:145, 2981-3038`, `styles.css:1341-1373` | 탭별 `markdownMode`, 스플리터·TOC 토글, 모바일 세로 스택·드로어 계약 및 구현 일치 |

### 3.4 Turn 2 `§10` Needs Spec Clarification (6건) 확정 현황
1. **`TabItem.markdownMode` 탭별 분리 (`TAB-F005`, `XPF-F010`):** **`Verified`** — `spec.md:261` 계약 및 `app.js:145, 2161-2178` 구현 완료.
2. **스플리터 및 `#md-toc` 토글 범위 (`MD-F002`, `XPF-F010`):** **`Verified`** — `spec.md:68` 비목표 #4 경계 명시, `designs.md:39-44, 135-136` 및 `#panel-resizer`·`#btn-toc-toggle` 구현 완료.
3. **`tab.handle` 연결 탭 이름 변경 정책 (`TAB-F011`):** **`Verified`** — `spec.md:234` 핸들 분리(`tab.handle = null; tab.isModified = true`) 확정 및 `app.js:1688-1692` 구현.
4. **탭 닫기 단축키 및 빈 초기 탭 대체 (`TAB-F012`, `TAB-F013`):** **`Verified`** — `spec.md:232, 362` `Alt+W`/standalone `Ctrl+W` 및 빈 초기 탭 대체 확정·구현.
5. **대용량(`>100,000`자) 강제 렌더 및 `breaks: true` (`MD-F008`):** **`Verified`** — `spec.md:55, 204, 403` `100,000`자 기준 + `#btn-force-preview` + 인쇄 폴백 확정·구현.
6. **`tabEditorStates` 메모리 캐시 (`TAB-F006` vs `DR-03`):** **`Verified`** — `spec.md:80`, `DESIGN_DECISIONS.md:30-36` `tabEditorStates` `Map` 기반 `DR-03` 확정 및 `closeTab`/`undoCloseTab`/`restoreInput` 정리 구현.

### 3.5 Turn 1 핵심 항목 회귀 점검 (`IMP-F001`~`13`, `DBG-F001`~`09`, `SEC-F001`~`08`, `XPF-F001`~`06`)
- **회귀 없음 (`35 Verified + 1 Deferred`):**
  - `DBG-F001`: `enqueueSave` 직렬 코얼레싱 큐(`app.js:824-1122`), `dropInstance()` 미호출, `DataCloneError` handle 분리 사본, `QuotaExceededError` 스냅샷 축소, 백그라운드 자동 다운로드 억제 및 포그라운드 `#recovery-banner` 전용 동작 무회귀.
  - `SEC-F001`~`SEC-F008`: `renderTabs()` DOM API, `sanitizeWorkspaceData()`, 8종 SRI + `esm.sh` 9모듈 semver+`?deps=`, Mermaid `strict` + 2차 살균, `sw.js` `new URL()` 정확 allowlist + `opaque`/`text/html` 차단, `privacy.html`/`README.md`/`manifest.json` 정직 고지, `<meta>` CSP + 인라인 스크립트/스타일 0건, `EditorState.transactionFilter` ReadOnly 잠금, `outerHTML` 0건 및 비살균 `innerHTML` 0건 모두 회귀 없음.
  - `IMP-F001` (`Deferred to Later Phase`): 로컬 타임머신 복원 UI 모달은 Phase 6 정식 이관 상태 유지(`README.md` 5개국어 고지 유지).

---

## 4. Pass 1: Implementation Compliance Findings

> Pass 1 및 Deep Dive #1·#2 재감사에서 `Critical` **0건**, `Major` **0건**이 확인되었으며, 아래 **`Minor` 3건**(`IMP-F015`, `TAB-F002`, `MD-F008`)을 기록한다.

## [IMP-F015] Turn 2 구현 변경 이후 기준·보조 문서 간 수치·DOM ID·함수 줄번호·보안/계약 설명 불일치 잔존

- Pass:
  - Implementation
- Pattern: `IMP-004`, `IMP-001`
- Area: 문서-코드 정합성 (`spec.md`, `designs.md`, `IMPLEMENTATION_SUMMARY.md`, `BUILD_GUIDE.md`, `README.md`, `DESIGN_DECISIONS.md`, `LESSONS_LEARNED.md`)
- Severity: `Minor`
- Status: `Needs Fix` *(Known Issue — 게이트 비차단)*
- Summary: `IMP-F014` 수정 이후에도 Turn 2 대규모 리팩터링을 반영하지 못한 구 줄수·구 줄번호·테마 색상표·DOM ID 수(`68개` vs 실측 `74개`)·함수 수(`56개` vs 실측 `84개`)·구 파이프라인/보안 설명 및 `readonly` 저장 계약 서술 불일치가 남아 있다.
- Evidence:
  - 줄수/줄번호 불일치: `spec.md:8`(`index.html 268줄, app.js 2,835줄, styles.css 1,112줄, sw.js 120줄` vs `spec.md:149-152` `289 / 3,853 / 1,392 / 139`), `spec.md:150`·`BUILD_GUIDE.md:51`·`IMPLEMENTATION_SUMMARY.md:64`(`app.js 3,853줄` vs `read_file` 실측 `3,859줄` / `Get-Content` `3,853줄`), `designs.md:9` 및 `IMPLEMENTATION_SUMMARY.md:9`(Turn 1 구 줄수), `IMPLEMENTATION_SUMMARY.md:74-93`(`56개 최상위 함수` vs 실측 `84개` 및 전체 구 줄번호).
  - `designs.md` 드리프트: `designs.md:95-108`(§4.1 `styles.css:1-71`, `monokai` `--text-muted` `#8f908a` vs `styles.css:43` `#a6a79f`, `solarized-light`/`dark` 구 hex 및 `--link-color` 누락), `designs.md:143-214`(§6 `68개 ID` 표기 및 `index.html` 실측 `74개` 정적 ID 중 신규 6개 `btn-toc-toggle`/`label-toc-toggle`/`btn-tab-scroll-left`/`btn-tab-scroll-right`/`panel-resizer`/`confirm-backdrop` 누락, `202`행 `div.search-modal` vs `div.confirm-modal`).
  - 보안/계약/알고리즘 불일치: `spec.md:504-510`(§17.2 `ADD_ATTR: ['id', 'class']` 및 §17.4 `Math.random` 난수 ID, §17.3 `target="_blank"` 단독 기술 vs `app.js:2549-2553, 3684-3692` `SANITIZE_NAMED_PROPS: true` 및 비-`#` 외부 링크 자동 `target="_blank"`), `README.md:22, 47, 72, 97, 122`(5개국어 `난수 ID` 구표현), `IMPLEMENTATION_SUMMARY.md:111, 114`(`renderMathInElement` 구 8단계, `textExtensions.includes` vs `TEXT_EXTENSIONS.has`), `spec.md:235`(`readonly` 기존 핸들/사본 다운로드 허용 서술 vs `app.js:2762-2765` 및 `e2e.chrome.test.mjs:944` 저장 전면 차단), `spec.md:267`(`TabItem.selection` 직렬화 필드 기재 vs `tabEditorStates` 인메모리 전용).
- Expected: 모든 프로젝트 문서의 파일 줄수, DOM ID 인벤토리(`74` 정적), 테마 토큰표, 최상위 함수 수(`84`)·줄번호, `DOMPurify`/`SANITIZE_NAMED_PROPS`/수식·TOC 알고리즘 및 `readonly` 저장 계약이 현행 코드·테스트와 일치해야 한다.
- Actual: `spec.md` 앞뒤 줄수·보안 절이 상충하고, `designs.md`에 신규 ID 6종·변경 테마 hex가 누락되며, `IMPLEMENTATION_SUMMARY.md` 함수표·파이프라인 설명이 구버전 상태다.
- Impact: `Minor` — 앱 런타임 동작이나 테스트에는 영향이 없으나, 후속 유지보수자·감사자가 잘못된 줄번호·구 `ADD_ATTR: ['id']` 정책·누락된 DOM ID/테마 변수로 오판할 수 있다.
- Suggested Fix: `spec.md`(헤더·§10.4 `readonly`·§11.1·§17), `designs.md`(헤더·§4.1·§6), `IMPLEMENTATION_SUMMARY.md`(헤더·§3·§4·§6), `BUILD_GUIDE.md:51`, `README.md`(5개국어 `난수 ID` 표현 정정)를 현행 코드 기준으로 동기화한다.
- Re-audit Method: `index.html` 정적 ID(`74`개)·`app.js` 최상위 함수(`84`개)·`styles.css` 테마 변수와 각 문서 표를 대조하고 `spec.md` 내 `ADD_ATTR: ['id'`/`Math.random` 0건을 검증한다.
- Owner:
  - Architect / Coder
- Notes: 구현 결함이 아닌 문서 동기화 항목(`Minor`, 비차단).

---

## [TAB-F002] (Re-audit #2 잔존) 모바일 터치 환경 탭 드래그 재정렬 미지원

- Pass:
  - Implementation
- Pattern: `IMP-001`
- Area: 모바일 탭 순서 변경 UX (`app.js`, `styles.css`)
- Severity: `Minor`
- Status: `Needs Fix` *(Known Issue — 게이트 비차단)*
- Summary: 좌/우 드롭 인디케이터(`.drag-over-left`/`.drag-over-right`), `insertIdx` 정합, `box-shadow` 전환 및 `dragleave` 자식 가드는 해소되었으나, 탭 재정렬이 HTML5 `draggable="true"`에만 의존해 터치 브라우저에서 순서를 변경할 수 없다.
- Evidence:
  - `app.js:1823-1883`: `tabEl.setAttribute('draggable', 'true')`와 `dragstart`/`dragover`/`drop`만 등록되어 있으며 `pointerdown`/`touchstart` 또는 탭 순서 이동 보조 버튼 미구현.
  - `styles.css:372-382`: `.drag-over-left`/`.drag-over-right` `box-shadow` 인디케이터는 정상 반영됨.
- Expected: 터치 기기에서도 Pointer Events 드래그 또는 보조 UI로 탭 순서를 변경할 수 있어야 한다(또는 `spec.md` §4 비목표에 데스크톱 HTML5 DnD 전용으로 명시).
- Actual: 모바일/태블릿 터치 뷰포트에서 탭 순서를 바꿀 수단이 없다.
- Impact: `Minor` — 데스크톱 DnD는 정상 동작하며 모바일 편집·탭 전환·닫기 핵심 기능에는 지장이 없으나, 모바일 다중 탭 정렬 편의성이 제한된다.
- Suggested Fix: Pointer Events 기반 터치 드래그(또는 탭 이동 보조 버튼)를 추가하거나 `spec.md` §4에 데스크톱 HTML5 DnD 범위를 명시한다.
- Re-audit Method: 터치 에뮬레이션 드래그 동작 또는 문서 비목표 명시 여부를 확인한다.
- Owner:
  - Architect / Coder
- Notes: Turn 2 `TAB-F002` 부분 해소 잔존분(`Minor`).

---

## [MD-F008] (Re-audit #2 잔존) 여러 줄 인라인 수식(`$a \n+ b$`) KaTeX 미렌더링

- Pass:
  - Implementation / Debug
- Pattern: `IMP-002`, `DBG-001`
- Area: KaTeX 인라인 수식 추출 파이프라인 (`app.js`)
- Severity: `Minor`
- Status: `Needs Fix` *(Known Issue — 게이트 비차단)*
- Summary: `>100,000`자 경고 카드·`#btn-force-preview`·인쇄 `<pre class="print-plain-fallback">` 폴백은 구현되었으나, `extractMathAndCodeForPreview()`의 인라인 `$...$` 정규식이 개행(`\n`)을 제외하여 여러 줄에 걸친 인라인 수식(`$a \n+ b$`)이 렌더링되지 않는다.
- Evidence:
  - `app.js:2437`: `part = part.replace(/\$(?!\s)([^$\n]*?\S)\$(?!\d)/g, ...)` (`[^$\n]*?`로 개행 제외).
  - `app.js:2521-2543, 2629-2655, 3359-3368`: `renderMathInElement` 호출 제거 후 `katexItems`만 렌더링(`#btn-force-preview` 및 인쇄 폴백은 정상 구현).
- Expected: 통화 표기(`$10 and $20`)는 보호하되, 여러 줄 인라인 수식(`$a \n+ b$`)은 `breaks: true`의 `<br>` 삽입 없이 `.katex`로 렌더링되어야 한다(또는 단일행 인라인 수식만 지원한다고 `spec.md`에 명시).
- Actual: 개행이 포함된 `$a \n+ b$`는 placeholder로 추출되지 않고 일반 텍스트와 `<br>`로 출력된다.
- Impact: `Minor` — 단일행 인라인 수식(`$E=mc^2$`)과 블록 수식(`$$...$$`, 다중행 포함)은 정상 동작하며 통화 오파싱 방지와 충돌하지 않는 범위에서 줄바꿈 포함 인라인 수식만 누락된다.
- Suggested Fix: `extractMathAndCodeForPreview()`에서 빈 줄 없는 다중행 인라인 수식 허용 조건을 통화 오매칭 방지와 함께 보강하거나 `spec.md` §10.1에 단일행 인라인 수식 제약을 명기한다.
- Re-audit Method: `Multiline $a \n+ b$` 입력 시 `.katex` 렌더링 및 `$10\n$20` 통화 비변환을 E2E로 검증한다.
- Owner:
  - Coder
- Notes: Turn 2 `MD-F008` 부분 해소 잔존분(`Minor`).

---

## 5. Pass 2: Debug / Engineering Quality & Deployment Readiness Findings

### 5.1 테스트 무결성, 런타임 안정성 및 웹 자동 게시 호환성 검증 요약
1. **`tests/*.mjs` 3개 파일 감사:** `static-contracts.test.mjs`(156줄), `sw.test.mjs`(228줄), `e2e.chrome.test.mjs`(1,186줄) 전수 검토 결과 `skip`/`todo` 0건, 의도적 assertion 약화 0건, 로컬 저장소 절대경로(`d:\web\webmemo` 등) 하드코딩 0건(`ROOT = path.resolve(import.meta.dirname, '..')`).
2. **웹 자동 게시(`origin: Yupkidangju/webmemo.git` — `/webmemo/`, `/`, `file://`) 배포 호환성: `PASS (GO)`:**
   - **상대 경로 일관성:** `index.html` (`manifest.json`, `icons/icon-512.png`, `styles.css`, `app.js`), `app.js:3731` (`./sw.js`), `manifest.json:5,18,24,32,43,46` (`./index.html`, `icons/icon-512.png`, `icons/screenshot-desktop.png`, `id: "/webmemo/"`), `sw.js:7-15` (`./`, `./index.html`, `./app.js`, `./styles.css`, `./manifest.json`, `./privacy.html`, `./icons/icon-512.png`)가 모두 상대 경로로 통일되어 GitHub Pages 서브경로 `/webmemo/`, 루트 `/`, `file://` 모두 호환. `registerServiceWorker()`(`app.js:3727-3734`)는 `https:`/`localhost`/`127.0.0.1`만 등록해 `file://` 안전 건너뜀.
   - **SW 캐시 무효화 및 오프라인 안전성:** `sw.js:4` `CACHE_NAME = 'webmemo-v3.0.2'`로 `origin/main`(`fe3d1c1`)의 `'webmemo-v3.0.0'` 무효화 완료. `CDN_RESOURCES` 29종(7종 핵심 라이브러리 + `Phosphor.woff2` + `KaTeX_*.woff2` 20종)을 `Promise.allSettled(...catch(() => {}))`로 비차단 프리캐싱하며, `ALLOWED_CDN_HOSTS`(6호스트) + `isCacheableResponse()`로 `opaque` 및 캡티브 포털 `text/html` 캐시 차단.
3. **`app.js` 대폭 확장분 런타임 안정성:**
   - `tabEditorStates` 및 `forcedPreviewTabIds`가 `closeTab`·`addTabsBatch` 기본탭 교체·`undoCloseTab`·`restoreInput`에서 모두 `delete`/`clear`로 정리됨.
   - `mermaidSvgCache` 상한 `MERMAID_CACHE_LIMIT = 50` LRU 관리 및 `finally` `cleanupLeakedMermaidElements()` 동작(다크·라이트 쌍 보관 시 25종 초과 다이어그램 세션에서는 오래된 `dark:` 키가 축출될 수 있으나 오류 없이 방어됨).
   - `lifecycleListenersBound`·`eventListenersBound`·`searchControllerBound`·`purifyHookRegistered`·`bootRetryBound` 가드로 재초기화 중복 바인딩 차단, `beforeprint`/`afterprint` 복원 및 `DBG-F001` 직렬 저장 큐 무회귀 확인.

## [DBG-F010] (Re-audit #2) 회귀 테스트 스위트 잔여 커버리지 공백 (초기 CSP·타이머 플러시·`#restore-input` 경로·5테마 일부·SW `activate`)

- Pass:
  - Debug
- Pattern: `TEST-001`
- Area: 회귀 테스트 신뢰성 (`tests/e2e.chrome.test.mjs`, `tests/sw.test.mjs`)
- Severity: `Minor`
- Status: `Needs Fix` *(Known Issue — 게이트 비차단, 앱 런타임 동작 결함 아님)*
- Summary: Turn 2 `DBG-F010` 중 유일한 런타임 버그였던 `app.js:3493-3506` `#btn-confirm-save` 경합·오류 상태 덮어쓰기와 `sw.test.mjs:193-228` `install` 20종 `.woff2` 프리캐시 검증은 해소되었으나, 테스트 스위트 측 잔여 5개 커버리지 공백이 남아 있다.
- Evidence:
  - `tests/e2e.chrome.test.mjs:212-221`: `securitypolicyviolation` 리스너가 `Page.navigate`(`212`) 및 `waitFor`(`213`) 이후에 등록되어 초기 부팅 CDN/ESM 로드 시점 CSP 위반을 관측하지 못함(`Page.addScriptToEvaluateOnNewDocument` 미사용).
  - `tests/e2e.chrome.test.mjs:284-392`: `window.saveTimer` 대기 상태에서 `visibilitychange('hidden')`/`pagehide`/`freeze` 실제 발화를 통한 타이머 플러시 및 `AbortError`/`TransactionInactiveError` 분류는 미검증(직접 `enqueueSave()`/`flushPendingSave()` 호출만 존재).
  - `tests/e2e.chrome.test.mjs:431-446`: `#restore-input` `change` 이벤트 및 `confirmAdapter.confirm` 경로 대신 `sanitizeWorkspaceData()`/`initApp()` 직접 호출 유지.
  - `tests/e2e.chrome.test.mjs:512, 520, 560-561, 620, 653`: `tocTitle` 반환 후 미단언(`520`), 5개 테마 중 `monokai`/`solarized-light`/`solarized-dark` 배경색 미단언(`560-561`), Test 7 `tocEn`이 단독 실행 시 `''`로 공허 통과할 수 있는 상태(`620, 653`).
  - `tests/sw.test.mjs:33-34, 193-228`: `caches.keys`/`caches.delete` 목업은 정의되었으나 `listeners.activate` 호출 및 구캐시(`webmemo-v3.0.0`) 삭제 단언이 없음.
- Expected: E2E가 초기 로드 CSP 위반·`saveTimer` 수명주기 플러시·`#restore-input` 경로·5개 테마 전체·독립 `tocEn`을 단언하고, `sw.test.mjs`가 `install`과 `activate` 구캐시 정리를 모두 검증해야 한다.
- Actual: 위 5개 테스트 보강 항목이 미반영 상태이나, 프로덕션 코드(`app.js`, `sw.js`) 자체의 실행·안정성·보안 결함은 아니며 `25/25` 테스트는 스킵 없이 통과한다.
- Impact: `Minor` — 프로덕션 배포나 핵심 기능 동작에는 영향이 없으나, 초기 부팅 CSP·`activate` 구캐시 삭제·일부 테마 CSS 회귀를 자동화 테스트가 조기 탐지하지 못할 여지가 남는다.
- Suggested Fix: `e2e.chrome.test.mjs`에 `Page.addScriptToEvaluateOnNewDocument` 초기 CSP 리스너, `saveTimer` 대기 중 `visibilitychange('hidden')`/`pagehide` 플러시, `#restore-input` `change` + `confirmAdapter` 검증, 5개 테마 전체 assertion을 추가하고 `sw.test.mjs`에 `listeners.activate` 구캐시 삭제 단언을 추가한다.
- Re-audit Method: `tests/e2e.chrome.test.mjs` 및 `tests/sw.test.mjs` 내 해당 assertion 추가 확인 후 `node --test` 전수 통과 재검증.
- Owner:
  - Coder
- Notes: Turn 2 `DBG-F010` 내 런타임 결함(`#btn-confirm-save`)은 `app.js:3495-3505`에서 `Verified` 해소됨. 잔여분은 `Minor` 테스트 보강 항목이므로 `AI_AUDIT_DOC_STANDARD.md` §9 기준 게이트 차단 사유가 아님.

---

## 6. Pass 3: Security & Pre-Publish Leak Findings

### 6.1 신규 코드 보안 검증 및 공개 GitHub 푸시 유출 스캔 요약
1. **KaTeX `ADD_TAGS: ['annotation']` / `ADD_ATTR: ['encoding']` mXSS 경계 (`app.js:2635-2648`):** `Verified` (`katex.renderToString(..., { trust: false })` 후 `DOMPurify@3.5.1` 살균; `<annotation-xml>` 미허용, Chrome mXSS 페이로드 차단 확인).
2. **Mermaid LRU 캐시 오염 가능성 (`app.js:94, 2323-2331, 2567-2615, 3371-3400`):** `Verified` (`DOMPurify.sanitize(..., { USE_PROFILES: { html: true, svg: true, svgFilters: true }, FORBID_TAGS: ['script', 'iframe', 'object', 'embed'] })` 통과 완료 SVG만 캐싱·재삽입).
3. **헤딩 슬러그 앵커 `id` 안전성 (`app.js:2261-2285, 2671, 3044-3060`):** `Verified` (`id` 대신 `data-heading-slug`만 부여하고 문자열 동등 비교만 수행하여 UI `id` 충돌 원천 차단).
4. **신규 UI 요소 및 위험 싱크 전수 검색:** `index.html` 인라인 `<script>`/`style="..."`/`on*=` **0건**; `app.js` 내 `outerHTML` **0건**, `insertAdjacentHTML` **0건**, `eval(` **0건**, `new Function` **0건**, `document.write` **0건**, `innerHTML` **5건**(`2549`, `2612`, `2646`, `3376`, `3397`행 — 전수 `DOMPurify.sanitize()` 경유 확인).
5. **공개 GitHub 푸시 전 비밀정보·유출 스캔 (`Select-String` & `git status --ignored --short`):**
   - `index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.json`, `privacy.html`, `BUILD_GUIDE.md`, `CHANGELOG.md`, `README.md`, `tests/*.mjs` 대상 비밀키·API 키·토큰·패스워드·개인키·로컬 개발자 절대경로(`C:\Users\`, `d:\web\`, `D:\web\`)·사설 IP·`debugger;` 스캔 결과 **0건** (`127.0.0.1`은 로컬 SW 허용/E2E 서버, `tests/e2e.chrome.test.mjs`는 OS 표준 Chrome 경로·`LOCALAPPDATA` 환경변수 fallback만 사용).
   - `.gitignore`가 `docs/`(`audit_report_1.md`, `audit_report_2.md`, `audit_report_3.md` 포함) 및 로컬 전용 D3D 문서 10종을 `!!` 상태로 정상 제외함 확인.

## [SEC-F010] (Re-audit #2) `DOMPurify` 훅의 `xlink:href` 미조회로 인한 Mermaid SVG 외부 링크(`click ... _blank`) `target`/`rel` 누락

- Pass:
  - Security
- Pattern: `SEC-008`, `SEC-005`
- Area: Mermaid SVG 외부 링크 이탈 및 `window.opener` 차단 경계 (`app.js`)
- Severity: `Minor`
- Status: `Needs Fix` *(Known Issue — 게이트 비차단)*
- Summary: `app.js`의 `DOMPurify.addHook('afterSanitizeAttributes', ...)`가 `node.tagName.toUpperCase() === 'A'`로 소문자 SVG `<a>`를 인식하도록 수정되었으나, `href` 속성만 조회하고 SVG `xlink:href` 속성을 조회하지 않아 Mermaid `click` 링크(`<a xlink:href="...">`)에 `target="_blank"`와 `rel="noopener noreferrer"`가 부여되지 않는다.
- Evidence:
  - `app.js:3684-3692`: `const href = (node.getAttribute('href') || '').trim(); if (href && !href.startsWith('#')) { node.setAttribute('target', '_blank'); node.setAttribute('rel', 'noopener noreferrer'); }`
  - `tests/e2e.chrome.test.mjs:953-1079`: Test 12가 일반 마크다운 `[Site](https://example.com)`만 검증하고 Mermaid SVG `<a xlink:href="...">` 링크는 미검증.
  - Headless Edge/Chrome 실측(`flowchart TD\nA-->B\nclick A "http://127.0.0.1:.../privacy.html" _blank`): 생성·살균된 SVG 노드가 `<a xlink:href="...">` (`href: null`, `target: null`, `rel: null`)로 남아 노드 클릭 시 현재 WebMemo Pro 창이 이동함. (`javascript:` 링크는 DOMPurify가 `xlink:href`까지 정상 제거함)
- Expected: HTML `<a>`뿐 아니라 `xlink:href`를 사용하는 Mermaid SVG `<a>` 외부 링크에도 `target="_blank"`와 `rel="noopener noreferrer"`가 일관되게 부여되어 현재 앱 탭 이탈 및 Reverse Tabnabbing이 차단되어야 한다.
- Actual: `mermaid` `securityLevel: 'strict'`가 `_blank`를 제거한 `<a xlink:href="https://...">`를 출력하면 `node.getAttribute('href')`가 `null`이어서 훅이 건너뛰어지며 `target`·`rel` 모두 미설정 상태로 남는다.
- Impact: `Minor` — `javascript:` 스킴 XSS는 정상 차단되나, Mermaid 다이어그램 내 `click` 외부 URL 노드 클릭 시 현재 에디터 창이 외부 페이지로 이동해 미저장 작업 컨텍스트가 유실될 수 있다.
- Suggested Fix: `app.js:3686`을 `const href = (node.getAttribute('href') || node.getAttribute('xlink:href') || '').trim();`로 보강하고 `node.getAttribute('target') === '_blank'` 조건도 함께 유지하며, `tests/e2e.chrome.test.mjs` Test 12에 `click A "https://example.com" _blank` SVG `a` 검증을 추가한다.
- Re-audit Method: `flowchart TD\nA-->B\nclick A "https://example.com" _blank` 렌더링 후 `#preview svg a`의 `target === '_blank'`·`rel === 'noopener noreferrer'` 및 클릭 시 현재 탭 `location.href` 유지 여부를 검증한다.
- Owner:
  - Coder
- Notes: Turn 2 `SEC-F010`·`MD-F004` 통합 수정 후 남은 SVG `xlink:href` 1줄 엣지 케이스(`Minor`).

---

## 7. Cross-Pass Conflicts

- Turn 2의 Cross-Pass 상충 4건(`XPF-F007` ~ `XPF-F010`)은 모두 §3.3에서 **`Verified`**로 해소 확인되었다.
- Turn 3 감사 결과 **신규 Pass 간 상충(Cross-Pass Conflict): 0건(없음)**.
  - *(참고: `IMP-F015`에 포함된 `spec.md` §17 구설명(`ADD_ATTR: ['id']` 등) 잔존은 코드 보안 구현이 문서를 앞선 문서 동기화 지연이므로 단일 `IMP-F015`에서 추적한다.)*

---

## 8. Required Fixes Before PASS

**없음 — 모든 Gate 조건 충족**

- `AI_AUDIT_DOC_STANDARD.md` §9 기준 Gate 차단 요건(`Critical` ≥ 1, 미해결 `Major` ≥ 1, 불명확한 보안 경계, 빌드/테스트 실패, 공개 푸시 비밀정보 유출)이 모두 **0건**이다.
- 단, §4~§6에 기록된 비차단 `Minor` Known Issues 5건(`TAB-F002`, `MD-F008`, `IMP-F015`, `DBG-F010`, `SEC-F010`)은 §9.2에 정식 이관하여 차기 유지보수 패치에서 해소할 것을 권고한다(또는 `SEC-F010` 1줄 보완 등은 게시 전후 선택 적용 가능).

---

## 9. Accepted Risks

### 9.1 공식 Accepted Risks (3건 — Turn 2 등재 조건 유지 검증 완료)

1. **`style-src 'unsafe-inline'` CSP 트레이드오프 (`SEC-F006` 일부)**
   - **상태:** `Accepted Risk` (HTML 정적 인라인 `<script>`/`style="..."` 0건 및 `<meta>` CSP 적용 완료 기준)
   - **위험 설명:** `index.html:9-10`의 `<meta http-equiv="Content-Security-Policy">`에서 `style-src`에 `'unsafe-inline'`이 허용되어 있다.
   - **영향 범위:** `script-src`, `object-src 'none'`, `base-uri 'self'`, `connect-src` allowlist가 적용된 상태에서 런타임 CSS 인라인 스타일 표면에 한정됨.
   - **소유자 (`Owner`):** Architect / Human
   - **근거 (`Rationale`):** CodeMirror 6, KaTeX, Mermaid SVG가 런타임에 동적 인라인 `style` 속성을 생성하므로 무번들러 정적 SPA 호환성을 유지하기 위해 필수적임 (`DESIGN_DECISIONS.md` `DR-16`, `tests/static-contracts.test.mjs`로 정적 인라인 스타일 0건 잠금).
   - **만료 조건 (`Expiry Condition`):** 차기 메이저 릴리스(`v3.1.0` 또는 Phase 6 완료 시) 또는 CSP Level 3 CSSOM/`unsafe-hashes` 전환 시 만료.
   - **재검토 조건 (`Review Condition`):** CM6/KaTeX/Mermaid 메이저 업그레이드 시, 또는 `index.html`에 정적 인라인 `style` 재유입이 탐지될 때 재검토.

2. **Google Fonts CSS 동적 응답에 따른 정적 SRI 미적용 (`SEC-F003` 일부)**
   - **상태:** `Accepted Risk` (`privacy.html`·`README.md` 제3자 폰트 요청 고지 완료 기준)
   - **위험 설명:** `index.html:57-59`의 `fonts.googleapis.com` 스타일시트에 `integrity` SRI 해시가 없다.
   - **영향 범위:** JavaScript 실행 권한이 없는 폰트 CSS/WOFF2 로딩(`Inter`, `JetBrains Mono`)에 한정 (`sw.js:66` `isCacheableResponse`가 `opaque` 응답 캐싱을 차단하며 시스템 폰트 폴백 존재).
   - **소유자 (`Owner`):** Architect / Human
   - **근거 (`Rationale`):** Google Fonts CSS API는 요청 브라우저의 `User-Agent`에 따라 다른 `@font-face` CSS를 동적 생성하므로 정적 `sha384` SRI 해시 고정이 불가능하며, `privacy.html` 및 `README.md`에 외부 폰트 요청을 명시 완료함 (`BUILD_GUIDE.md:87`).
   - **만료 조건 (`Expiry Condition`):** `v3.1.0` 릴리스 또는 완전 무외부통신 에어갭 프로파일 전환 시 만료.
   - **재검토 조건 (`Review Condition`):** 로컬 폰트 자산(`fonts/`) 번들링 결정 시 즉시 폐기하고 `integrity` 기반 로컬 자산으로 전환.

3. **`esm.sh` 동적 ESM `import()` 및 `@codemirror/language-data` 하위 청크 무SRI 예외 (`SEC-F003` 일부)**
   - **상태:** `Accepted Risk` (`app.js:25-60` exact semver + `?deps=` 고정 및 CSP/SW allowlist 적용 기준)
   - **위험 설명:** `app.js:28-58`의 `esm.sh` 9개 모듈 및 `langDesc.load()` 동적 언어 청크는 브라우저 동적 `import()` 특성상 개별 서브모듈에 `<script integrity>` SRI를 부여하지 못한다.
   - **영향 범위:** `esm.sh` CDN 침해 또는 동적 ESM 트랜지티브 청크 변조 시 에디터 실행 컨텍스트.
   - **소유자 (`Owner`):** Architect / Human
   - **근거 (`Rationale`):** 무번들러 단일 정적 3코어 파일 실행(`DR-01`)을 유지하면서 exact semver(`@6.7.6` 등)와 `?deps=`를 고정해 비결정적 버전 드리프트를 차단하고, CSP `script-src`/`connect-src`와 `sw.js` `new URL()` 정확 allowlist·`text/html` 캐시 차단으로 방어 계층을 확보함.
   - **만료 조건 (`Expiry Condition`):** `v3.1.0` 또는 로컬 ESM 벤더링(`vendor/` 또는 `<script type="importmap">` `integrity`) 도입 시 만료.
   - **재검토 조건 (`Review Condition`):** 브라우저 표준 `importmap` `integrity` 전 대상 지원이 확정되거나 보안 요구사항이 `esm.sh` 외부 실행을 금지할 때 재검토.

### 9.2 Known Issues (비차단 `Minor` 5건 — 차기 패치/Phase 6 이관)

| ID | Pass | 심각도 | 요약 및 이관 사유 | 추적 소유자 |
| --- | --- | --- | --- | --- |
| `TAB-F002` | Pass 1 | `Minor` | 모바일 터치 탭 드래그 재정렬 미지원(데스크톱 HTML5 DnD 정상, 모바일 편집·전환·닫기 무영향) | Architect / Coder |
| `MD-F008` | Pass 1 | `Minor` | 개행 포함 여러 줄 인라인 수식(`$a \n+ b$`) 미렌더링(단일행 인라인·블록 수식·통화 보호 정상) | Coder |
| `IMP-F015` | Pass 1 | `Minor` | Turn 2 리팩터링 이후 문서 간 구 줄번호·DOM ID 수(`68` vs `74`)·함수 수(`56` vs `84`)·`spec.md` §17 구설명 불일치 | Architect / Coder |
| `DBG-F010` | Pass 2 | `Minor` | 회귀 테스트 스위트 5개 커버리지 공백(초기 CSP, 타이머 플러시, `#restore-input`, 3개 테마 단언, SW `activate`) | Coder |
| `SEC-F010` | Pass 3 | `Minor` | `DOMPurify` 훅 `xlink:href` 미조회로 Mermaid SVG 외부 링크(`click ... _blank`) `target`/`rel` 누락(`javascript:` 차단은 정상) | Coder |

*(참고: Turn 1 `IMP-F001` 타임머신 UI 모달은 `Deferred to Later Phase` — Phase 6 정식 이관 상태 유지)*

---

## 10. Needs Spec Clarification

- Turn 2에서 제기되었던 `§10` 6건은 모두 `spec.md`, `designs.md`, `DESIGN_DECISIONS.md`에 반영 완료(`Verified`).
- **Turn 3 신규 게이트 차단 명세 미확정 항목: 0건(없음)**.
- *(비차단 문서 동기화 참고: `IMP-F015` 처리 시 `spec.md` §4 비목표에 데스크톱 HTML5 탭 DnD 범위 명시 여부, §10.1 단일행 인라인 수식 범위, §10.4 `readonly` 저장 전면 차단 정책 문구를 코드와 최종 일치시키는 것을 권장함)*

---

## 11. Re-audit Checklist

### 11.1 Turn 2 → Turn 3 Gate 검증 완료 체크리스트
- [x] **`TAB-F001` (Critical) 해소:** `document` capture `drop`의 `draggingTabId` 분기로 탭 DnD 재정렬 정상 동작 및 `.tab.drag-over*` 잔류 0건 확인 (`e2e.chrome.test.mjs` Test 10 통과)
- [x] **`TAB-F003`~`TAB-F014` (Major 8건 + Minor 4건) 해소:** 스크롤 버튼/휠/`scrollIntoView`, 모바일 `28×28px` 닫기, 탭별 `TabItem.markdownMode` 격리, `tabEditorStates` 격리, `.tab-dirty-indicator` 분리 & `readonly` 저장 차단, `#confirm-backdrop` 중앙/`Escape`/포커스 트랩/`#btn-confirm-save` 상태 보존, `#btn-undo-tab:disabled`, 인플레이스 `switchTab` + 인라인 `dblclick` 이름변경, `tab.handle` 분리, 동기 다중 드롭 + `isSameEntry`, 중클릭/`Alt+W`, WAI-ARIA `tablist`/`tab`/`dialog`/`:focus-visible` 확인 (`TAB-F002` 터치 드래그만 `Minor` Known Issue)
- [x] **`MD-F001`~`MD-F009` (Major 7건 + Minor 1건) 해소:** GFM CSS + 5테마 AA 대비(`solarized-dark` `--border-color` 분리), 모바일 `375px` 세로 스택 + 드로어 TOC + 데스크톱 스플리터, `@media print` `.md-toc` 숨김 + 다크 Mermaid 라이트 스왑, HTML 외부 링크 `target="_blank" rel="noopener noreferrer"` + 내부 슬러그 스크롤, KaTeX 펜스/다중백틱/`\$`/통화/인용문 보호 + `<annotation>` + `.katex-error` + 20 `.woff2` 캐싱, Mermaid LRU 50 + `body` DOM 정리 + `%%` CJK, TOC `sourceLine` + `.active` 하이라이트 + 0-나눗셈 가드, `#preview`/`button.md-toc-item` 접근성 확인 (`MD-F008` 다중행 인라인 수식만 `Minor` Known Issue)
- [x] **`IMP-F014`, `SEC-F009`, `SEC-F011`, `XPF-F007`~`010` 해소:** 구문구 0건, `SANITIZE_NAMED_PROPS: true` + `data-*`, `#restore-input` `50MB`/`200탭` 상한 + `hasOwnProperty` 확인
- [x] **전체 테스트·구문·배포·유출 게이트 통과:** `node --check` exit `0`, `node --test` `25/25 pass` (`0 fail, 0 skipped`), `/webmemo/`·`/`·`file://` 경로 호환, `CACHE_NAME = 'webmemo-v3.0.2'`, 비밀/로컬경로 유출 0건

### 11.2 후속 패치(Known Issues) 및 Accepted Risks 재검토 체크리스트
- [ ] `SEC-F010`: `app.js:3686`에 `node.getAttribute('xlink:href')` fallback 및 Mermaid SVG `click` 외부 링크 E2E 단언 추가
- [ ] `DBG-F010`: `e2e.chrome.test.mjs` 초기 `addScriptToEvaluateOnNewDocument` CSP·타이머 플러시·`#restore-input` `change`·5개 테마 단언 및 `sw.test.mjs` `activate` 구캐시 삭제 단언 보강
- [ ] `IMP-F015`: `spec.md`, `designs.md`, `IMPLEMENTATION_SUMMARY.md`, `BUILD_GUIDE.md`, `README.md`의 줄수·DOM ID(`74`개)·함수(`84`개)·보안/계약 서술 동기화
- [ ] `TAB-F002` & `MD-F008`: 모바일 터치 탭 재정렬(또는 비목표 명시) 및 다중행 인라인 수식(또는 단일행 범위 명시) 정리
- [ ] `Accepted Risks` 3건(`SEC-F003`, `SEC-F006`): `v3.1.0` 또는 로컬 번들/CSP Level 3 전환 시 재검토

---

## 12. Final Decision

- **최종 판정:** **`PASS WITH KNOWN RISKS`**
- **웹 자동 게시(커밋·푸시) 승인 여부:** **`승인(GO)`**
- **판정 근거 (`AI_AUDIT_DOC_STANDARD.md` §9 기준):**
  1. **차단 결함 0건:** Turn 2의 `Critical` 1건(`TAB-F001`) 및 `Major` 15건(`TAB-F*`, `MD-F*`)과 `§10` 명세 확정 6건·`XPF-F007~010` 4건이 모두 `Verified` 해소되었으며, Turn 3에서 신규 `Critical`·`Major` 결함은 **0건**이다.
  2. **결정적 검증 통과:** `node --check app.js; node --check sw.js` exit `0`, `node --test tests\static-contracts.test.mjs tests\sw.test.mjs tests\e2e.chrome.test.mjs` **`25/25 pass` (`0 fail, 0 skipped`)**를 직접 확인하였다.
  3. **웹 배포 및 보안 유출 게이트 충족:** `origin`(`Yupkidangju/webmemo.git`) GitHub Pages(`/webmemo/`·`/`) 및 `file://` 상대 경로 호환성, `sw.js` `webmemo-v3.0.2` 캐시 무효화·29종 CDN/폰트 오프라인 안전성, 공개 푸시 파일 내 비밀정보·로컬 경로 유출 **0건** 및 `.gitignore` 정상 제외를 확인하였다.
  4. **리스크 관리 완비:** `Accepted Risks` 3건(`SEC-F003`, `SEC-F006`)의 소유자·근거·만료/재검토 조건이 §9.1에 완비되어 있으며, 잔존 `Minor` 5건(`TAB-F002`, `MD-F008`, `IMP-F015`, `DBG-F010`, `SEC-F010`)은 모두 비차단 Known Issues(§9.2)로 분리 이관되었다.

---

## 13. Handoff / Release Action

> 최종 판정이 **`PASS WITH KNOWN RISKS` (웹 자동 게시 승인 `GO`)**이므로, 아래 커밋·푸시 대상 파일 및 배포 후 확인 체크리스트에 따라 웹 게시를 진행할 수 있다. *(참고: `AGENTS.md` §7 및 §13.2에 따라 실제 `git commit` / `git push` 실행은 사용자의 명시적 요청 또는 승인된 배포 워크플로우에 의해 수행된다.)*

### 13.1 커밋·푸시 대상 파일 목록 (`git status -sb` 기준)
- **수정 파일 (9종):**
  - `index.html`
  - `app.js`
  - `styles.css`
  - `sw.js`
  - `manifest.json`
  - `privacy.html`
  - `README.md`
  - `CHANGELOG.md` *(게시 전 `## [Unreleased]`를 릴리스 버전 태그와 맞출지 최종 확인 권장)*
  - `BUILD_GUIDE.md`
- **신규 추가 파일 (3종):**
  - `tests/static-contracts.test.mjs`
  - `tests/sw.test.mjs`
  - `tests/e2e.chrome.test.mjs`
- **`.gitignore`에 의해 공개 저장소 푸시에서 자동 제외되는 로컬 전용 파일:**
  - `docs/` (`docs/audit/audit_report_1.md`, `audit_report_2.md`, `audit_report_3.md` 포함)
  - 로컬 D3D 문서 10종 (`AGENTS.md`, `AI_*.md`, `spec.md`, `designs.md`, `IMPLEMENTATION_SUMMARY.md`, `DESIGN_DECISIONS.md`, `audit_roadmap.md`, `LESSONS_LEARNED.md`)

### 13.2 배포 전·후 확인 체크리스트
1. **커밋 직전 확인:** `git diff --cached --stat`에서 `docs/`나 로컬 전용 `*.md`가 강제 스테이징되지 않았는지 확인하고, `node --test tests\static-contracts.test.mjs tests\sw.test.mjs tests\e2e.chrome.test.mjs`가 `25/25 pass`인지 최종 확인한다.
2. **GitHub Pages 배포 후 확인 (`/webmemo/` 또는 커스텀 도메인 `/`):**
   - HTTPS 접속 시 콘솔 오류 및 CSP 위반 0건, Service Worker(`webmemo-v3.0.2`) 활성화 및 구캐시(`webmemo-v3.0.0`) 삭제 확인.
   - DevTools Network에서 `icons/icon-512.png`, `icons/screenshot-desktop.png`, `privacy.html`, `manifest.json`, `KaTeX_*.woff2` 200 OK 확인.
   - 오프라인 전환 후 새로고침 시 앱 쉘 및 마크다운/KaTeX/Mermaid/CodeMirror 동작 확인.
3. **차기 유지보수 패치 권고 (비차단 Known Issues 5건):**
   - `SEC-F010`(`app.js:3686` `xlink:href` 1줄 보강), `DBG-F010`(테스트 5개 커버리지 보강), `IMP-F015`(로컬 D3D 문서 줄수/ID/함수표/보안절 동기화), `TAB-F002`, `MD-F008`을 후속 PR로 정리한다.
