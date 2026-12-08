# D3D Re-Audit Report — WebMemo Pro (Turn 2)

- **감사 대상:** WebMemo Pro (`d:\web\webmemo`)
- **기준 버전:** `v3.0.1` 기반 Turn 2 패치 작업본 (SW 캐시 `webmemo-v3.0.2`, 미커밋 수정 상태)
- **기준 Git HEAD:** `fe3d1c1` (`fix(v3.0.1): improve drag&drop extension support and eliminate UI thrashing`) + 작업 트리 수정 9파일 및 신규 `tests/` 3파일
- **감사 일자:** `2026-12-08`
- **적용 감사 표준:** `AI_AUDIT_DOC_STANDARD.md` (§3, §6~13, §16 — 3-Pass Cooperative Re-Audit + Deep Dive UI/UX Audit)
- **직전 감사 보고서:** [audit_report_1.md](file:///d:/web/webmemo/docs/audit/audit_report_1.md) (Turn 1 판정: `HOLD`)
- **작업 공간 기준선 메모:** 본 Turn 2 재감사 수행 중 소스 코드, 테스트, 기존 문서는 단 한 줄도 추가 수정하지 않았으며, 오직 본 보고서(`docs/audit/audit_report_2.md`)만 신규 작성함.
- **검사 문서 목록 (13종):**
  - 거버넌스/표준: `AGENTS.md`, `AI_AUDIT_DOC_STANDARD.md`, `AI_IMPLEMENTATION_DOC_STANDARD.md`, `AI_CODING_STANDARD.md`
  - 프로젝트 기준 문서: `spec.md` (531줄), `designs.md` (282줄), `IMPLEMENTATION_SUMMARY.md` (139줄), `DESIGN_DECISIONS.md` (140줄), `audit_roadmap.md`, `LESSONS_LEARNED.md`, `BUILD_GUIDE.md` (118줄), `CHANGELOG.md`, `README.md` (126줄)
- **검사 소스 및 테스트 파일 목록 (10종):**
  - 코어 소스: `index.html` (268줄, 16,257B), `app.js` (2,834줄, 116,684B), `styles.css` (1,112줄, 24,811B)
  - PWA / 정책 / 설정: `sw.js` (119줄, 3,965B), `manifest.json` (52줄, 1,512B), `privacy.html` (98줄, 4,792B), `.gitignore`
  - 자동화 테스트 (`tests/`): `tests/static-contracts.test.mjs` (121줄, 6,975B), `tests/sw.test.mjs` (191줄, 7,075B), `tests/e2e.chrome.test.mjs` (716줄, 35,954B)

---

## 감사 요약 (Executive Summary)

본 Turn 2 재감사는 `audit_report_1.md`(Turn 1)에서 식별된 **36건의 Finding(`IMP-F001`~`13`, `DBG-F001`~`09`, `SEC-F001`~`08`, `XPF-F001`~`06`) 및 `§9 Needs Spec Clarification` 7건**의 수정 여부를 라인·런타임·자동화 테스트(`19/19 pass`)로 전수 검증하고, 사용자 요청 심층 영역인 **Deep Dive #1: 탭 기능군 UI/UX 및 버그(7대 영역)**와 **Deep Dive #2: 마크다운 · 수식(KaTeX) · Mermaid · TOC UI/UX(7대 영역)** 및 Turn 2 패치 유입 결함을 추가 감사한 결과이다.

### Turn 1 → Turn 2 해소 현황 요약표

| 구분 | Turn 1 건수 | `Verified` | `Deferred` (단기 문서 `Verified`) | `Needs Fix` | 비고 |
| --- | --- | --- | --- | --- | --- |
| **Pass 1 (`IMP-F001`~`13`)** | 13 (`Major` 6, `Minor` 6, `Info` 1) | **12** | **1** (`IMP-F001`) | 0 | `IMP-F001`은 5개국어 `README.md` Phase 6 고지 완료, UI 모달은 Phase 6 이관 |
| **Pass 2 (`DBG-F001`~`09`)** | 9 (`Critical` 1, `Major` 7, `Minor` 1) | **9** | 0 | 0 | Chrome 백그라운드 `emergency backup` 5단계 설계(`DBG-F001`) 전 항목 해소 |
| **Pass 3 (`SEC-F001`~`08`)** | 8 (`Major` 6, `Minor` 2) | **8** | 0 | 0 | `SEC-F003`/`SEC-F006` 잔여 경계 3건은 §9 `Accepted Risks` 등재 필요 |
| **Turn 1 XPF (`XPF-F001`~`06`)** | 6 | **6** | 0 | 0 | `XPF-F003`은 §9 `Accepted Risks` 등재 동반 |
| **Turn 1 §9 Clarifications** | 7 | **7** | 0 | 0 | `spec.md`/`DESIGN_DECISIONS.md`/`privacy.html`/`README.md` 확정 완료 |
| **Turn 1 소계** | **36건 (+7 결정)** | **35 (+7)** | **1** | **0** | **Turn 1 지적 항목 100% 해소/정식 이관 완료** |

### Turn 2 신규/잔존 결함 요약표

| 감사 영역 | Critical | Major | Minor | Info | `Needs Fix` | `Verified` | 주요 판정 요지 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Deep Dive #1: 탭 UI/UX (`TAB-F001`~`14`)** | **1** | **8** | **5** | 0 | 14 | 0 | **`document` capture `drop` `stopPropagation()`으로 탭 DnD 완전 불능(`TAB-F001`)**, 오버플로 스크롤/모바일 터치/전역 `markdownMode` 누출/`#confirm-modal` 백드롭·중앙정렬 상실/비활성 탭 `dblclick` 불가/핸들 이름변경 괴리/다중드롭 루프/ARIA 부재 |
| **Deep Dive #2: 마크다운·KaTeX·Mermaid·TOC (`MD-F001`~`09`)** | 0 | **7** | **2** | 0 | 9 | 0 | **GFM CSS(`ul`/`table`/`a`/`img`/`checkbox`) 전무 및 다크 링크 대비 1.98:1**, 모바일 3열 붕괴(`55px`), `@media print` `#md-toc` 미숨김·다크 인쇄 결함, 일반 링크 현재 탭 이탈(`MD-F004`), KaTeX 오파싱·`<annotation>` 제거·`.woff2` 미캐싱, Mermaid 깜빡임/`body` DOM 누수, TOC 오매칭 |
| **Pass 1 신규 (`IMP-F014`)** | 0 | 0 | **1** | 0 | 1 | 0 | `IMPLEMENTATION_SUMMARY.md:115` 폐기 `emergencyTriggered` 기술, `README.md` `65키` 표기, `BUILD_GUIDE.md`/`spec.md` 구 줄번호 잔존 |
| **Pass 2 신규 (`DBG-F010`)** | 0 | 0 | **1** | 0 | 1 | 0 | E2E `securitypolicyviolation` 늦은 등록·타이머 플러시·`#restore-input` 직접 우회, `sw.test.mjs` `install`/`activate` 미검증, `#btn-confirm-save` 상태 덮어쓰기 |
| **Pass 3 신규 (`SEC-F009`~`12`)** | 0 | 0 | **3** | **1** | 3 | 1 | 마크다운 무제한 `id` UI 섀도잉, Mermaid SVG 소문자 `'a'` `rel` 누락, `#restore-input` 크기/개수 상한 부재 (`SEC-F012`는 `Info` `Verified`) |
| **Turn 2 Cross-Pass (`XPF-F007`~`10`)** | - | - | - | - | - | - | `DR-11` 캡처 차단 vs 탭 DnD, `SEC-F006` 인라인 제거 vs 모달 레이아웃 드리프트 등 4건 식별 |
| **Turn 2 합계** | **1** | **15** | **12** | **1** | **28** | **1** | **최종 Gate 판정: `HOLD`** (Turn 1 항목은 전수 해소됐으나, 심층 감사에서 신규 `Critical` 1건 및 `Major` 15건 확인) |

---

## 1. Audit Scope

### 1.1 Turn 2 변경 파일 및 테스트 아티팩트 (`git status -sb` / `git diff --stat`)
- **수정된 기존 파일 (9종):**
  - 런타임 코드/자산 (6종): `app.js` (+1,745/-803줄 변동 포함 총 2,834줄), `index.html` (268줄), `styles.css` (1,112줄), `sw.js` (119줄), `manifest.json` (52줄), `privacy.html` (98줄)
  - Git 추적 문서 (3종): `README.md`, `CHANGELOG.md`, `BUILD_GUIDE.md`
  - Git 무시(`.gitignore` `*.md`) 로컬 기준 문서 갱신분: `spec.md`, `designs.md`, `IMPLEMENTATION_SUMMARY.md`, `DESIGN_DECISIONS.md`, `LESSONS_LEARNED.md`, `audit_roadmap.md`
- **신규 추가 테스트 파일 (3종, `tests/`):**
  1. [static-contracts.test.mjs](file:///d:/web/webmemo/tests/static-contracts.test.mjs) (121줄): CSP 메타, HTML 인라인 `<script>`/`style` 0건, 8종 SRI 해시, `esm.sh` 9종 semver+`?deps=`, Mermaid `strict`, `i18nDict` 5×90키, `--btn-hover`, `privacy.html`/`README.md`/`manifest.json` 정직 고지 검증.
  2. [sw.test.mjs](file:///d:/web/webmemo/tests/sw.test.mjs) (191줄): `CACHE_NAME === 'webmemo-v3.0.2'`, `privacy.html`/`unpkg.com` 포함, `.includes()` 제거, 스푸핑 URL 차단, `text/html`·`opaque` 캐시 차단, 503 중립 응답 검증.
  3. [e2e.chrome.test.mjs](file:///d:/web/webmemo/tests/e2e.chrome.test.mjs) (716줄): Node 내장 정적 HTTP 서버 + Headless Edge/Chrome CDP 기반 1 suite / 9 subtests E2E 회귀 검증(`DBG-F001` 5단계 시나리오, `.modified` 유지, 악성 복원 JSON 정제·3회 복원 1훅·토글 동기화, Mermaid strict/`$$`/KaTeX, CSP 차단·`--btn-hover`, 영어 기본제목·저장취소·ID유일성·ReadOnly·줌·젠·영문 i18n, `esm.sh` 차단 `#boot-error`, `file://` 스모크).

### 1.2 실제 실행한 테스트 명령과 결과 요약 (읽기 전용 교차 검증)

1. **통합 자동화 테스트 실행:**
   - 명령: `node --test tests\static-contracts.test.mjs tests\sw.test.mjs tests\e2e.chrome.test.mjs`
   - 실행 환경: Windows / Node.js `v24.22.1` / Headless Chrome(Edge) CDP
   - 결과: **exit code `0`, `tests 19`, `pass 19`, `fail 0`, `skipped 0`, `duration_ms 12823.2557`** (재감사자 개별 실행에서도 동일하게 19/19 통과 확인)
     - `static-contracts.test.mjs`: `5/5 pass`
     - `sw.test.mjs`: `4/4 pass`
     - `e2e.chrome.test.mjs`: `1 suite / 9 subtests pass`
2. **심층 UX/렌더링 읽기 전용 프로브 및 정적 교차 점검:**
   - Headless Chrome/Edge CDP 읽기 전용 런타임 프로브(모바일 `375×667` 뷰포트, `@media print` 에뮬레이션, GFM `getComputedStyle` 및 WCAG 명도 대비 측정, KaTeX/DOMPurify/Mermaid/TOC/링크 실동작 검증)
   - `git status -sb`, `git diff --stat`, `Select-String` 기반 `innerHTML`/`outerHTML`/데드코드/문서 수치 전수 검색
   - *테스트 신뢰성 감사 주석:* `tests/` 3종 모두 스킵(`{ skip: true }`)이나 의도적 assertion 약화는 없으나, 초기 로드 `securitypolicyviolation` 등록 시점·`saveTimer` 수명주기 플러시 직접 테스트·`#restore-input` `change` 경로·5개 테마 전체 단언·`sw.js` `install`/`activate` 검증 공백이 존재하여 `DBG-F010`으로 기록함.

---

## 2. Excluded Scope

| 제외 대상 | 제외 사유 (`AI_AUDIT_DOC_STANDARD.md` §5) | 비고 |
| --- | --- | --- |
| `node_modules/`, `dist/`, `target/`, `build/` | 무번들러 순수 정적 웹 SPA/PWA 구조로 해당 디렉토리 미존재 | `tests/` 포함 외부 npm 패키지 0개 유지 |
| `.git/` 내부 개체 및 `git` 훅 | 버전 관리 내부 메타데이터로 런타임과 무관 | `git status`/`git diff`/`git log`만 참조 |
| `icons/icon-512.png`, `icons/screenshot-desktop.png` 바이너리 해부 | 바이너리 이미지 자산으로 존재 여부·크기(`156,678B`, `122,516B`) 및 `manifest.json` 선언 정합만 확인 | 픽셀/청크 단위 해부 제외 |
| 로컬 백엔드/IPC 바인딩 검증 (`SEC-003`, `SEC-007`) | 백엔드 서버나 로컬 데몬이 없는 클라이언트 전용 정적 SPA/PWA | N/A 처리 |
| 실 Chrome Tab Freezing / Memory Saver 장시간 유휴 실측 | OS/브라우저 스케줄러 단위 수십 분 유휴 동결은 자동화 재현 범위 밖 | `InvalidStateError`/`DataCloneError`/`QuotaExceededError`/`visibilityState === 'hidden'` DI 심 주입(`e2e.chrome.test.mjs`) + 코드 경로 검증으로 대체 검증 |

---

## 3. Turn 1 Findings Re-Audit Matrix (Re-audit #1)

### 3.1 Turn 1 Pass 1~3 및 Cross-Pass 전수 판정표 (총 36건)

| ID | Pass | Turn 1 심각도 | Re-audit #1 판정 | 핵심 검증 근거 (`file:line`) | 비고 / 잔여 사항 |
| --- | --- | --- | --- | --- | --- |
| `IMP-F001` | Pass 1 | `Major` | **`Deferred to Later Phase`** *(단기 문서 `Verified`, UI는 Phase 6)* | `README.md:18,43,68,93,118` 5개국어 Phase 6 고지 완료, `CHANGELOG.md:17`, `spec.md:67,470,528`, `audit_roadmap.md:27,62,82` | 단기 문서 정합 충족, 복원 UI 모달은 Phase 6 정식 이관 |
| `IMP-F002` | Pass 1 | `Major` | **`Verified`** | `index.html:122`, `app.js:132,818-819,1141,1545,1565-1567,1615-1617,1894,2470`, `e2e.chrome.test.mjs:233,462,709` | `'Plain Text'` 통일 및 `'text/plain'` 마이그레이션 완료 |
| `IMP-F003` | Pass 1 | `Major` | **`Verified`** | `app.js:96,107-111,117-122,1929,1958,1981`, `e2e.chrome.test.mjs:564-580,639` | 5개국어 `isDefaultTabTitle()` 및 중복 `let` 정리 완료 |
| `IMP-F004` | Pass 1 | `Major` | **`Verified`** | `app.js:1359-1409,1511-1515,1641-1654`, `e2e.chrome.test.mjs:286-294,394-413` | `.modified` 조건부 `classList.toggle` 및 중복 저장 제거 |
| `IMP-F005` | Pass 1 | `Major` | **`Verified`** | `sw.js:4,13,26-27,34`, `app.js:2707-2716`, `sw.test.mjs:85-136`, `e2e.chrome.test.mjs:229,236` | `webmemo-v3.0.2`, `unpkg.com`/`privacy.html` 캐시, `localhost` SW 등록 |
| `IMP-F006` | Pass 1 | `Minor` | **`Verified`** | `app.js:2377-2380`, `e2e.chrome.test.mjs:601-606,644-645` | `Ctrl/Cmd + = / + / - / _` 글꼴 확대/축소 구현 |
| `IMP-F007` | Pass 1 | `Minor` | **`Verified`** | `app.js:2069-2084,2338-2351,2387-2392`, `e2e.chrome.test.mjs:608-615,646-649` | `requestFullscreen()`/`exitFullscreen()` + `msg-zen-exit` 연동 |
| `IMP-F008` | Pass 1 | `Minor` | **`Verified`** | `index.html:237`, `styles.css:1046-1050`, `static-contracts.test.mjs:47,102`, `e2e.chrome.test.mjs:542-559` | `--bg-hover` → `var(--btn-hover)` 수정 및 CSS 클래스 이관 |
| `IMP-F009` | Pass 1 | `Minor` | **`Verified`** | `app.js:151-612`(90키×5언어), `1035-1129`, `1721,1789,1819,2120,2471,2635,2718-2726`, `styles.css:447`, `sw.js:112`, `static-contracts.test.mjs:83-103` | 5개국어 90키 완전 동기화 (`README.md` 수치 표기는 `IMP-F014`) |
| `IMP-F010` | Pass 1 | `Minor` | **`Verified`** | `app.js:1062-1065`, `static-contracts.test.mjs:72` | `fileInput` 제거 및 `#search-status` 루프 외부 분리 |
| `IMP-F011` | Pass 1 | `Minor` | **`Verified`** | `static-contracts.test.mjs:71`, `app.js:1980-1991`, `IMPLEMENTATION_SUMMARY.md` §4 | `updateActiveTabContent` 제거 (`IMP-F014`에서 요약 잔재 일부 별도 추적) |
| `IMP-F012` | Pass 1 | `Major` | **`Verified`** | `app.js:660-661,2248,2667-2675,2691-2701`, `e2e.chrome.test.mjs:440-467` | `purifyHookRegistered` 1회 가드 및 양방향 토글 동기화 |
| `IMP-F013` | Pass 1 | `Info` | **`Verified`** | `spec.md:232-233,343-345,364,386-388` | 역방향 백필 및 정책 확정 반영 완료 |
| `DBG-F001` | Pass 2 | `Critical` | **`Verified`** | `app.js:654-1020,1359-1409,1641-1643,1943-1946,2015-2062,2682-2685`, `index.html:186-193`, `styles.css:940-988`, `spec.md:56,91,382-385`, `DESIGN_DECISIONS.md:113-119`, `LESSONS_LEARNED.md:83-87`, `e2e.chrome.test.mjs:241-392` | 5단계 아키텍처 전환(직렬 큐·시각 헬퍼 분리·재초기화 재시도·핸들 스트리핑·백그라운드 `a.click()` 전면 금지+포그라운드 배너·스냅샷 축소) 전 항목 구현·통과 |
| `DBG-F002` | Pass 2 | `Major` | **`Verified`** | `app.js:1359-1409,1641-1654`, `e2e.chrome.test.mjs:286-294,394-413` | `applyThemeVisual`/`applyFontSizeVisual` 분리 및 `.modified` 유지 |
| `DBG-F003` | Pass 2 | `Major` | **`Verified`** | `app.js:2227-2257,2652-2705`, `e2e.chrome.test.mjs:415-468` | `await initApp({ skipStorageLoad: true })` 및 양방향 토글 복원 |
| `DBG-F004` | Pass 2 | `Major` | **`Verified`** | `sw.js:4,7-57,100-118`, `app.js:2707-2716`, `sw.test.mjs` | `CACHE_NAME` 동기화, `unpkg.com` 포함, `event.waitUntil(cacheWrite)`, `localhost` 등록 |
| `DBG-F005` | Pass 2 | `Major` | **`Verified`** | `app.js:25-60`, `BUILD_GUIDE.md:88-96`, `static-contracts.test.mjs:53-60` | 9개 `esm.sh` 모듈 exact semver + `?deps=` 고정 |
| `DBG-F006` | Pass 2 | `Major` | **`Verified`** | `app.js:90-93,1920-1999,2476-2491,2718-2752`, `e2e.chrome.test.mjs:562-694` | `bootstrap()` `try/catch`+#boot-error, `handleSaveFile()` `boolean` 반환, `createTabId()` 유일성 (`#btn-confirm-save` 상태 덮어쓰기 세부는 `DBG-F010` 추적) |
| `DBG-F007` | Pass 2 | `Minor` | **`Verified`** | `app.js:96`(TDZ 해소), `1751,1754`(`() => ph.content`), `static-contracts.test.mjs:71-80`, `e2e.chrome.test.mjs:481-483,529` | 코드블록 `$$` 함수형 복원 및 7종 코드 위생 항목 수정 완료 |
| `DBG-F008` | Pass 2 | `Major` | **`Verified`** | `tests/static-contracts.test.mjs`, `tests/sw.test.mjs`, `tests/e2e.chrome.test.mjs` | 3종 회귀 테스트 구축 및 19/19 통과 (커버리지 보강점은 `DBG-F010`) |
| `DBG-F009` | Pass 2 | `Major` | **`Verified`** | `app.js:677-735`(`runtimeAdapters`), `2755-2828`(`window.WebMemo.getDiagnostics()` 등) | DI 어댑터 및 결정적 진단 심 구현 완료 |
| `SEC-F001` | Pass 3 | `Major` | **`Verified`** | `app.js:88,783-848,875,894,1028,1244,1412-1504,1650,1972,1985,2234`, `e2e.chrome.test.mjs:415-468` | `renderTabs()` DOM API 전환 + `sanitizeWorkspaceData()` + `CSS.escape()` + `Object.create(null)` (크기 상한은 `SEC-F011` 분리) |
| `SEC-F002` | Pass 3 | `Major` | **`Verified`** | `app.js:1378-1391,1663-1670,1777,1781-1784,1805-1815,1827-1835`, `index.html:27-29,40-47` | Mermaid `strict` + 지시어 차단, `DOMPurify@3.5.1` + `KaTeX@0.19.1` `trust: false` + SRI (SVG 소문자 `'a'` 훅은 `SEC-F010` 분리) |
| `SEC-F003` | Pass 3 | `Major` | **`Verified`** *(Accepted Risk 동반)* | `app.js:25-57`, `index.html:62-64`, `spec.md:496-498`, `BUILD_GUIDE.md:77-96` | `esm.sh` exact semver+`?deps=` 및 `@phosphor-icons/web` CSS+SRI 전환 (`esm.sh`/Google Fonts 무SRI 예외 §9 기록) |
| `SEC-F004` | Pass 3 | `Major` | **`Verified`** | `sw.js:4,7-57,91-107`, `sw.test.mjs:85-175` | `new URL()` 정확 `origin`/`hostname` allowlist, `isCacheableResponse()`, `event.waitUntil` |
| `SEC-F005` | Pass 3 | `Major` | **`Verified`** | `privacy.html:48-60,70-89`, `README.md:23,48,73,98,123`, `manifest.json:4` | 한/영 개인정보처리방침·5개국어 README·manifest 정직 고지 완료 |
| `SEC-F006` | Pass 3 | `Major` | **`Verified`** *(Accepted Risk 동반)* | `index.html:9-10,1-268`, `app.js:2707-2716`, `static-contracts.test.mjs:13-26`, `e2e.chrome.test.mjs:535-557` | `<meta>` CSP 적용, 인라인 `<script>`/`style` 0건 (`style-src 'unsafe-inline'` §9 기록) |
| `SEC-F007` | Pass 3 | `Minor` | **`Verified`** | `app.js:1201-1208,1338-1343,1448-1451,2093-2097,2236-2240,2263-2272,2283-2284,2303-2304,2585-2586,2608-2609` | `transactionFilter`, 한글 Vim/더블클릭/`#lang-select`/Undo·Redo/복원 확인 가드 구현 (저장 시 제목 변조는 `TAB-F007` 분리) |
| `SEC-F008` | Pass 3 | `Minor` | **`Verified`** | `app.js:1092-1100,1413,1787-1791,1817-1820,1842-1846,2718-2737` | `outerHTML` 0건, 비살균 템플릿 `innerHTML` 0건 (`innerHTML`은 살균된 프리뷰/SVG/수식 래퍼 3건만 존재) |
| `XPF-F001` | Cross-Pass | - | **`Verified`** | `spec.md:56,91,382-385`, `DESIGN_DECISIONS.md:113-119`, `LESSONS_LEARNED.md:83-87` | `DBG-F001` 해소 및 `DR-14` 문서 계약 선행 개정 일치 |
| `XPF-F002` | Cross-Pass | - | **`Verified`** | `DESIGN_DECISIONS.md:53-59`, `spec.md:83,499-502`, `app.js:1378-1391` | `DR-06` `strict` 전환 및 라이브러리 업그레이드/문서 동기화 일치 |
| `XPF-F003` | Cross-Pass | - | **`Verified`** *(Accepted Risk 동반)* | `privacy.html`, `README.md`, `index.html:62-64`, `app.js:25-57`, `sw.js:26-27` | 제3자 CDN 정직 고지안 채택 및 `unpkg`/SW 보완 완료 (§9 `Accepted Risks` 동반) |
| `XPF-F004` | Cross-Pass | - | **`Verified`** | `spec.md:53,66,94`(`DR-17`), `DESIGN_DECISIONS.md:128-133`, `tests/*` | 프로덕션 무번들러 유지 + 분리 회귀 테스트 및 DI 심 양립 완료 |
| `XPF-F005` | Cross-Pass | - | **`Verified`** | `app.js:91-93,783-848,1028,1412-1504,2234-2248,2667-2701` | `SEC-F001`+`IMP-F012`+`DBG-F003`+`DBG-F006` 단일 단위 통합 해소 |
| `XPF-F006` | Cross-Pass | - | **`Verified`** | `sw.js:4,18-57,87-118`, `app.js:2707-2716`, `sw.test.mjs` | `sw.js` `CACHE_NAME`+`unpkg.com`+`new URL()` allowlist+`localhost` 등록 통합 해소 |

### 3.2 Turn 1 §9 Needs Spec Clarification (7건) 확정 현황
1. **CDN 통신 정책 (`SEC-F005`, `XPF-F003`):** **`Verified`** — 제3자 CDN 정직 고지안 채택 (`privacy.html:54-60,79-89`, `README.md:23,48,73,98,123`).
2. **Mermaid `strict` 전환 (`SEC-F002`, `XPF-F002`):** **`Verified`** — `securityLevel: 'strict'` + `%%{init}%%` 보안 키 제거 확정 (`spec.md:83,499-502`, `DESIGN_DECISIONS.md:53-59`).
3. **ReadOnly 잠금 범위 (`SEC-F007`):** **`Verified`** — 본문+제목+구문 전체 불변으로 확정 (`spec.md:263,338,508`, `app.js:1201-1208,1448,2093,2265,2270`).
4. **복원 JSON 스키마 (`IMP-F013`, `SEC-F001`):** **`Verified`** — `sanitizeWorkspaceData()` 및 `confirm-restore` 확인 계약 확정 (`spec.md:386-388`, `app.js:783-848,2234-2240`).
5. **DropZone vs 파일 열기 확장자 (`IMP-F013`):** **`Verified`** — `fileOptions`(13종)와 DropZone(32종+닷파일/무확장자) 분리 유지 및 `'Plain Text'` fallback 확정 (`spec.md:232-233`).
6. **글꼴 단축키 & 젠 모드 Fullscreen (`IMP-F006`, `IMP-F007`):** **`Verified`** — 단축키 구현 및 `requestFullscreen()`/`exitFullscreen()`+CSS 폴백 확정 (`spec.md:362-363,529-530`).
7. **SW `localhost` 등록 & `APP_SHELL` (`IMP-F005`, `DBG-F004`):** **`Verified`** — `localhost`/`127.0.0.1` 등록 허용, `privacy.html` 포함, `screenshot-desktop.png` 스토어 전용 유지 (`spec.md:135,139`, `sw.js:13`, `app.js:2710`).

### 3.3 미해소·부분해소 및 이관 항목 요약
- **`IMP-F001` (`Deferred to Later Phase`):** 단기 문서 정합성(5개국어 `README.md`, `CHANGELOG.md`, `spec.md` §4·§18)은 해소되었으나, 로컬 타임머신(`webmemo_snapshots`) 사용자 열람·복원 모달 UI는 Phase 6로 정식 이관됨.
- **`SEC-F003` / `SEC-F006` / `XPF-F003` (`Verified` + `Accepted Risk` 동반):** 코드·문서 수정은 완료되었으나 Google Fonts CSS 무SRI, `esm.sh` 동적 import 무SRI, CSP `style-src 'unsafe-inline'` 트레이드오프 3건은 §9 `Accepted Risks`에 소유자·근거·만료/재검토 조건을 공식 등재해야 Gate에서 유지 가능함.
- **Turn 2 패치에서 드러난 미세 누수 및 심층 감사 신규 결함:** `SEC-F001` 크기 상한 부재(`SEC-F011`), `SEC-F002` SVG 소문자 `<a>` 훅 누락(`SEC-F010`), `DBG-F006` `#btn-confirm-save` 상태 덮어쓰기(`DBG-F010`), `SEC-F006` 인라인 제거 후 모달 위치 회귀(`TAB-F008`) 및 심층 감사 결함(`TAB-F001`~`14`, `MD-F001`~`09`)은 §4~§6에 상세 기록함.

---

## 4. Deep Dive #1: 탭 기능군 UI/UX 및 버그 상세 감사 (`TAB-F001` ~ `TAB-F014`)

7대 영역(① DnD vs DropZone 충돌, ② 레이아웃·오버플로·모바일 UX, ③ 탭 상태 격리 vs 전역 누출, ④ 탭 닫기·확인 모달·복구, ⑤ 이름 변경·파일 핸들 정합성, ⑥ 다중 드롭·단축키, ⑦ 접근성·포커스)을 정적 코드 및 E2E 기준으로 정밀 점검한 결과, **신규 결함 14건(`Critical` 1, `Major` 8, `Minor` 5)**을 식별하였다.

### 4.1 Deep Dive #1 이상 없는 검증 항목 (Verified Summary)

| 검증 항목 | 근거 (`file:line`) | 검증 결과 |
| --- | --- | --- |
| 탭 고유 ID 발급 및 복원 ID 재매핑 | `app.js:90-93, 808-815`, `tests/e2e.chrome.test.mjs:584-587` | `Verified` (연속 생성/드롭 시 충돌 없음) |
| 탭 DOM 렌더링·확인 모달 XSS 방어 | `app.js:1092-1100, 1412-1504`, `tests/e2e.chrome.test.mjs:415-468` | `Verified` (`innerHTML` 보간 0건, `CSS.escape` 적용) |
| 탭 전환 시 Undo History Bleed 차단 | `app.js:1610-1613`, `spec.md:80` (`DR-03`) | `Verified` (`EditorState.create()` 격리) |
| 탭 드래그 중 DropZone 오버레이 미오발동 | `app.js:2417` (`types.includes('Files')`) | `Verified` (탭 드래그는 `text/plain`만 설정) |
| 저장 확인 모달 취소/실패 시 탭 유지 | `app.js:2483-2488`, `tests/e2e.chrome.test.mjs:563-582` | `Verified` (`saved === false` 시 `closeTab` 미실행) |
| `closedTabs` 20개 FIFO 및 복원 시 초기화 | `app.js:1537-1538, 2247` | `Verified` |
| `Ctrl+PageUp`/`PageDown`, `Ctrl+Shift+T`, 5개국어 모달/툴팁 동기화 | `app.js:1042-1106, 2352-2369` | `Verified` |

---

## [TAB-F001] `document` capture `drop` 리스너의 `e.stopPropagation()`이 `.tab` 드래그 재정렬 `drop` 이벤트를 가로채 탭 순서 변경 불능

- Pass:
  - Debug
- Pattern: `DBG-001` (이벤트 전파 체인 결함)
- Area: 탭 드래그&드롭 재정렬 vs 파일 DropZone (`app.js`)
- Severity: `Critical`
- Status: `Needs Fix`
- Summary: `document.addEventListener('drop', ..., true)`가 캡처 단계에서 `e.stopPropagation()`을 무조건 호출하여 `.tab` 요소의 버블 단계 `drop` 리스너가 전혀 실행되지 않고, 외부 파일을 탭 위에 드롭할 경우 `.tab.drag-over` 클래스도 영구 잔류한다.
- Evidence:
  - `app.js:2428-2433, 2473`: `document.addEventListener('drop', async (e) => { e.preventDefault(); e.stopPropagation(); ... }, true);`
  - `app.js:1466-1495`: `tabEl.addEventListener('drop', ...)` (기본 버블 단계 바인딩) 및 `tabEl.addEventListener('dragover', ...)` (무조건 `.drag-over` 추가)
  - `spec.md:88` (`DR-11`): `drop` 캡처 `stopPropagation()` 기재
  - `tests/e2e.chrome.test.mjs`: 탭 DnD 재정렬 테스트 부재
- Expected: `.tab` 드래그 재정렬 시에는 `document` 파일 DropZone이 이벤트를 가로채지 않아 `.tab` 순서가 정상 변경되고, 외부 파일 드롭 시에는 `.tab.drag-over` 잔류 없이 파일만 열려야 한다.
- Actual: 탭을 다른 탭 위로 드래그해 드롭하면 캡처 단계 `document` 리스너가 `e.stopPropagation()`으로 이벤트를 차단한 뒤 `item.kind !== 'file'`로 조기 반환하므로 `tabEl`의 `drop` 리스너가 절대 호출되지 않는다. 또한 외부 파일을 `.tab` 위로 드래그 후 드롭하면 `tabEl`의 `dragover`가 붙인 `.drag-over`가 `drop`/`dragend` 미발화로 화면에 영구 잔류한다.
- Impact: 데스크톱 핵심 기능인 탭 드래그 순서 변경이 브라우저에서 완전히 작동 불능이며, 파일 드롭 후 탭 테두리 표시 오염이 남는다.
- Suggested Fix: 모듈 스코프 `draggingTabId`를 두고 `document` capture `drop` 진입 시 `!e.dataTransfer?.types?.includes('Files')` 또는 `draggingTabId !== null`이고 `e.target.closest('.tab')`이면 `stopPropagation()` 없이 즉시 반환하도록 수정한다. `tabEl` `dragover`도 `draggingTabId !== null`일 때만 `.drag-over`를 부여하고 `document` `drop` 종료 시 잔존 `.tab.drag-over`를 일괄 제거한다. `spec.md` §5 `DR-11` 및 §10.4도 동기화한다.
- Re-audit Method: Playwright/Chrome E2E에서 탭 2개를 드래그해 순서가 실제로 `appData.tabs`와 DOM에서 변경되는지, 외부 파일 드롭 시 `.tab.drag-over`가 0건인지 검증한다.
- Owner:
  - Coder
- Notes: `DR-11` 캡처 차단 도입 시 탭 DnD와의 상호작용 회귀 테스트가 없어 누락된 장애다(`XPF-F007`).

---

## [TAB-F002] `.tab` 좌→우 드래그 시 `border-left` 인디케이터-삽입 위치 불일치, 자식 요소 `dragleave` 깜빡임 및 터치 드래그 미지원

- Pass:
  - Implementation
- Pattern: `IMP-001` (UI-동작 계약 불일치)
- Area: 탭 드래그&드롭 시각 피드백 및 모바일 터치 지원 (`app.js`, `styles.css`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: 좌→우 드래그 시 실제 배열 삽입 위치(대상 탭 뒤)와 CSS `border-left` 인디케이터(대상 탭 앞)가 어긋나고, `dragleave`가 자식 요소 이동을 구분하지 못하며, 모바일 터치 드래그가 지원되지 않는다.
- Evidence:
  - `styles.css:342, 357-359`: `.tab { border: 1px solid transparent; }`, `.tab.drag-over { border-left: 2px solid var(--accent); }`
  - `app.js:1475-1495`: `dragleave` 내 `e.relatedTarget` 미확인, `splice(fromIdx, 1)` 후 `splice(toIdx, 0, moved)` 수행
- Expected: 드롭 예정 방향(앞/뒤)과 인디케이터 위치(`left`/`right`)가 일치하고, 탭 내부 자식 요소 이동 시 깜빡이지 않으며, 터치 환경에서도 탭 순서를 바꿀 수 있어야 한다.
- Actual: 좌→우 드래그(`fromIdx < toIdx`) 시 `toIdx` 탭 뒤에 삽입되는데 인디케이터는 `border-left`(앞)에 그려지며, `1px -> 2px` 테두리 변화로 1px 레이아웃 흔들림이 발생한다. 커서가 `.tab-title`/`.tab-close`로 진입할 때마다 `dragleave`가 발화하며, HTML5 `draggable`만 사용해 모바일 터치 재정렬이 불가하다.
- Impact: 사용자가 예상한 위치와 다른 곳에 탭이 놓이고 드래그 중 깜빡임이 발생하며, 모바일/태블릿에서는 탭 정리가 불가능하다.
- Suggested Fix: 포인터 X좌표 또는 `fromIdx < toIdx` 기준으로 `.drag-over-left`/`.drag-over-right`(`box-shadow: inset ...`)를 구분해 `splice` 인덱스를 일치시키고, `dragleave`에 `if (e.currentTarget.contains(e.relatedTarget)) return;` 가드를 추가한다. 터치 환경은 Pointer Events 기반 드래그 또는 탭 이동 보조 UI를 검토한다.
- Re-audit Method: 좌→우, 우→좌 드래그 각각에서 인디케이터 방향과 최종 `appData.tabs` 순서를 대조 검증한다.
- Owner:
  - Coder
- Notes: `TAB-F001` 수정과 함께 검증되어야 한다.

---

## [TAB-F003] 다수 탭(10~30개) 시 활성 탭 자동 `scrollIntoView` 부재 및 스크롤바 숨김으로 숨은 탭 인지·탐색 불가

- Pass:
  - Implementation
- Pattern: `IMP-001` (UI 탐색/상태 가시성 결함)
- Area: 탭바 오버플로 및 스크롤 UX (`styles.css`, `app.js`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: 탭이 가로 폭을 초과할 때 활성 탭으로 자동 스크롤되지 않아 새 탭/복구 탭/단축키 전환 탭이 화면 밖에 숨겨지고, 스크롤바·스크롤 버튼·휠 가로 스크롤이 모두 없어 숨은 탭을 인지·탐색하기 어렵다.
- Evidence:
  - `styles.css:319-329`: `.tabs { overflow-x: auto; scrollbar-width: none; }`, `.tabs::-webkit-scrollbar { display: none; }`
  - `styles.css:418-430`: `.add-tab`에 `flex-shrink: 0` 미지정
  - `app.js:1412-1515, 1565-1602, 2361-2369`: `renderTabs()`, `switchTab()`, `addTab()`, `undoCloseTab()`, `Ctrl+PageUp/PageDown` 어디에도 `scrollIntoView()` 호출 없음
- Expected: 활성 탭이 변경·생성·복구되면 해당 `.tab`이 즉시 뷰포트 안으로 스크롤되어야 하며, 숨겨진 탭이 있을 때 사용자가 이를 인지하고 마우스로 쉽게 스크롤할 수 있어야 한다.
- Actual: 10~30개 탭이 열려 오버플로된 상태에서 `Ctrl+N`, 파일 드롭, `Ctrl+Shift+T`, `Ctrl+PageUp/PageDown`을 실행해도 `.tabs`의 `scrollLeft`가 이동하지 않아 활성 탭이 화면 밖에 보이지 않는다. 스크롤바도 숨겨져 있고 휠 스크롤이나 좌/우 이동 버튼도 없다.
- Impact: 다중 문서 작업 시 현재 편집 중인 탭이 무엇인지 탭바에서 보이지 않고, 마우스만으로 숨은 탭으로 이동하기 어렵다.
- Suggested Fix: `renderTabs()`(또는 `switchTab()`) 끝에서 `.tab.active`에 `scrollIntoView({ block: 'nearest', inline: 'nearest' })`를 호출한다. `.add-tab`에 `flex-shrink: 0`을 추가하고, `.tabs`에 `wheel` 리스너(`scrollLeft += e.deltaY`) 및 오버플로 좌/우 화살표 또는 페이드 인디케이터를 제공한다.
- Re-audit Method: E2E에서 탭 20개 생성 후 1번↔20번 탭 전환 및 `addTab()` 시 `.tab.active`의 `getBoundingClientRect()`가 `#tab-container` 가시 범위 내에 위치하는지 검증한다.
- Owner:
  - Coder
- Notes: `designs.md` §5에 오버플로 UX 규칙 보강 필요.

---

## [TAB-F004] 모바일(`max-width: 768px`)에서 `.tab-close` 터치 타깃 축소(`18×18px`) 오터치 위험 및 `.add-tab` 높이 불일치

- Pass:
  - Implementation
- Pattern: `IMP-001` (모바일 반응형 UI/UX 결함)
- Area: 모바일 탭바 터치 타깃 및 레이아웃 (`styles.css`, `designs.md`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: 모바일 미디어 쿼리에서 `.toolbar button`은 `36×36px`로 확대한 반면 `.tab-close`는 오히려 `18×18px`로 축소해 오터치·탭 전환 실패 위험이 크고, `.add-tab`의 세로 박스 높이(`40px`)가 모바일 `.tab-bar`(`36px`)를 초과한다.
- Evidence:
  - `styles.css:1070-1074`: `.toolbar button { width: 36px; height: 36px; }`
  - `styles.css:1077-1093`: `@media (max-width: 768px)` 내 `.tab-bar { height: 36px; }`, `.tab { min-width: 90px; padding: 0 8px; }`, `.tab-close { width: 18px; height: 18px; }`
  - `styles.css:418-425`: `.add-tab { width: 28px; height: 28px; margin: 6px 4px; }` (총 높이 40px)
  - `designs.md:130-131`
- Expected: 모바일에서 탭 닫기·추가·복구 버튼은 최소 터치 타깃(≥24~32px)을 확보하고 탭 선택 영역을 침범하지 않으며, `.tab-bar` 높이(`36px`) 내에 정합하게 배치되어야 한다.
- Actual: `.tab` `min-width: 90px`에서 패딩과 간격을 빼면 제목 영역이 약 48px만 남고 `18×18px` `.tab-close`가 바로 인접해 터치 시 탭 전환 대신 실수로 탭이 즉시 닫히기 쉽다. `.add-tab`도 `28px + 6px*2 = 40px`로 `36px` `.tab-bar`를 초과한다.
- Impact: 모바일 사용자가 비수정 탭을 전환하려다 즉시 닫아버리거나 닫기 버튼을 정확히 누르지 못하는 사용성 저하가 발생한다.
- Suggested Fix: 모바일에서 `.tab` `min-width`를 `112px` 이상으로 조정하고 `.tab-close` 터치 영역을 `28×28px`(또는 비활성 탭에서는 닫기 버튼 숨김 후 활성 탭만 노출)으로 확대한다. 모바일 `.add-tab`은 `width: 32px; height: 32px; margin: 2px;`로 `.tab-bar` 높이에 맞춘다.
- Re-audit Method: 375×812 뷰포트에서 `.tab-close` 및 `.add-tab` `getBoundingClientRect()` 크기와 `.tab-bar` 경계 이탈 여부를 측정한다.
- Owner:
  - Architect / Coder
- Notes: `designs.md` §5 레이아웃 수치표와 함께 갱신 필요.

---

## [TAB-F005] 전역 `appData.markdownMode` 상태 누출로 탭 전환 시 코드 깨짐 및 `#lang-select` 전환 시 `#md-toc` 잔류 버그

- Pass:
  - Debug
- Pattern: `DBG-001` (전역/탭 상태 격리 실패 및 DOM 정리 누락)
- Area: 마크다운 모드 탭별 격리 및 `#md-toc` 동기화 (`app.js`, `spec.md`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `markdownMode`가 탭별 상태가 아닌 전역 `appData.markdownMode`로 관리되고 `loadActiveTabContent()`가 이를 탭 언어와 동기화하지 않아 `.md` 탭에서 일반 코드 탭으로 전환 시 코드가 마크다운으로 깨져 렌더링되며, `#lang-select`로 비마크다운 언어를 선택하면 `#md-toc`가 숨겨지지 않고 잔류한다.
- Evidence:
  - `app.js:141`: `markdownMode: false` (전역)
  - `app.js:1166-1175`: `autoDetectSyntax()`에서 `.md`/`.markdown` 여부에 따라 전역 `appData.markdownMode` 덮어쓰기
  - `app.js:1540-1561`: 마지막 `.md` 탭 닫기 시 `lang: 'Plain Text'` 새 탭을 만들지만 `appData.markdownMode` 미초기화
  - `app.js:1604-1661`: `loadActiveTabContent()`가 `appData.markdownMode`·`#btn-markdown`·`#preview` 동기화 없이 `updateMarkdownPreview()` 호출
  - `app.js:2108-2117`: `langSelect` `change` 이벤트 `else` 분기에서 `preview.classList.add('hidden')`만 수행하고 `updateMarkdownPreview()` / `tocEl.classList.add('hidden')` 누락
- Expected: 각 탭의 마크다운 프리뷰 상태가 탭 전환 시 해당 탭(또는 탭별 `markdownMode`)에 맞게 전환되어 코드 탭에 프리뷰가 누출되지 않아야 하며, 비마크다운 언어로 전환 시 `#preview`와 `#md-toc`가 함께 숨겨져야 한다.
- Actual: `.md` 탭을 본 뒤 `.js`/`.html`/`.py`/`Plain Text` 탭으로 전환하거나 마지막 `.md` 탭을 닫으면 우측 50% `#preview`가 열린 채 소스 코드가 HTML/Markdown/KaTeX로 파싱되어 깨져 보인다. 또한 `#lang-select`에서 `Markdown`→`Python`으로 변경하면 `#preview`는 숨겨지지만 이전 마크다운의 `#md-toc` 패널이 우측에 그대로 남는다.
- Impact: 다중 언어 탭 작업 시 화면 공간 50%가 깨진 프리뷰로 점유되거나 고아 `#md-toc` 패널이 화면을 가린다.
- Suggested Fix: `TabItem`에 `markdownMode?: boolean`을 두어(미지정 시 `lang === 'Markdown'` 기반 기본값) `loadActiveTabContent()`에서 `#btn-markdown`, `#preview`, `updateMarkdownPreview()`를 일관되게 동기화한다. 단기적으로 `langSelect` `else` 분기(`app.js:2113-2117`)와 `closeTab` 마지막 탭 초기화에도 `updateMarkdownPreview()`(및 `markdownMode = false`)를 즉시 반영한다.
- Re-audit Method: `.md` 탭과 `.js` 탭을 번갈아 전환하며 `#preview`/`#md-toc` 가시성, `#lang-select`로 `Markdown`→`Python` 전환 시 `#md-toc.hidden` 여부를 E2E로 확인한다.
- Owner:
  - Architect / Coder
- Notes: `spec.md` §11.1 `TabItem`/`AppData` 계약 변경이 수반되므로 문서 선갱신이 필요하다(`XPF-F010`).

---

## [TAB-F006] 탭 전환·생성·닫기 시 커서/선택영역·Undo 히스토리·프리뷰 스크롤 소실 및 일부 경로 `scrollTop` 미저장

- Pass:
  - Implementation
- Pattern: `IMP-001` (`DR-03` 구현 트레이드오프 및 누락 경로)
- Area: 탭별 편집 상태 보존 (`app.js`, `spec.md`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: `switchTab()`만 `scrollTop`을 저장할 뿐 커서/선택영역·Undo 히스토리·프리뷰 스크롤은 탭 전환마다 소실되며, `addTab()`·`closeTab()`·`undoCloseTab()` 경로는 이탈 탭의 `scrollTop` 저장마저 누락되고 검색 모달의 `#search-status`도 초기화되지 않는다.
- Evidence:
  - `app.js:1506-1515`: `switchTab()`에서 `currentTab.scrollTop = cm.scrollDOM.scrollTop`만 저장
  - `app.js:1533-1602`: `closeTab()`, `addTab()`, `undoCloseTab()`에서 현재 활성 탭 `scrollTop` 미저장
  - `app.js:1605-1613, 1656-1660`: `EditorState.create({ doc, extensions })` 매번 재생성 (선택영역·Undo 소실), `requestAnimationFrame`으로 `scrollTop`만 복원
  - `spec.md:80` (`DR-03`)
- Expected: 다른 탭으로 전환하거나 새 탭을 열었다 돌아와도 커서 위치, 선택 영역, 스크롤 위치, 검색 상태 UI가 일관되게 유지/정리되어야 한다.
- Actual: 탭 복귀 시 스크롤은 복원되지만 커서가 `Ln: 1 | Col: 1`로 초기화되어 키 입력 순간 1행으로 스크롤이 점프하며, 탭별 Undo/Redo 히스토리가 매번 초기화된다. 활성 탭을 닫았다 `undoCloseTab()`으로 복구하면 닫기 직전 `scrollTop`이 저장되지 않아 0으로 돌아가고, 열린 `#search-modal`의 `#search-status`에 이전 탭 매치 수(`"N / M"`)가 남는다.
- Impact: 긴 문서에서 탭을 오가며 작업할 때 편집 위치 맥락과 실행 취소 이력이 끊어진다.
- Suggested Fix: 활성 탭 이탈 공통 헬퍼(`saveActiveTabViewState()`)를 만들어 `switchTab`/`addTab`/`closeTab`/`undoCloseTab`에서 `scrollTop`과 `selection`(`anchor`/`head`)을 함께 저장·복원하고, 메모리 내 `Map<tabId, EditorState>` 캐시로 탭별 Undo 히스토리를 보존한다(`DR-03` 목적 유지). `loadActiveTabContent()`에서 `#search-status`도 빈 문자열로 초기화한다.
- Re-audit Method: 탭 A 50행 편집·커서 이동 후 탭 B 생성/전환→탭 A 복귀 시 `selection.main.head`, `scrollTop`, `undo(cm)` 가능 여부를 E2E로 검증한다.
- Owner:
  - Architect / Coder
- Notes: `EditorState` 캐시 도입 시 `closeTab`에서 캐시 정리(또는 `closedTabs` 제한 내 유지) 및 `restore` 시 전체 초기화가 필요하다.

---

## [TAB-F007] 긴 탭 제목 말줄임 시 `.tab-title.modified::after` (`*`) 잘림 및 `readonly` 탭 저장 시 제목·구문 변조 우회

- Pass:
  - Implementation
- Pattern: `IMP-001` (시각 상태 표시 및 `ReadOnly` 계약 위반)
- Area: 탭 상태 배지(`.modified`, `.readonly`) 및 저장 가드 (`styles.css`, `app.js`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: `.tab-title`에 `text-overflow: ellipsis`와 `::after { content: " *"; }`가 함께 걸려 긴 파일명에서 미저장 표시(`*`)가 잘려 보이지 않으며, `readonly` 기본 제목 탭을 `Ctrl+S`로 저장할 때 제목과 언어가 변경된다.
- Evidence:
  - `styles.css:382-392`: `.tab-title { overflow: hidden; text-overflow: ellipsis; }`, `.tab-title.modified::after { content: " *"; }`
  - `app.js:1422-1427`: 단일 `span.tab-title` 사용
  - `app.js:1928-1939`: `handleSaveFile()`에서 `activeTab.readonly` 검사 없이 `isDefaultTabTitle` 프롬프트로 `activeTab.title = suggestedName`, `autoDetectSyntax(suggestedName)` 실행
  - `spec.md:263`: `readonly` ("본문·제목·구문 언어 모두 불변")
- Expected: 파일명 길이와 무관하게 미저장(`*`)·읽기전용(`🔒`) 표시가 항상 보여야 하며, `readonly` 탭은 저장 시에도 제목/구문 언어 메타데이터가 무단 변경되지 않아야 한다.
- Actual: 제목이 `max-width: 200px`(모바일 `90px`)를 초과해 `...`으로 줄어들면 `::after`의 `*`가 함께 잘려 미저장 여부를 알 수 없다. 또한 기본 이름 탭에 `readonly`를 켠 뒤 `Ctrl+S`를 누르면 파일명 프롬프트가 뜨며 `tab.title`과 `tab.lang`이 바뀐다.
- Impact: 사용자가 수정된 탭을 저장된 탭으로 오인해 닫기 전까지 변경 사실을 놓치거나, 잠긴 탭의 제목·구문이 의도치 않게 바뀐다.
- Suggested Fix: `.tab` 내부에 말줄임 대상 `<span class="tab-title">`와 별도 `<span class="tab-dirty-indicator" aria-hidden="true">*</span>`(`flex-shrink: 0`)를 분리하고, `handleSaveFile()`에서 `activeTab.readonly`이면 탭 제목/언어 변조 대신 안내 또는 별도 사본 저장만 허용하도록 보강한다.
- Re-audit Method: 40자 이상 파일명 탭 편집 후 `*` 요소의 `offsetWidth > 0` 및 가시성, `readonly` 기본 탭 `Ctrl+S` 시 `tab.title`/`tab.lang` 불변 여부를 검증한다.
- Owner:
  - Coder
- Notes: 없음.

---

## [TAB-F008] `#confirm-modal` 백드롭 부재·우상단 고정·`Escape` 닫기 미구현 및 저장 비동기 중 `pendingCloseTabId` 경합

- Pass:
  - Debug
- Pattern: `DBG-001` (모달 상태 제어 및 키보드/디자인 드리프트)
- Area: 미저장 탭 닫기 확인 모달 (`index.html`, `styles.css`, `app.js`, `designs.md`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `#confirm-modal`에 배경 차단 백드롭과 `Escape` 닫기 핸들러가 없고, `SEC-F006` 인라인 스타일 제거 후 `.search-modal` 좌표(`top: 10px; right: 20px`)를 그대로 상속해 우상단에 뜨며, 비동기 저장 중 `pendingCloseTabId`가 늦게 초기화되어 경합 여지가 있다.
- Evidence:
  - `index.html:229-239`: `.editor-wrapper` 내부에 백드롭 없이 `<div id="confirm-modal" class="search-modal confirm-modal hidden">` 배치
  - `styles.css:829-838, 1004-1009`: `.search-modal { position: absolute; top: 10px; right: 20px; width: 320px; }` 상속
  - `designs.md:86`: `#confirm-modal` 위치가 `absolute (인라인 오버라이드)`로 기록되어 현행 CSS와 불일치
  - `app.js:2338-2344`: 젠 모드 `Escape` 가드는 존재하나 `#confirm-modal` 자체를 닫는 `Escape` 리스너 전무
  - `app.js:2476-2491`: `#btn-confirm-save`가 `document.getElementById('confirm-modal').classList.add('hidden')` 후 `await handleSaveFile(false)` 완료 뒤에야 `pendingCloseTabId = null` 수행
- Expected: 확인 모달이 열리면 화면 중앙에 모달 백드롭과 함께 표시되어 뒤쪽 에디터·탭바 상호작용을 차단하고 `Escape` 키로 취소할 수 있어야 하며, 비동기 저장 중에도 상태 변수가 안전하게 격리되어야 한다.
- Actual: 모달이 우상단 구석에 뜨고 백드롭이 없어 뒤쪽 에디터 편집, 다른 탭 전환, 워크스페이스 복원이 모두 가능하며 `Escape` 키를 눌러도 모달이 닫히지 않는다. 또한 `showSaveFilePicker` 대기 중 다른 닫기 모달이 열리면 선행 저장 완료 시 `pendingCloseTabId = null`이 후행 모달 상태를 덮어쓸 수 있다.
- Impact: 키보드 사용자/모바일 사용자가 확인 모달을 쉽게 인지·취소하지 못하고, 모달 오픈 중 백그라운드 탭 상태가 변조될 수 있다.
- Suggested Fix: `#confirm-modal`을 최상위 백드롭 래퍼(`.modal-backdrop`, `position: fixed; inset: 0; z-index: 2000`) 안의 중앙 정렬 다이얼로그로 이동하고, `Escape` 키로 `#btn-confirm-cancel` 동작을 실행한다. `#btn-confirm-save`는 `const targetId = pendingCloseTabId; pendingCloseTabId = null;`을 `await` 이전에 소비하고 저장 진행 중 중복 닫기 요청을 차단한다. `designs.md` §3도 갱신한다.
- Re-audit Method: 모달 오픈 시 백드롭 클릭/배경 탭 클릭 차단, `Escape` 키로 모달 닫힘 및 `pendingCloseTabId === null` 확인, 모달 중앙 좌표 검증을 수행한다.
- Owner:
  - Coder
- Notes: Turn 1 `SEC-F006`으로 인라인 중앙 정렬 스타일이 제거되면서 발생한 회귀(디자인 드리프트)를 포함한다(`XPF-F008`, `DBG-F010`).

---

## [TAB-F009] `#btn-undo-tab` 비활성 시각 상태 부재 및 단일 빈 탭 닫기 시 `closedTabs` 스택 오염

- Pass:
  - Implementation
- Pattern: `IMP-001` (CTA 상태 피드백 불일치)
- Area: 닫은 탭 복구 버튼 및 마지막 탭 닫기 동작 (`index.html`, `styles.css`, `app.js`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: `closedTabs`가 비어 있어도 `#btn-undo-tab`이 활성 버튼처럼 표시되며, 마지막 1개 남은 수정 없는 빈 기본 탭을 닫으면 빈 탭이 `closedTabs`에 적재되어 기존 복구 이력을 밀어낸다.
- Evidence:
  - `index.html:180-182`: `<button id="btn-undo-tab" class="add-tab" ...>`
  - `styles.css:418-435`: `.add-tab`에 `:disabled` / `[aria-disabled="true"]` 스타일 없음
  - `app.js:1533-1602, 2247`: `btnUndoTab.disabled` 제어 로직 없음, `closeTab()`이 `appData.tabs.length === 1`일 때도 무조건 `closedTabs.push({ ...tabToClose })` 실행
- Expected: 복구할 탭이 없을 때 `#btn-undo-tab`은 비활성 상태로 명확히 구분되어야 하며, 내용이 전혀 없는 초기 빈 마지막 탭 닫기는 복구 스택을 오염시키지 않아야 한다.
- Actual: 앱 초기 구동 직후나 모든 탭을 복구한 뒤에도 복구 버튼이 활성 스타일과 호버 반응을 보이고 클릭 시에야 `"복구할 탭이 없습니다"`를 출력한다. 또한 마지막 빈 기본 탭 `x`를 여러 번 누르면 빈 탭들이 `closedTabs`를 채운다.
- Impact: 사용자가 복구 가능 여부를 즉시 알기 어렵고, 무의미한 빈 탭 이력이 `closedTabs` 최대 20개 한도를 소모한다.
- Suggested Fix: `syncUndoTabState()`를 추가해 `initApp`, `closeTab`, `undoCloseTab`, 백업 복원 시 `btnUndoTab.disabled = closedTabs.length === 0`을 반영하고 `.add-tab:disabled { opacity: 0.35; cursor: default; }`를 추가한다. 마지막 탭이 `content === '' && !isModified && !handle`이면 `closedTabs`에 push하지 않는다.
- Re-audit Method: 부팅 직후 `btnUndoTab.disabled === true`, 탭 닫기 후 `false`, 복구 후 `true` 전환과 빈 마지막 탭 닫기 시 `closedTabs` 길이 불변을 확인한다.
- Owner:
  - Coder
- Notes: 없음.

---

## [TAB-F010] 비활성 탭 `dblclick` 이름 변경 불가(DOM 재생성), `.tab-close` 더블클릭 간섭 및 `window.prompt()` 한계

- Pass:
  - Debug
- Pattern: `DBG-001` (DOM 생명주기 충돌 및 UX 결함)
- Area: 탭 이름 변경 인터랙션 (`app.js`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: 비활성 탭을 더블클릭하면 첫 번째 `click`의 `switchTab()` → `renderTabs()`가 해당 `.tab` DOM을 파괴·재생성해 `dblclick`이 발화하지 않으며, `.tab-close` 더블클릭 제외 가드가 누락되고 `window.prompt()`가 테마·PWA·파일명 검증 측면에서 제약을 유발한다.
- Evidence:
  - `app.js:1440-1463`: `click` 리스너(`1441`)에는 `if (e.target.closest('.tab-close')) return;`가 있으나 `dblclick` 리스너(`1446`)에는 없음; `1453` `prompt(t('prompt-rename'), currentName)`; `1455` 문자 정제 미수행
  - `app.js:1413, 1512`: `switchTab()`이 `renderTabs()`를 호출해 `tabContainer.textContent = ''`로 모든 탭 노드를 교체
- Expected: 비활성 탭이든 활성 탭이든 더블클릭 시 즉시 이름 변경이 시작되어야 하고, 닫기 버튼 영역 더블클릭에는 이름 변경이 반응하지 않아야 하며, 인라인 입력으로 금지문자·테마 일관성을 보장해야 한다.
- Actual: 비활성 탭을 더블클릭하면 탭만 전환될 뿐 이름 변경 창이 뜨지 않는다(이미 활성인 탭에서만 동작). 반대로 미저장 탭의 `x` 근처를 빠르게 두 번 클릭하면 `#confirm-modal` 위에 `window.prompt()`가 열릴 수 있으며, `prompt()`에 `/`·`:` 등 파일명 금지문자를 입력해도 그대로 `tab.title`에 들어가 `showSaveFilePicker` 시 예외 위험이 있다.
- Impact: 사용자가 탭 이름을 바꾸려고 비활성 탭을 더블클릭해도 반응하지 않아 버그로 인지한다.
- Suggested Fix: `switchTab()`에서는 전체 DOM 재렌더링 대신 `.tab.active` 클래스만 교체해 더블클릭 대상 DOM을 유지하고, `dblclick` 최상단에 `if (e.target.closest('.tab-close')) return;`을 추가한다. `window.prompt()`는 탭 내 인라인 `<input>` 편집(Enter 확정/Esc 취소) 및 OS 금지문자 정제로 대체하는 것을 권장한다.
- Re-audit Method: 비활성 탭에 연속 `dblclick` 디스패치 시 이름 변경 UI가 정상 진입하는지, `.tab-close` 더블클릭 시 진입하지 않는지 검증한다.
- Owner:
  - Coder
- Notes: 없음.

---

## [TAB-F011] `tab.handle` 연결 탭 이름 변경 시 `tab.title`과 `handle.name` 괴리 및 비활성 탭 구문 강조 미동기화

- Pass:
  - Implementation
- Pattern: `IMP-001` (파일 핸들-메타데이터 무결성 괴리)
- Area: 탭 이름 변경과 File System Access API 정합성 (`app.js`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: 디스크 파일(`tab.handle`)이 연결된 탭의 이름을 변경해도 `tab.handle`이 유지되어 `Ctrl+S` 시 기존 디스크 파일이 새 탭 이름과 무관하게 덮어써지며, 비활성 탭 이름 변경 시에는 `tab.lang` 구문 강조가 갱신되지 않는다.
- Evidence:
  - `app.js:1454-1461`: `tab.title = newName.trim()` 실행 시 `tab.handle` 미초기화 및 `if (tab.id === appData.activeTabId)`일 때만 `autoDetectSyntax(tab.title)` 호출
  - `app.js:1948-1979`: `handleSaveFile(false)`에서 `handle` 존재 시 `!saveAs`면 기존 `handle`에 그대로 쓰고 `autoDetectSyntax(handle.name)`을 실행하나 `activeTab.title`은 `handle.name`으로 되돌리지 않음
- Expected: 파일 핸들과 연결된 탭 이름을 바꾸면 핸들을 분리(새 파일로 저장 유도)하거나 디스크 파일명과 일치 상태를 유지해야 하며, 확장자 변경 시 활성/비활성 여부와 무관하게 `tab.lang`이 동기화되어야 한다.
- Actual: `a.js`(`handle` 연결)의 탭 이름을 `b.md`로 변경한 뒤 `Ctrl+S`를 누르면 사용자 기대(`b.md` 저장)와 달리 디스크의 `a.js`가 덮어써지고, 탭 제목은 `b.md`인데 구문 강조는 `JavaScript`로 되돌아가는 모순 상태가 된다.
- Impact: 사용자가 다른 이름으로 분리했다고 믿고 수정한 내용이 원본 디스크 파일을 의도치 않게 덮어쓰는 데이터 손실 위험이 있다.
- Suggested Fix: `tab.handle`이 있고 `newName.trim() !== tab.handle.name`이면 `tab.handle = null`, `tab.isModified = true`로 분리하여 다음 저장 시 `showSaveFilePicker(suggestedName: newName)`가 열리도록 한다(또는 핸들 연결 탭 이름 변경 차단/경고). 또한 비활성 탭 이름 변경 시에도 확장자 기반 `tab.lang` 감지 헬퍼를 호출한다.
- Re-audit Method: `handle`이 있는 탭 이름 변경 후 `tab.handle === null` 여부(또는 분리 안내) 및 `a.txt`→`b.py` 변경 시 `tab.lang === 'Python'` 반영 여부를 검증한다.
- Owner:
  - Architect / Coder
- Notes: 데이터 무결성 보호 관점에서 P1 수정 권고.

---

## [TAB-F012] 다중 파일 드롭 시 비동기 루프 내 `DataTransferItemList` 만료 위험, N배수 렌더/저장 스래싱 및 중복 파일·초기 빈 탭 UX

- Pass:
  - Debug
- Pattern: `DBG-001` (비동기 이벤트 수명주기 오류 및 성능/상태 관리)
- Area: 다중 파일 드롭 · 파일 열기 · 초기 빈 탭 (`app.js`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `drop` 핸들러가 `for` 루프 안에서 `await` 후 다음 `e.dataTransfer.items[i]`를 읽어 다중 파일 드롭 시 2번째 파일부터 유실될 수 있고, 파일마다 `addTab()`이 전체 렌더·CM6 재생성·저장을 N번 반복하며, 동일 파일 중복 열기 방지 및 초기 빈 탭 대체가 없다.
- Evidence:
  - `app.js:2439-2472`: `for (let i = 0; i < items.length; i++)` 내 `await item.getAsFileSystemHandle()`, `await handle.getFile()`, `await file.text()`, `addTab(...)` 순차 실행
  - `app.js:1565-1588`: `addTab()` 호출마다 `renderTabs()`, `loadActiveTabContent()`, `autoDetectSyntax()`, `saveToStorage()` 실행
  - `app.js:1888-1918`: `handleOpenFile()`도 단일 선택(`const [handle]`) 및 중복 핸들 검사 없음
- Expected: `drop` 이벤트 동기 구간에서 모든 `DataTransferItem`을 먼저 추출한 뒤 일괄 로드해 마지막 1회만 DOM·에디터·스토리지를 갱신해야 하며, 이미 열린 동일 파일(`handle.isSameEntry`)은 중복 탭 대신 기존 탭을 활성화해야 한다.
- Actual: 첫 `await` 이후 브라우저가 `e.dataTransfer.items`를 비우면 후속 파일이 누락될 위험이 있으며, 20개 파일 드롭 시 최소 20회의 CM6 `EditorState.create()`·마크다운 파싱·탭바 전체 재구축·저장 큐 트리거가 연쇄 발생한다. 또한 동일 파일을 다시 드롭/오픈하면 동일 `handle`을 가진 중복 탭이 생기고, 초기 빈 기본 탭(`"새 문서 1"`)도 닫히지 않고 남는다.
- Impact: 다중 파일 드롭의 신뢰성 저하, 대량 드롭 시 UI 멈춤, 동일 파일 이중 편집 후 한쪽 저장 시 타방 편집 덮어쓰기 위험이 있다.
- Suggested Fix: `drop` 진입 시 동기 루프로 `items`의 `getAsFileSystemHandle()` 프로미스(미지원 시 `getAsFile()`)를 배열로 수집한 뒤 `Promise.all`로 읽고, `addTabsBatch()`로 탭 목록에 추가 후 마지막에 1회만 `renderTabs()`/`loadActiveTabContent()`/`saveToStorage()`를 호출한다. `handle.isSameEntry`로 이미 열린 탭은 전환만 수행하고, 초기 상태의 수정 없는 빈 기본 탭은 첫 파일 오픈 시 대체(또는 명세화)한다.
- Re-audit Method: 5개 이상의 다중 파일 `DataTransfer` 드롭 테스트에서 모든 파일이 누락 없이 열리고 `saveCycleCount`가 1회만 증가하는지 검증한다.
- Owner:
  - Coder
- Notes: 없음.

---

## [TAB-F013] 탭 닫기 단축키(`Alt+W` / PWA `Ctrl+W`) 및 마우스 중간 버튼(`auxclick`) 탭 닫기 미지원

- Pass:
  - Implementation
- Pattern: `IMP-001` (표준 데스크톱 탭 조작성 갭)
- Area: 탭 닫기 단축키 및 마우스 제스처 (`app.js`, `spec.md`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: `Ctrl+Shift+T` 복구 및 `Ctrl+PageUp/PageDown` 전환 단축키는 존재하나 키보드 탭 닫기 단축키와 `.tab` 마우스 중간 버튼 클릭 닫기가 구현되어 있지 않다.
- Evidence:
  - `app.js:1412-1504`: `renderTabs()`에 `auxclick` / `mousedown(button===1)` 리스너 없음
  - `app.js:2336-2383`: `keydown` 전역 리스너에 닫기 단축키 없음
  - `spec.md:351-365`: §11.6 단축키 계약에도 탭 닫기 단축키 미기재
- Expected: 마우스 중간 버튼 클릭으로 탭을 닫을 수 있어야 하며, 브라우저 기본 `Ctrl+W`(탭 창 닫기)와 충돌하지 않는 보조 닫기 단축키(`Alt+W`, 또는 `display-mode: standalone` PWA 한정 `Ctrl+W`)가 제공되어야 한다.
- Actual: 탭을 닫으려면 좁은 `.tab-close` 버튼을 직접 클릭해야만 한다.
- Impact: 키보드 중심 사용자 및 다수 탭 정리 시 조작 효율이 떨어지고, 작은 닫기 버튼 의존도가 높아진다.
- Suggested Fix: `tabEl`에 `auxclick`(`e.button === 1` → `e.preventDefault(); requestCloseTab(tab.id);`) 및 중클릭 오토스크롤 억제(`mousedown button === 1`)를 추가하고, `spec.md` §11.6에 `Alt+W`(및 PWA standalone 조건부 `Ctrl+W`) 추가 여부를 확정한다.
- Re-audit Method: `.tab`에 `auxclick({ button: 1 })` 및 지정 단축키 이벤트 디스패치 시 `requestCloseTab()` 호출 여부를 E2E로 검증한다.
- Owner:
  - Architect / Coder
- Notes: 일반 브라우저 탭의 `Ctrl+W`는 브라우저 정책상 `preventDefault()`가 불가하므로 `Alt+W` 병행을 권장한다.

---

## [TAB-F014] 탭바·모달 ARIA 시맨틱(`tablist`/`tab`/`dialog`)·키보드 내비게이션·`.tab-close` `aria-label` 및 `:focus-visible` 전면 부재

- Pass:
  - Implementation
- Pattern: `IMP-001` (웹 접근성 WCAG 2.1 A/AA 미준수)
- Area: 탭바 및 모달 접근성(A11y) / 키보드 포커스 (`index.html`, `styles.css`, `app.js`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: 탭바와 탭이 시맨틱 ARIA 역할(`tablist`/`tab`/`aria-selected`)과 `tabindex` 없이 비접근 `div`로 구현되어 키보드로 탭 전환이 불가하고, `.tab-close`에 `aria-label`이 없으며, `styles.css` 전체에 `:focus-visible` 포커스 표시가 전무하다.
- Evidence:
  - `index.html:173-183`: `<div id="tab-container" class="tabs">`에 `role="tablist"`·`aria-label` 부재, `#btn-add-tab`/`#btn-undo-tab`에 `aria-label` 부재
  - `index.html:230-239`: `#confirm-modal`에 `role="dialog"`, `aria-modal="true"`, `aria-labelledby` 부재
  - `app.js:1416-1435`: `div.tab`에 `role="tab"`, `aria-selected`, `tabindex`, 방향키 핸들러 부재; `button.tab-close`에 `aria-label`·`title` 부재 및 아이콘 `aria-hidden="true"` 부재
  - `styles.css:237-241, 299, 901`: `.theme-selector select { outline: none; }`, 숨긴 체크박스 포커스 링 부재, 전체 CSS 내 `:focus-visible` 0건
- Expected: WAI-ARIA Tabs 패턴(`role="tablist"`, `role="tab"`, `aria-selected`, roving `tabindex`, `ArrowLeft`/`ArrowRight`/`Home`/`End`)을 준수하고, 모든 아이콘 버튼에 `aria-label`을 제공하며, `:focus-visible` 아웃라인이 전 테마에서 명확히 보여야 한다.
- Actual: 키보드 `Tab` 이동 시 탭 본체는 건너뛰고 레이블 없는 `button.tab-close`로 포커스가 이동해 스크린 리더가 `"button"`으로만 읽으며, `Enter` 키 입력 시 탭 전환 대신 탭이 닫힌다. 툴바·탭바·셀렉트·토글 스위치 모두 키보드 포커스 링이 보이지 않는다.
- Impact: 키보드 전용 사용자 및 보조기기(스크린 리더) 사용자가 탭 전환·모달 조작·툴바 탐색을 정상적으로 수행할 수 없다.
- Suggested Fix: `#tab-container`에 `role="tablist"`, `.tab`에 `role="tab"`·`aria-selected`·roving `tabindex`·방향키 전환을 구현하고, `.tab-close`에 다국어 `aria-label`(`닫기: {title}`)과 `<i aria-hidden="true">`를 적용한다. `#confirm-modal`에 `role="dialog"`, `aria-modal="true"`, 포커스 진입/트랩을 추가하고, `styles.css` 전반에 `2px solid var(--accent)` 기반 `:focus-visible` 규칙을 추가한다.
- Re-audit Method: DOM 속성(`role`, `aria-selected`, `tabindex`, `aria-label`) 정적·런타임 검증 및 Tab/Arrow 키보드 내비게이션 E2E 테스트를 수행한다.
- Owner:
  - Coder
- Notes: `designs.md` §11 접근성 항목에도 탭바/모달 ARIA 및 `:focus-visible` 기준을 추가해야 한다.

---

## 5. Deep Dive #2: 마크다운 · 수식(KaTeX) · Mermaid · TOC UI/UX 상세 감사 (`MD-F001` ~ `MD-F009`)

7대 영역(① GFM CSS/테마 가독성, ② 레이아웃·모바일·인쇄, ③ KaTeX 파싱·살균·폰트 캐싱, ④ Mermaid 깜빡임·DOM 누수·CJK/strict, ⑤ TOC 매칭·하이라이트·스크롤 동기화, ⑥ 대용량 100KB·`breaks: true`, ⑦ 외부 링크 이탈·접근성)을 정적 코드 및 Headless Chrome CDP 실측(`375×667`, `@media print`, `getComputedStyle`, 파서 프로브)으로 점검한 결과, **신규 결함 9건(`Major` 7, `Minor` 2)**을 식별하였다.

### 5.1 Deep Dive #2 이상 없는 검증 항목 (Verified Summary)

| 검증 항목 | 근거 (`file:line`) | 검증 결과 |
| --- | --- | --- |
| `renderToken` 비동기 레이스 방지 | `app.js:1712, 1716, 1780, 1797` | `Verified` (오래된 렌더 패스 결과 폐기) |
| 코드블록 `$$` 함수형 복원(`() => ph.content`) | `app.js:1751, 1754`, `tests/e2e.chrome.test.mjs:481-529` | `Verified` (펜스 코드블록 내 `$$` 단일 `$` 축약 방지) |
| Mermaid `securityLevel: 'strict'` + `%%{init}%%` 제거 + 2차 살균 | `app.js:1380-1381, 1663-1670, 1781-1784` | `Verified` (`flowchart` `classDef` fill 정상 렌더, `onerror`/`javascript:`/`script` 차단) |
| `.katex-display` 가로 스크롤 처리 | `styles.css:723-727` (`overflow-x: auto`) | `Verified` (긴 블록 수식 가로 스크롤 가능) |
| `.markdown-preview pre` 화면상 가로 스크롤 | `styles.css:786-794` (`overflow: auto`) | `Verified` (화면 뷰에서는 가로 스크롤 동작; 단, 인쇄는 `MD-F003` 결함) |
| `msg-preview-too-large` 5개국어 i18n 동기화 | `app.js:226, 318, 410, 502, 594` | `Verified` (5개 언어 모두 번역 존재) |
| DOMPurify 훅 1회 등록 및 `noopener noreferrer` | `app.js:660-661, 2667-2675` | `Verified` (`target="_blank"` 지정 시 `rel` 강제; 단, 일반 링크 미지정은 `MD-F004`, SVG 소문자 `'a'`는 `SEC-F010`) |

---

## [MD-F001] GFM 마크다운 기본 CSS 전무(`ul`/`ol`/`table`/`hr`/`a`/`img`/`checkbox`) 및 다크 테마 링크·경계선 명도 대비 붕괴

- Pass:
  - Implementation / Debug
- Pattern: `IMP-002` (CSS Reset 이후 요소 스타일 누락)
- Area: 마크다운 프리뷰 타이포그래피 및 테마 가독성 (`styles.css`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: 전역 `* { margin: 0; padding: 0; }` 리셋 이후 `.markdown-preview` 내부에 `ul`/`ol`/`li`, `table`/`th`/`td`, `hr`, `a`, `img`, `input[type="checkbox"]`, `del`, 중첩 `blockquote` 마지막 자식 스타일이 전혀 정의되어 있지 않아 목록 들여쓰기·표 테두리·이미지가 붕괴되고, 다크 계열 테마에서 링크가 브라우저 기본 파란색(`#0000ee`, 명도 대비 1.76~1.98:1)으로 렌더링되어 판독이 불가능하다.
- Evidence:
  - `styles.css:74-78`: `* { margin: 0; padding: 0; box-sizing: border-box; }`
  - `styles.css:730-806`: `.markdown-preview` 하위 규칙은 `h1~h6`, `p`, `code`, `pre`, `pre code`, `blockquote` 6종만 존재 (`ul`, `ol`, `li`, `table`, `th`, `td`, `hr`, `a`, `img`, `del`, `input[type="checkbox"]` 0건)
  - `styles.css:47-71`: `[data-theme="solarized-dark"]`에서 `--bg-toolbar: #073642`와 `--border-color: #073642`가 동일(`62, 68`), `--text-muted: #586e75` on `#002b36` 대비 `2.64:1`, `[data-theme="solarized-light"]` `--text-main: #657b83` on `#fdf6e3` 대비 `4.14:1`, `--text-muted: #93a1a1` 대비 `2.53:1`
  - Headless Chrome 실측(`dark` 테마 `getComputedStyle`): `a.color = rgb(0, 0, 238)` on `rgb(30, 30, 30)`(대비 `1.98:1`), `ul paddingLeft = 0px`, `ul ul paddingLeft = 0px`, `table borderCollapse = separate`, `td border = 0px none`, `td paddingLeft = 0px`, `hr marginTop = 0px`
- Expected: `marked` `gfm: true`가 생성하는 모든 GFM 요소(중첩 목록·작업 체크리스트·표 테두리/패딩/가로 스크롤·구분선·반응형 이미지·취소선·중첩 인용문)가 일관된 간격과 5종 테마 WCAG AA 대비(4.5:1 이상)로 표시되어야 한다.
- Actual:
  1. `ul`/`ol`/`ul ul`의 `padding-left: 0px`로 중첩 목록 구분이 불가능하고 마커가 좌측 여백으로 밀림.
  2. GFM `table`에 테두리·셀 패딩·배경·가로 스크롤이 전혀 없어 셀 데이터가 뭉개지고 넓은 표가 뷰포트를 초과.
  3. 다크 계열(`dark`, `monokai`, `solarized-dark`)에서 `a` 링크가 `#0000ee` / `:visited` `#551a8b`로 출력되어 배경에 묻힘.
  4. `img`에 `max-width: 100%; height: auto;`가 없어 `data:`/`blob:` 이미지가 우측으로 넘침.
  5. `input[type="checkbox"]`에 간격·리스트 불릿 제거가 없어 `• [x]할일` 형태로 겹쳐 보이며, `blockquote > :last-child { margin-bottom: 0; }` 누락으로 하단 여백이 불균형함.
  6. `solarized-dark`에서 `--border-color === --bg-toolbar`로 `.mermaid-rendered`·`#md-toc` 경계선이 소멸.
- Impact: `marked` GFM 활성화(`app.js:2660`)의 핵심 요소인 표·목록·링크·체크리스트·이미지가 실제 문서 열람 시 심각한 시각 결함을 일으킨다.
- Suggested Fix:
  1. `styles.css` `.markdown-preview` 하위에 `ul, ol { padding-left: 2em; margin-bottom: 16px; }`, `li + li { margin-top: 4px; }`, `li:has(> input[type="checkbox"]) { list-style: none; margin-left: -1.4em; }`, `input[type="checkbox"] { margin-right: 0.45em; accent-color: var(--accent); }` 추가.
  2. `table { border-collapse: collapse; display: block; max-width: 100%; overflow-x: auto; margin-bottom: 16px; }`, `th, td { border: 1px solid var(--border-color); padding: 6px 13px; }`, `th { background-color: var(--bg-toolbar); font-weight: 600; }` 추가.
  3. `a { color: var(--accent); text-decoration: underline; text-underline-offset: 2px; }` (`dark` 테마 링크/강조 색상 WCAG AA ≥4.5:1 분리 권장), `hr { border: none; border-top: 1px solid var(--border-color); margin: 24px 0; }`, `img { max-width: 100%; height: auto; border-radius: 4px; }`, `del { color: var(--text-muted); }`, `blockquote > :last-child { margin-bottom: 0; }` 추가.
  4. `solarized-dark`의 `--border-color`를 `#164c5a` 이상으로 분리하고 `solarized-light`/`solarized-dark`의 `--text-muted` 명도 대비를 보정한다.
- Re-audit Method: 5종 테마 각각에서 GFM 종합 문서(중첩 리스트, 체크리스트, 6열 표, 링크, `hr`, 인라인 `data:` 이미지, 중첩 인용문)를 렌더링해 `getComputedStyle` 및 WCAG 대비 비율(≥4.5:1)을 E2E로 검증한다.
- Owner:
  - Coder
- Notes: `index.html:10` CSP `img-src 'self' data: blob:`에 의해 외부 URL 이미지는 차단되지만 로컬/데이터 URI 이미지에 대해 `max-width: 100%`가 필수다.

---

## [MD-F002] 모바일(`<=768px`) 마크다운 3열 분할 레이아웃 붕괴 및 리사이즈 스플리터·TOC 토글 부재

- Pass:
  - Implementation / Debug
- Pattern: `IMP-002`, `DBG-001` (반응형 레이아웃 결함)
- Area: 마크다운 분할 패널 레이아웃 및 모바일 반응형 (`styles.css`, `index.html`, `app.js`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `@media (max-width: 768px)`에 `.content-area`, `.editor-wrapper`, `.markdown-preview`, `.md-toc` 반응형 규칙이 전혀 없어 모바일에서 에디터가 `55px` 폭으로 압착 붕괴되며, 데스크톱에서도 에디터-프리뷰 비율 조절 스플리터와 `#md-toc` 접기/펼치기 기능이 존재하지 않는다.
- Evidence:
  - `styles.css:438-443`: `.content-area { display: flex; flex-grow: 1; overflow: hidden; }` (항상 가로 배치)
  - `styles.css:464-470, 730-737`: `.editor-wrapper { flex: 1; min-width: 0; }`, `.markdown-preview { flex: 1; width: 50%; padding: 16px 32px 50vh 32px; }`
  - `styles.css:608-610`: `.md-toc { width: 200px; min-width: 200px; }`
  - `styles.css:1062-1112`: `@media (max-width: 768px)` 내부에 `.content-area`, `.editor-wrapper`, `.markdown-preview`, `.md-toc` 규칙 0건
  - Headless Chrome 모바일 실측(`375×667`, 헤딩 포함 마크다운 모드): `#content-area = 375px`, `.editor-wrapper = 55px`, `#preview = 120px`(좌우 패딩 64px 제외 시 본문 영역 **`56px`**), `#md-toc = 200px`
  - `index.html:196-245`: 리사이즈 핸들(splitter) 및 TOC 접기 버튼 요소 없음 (`designs.md` §2.1 기준 고정 비율)
- Expected: 모바일(`<=768px`)에서는 에디터/프리뷰가 세로 스택(예: `flex-direction: column`)으로 전환되고 `#md-toc`가 본문을 압착하지 않으며(기본 접힘/드로어), 데스크톱에서는 패널 비율 조절과 TOC 접기/펼치기가 가능해야 한다.
- Actual: `375px` 모바일에서 `#md-toc`가 화면의 53%(`200px`)를 고정 점유해 에디터(`55px`)와 프리뷰(`120px`)가 모두 사용 불능 수준으로 찌그러진다. 데스크톱에서도 긴 표/다이어그램이나 좁은 창에서 프리뷰 폭을 넓히거나 TOC를 닫을 수 없다.
- Impact: 모바일/태블릿 환경에서 마크다운 모드 자체가 사실상 사용 불가이며, 데스크톱 분할 작업 공간의 유연성이 크게 제한된다.
- Suggested Fix:
  1. `@media (max-width: 768px)`에서 `.content-area { flex-direction: column; }`, `.editor-wrapper { width: 100%; flex: 1; min-height: 0; }`, `.markdown-preview { width: 100%; border-left: none; border-top: 1px solid var(--border-color); padding: 12px 16px 25vh 16px; }`, `.md-toc { position: absolute; right: 0; top: 0; bottom: 0; z-index: 900; box-shadow: -4px 0 12px rgba(0,0,0,0.2); }` 또는 기본 접힘 상태로 전환.
  2. 데스크톱용 드래그 스플리터(`.panel-resizer`, `width: 5px; cursor: col-resize`) 및 `#btn-toc-toggle` 접기/펼치기 상태를 지원한다(`designs.md` §2.1·§5·§10 동기화 필요).
- Re-audit Method: `375×667` 뷰포트에서 마크다운 모드+TOC 활성 시 `.editor-wrapper`와 `#preview`의 `getBoundingClientRect().width`가 모두 `>= 340px`인지 E2E로 검증한다.
- Owner:
  - Architect / Coder
- Notes: `spec.md` §4 비목표 #4("단일 탭 내 분할 뷰 없음")는 에디터 2분할 비목표이며, 에디터-프리뷰 스플리터 및 TOC 토글은 기존 마크다운 분할 UI의 사용성 보완이다(`XPF-F010`).

---

## [MD-F003] `@media print`에서 `#md-toc` 미숨김 및 다크 테마 Mermaid/KaTeX/코드블록 인쇄 가독성 결함

- Pass:
  - Implementation / Debug
- Pattern: `IMP-002`, `DBG-001` (인쇄 미디어 스타일 불완전)
- Area: PDF/인쇄 출력 (`styles.css`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `@media print` 규칙이 `.md-toc`(및 배너류)를 숨기지 않아 인쇄 시 목차 사이드바가 오른쪽 `200px` 폭을 계속 점유하며, `.markdown-preview`의 `50vh` 하단 패딩과 다크 테마 CSS 변수(`--bg-toolbar`, `--text-muted`, `--border-color`)·Mermaid 다크 SVG가 초기화되지 않아 인쇄 시 가독성이 훼손된다.
- Evidence:
  - `styles.css:590-595`: `.toolbar, .tab-bar, .status-bar, .editor-wrapper { display: none !important; }` (`.md-toc`, `.recovery-banner`, `.boot-error` 누락)
  - `styles.css:597-604`: `.markdown-preview`만 `background: #fff !important; color: #000 !important;` 지정하고 다크 테마 CSS 변수 및 `padding-bottom: 50vh`, `pre { overflow: auto }` 재정의 없음
  - `app.js:1377-1382`: `dark`/`monokai`/`solarized-dark` 테마 시 Mermaid `theme: 'dark'`(밝은 글자/어두운 박스)로 SVG 생성
  - Headless Chrome `@media print` 에뮬레이션 실측: `#md-toc` `display: block`, `width: 200px`; `#preview` `width: 549px`, `paddingBottom: 242.5px`
- Expected: 인쇄 시 `.md-toc`, 배너류는 숨겨지고 `#preview`가 용지 전체 폭(`100%`)과 적절한 하단 여백으로 출력되며, 다크 테마 사용 중에도 코드블록·인용문·표·Mermaid·KaTeX가 흰 배경 위 어두운 잉크로 선명하게 인쇄되어야 한다.
- Actual:
  1. 헤딩이 있는 마크다운 인쇄 시 `#md-toc`가 인쇄 페이지 우측에 `200px` 폭으로 함께 인쇄되어 본문 폭이 좁아짐.
  2. 마지막 페이지 하단에 `50vh`(`242.5px`) 빈 여백이 출력되고, `pre { overflow: auto }`로 긴 코드 줄이 인쇄에서 잘림.
  3. 다크 테마에서는 `pre`/`code`가 어두운 `--bg-toolbar` 위에 `#000` 글자로 출력되거나, Mermaid `theme: 'dark'` SVG의 밝은 텍스트가 흰 종이 위에 출력되어 글자를 읽기 어렵다.
- Impact: `Ctrl+P` PDF 인쇄 품질이 다크 테마 및 목차 포함 문서에서 심각하게 저하된다.
- Suggested Fix:
  1. `@media print` 숨김 셀렉터에 `.md-toc, .recovery-banner, .boot-error` 추가.
  2. `@media print` 내에 라이트 인쇄 변수 오버라이드(`--bg-main: #fff; --bg-toolbar: #f5f5f5; --text-main: #000; --text-muted: #555; --border-color: #ccc;`)를 선언하고 `.markdown-preview { padding: 0 !important; }`, `.markdown-preview pre { white-space: pre-wrap !important; word-break: break-word !important; overflow: visible !important; }`, `.markdown-preview table { display: table !important; overflow: visible !important; }` 적용.
  3. 다크 테마에서 `beforeprint` 시 Mermaid를 일시적으로 `theme: 'default'`로 재렌더링하고 `afterprint`에서 복원한다.
- Re-audit Method: `dark` 테마 + 헤딩 + 코드블록 + Mermaid 문서를 `@media print` 에뮬레이션하여 `#md-toc` `display === 'none'`, `#preview` 전체 폭, `pre` 줄바꿈, Mermaid 텍스트 대비를 검증한다.
- Owner:
  - Coder
- Notes: `app.js:2394-2409`의 평문 모드 `beforeprint`/`afterprint`는 `<pre>`에 `white-space: pre-wrap`을 이미 적용하고 있으나 마크다운 모드의 `.markdown-preview pre`에는 미적용 상태다.

---

## [MD-F004] 일반 마크다운 외부 링크 클릭 시 현재 탭 덮어쓰기로 작업 컨텍스트 즉시 유실 및 내부 앵커 링크 불능

- Pass:
  - Implementation / Security
- Pattern: `IMP-002`, `SEC-008` (비파괴 네비게이션 가드 누락)
- Area: 마크다운 프리뷰 링크 이탈 방어 (`app.js`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `marked`가 생성하는 일반 마크다운 링크(`[텍스트](https://...)`)에 `target="_blank"`가 부여되지 않아 프리뷰에서 링크를 클릭하면 현재 WebMemo Pro 탭(또는 PWA 창)이 외부 페이지로 이동하면서 에디터 세션·핸들·실행취소 스택·미저장 디바운스 편집본이 유실된다.
- Evidence:
  - `app.js:1765-1769`: `marked.parse(processedText)` 결과를 그대로 `DOMPurify.sanitize()` 통과
  - `app.js:2668-2672`: `DOMPurify.addHook('afterSanitizeAttributes', (node) => { if (node.tagName === 'A' && node.getAttribute('target') === '_blank') { node.setAttribute('rel', 'noopener noreferrer'); } });` (`target`이 없는 일반 `<a>`에는 `target="_blank"` 미추가)
  - Headless Chrome 실측: `[외부 링크](https://example.com)` → `{ target: null, rel: null }`, `[내부 앵커](#파이썬-주석)` → `{ target: null }`, 모든 `h1..h4`의 `id === ""`
- Expected: 외부 링크(`http:`/`https:`)는 자동으로 `target="_blank"` 및 `rel="noopener noreferrer"`로 새 탭에서 열려야 하며, 문서 내 `#앵커` 링크는 헤딩 `id` 매칭 또는 프리뷰 내부 스크롤로 처리되어 현재 앱 창을 이탈하지 않아야 한다.
- Actual: 프리뷰 내 일반 `[링크](https://example.com)` 클릭 시 현재 브라우저 탭이 즉시 외부 URL로 덮어써진다(`pagehide`의 `flushPendingSave()`는 비동기 IDB 연산이므로 내비게이션 전 쓰기 완료가 보장되지 않으며 `FileSystemFileHandle`·`closedTabs`는 상실됨). 또한 내부 `#heading` 앵커 링크도 `id` 부재로 작동하지 않는다.
- Impact: 사용자가 자신이 작성한 마크다운 문서의 참고 링크를 클릭하는 순간 작업 중이던 메모 워크스페이스 전체에서 이탈하는 치명적 UX 사고가 발생한다.
- Suggested Fix:
  1. `DOMPurify.addHook('afterSanitizeAttributes', ...)`(대소문자 무관 `tagName.toUpperCase() === 'A'`, `SEC-F010` 통합) 또는 `#preview` 위임 클릭 핸들러에서 `href`가 `#`로 시작하지 않는 외부 링크에 `target="_blank"`와 `rel="noopener noreferrer"`를 일괄 부여한다(위험 스킴 차단 유지).
  2. 헤딩에 안전 접두 슬러그 `id`를 부여하거나 `#...` 클릭 시 프리뷰 내 해당 헤딩으로 스크롤하도록 처리한다.
- Re-audit Method: 일반 마크다운 `[외부](https://example.com)` 및 `[내부](#heading)` 렌더링 후 외부 `<a>`의 `target === '_blank'`·`rel === 'noopener noreferrer'` 및 클릭 시 페이지 URL 미변경(`location.href` 유지)을 E2E로 검증한다.
- Owner:
  - Coder
- Notes: `spec.md` §17.3의 `window.opener` 차단 정책이 모든 외부 링크로 확장 강화된다(`SEC-F010`, `XPF-F009`).

---

## [MD-F005] KaTeX 수식 보호 정규식 우회·달러 오파싱·DOMPurify `<annotation>` 제거·`.katex-error` 미정의 및 `sw.js` 웹폰트 미캐싱

- Pass:
  - Debug / Implementation
- Pattern: `DBG-001`, `IMP-002` (파싱 파이프라인·살균·오프라인 캐싱 결함)
- Area: KaTeX 수식 파싱·살균·시각 스타일·SW 캐시 (`app.js`, `styles.css`, `sw.js`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: (1) `marked.parse()`가 `\$` 이스케이프를 먼저 벗겨 `\$100~\$200`과 통화 표기가 KaTeX 수식으로 오파싱되고, (2) 4칸 들여쓰기 코드블록·`~~~` 펜스·다중 백틱 코드 내 `$$`가 보호되지 않으며, (3) 인용문 `> $$`의 `>` 문자가 수식에 섞이고, (4) `DOMPurify`가 `<annotation>` 태그를 제거해 원시 LaTeX 텍스트가 `<math>`에 노출되며, (5) `.katex-error` CSS 및 `sw.js` KaTeX `.woff2` 프리캐싱이 누락되어 있다.
- Evidence:
  - `app.js:1728`: `/^[ ]{0,3}```[\s\S]*?^[ ]{0,3}```/gm` (`4칸 들여쓰기` 코드블록 및 `~~~` 펜스 미보호)
  - `app.js:1734`: ``/`[^`]+`/g`` (다중 백틱 `` `` ` $$y$$ `` `` 내부 `$$` 노출)
  - `app.js:1742`: `/\$\$([\s\S]*?)\$\$/gm` (`> $$` 인용문 내 `> ` 접두사 제거 없음; 문장 중간 단일 행 `$$E=mc^2$$`도 `<div>` 블록으로 문단 분리)
  - `app.js:1765, 1828-1834`: `marked.parse()` 이후 `renderMathInElement(..., { delimiters: [{ left: '$', right: '$', display: false }] })` 실행으로 `\$100 ~ \$200` 및 `$10 and $20` 오파싱
  - `app.js:1810-1812`: `DOMPurify.sanitize(renderedMath, { USE_PROFILES: { html: true, mathMl: true, svg: true } })` (`<annotation>` 태그 허용 누락)
  - `app.js:1818` vs `styles.css`: `.katex-error` 스타일 `styles.css` 내 0건
  - `sw.js:18-28`: `CDN_RESOURCES`에 `katex@0.19.1/dist/katex.min.css`만 있고 `fonts/KaTeX_*.woff2` 0건
  - Headless Chrome 실측: `\$100 ~ \$200` → `"100 ~ "` 수식 오인, 4칸 들여쓰기 `$$` → `<div id="katex-ph-..." class="katex-placeholder"></div>` 노출, `> $$\n> x = 1\n> $$` → `">x=1>>"` 출력, `rawHasAnnotation: true` → `sanHasAnnotation: false` (TOC `"수식 x2x^2x2"` 중복)
- Expected: `\$` 이스케이프·일반 통화 표기·4칸 들여쓰기 코드블록·다중 백틱 코드·`~~~` 펜스·인용문 `> $$`가 모두 정상 처리되고, KaTeX MathML `<annotation>`이 보존되며, `.katex-error` 스타일이 5종 테마에서 가독성을 유지하고, 오프라인에서도 KaTeX 웹폰트가 동작해야 한다.
- Actual: 위 5가지 복합 결함으로 기술 문서/금융 메모/인용문 내 수식이 깨지거나 원시 placeholder `<div>`가 노출되고, 오프라인 최초 수식 진입 시 KaTeX 기호 폰트가 누락된다.
- Impact: 수학·과학·개발 노트 작성 시 코드 예제 및 금액 표기까지 손상되며, 블록 수식 오류 박스의 시각 스타일이 없고 스크린리더/TOC 텍스트가 중복 오염된다.
- Suggested Fix:
  1. **파싱 보호 강화:** (a) 4칸 들여쓰기 코드블록·`~~~` 펜스·다중 백틱 스팬(`` (`+)([\s\S]*?)\1 ``)을 0단계 보호 대상에 포함; (b) `\$` 이스케이프 및 인라인 `$...$` 수식을 `marked.parse()` 이전에 placeholder로 선행 추출하거나 `marked` 커스텀 토크나이저로 파싱해 통화 표기와 `\$` 리터럴 보존; (c) 블록 수식 추출 시 `> ` 인용문 접두사 스트립 및 문단 내 단일행 `$$...$$` 허용 처리.
  2. **살균 및 스타일:** `DOMPurify.sanitize(renderedMath, { USE_PROFILES: { html: true, mathMl: true, svg: true }, ADD_TAGS: ['annotation'], ADD_ATTR: ['encoding'] })` 적용 및 `styles.css`에 `.katex-error` 스타일 추가.
  3. **SW 프리캐시:** `sw.js` `CDN_RESOURCES`에 `katex@0.19.1/dist/fonts/KaTeX_*.woff2` 핵심 폰트 목록을 추가한다.
- Re-audit Method: `\$100 ~ \$200`, `$10과 $20`, `` `` ` $$y$$ `` ``, 4칸 들여쓰기 `$$`, `> $$ x=1 $$`, `\frac{1}{2}`(`<annotation>` 유지), `\invalidcommand`(`.katex-error` 대비)를 E2E로 검증하고, `sw.js` `CDN_RESOURCES` 내 `KaTeX_*.woff2` 포함 여부를 정적 테스트로 검증한다.
- Owner:
  - Coder
- Notes: `XPF-F009` 참조.

---

## [MD-F006] Mermaid 150ms 디바운스 전체 DOM 교체에 따른 깜빡임·스크롤 점프·오류 시 `document.body` 요소 누수 및 CJK 전처리 한계

- Pass:
  - Debug / Implementation
- Pattern: `DBG-001` (렌더 스래싱 및 DOM 리소스 누수)
- Area: Mermaid 다이어그램 렌더링 UX (`app.js`, `styles.css`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: (1) 매 `150ms` 입력 디바운스마다 `preview.innerHTML`을 통째로 덮어써 모든 Mermaid SVG가 빈 박스로 사라졌다가 순차 재렌더링되며 심한 깜빡임과 스크롤 점프를 유발하고, (2) Mermaid 구문 오류 발생 시 `mermaid.render()`가 `document.body`에 생성한 임시 샌드박스 `<div>`가 정리되지 않고 누적되며, (3) `preprocessMermaidCJK()`가 `%%` 선행 주석/지시어가 있는 `xychart-beta`를 인식하지 못하고 `title` 보정이 `xychart`에만 국한된다.
- Evidence:
  - `app.js:1239-1242`: `150ms`마다 `updateMarkdownPreview()` 호출
  - `app.js:1765-1795`: 매번 `preview.innerHTML = DOMPurify.sanitize(parsedHtml, ...)` 전체 교체 후 `for (const block of mermaidBlocks)` 순차 `await mermaid.render(...)` 실행 (캐시 없음)
  - `app.js:1786-1792`: `catch (err)`에서 `.mermaid-error`만 넣고 `document.getElementById('dmermaid-svg-' + block.id)` 등 `document.body` 임시 요소 정리 없음
  - `app.js:1677-1685`: `const firstLine = processedCode.split('\n').find(l => l.trim())?.trim() || ''; const isXYChart = firstLine.startsWith('xychart');` (`%%` 주석·`%%{init}%%` 미건너뜀)
  - Headless Chrome 실측: 구문 오류 Mermaid 렌더 2회 후 `document.body.children`에 `<div id="dmermaid-svg-mermaid-ph-...-2">` 2개 잔류; `%% leading comment\nxychart-beta\n title 한글 차트\n x-axis [월, 화]` → `Lexical error on line 2` 실패
- Expected: (1) 동일 소스 코드의 Mermaid SVG는 캐싱되거나 DOM diff/고정 최소 높이로 깜빡임과 스크롤 점프 없이 유지되어야 하고, (2) `mermaid.render()` 성공/실패/중단 시 `document.body`에 임시 요소가 0개 남아야 하며, (3) `%%` 주석/지시어를 건너뛴 뒤 차트 타입을 판별하고 `quadrantChart`/`gantt`/`sequenceDiagram` 등의 CJK 라벨도 안정적으로 처리되어야 한다.
- Actual: 다이어그램이 포함된 문서를 타이핑할 때마다 화면이 번쩍이며 스크롤이 튀고, 편집 중 일시적 구문 오류가 발생할 때마다 `document.body`에 고아 `<div>`가 계속 쌓인다. `xychart-beta` 상단에 `%%` 주석을 적으면 CJK 전처리가 꺼져 오류를 낸다.
- Impact: Mermaid 문서의 실시간 편집 UX가 크게 훼손되고 장기 세션에서 `document.body` DOM 누수가 누적된다.
- Suggested Fix:
  1. **SVG 캐시 + 깜빡임/스크롤 점프 제거:** `(theme, directiveSafeCode) -> sanitizedSvg` LRU 캐시(예: 50개)를 두고 캐시 히트 시 `placeholder`를 즉시 동기 교체(또는 이전 다이어그램 높이 `min-height` 유지 / 오프스크린 버퍼 조립)하여 깜빡임과 `scrollHeight` 급변을 제거한다.
  2. **임시 DOM 정리:** `mermaid.render()` 전후 `try/finally`에서 `#preview` 밖의 `dmermaid-svg-${block.id}` 및 `mermaid-svg-${block.id}` 요소를 즉시 `.remove()` 처리한다.
  3. **`preprocessMermaidCJK()` 개선:** `%%` 주석 및 `%%{...}%%` 블록을 건너뛴 첫 유효 선언 줄로 차트 타입을 판별하고, `quadrantChart` 등 CJK 미따옴표 제목도 보정한다.
- Re-audit Method: `mermaidBlocks` 포함 문서 연속 입력 시 캐시 히트/스크롤 안정성 확인, 구문 오류 10회 유발 후 `document.querySelectorAll('body > [id*="mermaid"]').length === 0` 검증, `%% comment\nxychart-beta` 한글 렌더링 E2E 검증.
- Owner:
  - Coder
- Notes: `securityLevel: 'strict'`에서 `classDef` fill은 유지되나 노드 라벨 내 `<b>`/`<br/>` HTML 서식은 비활성화되므로 문서 안내가 필요하다.

---

## [MD-F007] Floating TOC 라인 매칭 알고리즘 결함, 활성 섹션 하이라이트 부재 및 단방향 스크롤 동기화 오차·0 나눗셈

- Pass:
  - Debug / Implementation
- Pattern: `DBG-001`, `IMP-002` (정규식 오매칭 및 상태 동기화 누락)
- Area: Floating TOC 및 스크롤 동기화 (`app.js`, `styles.css`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: TOC 클릭 시 에디터 줄을 찾는 로직(`lines[i].replace(/^#+\s*/, '').trim() === headingText`)이 인라인 마크다운/수식/닫는 `#`이 포함된 헤딩을 전혀 찾지 못하며, 반대로 코드블록 내 `# 주석`과 일반 본문 줄까지 헤딩으로 오인해 엉뚱한 줄로 점프한다. 또한 현재 위치 TOC 활성 하이라이트가 없고, 스크롤 동기화가 단방향이며 0 나눗셈(`Infinity`) 방어 허점이 있다.
- Evidence:
  - `app.js:2196-2213`: `if (lines[i].replace(/^#+\s*/, '').trim() === headingText)` (`^#+\s*`는 `#`이 없는 일반 줄도 통과시키며 펜스 코드블록 상태를 추적하지 않고 인라인 마크다운/Setext를 처리하지 않음)
  - `app.js:1852`: `item.textContent = h.textContent;` (KaTeX 포함 헤딩에서 `"수식 x2x^2x2"` 중복 표시)
  - `app.js:1838-1860`, `styles.css:634-648`: `.md-toc-item.active` 클래스 및 스크롤 연동 하이라이트 로직 0건
  - `app.js:1264-1271`: `const scrollPercentage = scrollInfo.scrollTop / (scrollInfo.scrollHeight - scrollInfo.clientHeight); if (!isNaN(scrollPercentage)) { ... }` (`maxScroll === 0`일 때 `scrollTop > 0`이면 `Infinity` 통과, `#preview` → 에디터 역동기화 부재, `50vh` 여백 왜곡)
  - Headless Chrome 실측: `# **굵은** 제목` 클릭 시 커서 미이동, `# 파이썬 주석` 클릭 시 일반 문장/코드블록 `# 파이썬 주석` 줄로 오점프
- Expected: TOC 항목이 (1) 수식 텍스트 중복 없이 깔끔히 표시되고, (2) 인라인 서식·Setext 헤딩·코드블록 `# 주석`·일반 본문에 관계없이 정확한 소스 줄 번호를 찾아 커서를 이동하며, (3) 스크롤 시 현재 섹션이 `.active`로 강조되고, (4) 스크롤 동기화가 0 나눗셈/`Infinity` 안전 가드를 가져야 한다.
- Actual: 서식이 들어간 헤딩(`**굵게**`, `` `코드` ``, `[링크](url)`, `$수식$`)에서 TOC→에디터 이동이 실패하고, 코드블록 주석·일반 문장과 충돌할 때 잘못된 줄로 이동한다.
- Impact: 실무 마크다운 문서에서 Floating TOC의 핵심 기능(에디터 점프 및 현재 위치 파악)이 신뢰할 수 없는 수준으로 동작한다.
- Suggested Fix:
  1. **TOC 라인 인덱스 파싱:** 펜스 코드블록(` ``` `/`~~~`) 상태를 추적하는 라인 스캐너 또는 `marked` 커스텀 헤딩 렌더러(`data-source-line` 주입 + `DOMPurify` 허용)로 실제 ATX/Setext 헤딩 줄 번호를 TOC `dataset.line`에 직접 저장한다.
  2. **KaTeX 헤딩 텍스트 정제:** TOC 라벨 생성 시 `.katex-mathml` 복제본을 제외하고 가시 텍스트만 사용한다.
  3. **활성 하이라이트 및 스크롤 안전화:** `#preview` 스크롤 이벤트(`requestAnimationFrame` 스로틀)로 `.md-toc-item.active`를 갱신하고, `const maxScroll = scrollInfo.scrollHeight - scrollInfo.clientHeight; if (maxScroll > 0 && Number.isFinite(...))` 가드 및 `50vh` 여백 보정을 적용한다.
- Re-audit Method: `# **굵은**`, `## \`코드\``, `### [링크](url)`, `#### $x^2$`, Setext 헤딩, 코드블록 내 `# 주석` 혼합 문서에서 각 TOC 클릭 시 정확한 에디터 줄 이동 및 스크롤 시 `.md-toc-item.active` 전환을 E2E로 검증한다.
- Owner:
  - Coder
- Notes: `spec.md` §13의 스크롤 공식·TOC 매칭 규격도 수정 후 동기화해야 한다.

---

## [MD-F008] 대용량 문서(`>100,000`자) 프리뷰 차단 UX 미흡 및 `marked` `breaks: true` 인라인 수식 분절 부작용

- Pass:
  - Implementation / Debug
- Pattern: `IMP-002`, `DBG-001` (경계 UX 및 마크다운 옵션 부작용)
- Area: 대용량 문서 가드 및 `marked` 옵션 (`app.js`, `styles.css`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: (1) 대용량 문서 차단이 바이트(`100KB`)가 아닌 문자 수(`100,000`자) 기준이면서 스타일 없는 평문 1줄만 표시하고 강제 렌더링/인쇄 대안이 없으며, (2) `marked` `breaks: true` 옵션이 여러 줄 인라인 수식 `$a \n+ b$` 내부에 `<br>`을 삽입해 KaTeX 파싱을 깨뜨린다.
- Evidence:
  - `app.js:1720-1724`: `if (docText.length > 100000) { preview.textContent = t('msg-preview-too-large'); ... return; }` (강제 렌더 버튼 부재)
  - `app.js:2658-2661`: `marked.setOptions({ breaks: true, gfm: true });`
  - Headless Chrome 실측: `'Multiline $a \n+ b$'` → `<p>Multiline $a <br>+ b$</p>`로 `<br>`이 삽입되어 `renderMathInElement`가 수식을 인식하지 못함
- Expected: 대용량 차단 시 스타일된 안내 카드와 사용자 선택형 `"강제 미리보기 (느릴 수 있음)"` 버튼(및 `Ctrl+P` 시 문서 인쇄 가능 경로)이 제공되어야 하고, `$...$`/`$$...$$` 수식 내부에서는 `breaks: true`에 의해 `<br>`이 주입되지 않아야 한다.
- Actual: `100,001`자 문서에서 마크다운 미리보기와 마크다운 PDF 인쇄가 완전히 차단되며, 여러 줄 인라인 수식은 `<br>` 삽입으로 깨진다.
- Impact: 긴 기술 문서 작성자의 프리뷰·PDF 출력이 막히고, 줄바꿈이 포함된 인라인 LaTeX 수식이 조용히 실패한다.
- Suggested Fix:
  1. 100KB 초과 시 `#preview`에 경고 배너 UI(`.preview-large-warning`)와 `"강제 렌더링"` 버튼(현재 탭 세션 플래그)을 제공하고, `beforeprint` 시 강제 렌더 또는 `<pre>` 인쇄 폴백을 지원한다.
  2. `MD-F005`와 연계하여 인라인 `$...$` 수식도 `marked.parse()` 전에 placeholder로 보호함으로써 `breaks: true`가 수식 내부에 `<br>`을 넣지 못하게 차단한다.
- Re-audit Method: `100,001`자 문서에서 강제 렌더링 버튼 동작을 확인하고, 여러 줄 `$a \n+ b$` 수식이 `.katex`로 정상 렌더링되는지 E2E로 검증한다.
- Owner:
  - Architect / Coder
- Notes: `breaks: true` 자체는 `spec.md` §5 `DR-05`의 의도된 줄바꿈 정책이므로 기본값은 유지하되 수식 손상만 차단하는 것이 적절하다.

---

## [MD-F009] 마크다운 프리뷰(`#preview`) 및 Floating TOC(`#md-toc`) 키보드 포커스·스크린리더 접근성 부재

- Pass:
  - Implementation
- Pattern: `IMP-001` (WCAG 2.1 키보드 운용성·ARIA 누락)
- Area: 프리뷰 및 TOC 접근성 (`index.html`, `app.js`, `styles.css`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: 스크롤 가능한 `#preview` 영역에 `tabindex="0"`·`role`·`aria-label`이 없어 키보드 스크롤이 불가하고, `#md-toc`의 목차 항목이 비시맨틱 `<div>`로 생성되어 키보드 포커스 이동 및 `Enter`/`Space` 활성화가 전혀 불가능하다.
- Evidence:
  - `index.html:242-244`: `<div id="preview" class="markdown-preview hidden"></div>`, `<nav id="md-toc" class="md-toc hidden"></nav>` (`tabindex`, `role`, `aria-label` 없음)
  - `app.js:1850-1855`: `const item = document.createElement('div'); item.className = 'md-toc-item md-toc-h' + level;` (`<button>`이나 `tabindex`/`keydown` 없음)
  - `styles.css:634-648, 730-744`: `.md-toc-item:focus-visible`, `.markdown-preview:focus-visible` 스타일 부재
- Expected: 키보드 사용자가 `Tab`으로 `#preview`(방향키/PageUp/Down 스크롤 가능)와 `#md-toc` 각 목차 버튼(`Enter`/`Space`로 해당 섹션 이동)에 접근할 수 있고, 스크린리더가 `aria-label`로 영역을 식별할 수 있어야 한다.
- Actual: 마우스 없이는 마크다운 프리뷰를 스크롤하거나 TOC 목차를 탐색·선택할 수 없다.
- Impact: 키보드 전용 사용자 및 보조기기 사용자가 마크다운 뷰어·목차 기능을 활용할 수 없다.
- Suggested Fix:
  1. `index.html:242-244` `#preview`에 `tabindex="0" role="region" aria-label="Markdown Preview"`, `#md-toc`에 `aria-label="목차"`(및 `applyLanguage()`에서 i18n 동기화) 추가.
  2. `app.js:1850`의 TOC 항목을 `<button type="button" class="md-toc-item ...">`으로 변경하고 `styles.css`에 `button.md-toc-item` 기본 리셋(`width: 100%; border: none; background: transparent; text-align: left;`) 및 `:focus-visible` 아웃라인을 추가한다.
- Re-audit Method: DOM 속성(`tabindex="0"`, `aria-label`, `button.md-toc-item`)과 키보드 `Tab` → `Enter`로 TOC 이동 동작을 E2E로 검증한다.
- Owner:
  - Coder
- Notes: `TAB-F014`의 툴바/탭바 접근성 개선과 함께 `styles.css` 전역 `:focus-visible` 규칙으로 통합 적용 권장.

---

## 6. Pass 1~3 신규/잔존 결함 상세 (`IMP-F014`, `DBG-F010`, `SEC-F009` ~ `SEC-F012`)

### 6.1 Pass 1: Implementation Compliance

## [IMP-F014] Turn 2 수정 이후 문서 내 구버전 수치·줄번호·폐기 동작 잔존 (`IMPLEMENTATION_SUMMARY.md`, `README.md`, `BUILD_GUIDE.md`, `spec.md`, `designs.md`)

- Pass:
  - Implementation
- Pattern: `IMP-004`, `IMP-001`
- Area: 문서-코드 동기화 (`IMPLEMENTATION_SUMMARY.md`, `README.md`, `BUILD_GUIDE.md`, `spec.md`, `designs.md`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: Turn 2 코드 수정(`DBG-F001`, 90키 i18n, `app.js` SW 등록 이관, 68 DOM ID) 이후에도 보조 문서와 일부 기준 문서에 구버전 상태(`emergencyTriggered` 1회 다운로드 기술, `65키`, `58 DOM ID`, `index.html:257`, `text/plain` 샘플, 구 줄번호)가 남아 문서 내부 및 코드와 모순된다.
- Evidence:
  - `IMPLEMENTATION_SUMMARY.md:30, 34, 54, 99, 102, 115, 119, 126`:
    - `115`: "저장 실패 시 `emergencyTriggered`가 `false`면 1회 JSON 다운로드를 실행하고 `true`로 잠근다" (실코드 `app.js`에서 `emergencyTriggered`·자동 `a.click()` 전면 폐지됨)
    - `54, 102`: "5개국어 65키 딕셔너리" / `65키 × 5개국어` (실제 `90키`, 같은 파일 `64`행은 `90키`로 표기해 내부 모순)
    - `30, 34, 99, 119, 126`: `localforage.config`, `setTheme()/setFontSize()`, `app.js:96`, `unpkg.com` 누락, `58 DOM ID 골격` 등 `v3.0.1` 서술 잔존
  - `README.md:21, 46, 71, 96, 121`: 5개 언어 섹션 모두 `65개 UI 키` / `65 translation keys` / `各65キー` / `各 65 鍵` / `各 65 键`로 표기 (실제 `i18nDict` 90키)
  - `BUILD_GUIDE.md:41`: `index.html:257에서 ./sw.js가 자동 등록됩니다` (실제는 `app.js:2707-2716`; 같은 파일 `24, 38, 51`행은 `app.js`로 기술해 내부 모순)
  - `spec.md:70, 203, 216, 223, 242, 335-337, 352, 365, 396-414, 425-443`: `index.html:257` 참조(`70`), 구 줄번호 및 §14.1 샘플 `"lang": "text/plain"`(`428`) 잔존
  - `designs.md:27-48, 80-87, 262, 265`: §2.1 ASCII 다이어그램과 §3 레이어 표에 `#recovery-banner`, `#boot-error` 누락, §3 `86`행 `(인라인 오버라이드)` 잔존
- Expected: `IMPLEMENTATION_SUMMARY.md`, `README.md`, `BUILD_GUIDE.md`, `spec.md`, `designs.md`의 모든 키 수, DOM ID 수, SW 등록 위치, 비상 복구 정책, 샘플 JSON 및 줄번호 참조가 현행 코드와 모순 없이 일치해야 한다.
- Actual: `IMPLEMENTATION_SUMMARY.md:115`가 폐기된 `emergencyTriggered` 자동 다운로드를 현행 동작처럼 기술하고 있으며, 여러 문서에 `65키`·`58 DOM ID`·`index.html:257`·`text/plain` 샘플 및 구 줄번호가 잔존한다.
- Impact: 후속 감사자·코더·사용자가 `IMPLEMENTATION_SUMMARY.md`나 `README.md`를 읽을 때 폐기된 자동 다운로드 정책이나 잘못된 키 수(`65` vs `90`)·위치(`index.html:257`)로 오인할 수 있다.
- Suggested Fix: `IMPLEMENTATION_SUMMARY.md` §1·§2·§5·§6·§7을 `90키`, `68 DOM ID`, `enqueueSave`/`#recovery-banner`, `unpkg.com` 포함으로 갱신하고, `README.md` 5개 언어의 `65` → `90` 수정, `BUILD_GUIDE.md:41`·`spec.md:70`의 `index.html:257` → `app.js:2707` 정정, `spec.md` §10~§14 샘플(`'Plain Text'`)·줄번호 및 `designs.md` 배너 레이어 표를 동기화한다.
- Re-audit Method: `Select-String`으로 `65키|65 translation|58 DOM|emergencyTriggered|index\.html:257|localforage\.config` 검색 결과 0건 확인 및 줄번호/샘플 교차 대조.
- Owner:
  - Architect / Coder
- Notes: 기능 결함이 아닌 문서 동기화 잔여분이므로 `Minor`로 분류.

---

### 6.2 Pass 2: Debug / Engineering Quality

## [DBG-F010] 회귀 테스트 스위트 검증 공백(CSP 초기 로드·`visibilitychange` 타이머 플러시·`#restore-input` 경로) 및 `#btn-confirm-save` 상태 덮어쓰기

- Pass:
  - Debug
- Pattern: `TEST-001`, `DBG-001`
- Area: 회귀 테스트 신뢰성(`tests/e2e.chrome.test.mjs`, `tests/sw.test.mjs`) 및 확인 모달 비동기 제어(`app.js`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: `tests/` 3종 스위트는 19개 케이스가 통과했으나, (1) E2E의 초기 부팅 CSP 위반 감지가 `Page.navigate` 이후에 등록되어 초기 CDN/ESM 로드를 놓치고, (2) `window.saveTimer` 대기 중 `visibilitychange`/`pagehide`/`freeze` 이벤트 플러시·`#restore-input` `change` 이벤트·5개 테마 중 3개가 E2E에서 미실행/미단언되며, (3) `app.js` `#btn-confirm-save` 비동기 핸들러가 저장 실패 시 오류 상태 메시지를 덮어쓰고 다른 모달의 `pendingCloseTabId`를 초기화할 여지가 있다.
- Evidence:
  - `tests/e2e.chrome.test.mjs:212-221`: `await page.send('Page.navigate', ...)` 및 `await page.waitFor(...)` 이후에 `document.addEventListener('securitypolicyviolation', ...)` 등록
  - `tests/e2e.chrome.test.mjs:286-365`: `enqueueSave()` 직접 호출로 복구·배너를 테스트하나 `window.saveTimer` 대기 중 `visibilitychange('hidden')`/`pagehide`/`freeze` 실제 발화는 미테스트, `AbortError`/`TransactionInactiveError` 미포함
  - `tests/e2e.chrome.test.mjs:431-446`: `#restore-input` `change` 이벤트 및 `confirmAdapter.confirm` 경로 대신 `sanitizeWorkspaceData()`·`initApp()` 직접 호출
  - `tests/e2e.chrome.test.mjs:512, 520, 544-559, 651`: `tocTitle` 반환 후 미단언(`520`), 5개 테마 중 `white`/`dark`만 assertion(`558-559`), Test 7 `tocEn`은 이전 Test 5 DOM 상태가 없으면 `''`로 공허 통과 가능(`651`)
  - `tests/sw.test.mjs:10-191`: `fetch` 이벤트만 검증하며 `install`/`activate` 이벤트(`APP_SHELL` 캐싱 및 `webmemo-v3.0.0` 정리) 미검증
  - `app.js:2476-2491`: `#btn-confirm-save`가 `document.getElementById('confirm-modal').classList.add('hidden')`(`2479`) 후 `await handleSaveFile(false)`(`2483`)를 수행하므로, 실패 시 `handleSaveFile` 내부 `msg-file-save-failed`(`1995`)를 `showStatus(t('status-ready'))`(`2487`)로 덮어쓰며, `await` 중 새 모달이 열리면 `pendingCloseTabId = null`(`2489`)이 새 모달 대상을 지울 수 있음
- Expected: E2E가 초기 로드 CSP 위반·`saveTimer` 수명주기 플러시·`#restore-input` 경로·전 테마를 독립 단언하고, `#btn-confirm-save`는 저장 실패 메시지를 보존하며 자신의 `pendingCloseTabId`만 정리해야 한다.
- Actual: 테스트 커버리지에 일부 직접 헬퍼 우회/타이밍 공백이 존재하고, `#btn-confirm-save`는 `saved === false`일 때 오류 상태를 `'status-ready'`로 덮어쓴다.
- Impact: 초기 부팅 CSP 회귀나 `visibilitychange` 타이머 플러시 회귀, 파일 저장 권한 실패 시의 상태 피드백 손실이 테스트에서 조기 탐지되지 않을 수 있다.
- Suggested Fix:
  1. `e2e.chrome.test.mjs`에서 `Page.addScriptToEvaluateOnNewDocument`로 `securitypolicyviolation` 리스너를 네비게이션 전에 주입하고, `saveTimer` 대기 중 `pagehide`/`visibilitychange('hidden')` 플러시·`#restore-input` 파일 복원·5개 테마 전체 assertion·독립 `tocEn` 헤딩 설정을 추가하며, `sw.test.mjs`에 `install`/`activate` 테스트를 보강한다.
  2. `app.js:2484-2490`에서 `TAB-F008`과 연계해 `const targetId = pendingCloseTabId; pendingCloseTabId = null;` 선행 소비(또는 `if (pendingCloseTabId === targetId) pendingCloseTabId = null;`) 및 비취소 저장 실패 시 `msg-file-save-failed` 보존 처리를 적용한다.
- Re-audit Method: 수정된 `tests/` 3종 재실행 통과 로그 확인 및 `app.js:2484-2490` 코드 대조.
- Owner:
  - Coder
- Notes: `TAB-F008`의 비동기 `pendingCloseTabId` 경합 항목과 연계.

---

### 6.3 Pass 3: Security

> Pass 3 교차 검증에서 `app.js` 전체 검색 결과 `outerHTML`은 **0건**, `innerHTML`은 **3건**(`app.js:1766` `preview.innerHTML`, `1781` `placeholder.innerHTML`, `1814` 분리된 `wrapper.innerHTML` — 모두 `DOMPurify.sanitize()` 경유)임을 직접 확인함. 신규 포그라운드 복구 배너(`app.js:850-869, 986-989, 2048-2062`, `index.html:186-193`) 역시 백그라운드 억제 및 `textContent` 렌더링으로 이상 없음(`Verified`).

## [SEC-F009] 마크다운 프리뷰의 무제한 `id` 허용으로 인한 앱 UI DOM 요소 섀도잉 (DOM ID Collision)

- Pass:
  - Security
- Pattern: `SEC-008`
- Area: 마크다운 DOMPurify 살균 경계 및 DOM ID 격리 (`app.js`, `index.html`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: `updateMarkdownPreview()`의 1차 `DOMPurify.sanitize()`가 사용자 입력 HTML의 임의 `id` 속성을 그대로 허용하고, `#preview`가 DOM 순서상 `#md-toc` 및 `#status-bar`보다 앞에 배치되어 있어 악의적 마크다운이 `#md-toc`·`#status-msg` 등의 앱 UI 요소 조회를 섀도잉할 수 있다.
- Evidence:
  - `app.js:1766-1769`: `preview.innerHTML = DOMPurify.sanitize(parsedHtml, { ADD_TAGS: ['div'], ADD_ATTR: ['id', 'class'] });`
  - `index.html:242-262`: `<div id="preview">` (`242`행)가 `<nav id="md-toc">` (`244`행), `<span id="status-msg">` (`250`행), `<input id="restore-input">` (`262`행)보다 DOM 선행
  - `app.js:1717`: `const tocEl = document.getElementById('md-toc');`
  - `app.js:1080, 1086`: `document.querySelector('#md-toc .md-toc-title')`, `document.getElementById('status-msg')`
- Expected: 마크다운 본문 내 사용자 생성 요소는 앱 핵심 UI의 DOM `id`와 충돌하지 않도록 네임스페이스 접두화(`SANITIZE_NAMED_PROPS: true`)되거나 앱 UI 참조가 모듈 초기화 시 캐싱되어 `#preview` 내부 요소로 대체되지 않아야 한다.
- Actual: 마크다운에 `<div id="md-toc"></div>` 또는 `<span id="status-msg"></span>`를 포함해 프리뷰를 켜면 `document.getElementById('md-toc')` 등이 `#preview` 내부 요소를 우선 반환한다.
- Impact: 외부 `.md` 파일 열람 시 스크립트 실행은 차단되지만 Floating TOC가 프리뷰 내부로 납치되거나 상태바 텍스트 갱신이 가려지는 UI 스푸핑/기능 방해가 발생할 수 있다.
- Suggested Fix: `katex-ph-`/`mermaid-ph-` placeholder를 `data-katex-id`/`data-mermaid-id` 속성 기반으로 변경하고 `DOMPurify.sanitize(parsedHtml, { SANITIZE_NAMED_PROPS: true })`를 활성화하거나, `tocEl`/`statusMsgEl` 등 앱 UI 참조를 최상단 캐시 및 `#app > ...` 범위로 고정한다.
- Re-audit Method: `<div id="md-toc">FAKE</div>`와 `<span id="status-msg">FAKE</span>`가 포함된 마크다운 렌더링 후 `document.getElementById('md-toc')`가 실제 `<nav id="md-toc">`를 반환하고 TOC가 정상 위치에 표시되는지 확인한다.
- Owner:
  - Coder
- Notes: `spec.md` §17.4 DOM Clobbering 방지 경계의 보강 대상이다(`XPF-F009`).

---

## [SEC-F010] `DOMPurify` `afterSanitizeAttributes` 훅의 대문자 `'A'` 단독 비교로 인한 Mermaid SVG `<a target="_blank">` `rel` 누락

- Pass:
  - Security
- Pattern: `SEC-008`, `SEC-005`
- Area: 외부 링크 `window.opener` 차단 경계 (`app.js`, `spec.md` §17.3)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: `initApp()`에 등록된 `DOMPurify.addHook('afterSanitizeAttributes', ...)`가 `node.tagName === 'A'`만 검사하여, SVG 네임스페이스에서 소문자 `tagName === 'a'`를 갖는 Mermaid 링크(`click ... _blank`)에는 `rel="noopener noreferrer"`가 부여되지 않는다.
- Evidence:
  - `app.js:2668-2672`: `if (node.tagName === 'A' && node.getAttribute('target') === '_blank') { node.setAttribute('rel', 'noopener noreferrer'); }`
  - `app.js:1781-1784`: Mermaid SVG 2차 살균이 `USE_PROFILES: { html: true, svg: true, svgFilters: true }`로 동일 `DOMPurify` 인스턴스를 사용함
  - `spec.md:505` (§17.3): "모든 `target="_blank"` `<a>`에 `rel="noopener noreferrer"` 강제"
- Expected: HTML `<a>`뿐만 아니라 Mermaid SVG 내부 `<a target="_blank">`에도 동일하게 `rel="noopener noreferrer"`가 강제되어야 한다.
- Actual: SVG 요소의 `node.tagName`은 `'a'`(소문자)이므로 훅 조건이 `false`가 되어 `rel` 속성이 추가되지 않는다.
- Impact: 구형 브라우저/특정 WebView 환경에서 Mermaid 다이어그램 `click ... "https://..." _blank` 링크 클릭 시 `window.opener` 접근(Reverse Tabnabbing) 경계가 약화되며 `spec.md` §17.3 문서 계약과 불일치한다.
- Suggested Fix: `app.js:2669` 조건을 `if (node.tagName && node.tagName.toUpperCase() === 'A' && node.getAttribute('target') === '_blank')`로 수정한다(`MD-F004`와 통합 수정 권장).
- Re-audit Method: `flowchart TD\nA-->B\nclick A "https://example.com" _blank` 렌더링 후 SVG 내 `a[target="_blank"]` 요소의 `rel` 속성이 `'noopener noreferrer'`인지 검증한다.
- Owner:
  - Coder
- Notes: `SEC-005` 계약 정합성과 직결되는 1줄 수정 항목이다(`XPF-F009`).

---

## [SEC-F011] 워크스페이스 복원(`#restore-input`) 및 `sanitizeWorkspaceData()` 크기/개수 상한 부재

- Pass:
  - Security
- Pattern: `SEC-004`, `SEC-008`
- Area: 백업 JSON 입력 검증 및 로컬 가용성 경계 (`app.js`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: `sanitizeWorkspaceData()`가 스키마 화이트리스트와 `tab.id` 길이(`{1,64}`)·`fontSize` 범위(`10..40`)는 검증하지만, `#restore-input` 파일 크기, `tabs` 배열 최대 개수, `title`/`lang` 문자열 길이 상한을 두지 않으며 `shrinkSnapshotsForQuota()`의 객체 조회 방식이 `updateTimeMachineSnapshots()`와 불일치한다.
- Evidence:
  - `app.js:2227-2257`: `#restore-input` `change` 리스너에 `file.size` 상한 검사 없음
  - `app.js:783-848`: `sanitizeWorkspaceData()`에 `rawTabs.length`, `src.title.length`, `src.lang.length` 상한 및 `!Array.isArray(item)` 구분 없음
  - `app.js:878`: `shrinkSnapshotsForQuota()`에서 `existing[tabId]` 직접 접근 (`899`행 `updateTimeMachineSnapshots()`는 `Object.prototype.hasOwnProperty.call(rawSnapshots, id)` 사용)
- Expected: 비정상 초대형 JSON 파일이나 과다 탭 배열에 대한 명시적 상한을 두어 UI/IndexedDB 고갈을 방지하고, 스냅샷 객체 접근 시 일관되게 `hasOwnProperty`를 사용해야 한다.
- Actual: 수만 개 탭이나 초대형 문자열이 포함된 백업 JSON 복원 시 `renderTabs()` 대량 DOM 생성 및 IndexedDB 저장으로 브라우저 탭 응답 없음이 발생할 수 있다.
- Impact: 외부에서 전달받은 비정상 초대형 JSON 백업 파일 복원 시 대량 탭 DOM 생성과 IndexedDB 직렬화로 브라우저 탭 프리징·가용성 저하(로컬 DoS)가 발생할 수 있으며, `shrinkSnapshotsForQuota()`의 `existing[tabId]` 조회는 `hasOwnProperty` 일관성을 약화시킨다.
- Suggested Fix: `#restore-input`에 파일 크기 상한(예: 50MB)을 적용하고, `sanitizeWorkspaceData()`에 최대 탭 수(예: 200개)·`title`/`lang` 길이 상한·비배열 객체 검사를 추가하며, `app.js:878`에도 `Object.prototype.hasOwnProperty.call(existing, tabId)`를 적용한다.
- Re-audit Method: 상한을 초과하는 모의 백업 JSON 입력 시 `sanitizeWorkspaceData()`가 거부 또는 안전 절단하고 `shrinkSnapshotsForQuota()`가 `__proto__` 키 영향을 받지 않는지 단위 테스트로 검증한다.
- Owner:
  - Coder
- Notes: 없음.

---

## [SEC-F012] 프로덕션 전역 진단 심 `window.WebMemo`의 테스트 뮤테이터 무조건 노출

- Pass:
  - Security
- Pattern: `SEC-002`, `SEC-005`
- Area: 진단·테스트 심 경계 (`app.js`, `spec.md` §5 `DR-17`)
- Severity: `Info`
- Status: `Verified`
- Summary: `app.js`가 프로덕션 정적 파일 구분 없이 `window.WebMemo` 전역 객체에 읽기 전용 `getDiagnostics()` 외에 어댑터 교체기(`setAdaptersForTest`, `resetAdaptersForTest`)와 생 `appData` 참조(`getAppData()` — live `FileSystemFileHandle` 포함)를 항상 노출한다.
- Evidence:
  - `app.js:2755-2828`: `window.WebMemo` 전역 정의 (`getAppData`, `setAdaptersForTest`, `resetAdaptersForTest`, `actions`)
  - `spec.md:94` (`DR-17`): 무번들러 E2E 테스트 심으로 의도된 인터페이스
- Expected: 무번들러 아키텍처(`DR-17`)상 테스트 심이 필요하더라도 읽기 전용 진단과 테스트용 뮤테이터 간 책임 경계가 문서·코드에서 명확히 관리되어야 한다.
- Actual: 동일 오리진 스크립트(XSS 시나리오)나 콘솔에서 `window.WebMemo.setAdaptersForTest()` 및 `getAppData()`를 즉시 호출할 수 있다(단, 인증/백엔드가 없는 단일 오리진 클라이언트 SPA 구조상 XSS 없이는 외부 공격자가 접근 불가하므로 직접적 권한 상승 경로는 아님).
- Impact: 현 단일 오리진 정적 앱에서는 독립적 악용 경로가 없으나, 향후 원격 플러그인/iframe/PostMessage 연동 시 내부 어댑터·핸들 변조 표면이 될 수 있다.
- Suggested Fix: 현 `v3.0.x`에서는 정보성 추적(`Info`)으로 유지하되, 향후 외부 연동 확장 시 `setAdaptersForTest`를 명시적 테스트 플래그(예: `?test=1` 또는 별도 하네스) 조건부로 격리한다.
- Re-audit Method: 차기 아키텍처 변경 시 `window.WebMemo` 테스트 뮤테이터 노출 조건 재점검.
- Owner:
  - Architect
- Notes: `AI_AUDIT_DOC_STANDARD.md` §8 기준 게이트 비차단 `Info` 항목.

---

## 7. Cross-Pass Conflicts (`XPF-F007` ~ `XPF-F010`)

> Turn 1의 `XPF-F001` ~ `XPF-F006`은 §3에서 전수 `Verified` 판정되었으며, 아래는 Turn 2 심층 감사에서 새롭게 확인된 Pass 간 상충 항목이다.

## [XPF-F007] `DR-11` DropZone 캡처 `e.stopPropagation()` 계약 vs `.tab` 드래그 재정렬 `drop` 이벤트 차단

- Related Findings: `TAB-F001` (vs `spec.md:88` `DR-11`, `app.js:1466-1495, 2428-2473`)
- Conflict: Pass 1 문서(`spec.md:88` `DR-11`)는 파일 드롭 시 CodeMirror 에디터 내부로의 파일 텍스트 삽입을 막기 위해 `document` `drop` 캡처 단계에서 `e.stopPropagation()`을 호출하는 것을 의도된 계약으로 기록한다. 반면 Deep Dive #1(`TAB-F001`)은 이 무조건 `stopPropagation()`이 `.tab` 요소의 버블 단계 `drop` 리스너를 완전히 가로채 탭 드래그 재정렬 기능이 전혀 작동하지 않음을 확인했다.
- Resolution: `AI_AUDIT_DOC_STANDARD.md` §13에 따라 기능 장애를 일으키는 문서 계약도 함께 교정한다. `document` capture `drop`은 파일 드롭(`e.dataTransfer?.types?.includes('Files')`) 또는 비-탭 대상일 때만 전파를 차단하고, 모듈 상태 `draggingTabId !== null`인 탭 드래그 시에는 조기 반환하여 `.tab` `drop`이 정상 실행되게 한다. `spec.md` `DR-11`도 함께 개정한다.
- Gate Impact: **Critical Gate (`HOLD`)** — `TAB-F001` 해소 및 E2E 탭 DnD 통과 전까지 PASS 불가.
- Required Fix Before PASS: `app.js:1466-1495, 2428-2473` 분기 분리 + `spec.md` `DR-11` 수정 + `tests/e2e.chrome.test.mjs` 탭 재정렬 검증 추가.

---

## [XPF-F008] `SEC-F006` CSP 인라인 `style` 제거 vs `#confirm-modal` 우상단 고정 및 백드롭 상실 회귀

- Related Findings: `TAB-F008` (vs Turn 1 `SEC-F006`, `index.html:229-239`, `styles.css:829-838, 1004-1009`, `designs.md:86`)
- Conflict: Pass 3(`SEC-F006`) 준수를 위해 `#confirm-modal`의 정적 `style="..."` 중앙 정렬 인라인 스타일이 제거되면서 Pass 1 정적 계약 테스트는 통과했으나, 대체 클래스 `.confirm-modal`이 `.search-modal` 좌표(`top: 10px; right: 20px`)를 그대로 상속하여 모달이 우상단으로 밀리고 백드롭 차단이 없는 UX 회귀(`TAB-F008`) 및 `designs.md:86` 문서 불일치가 발생했다.
- Resolution: 인라인 스타일 금지(`SEC-F006`)는 유지하되, `index.html`에 `.modal-backdrop` 래퍼를 도입하고 `styles.css`에 `position: fixed; inset: 0;` 중앙 정렬 전용 모달 스타일을 정의하며 `designs.md:86`을 동기화한다.
- Gate Impact: **Major UX/Quality Gate (`HOLD`)** — 미저장 탭 닫기 확인 모달의 배경 조작 차단 및 중앙 배치 복구 필요.
- Required Fix Before PASS: `index.html:229-239` 백드롭 래퍼 추가, `styles.css:1004-1009` 중앙 배치 재정의, `app.js` `Escape` 및 `pendingCloseTabId` 경합 제거, `designs.md:86` 갱신.

---

## [XPF-F009] `SEC-F002` `DOMPurify` 살균 경계 vs KaTeX `<annotation>`·인라인 수식 보호·일반 링크 이탈·DOM Clobbering 충돌

- Related Findings: `MD-F004`, `MD-F005`, `SEC-F009`, `SEC-F010` (vs `app.js:1728-1835, 2667-2675`, `spec.md` §17.2~§17.4)
- Conflict: `SEC-F002`/`SEC-F008`이 요구한 `DOMPurify` 엄격 살균 및 `target="_blank"` `rel` 훅이, (1) `katex-ph-`/`mermaid-ph-`를 `id`로 조회하기 위해 `ADD_ATTR: ['id']`를 허용함으로써 앱 UI 요소 섀도잉(`SEC-F009`)을 남겼고, (2) KaTeX `<annotation>`을 제거해 MathML/TOC 텍스트를 중복 오염시켰으며(`MD-F005`), (3) `node.tagName === 'A'` 대문자 비교가 Mermaid SVG 소문자 `'a'`를 놓쳤고(`SEC-F010`), (4) `target` 미지정 일반 링크는 방치해 현재 탭 이탈을 유발한다(`MD-F004`).
- Resolution: placeholder 식별자를 `data-katex-id`/`data-mermaid-id`로 전환해 `SANITIZE_NAMED_PROPS: true`를 활성화하고(`SEC-F009`), KaTeX 살균에는 `ADD_TAGS: ['annotation'], ADD_ATTR: ['encoding']`을 허용하며(`MD-F005`), `DOMPurify` 훅에서 `tagName.toUpperCase() === 'A'`로 외부 링크에 일괄 `target="_blank" rel="noopener noreferrer"`를 부여(`MD-F004`+`SEC-F010`)해 보안과 렌더링 UX를 동시에 달성한다.
- Gate Impact: **Major UX & Security Hygiene Gate (`HOLD`)** — 외부 링크 작업 이탈 및 KaTeX 파싱/살균 결함 해소 필요.
- Required Fix Before PASS: `app.js:1728-1835, 2667-2675` 파이프라인 및 훅 통합 개정 + E2E 회귀 검증.

---

## [XPF-F010] `spec.md` 전역 `appData.markdownMode` 및 고정 3열 레이아웃 계약 vs 탭별 격리·모바일 반응형·스플리터 요구

- Related Findings: `TAB-F005`, `MD-F002` (vs `spec.md` §4 비목표 #4, §11.1 `AppData`, `designs.md` §2.1)
- Conflict: Pass 1 문서(`spec.md` §11.1, `designs.md` §2.1)는 `markdownMode`를 전역 `AppData` 단일 불리언으로, 레이아웃을 고정 `50%` + `200px` 가로 3열로 정의해 코드와 문서가 일치했으나, Deep Dive #1·#2에서 이 설계가 코드 탭 전환 시 프리뷰 깨짐(`TAB-F005`)과 `375px` 모바일 3열 압착(`55px` 붕괴, `MD-F002`)의 직접 원인임이 입증되었다.
- Resolution: `spec.md` §11.1 `TabItem`에 `markdownMode` 탭별 상태(또는 `lang === 'Markdown'` 기반 전환 계약)를 명시하고, `designs.md` §2.1·§5·§10에 모바일 세로 스택·TOC 드로어/토글·데스크톱 스플리터 계약을 선행/동시 반영한 뒤 코드를 수정한다.
- Gate Impact: **Major UX Gate (`HOLD`)** — 탭 전환 시 코드 탭 깨짐 및 모바일 마크다운 사용 불능 해소 필요.
- Required Fix Before PASS: `spec.md` §11.1·`designs.md` §2.1/§5/§10 개정 + `TAB-F005`/`MD-F002` 구현 및 모바일/다중탭 E2E 통과.

---

## 8. Required Fixes Before PASS

| 우선순위 | 관련 Finding ID | 대상 파일 (위치) | 구체적 수정 명세 |
| --- | --- | --- | --- |
| **P0 (즉시/차단)** | `TAB-F001`, `XPF-F007` | `app.js` (`1466-1495, 2428-2473`), `spec.md` (§5 `DR-11`, §10.4), `tests/e2e.chrome.test.mjs` | 모듈 상태 `draggingTabId` 도입 후 `document` capture `drop`에서 파일 드롭이 아니거나 `draggingTabId !== null`일 때 `stopPropagation()` 생략·조기 반환, `tabEl` `dragover`는 탭 드래그 시에만 `.drag-over` 부여 및 `drop` 후 잔존 `.tab.drag-over` 정리, `DR-11` 개정 및 탭 DnD E2E 추가 |
| **P1 (주요 탭 UX/상태)** | `TAB-F005`, `TAB-F010`, `TAB-F011`, `TAB-F012`, `XPF-F010` | `app.js` (`141, 1166-1175, 1412-1588, 1604-1661, 1888-1979, 2108-2117, 2439-2472`), `spec.md` (§11.1) | `TabItem.markdownMode` 탭별 격리 + `#lang-select` 비마크다운 전환 시 `#md-toc` 숨김; `switchTab()`에서 전체 DOM 재생성 대신 `.active` 클래스 교체로 비활성 탭 `dblclick` 활성화 및 `.tab-close` 가드; `tab.handle` 연결 탭 이름 변경 시 핸들 분리(`handle=null`) 및 비활성 탭 `lang` 동기화; `drop` 동기 루프 수집 + `addTabsBatch()` 1회 렌더/저장 + `isSameEntry` 중복 방지 |
| **P1 (주요 탭 레이아웃/모달/A11y)** | `TAB-F003`, `TAB-F004`, `TAB-F008`, `TAB-F014`, `DBG-F010`(#btn-confirm-save), `XPF-F008` | `index.html` (`173-183, 229-239`), `styles.css` (`237-241, 319-329, 418-430, 829-838, 1004-1009, 1070-1093`), `app.js` (`1412-1531, 2338-2369, 2476-2505`), `designs.md` (§3, §5, §11) | `.tab.active.scrollIntoView()` + `.add-tab { flex-shrink: 0 }` + 휠/오버플로 탐색; 모바일 `.tab` `min-width: 112px`/`.tab-close` `28×28px`/`.add-tab` `32×32px`; `#confirm-modal` `.modal-backdrop` 중앙 정렬 + `Escape` 닫기 + `pendingCloseTabId` 선행 소비 + 실패 상태 보존; `tablist`/`tab`/`aria-selected`/roving `tabindex`/`.tab-close` `aria-label`/`dialog`/`:focus-visible` 구현 |
| **P1 (주요 마크다운/CSS/인쇄/링크)** | `MD-F001`, `MD-F002`, `MD-F003`, `MD-F004`, `XPF-F009`, `XPF-F010` | `styles.css` (`47-71, 438-470, 590-610, 730-806, 1062-1112`), `index.html` (`196-245`), `app.js` (`1765-1860, 2394-2409, 2667-2675`), `designs.md` (§2.1, §5, §10) | GFM CSS(`ul`/`ol`/`li`/체크리스트/`table`/`th`/`td`/`hr`/`a`/`img`/`del`) + 5종 테마 WCAG AA 대비 보정(`solarized-dark` `--border-color` 분리); 모바일 세로 스택 + 드로어/토글 + 데스크톱 스플리터; `@media print` `.md-toc`/배너 숨김 + 라이트 변수/줄바꿈/Mermaid 라이트 재렌더; 일반 외부 링크 `target="_blank" rel="noopener noreferrer"` + 헤딩 슬러그 앵커 |
| **P1 (주요 수식/Mermaid/TOC 엔진)** | `MD-F005`, `MD-F006`, `MD-F007`, `sw.js` 폰트 | `app.js` (`1264-1271, 1672-1860, 2196-2213`), `styles.css` (`634-648, 723-727`), `sw.js` (`18-28`), `spec.md` (§13) | 4칸 코드블록/`~~~`/다중 백틱/`\$`/통화/인라인 수식 보호 + `> $$` 인용문 스트립 + `ADD_TAGS: ['annotation']` + `.katex-error` 스타일 + `sw.js` `KaTeX_*.woff2` 추가; Mermaid LRU SVG 캐시 + `try/finally` `document.body` 임시 DOM 정리 + `%%` 주석 스킵 CJK 전처리; TOC 코드블록 제외/`data-source-line` 매칭 + `.katex-mathml` 제외 + `.active` 하이라이트 + `maxScroll > 0` 가드 |
| **P2 (보안 위생/테스트/문서/세부 UX)** | `SEC-F009`, `SEC-F010`, `SEC-F011`, `DBG-F010`, `IMP-F014`, `TAB-F002`, `TAB-F006`, `TAB-F007`, `TAB-F009`, `TAB-F013`, `MD-F008`, `MD-F009` | `app.js`, `styles.css`, `index.html`, `tests/*`, `IMPLEMENTATION_SUMMARY.md`, `README.md`, `BUILD_GUIDE.md`, `spec.md`, `designs.md` | (1) `data-katex-id`/`data-mermaid-id` + `SANITIZE_NAMED_PROPS: true`, `node.tagName.toUpperCase() === 'A'`, `#restore-input` 파일크기/탭수 상한 + `shrinkSnapshotsForQuota` `hasOwnProperty`; (2) `e2e.chrome.test.mjs` 초기 CSP·타이머 플러시·`#restore-input`·5테마 보강 및 `sw.test.mjs` `install`/`activate` 추가; (3) 문서 `65키`→`90키`, `emergencyTriggered` 폐기 반영, `index.html:257`→`app.js:2707` 정정; (4) 탭 좌/우 DnD 인디케이터·커서/선택영역 보존·`.tab-dirty-indicator` 분리·`#btn-undo-tab:disabled`·`auxclick`/`Alt+W`·100KB 강제렌더 버튼·`#preview`/`#md-toc` 키보드 접근성 |

---

## 9. Accepted Risks

> [!NOTE]
> Turn 1에서 조건부 보류 상태였던 `SEC-F003`/`SEC-F006` 구현 조치가 Turn 2에서 완료됨에 따라 아래 3건은 **`Accepted Risk`**로서 소유자·근거·만료/재검토 조건을 공식 등재한다. 단, §4~§6의 미해결 `Critical`/`Major` 결함(`TAB-F*`, `MD-F*`)으로 인해 전체 Gate 판정은 여전히 **`HOLD`**이다.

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
   - **영향 범위:** JavaScript 실행 권한이 없는 폰트 CSS/WOFF2 로딩(`Inter`, `JetBrains Mono`)에 한정 (`sw.js:46` `isCacheableResponse`가 `opaque` 응답 캐싱을 차단하며 시스템 폰트 폴백 존재).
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

---

## 10. Needs Spec Clarification

Turn 1의 7건은 모두 `Verified` 확정되었으나, Turn 2 심층 감사 결과 아래 6건에 대해 아키텍트/제품 소유자의 명세 확정이 필요하다:

1. **마크다운 모드(`markdownMode`) 탭별 분리 vs 전역 유지 (`TAB-F005`, `XPF-F010`):**
   - `spec.md` §11.1 `TabItem`에 `markdownMode: boolean` 필드를 추가해 탭별로 프리뷰 개폐 상태를 기억할지, 아니면 `lang === 'Markdown'` 여부로 자동 동기화할지 확정 필요.
2. **에디터-프리뷰 리사이즈 스플리터 및 `#md-toc` 토글 버튼 범위 (`MD-F002`, `XPF-F010`):**
   - `spec.md` §4 비목표 #4("단일 탭 내 분할 뷰 없음")와의 경계를 명확히 한 뒤, 데스크톱 분할 스플리터 비율 저장 여부 및 `#btn-toc-toggle` UI 추가를 `designs.md` §2.1·§5에 반영할지 결정 필요.
3. **`tab.handle` 연결 탭 이름 변경 정책 (`TAB-F011`):**
   - 디스크 파일이 연결된 탭 이름을 바꿀 때 자동으로 `tab.handle = null`로 분리하여 다음 `Ctrl+S` 시 새 파일 저장으로 유도할지, 아니면 핸들 연결 탭의 이름 변경을 차단(또는 확인 경고)할지 `spec.md` §10/§12 확정 필요.
4. **탭 닫기 단축키(`Alt+W` / PWA `Ctrl+W`) 및 초기 빈 탭 대체 정책 (`TAB-F012`, `TAB-F013`):**
   - `spec.md` §11.6에 `Alt+W`(및 standalone PWA 조건부 `Ctrl+W`) 단축키를 추가할지, 파일 열기/드롭 시 수정 없는 초기 빈 기본 탭(`새 문서 1`)을 자동 대체할지 확정 필요.
5. **대용량(`>100,000`자) 강제 렌더링 허용 및 `breaks: true` 토글 정책 (`MD-F008`):**
   - 100KB 초과 문서에서 사용자 클릭 기반 세션 한정 강제 프리뷰 버튼을 허용할지, `100,000`자 vs `100KB` UTF-8 바이트 기준 중 무엇을 정본으로 할지 `spec.md` §3.2·§13 확정 필요.
6. **탭 전환 시 `EditorState` 메모리 캐시 범위 (`TAB-F006` vs `DR-03`):**
   - `DR-03`의 "History Bleed 차단" 원칙을 유지하면서 탭별 Undo 히스토리·커서 선택영역을 메모리 내 `Map<tabId, EditorState>`로 보존할지(최대 탭 수/메모리 상한 포함), 아니면 `selection` 커서/스크롤만 저장·복원할지 `DESIGN_DECISIONS.md` `DR-03` 보완 필요.

---

## 11. Re-audit Checklist (Turn 3 기준)

`AI_AUDIT_DOC_STANDARD.md` §16에 따라 Turn 2 신규 결함 수정 완료 후 Turn 3에서 다음 항목을 검증한다:

### 11.1 Deep Dive #1 (탭 기능군 `TAB-F001` ~ `TAB-F014`)
- [ ] **`TAB-F001` (Critical):** Chrome E2E에서 `.tab` 드래그앤드롭 재정렬 시 `appData.tabs`와 DOM 순서가 실제로 바뀌고, 외부 파일을 `.tab` 위로 드롭해도 `.tab.drag-over` 클래스가 0건인지 확인되는가? (`spec.md` `DR-11` 갱신 포함)
- [ ] **`TAB-F002`~`TAB-F004`:** 좌→우/우→좌 드래그 인디케이터 방향 일치 및 자식 요소 `dragleave` 깜빡임 제거, 20개 탭 오버플로 시 `.tab.active` `scrollIntoView` 및 휠/탐색 UI 동작, `375×812` 모바일에서 `.tab-close` 터치 영역(≥28px)과 `.add-tab` 높이가 `.tab-bar` 내에 정합하는가?
- [ ] **`TAB-F005`~`TAB-F007`:** `.md` 탭 → `.js`/초기화 탭 전환 시 `#preview`/`#md-toc`가 누출되지 않고, `#lang-select` `Markdown`→`Python` 전환 시 `#md-toc`가 숨겨지는가? 이탈 경로 모두에서 `scrollTop`/선택영역이 보존되고 40자 이상 제목에서도 `*` 배지가 잘리지 않으며 `readonly` 탭 저장 시 제목·구문 변조가 차단되는가?
- [ ] **`TAB-F008`~`TAB-F011`:** `#confirm-modal`이 백드롭과 함께 중앙 표시되고 `Escape`로 닫히며 비동기 저장 실패 시 오류 상태 보존 및 `pendingCloseTabId` 경합이 없는가? `#btn-undo-tab:disabled`가 동작하고 비활성 탭 `dblclick` 이름 변경이 성공하며 `.tab-close` 더블클릭 간섭이 없고 `tab.handle` 연결 탭 이름 변경 시 의도치 않은 원본 덮어쓰기가 차단되는가?
- [ ] **`TAB-F012`~`TAB-F014`:** 5개 다중 파일 드롭 시 유실 없이 일괄 1회 렌더/저장으로 열리고 동일 파일 중복 열기가 방지되는가? 마우스 중간 버튼(`auxclick`) 닫기, `#tab-container` `role="tablist"`/`.tab` `role="tab"`·roving `tabindex`·방향키 전환·`.tab-close` `aria-label`·전역 `:focus-visible`이 적용되었는가?

### 11.2 Deep Dive #2 (마크다운·수식·Mermaid·TOC `MD-F001` ~ `MD-F009`)
- [ ] **`MD-F001`~`MD-F003`:** 5종 테마에서 `ul`/`ol`/체크리스트/`table`/`hr`/`a`/`img`/`del` 스타일과 WCAG AA 대비(≥4.5:1) 및 `solarized-dark` `--border-color` 분리가 확인되는가? `375×667` 모바일에서 `.editor-wrapper`/`#preview` 세로 스택 폭 ≥340px, `@media print`에서 `#md-toc` 숨김·`pre` 줄바꿈·다크 테마 Mermaid/코드블록 인쇄 가독성이 확보되었는가?
- [ ] **`MD-F004`~`MD-F006`:** 일반 마크다운 외부 링크 클릭 시 `target="_blank" rel="noopener noreferrer"`로 새 탭 열기(현재 페이지 이탈 0건) 및 내부 `#앵커` 이동이 동작하는가? `\$100 ~ \$200`, `$10과 $20`, 4칸 들여쓰기 코드블록, 다중 백틱 코드, `> $$`, `<annotation>` 유지, `.katex-error` 스타일, `sw.js` `KaTeX_*.woff2` 캐싱, Mermaid SVG 캐시(깜빡임/점프 억제), 구문 오류 후 `body > [id*="mermaid"]` 0건, `%%` 주석 선행 `xychart-beta` CJK 렌더링이 검증되었는가?
- [ ] **`MD-F007`~`MD-F009`:** 인라인 서식 헤딩/Setext 헤딩/코드블록 `# 주석` 혼합 문서에서 TOC 클릭이 정확한 소스 줄로 이동하고 `.md-toc-item.active` 하이라이트 및 `maxScroll > 0` 가드가 동작하는가? 100KB 강제 렌더 버튼·여러 줄 인라인 수식·`#preview` `tabindex="0"` 및 `button.md-toc-item` 접근성이 검증되었는가?

### 11.3 Pass 1~3 신규/잔존 결함 (`IMP-F014`, `DBG-F010`, `SEC-F009` ~ `SEC-F011`)
- [ ] **`IMP-F014`:** `Select-String`으로 `65키|65 translation|58 DOM|emergencyTriggered|index\.html:257|localforage\.config` 검색 시 0건이며 모든 문서의 줄번호·샘플(`'Plain Text'`)·다이어그램이 일치하는가?
- [ ] **`DBG-F010`:** `e2e.chrome.test.mjs`가 `Page.addScriptToEvaluateOnNewDocument`로 초기 로드 CSP를 검증하고, `saveTimer` 대기 중 `visibilitychange('hidden')`/`pagehide` 플러시·`#restore-input` `change` 이벤트·5개 테마 전체를 단언하며, `sw.test.mjs`가 `install`/`activate`를 검증하고 전체 테스트가 스킵 없이 통과하는가?
- [ ] **`SEC-F009`~`SEC-F011`:** `SANITIZE_NAMED_PROPS: true` 및 `data-katex-id`/`data-mermaid-id` 전환으로 `#md-toc`/`#status-msg` DOM 섀도잉이 차단되고, Mermaid SVG `<a target="_blank">`에 `rel="noopener noreferrer"`가 강제되며, `#restore-input`/`sanitizeWorkspaceData()` 상한 및 `shrinkSnapshotsForQuota()` `hasOwnProperty`가 적용되었는가?

---

## 12. Final Decision

- **최종 판정:** **`HOLD`**
- **판정 근거 (`AI_AUDIT_DOC_STANDARD.md` §9 기준):**
  1. **Turn 1 지적 사항 해소 확인:** Turn 1의 `DBG-F001`(Chrome 백그라운드 `emergency backup` 자동 다운로드 장애), `SEC-F001`~`SEC-F008`, `IMP-F002`~`IMP-F013`, `DBG-F002`~`DBG-F009`, `XPF-F001`~`XPF-F006`은 코드·문서·`tests/`(19/19 pass)로 해소가 검증되었고 `IMP-F001` UI만 Phase 6로 정식 이관되었다.
  2. **신규 `Critical` 결함 1건 존재 (`TAB-F001`):** `app.js:2428-2430` `document` capture `drop` 리스너의 무조건 `e.stopPropagation()`이 `.tab` 드래그 재정렬 `drop` 이벤트를 차단해 탭 순서 변경 기능이 브라우저에서 완전히 작동 불능이며 외부 파일 탭 드롭 시 `.tab.drag-over`가 영구 잔류한다. (`AI_AUDIT_DOC_STANDARD.md` §9: `Critical` 잔존 시 PASS 불가)
  3. **신규 `Major` 결함 15건 존재 (`TAB-F003/4/5/8/10/11/12/14` 8건 + `MD-F001~007` 7건):**
     - **탭 UX/상태:** 다수 탭 `scrollIntoView` 부재, 모바일 닫기 오터치, 전역 `markdownMode` 누출로 코드 탭 깨짐, `#confirm-modal` 백드롭 부재·우상단 고정 회귀, 비활성 탭 `dblclick` 불가, `tab.handle` 이름 변경 시 원본 파일 덮어쓰기 위험, 다중 파일 드롭 비동기 루프 만료/스래싱, 탭바·모달 ARIA 및 `:focus-visible` 전면 부재.
     - **마크다운/수식/Mermaid/TOC:** GFM CSS(`ul`/`table`/`a`/`img`/`checkbox`) 전무 및 다크 테마 링크 대비 1.98:1, 모바일 3열 `55px` 붕괴, `@media print` `#md-toc` 미숨김·다크 인쇄 결함, 일반 외부 링크 클릭 시 현재 탭 덮어쓰기 이탈, KaTeX 오파싱/`<annotation>` 제거/`.woff2` 미캐싱, Mermaid 깜빡임/`document.body` DOM 누수, TOC 오매칭.
  4. **신규/잔존 `Minor` 및 문서·보안 위생 결함 (`IMP-F014`, `DBG-F010`, `SEC-F009`~`SEC-F011`, `TAB-F*` 5건, `MD-F*` 2건):** 문서 내 구버전 수치(`65키`, `emergencyTriggered`) 잔존, E2E 초기 CSP/타이머 플러시 검증 공백, DOM ID 섀도잉·Mermaid SVG `<a>` `rel` 누락·복원 크기 상한 부재 등이 남아 있다.
- **재감사 통과 조건 (Turn 3 PASS 조건):**
  - `Critical` 1건(`TAB-F001`) 및 `Major` 15건(`TAB-F*` 8건, `MD-F*` 7건) 전수 수정(또는 §10 명세 확정 반영 후 `Accepted Risk` 공식 전환)
  - `P2` 보안/문서/테스트 보강(`SEC-F009`~`SEC-F011`, `IMP-F014`, `DBG-F010`) 완료
  - §11 Re-audit Checklist 전 항목(특히 탭 DnD, 모바일 `375px` 마크다운 스택, `@media print`, 외부 링크 비이탈, KaTeX/Mermaid/TOC 엣지 케이스)을 `tests/` 자동화 회귀 테스트에 추가하고 전 케이스 스킵 없이 통과 로그 확보

---

## 13. Coder Handoff

### 수정 우선순위 요약
1. **P0 (즉시 — 기능 차단 장애):**
   - `TAB-F001` / `XPF-F007` (`app.js` `document` capture `drop`의 `draggingTabId` 분기 및 `spec.md` `DR-11` 개정 → 탭 DnD 재정렬 복구 + `.tab.drag-over` 정리)
2. **P1 (주요 — 탭 UX/데이터 무결성/접근성 & 마크다운/수식/Mermaid/TOC/인쇄):**
   - **탭 기능군:** `TAB-F005` (`TabItem.markdownMode` 분리 + `#lang-select` `#md-toc` 숨김), `TAB-F008` + `DBG-F010` (`#confirm-modal` `.modal-backdrop` 중앙 배치 + `Escape` + `pendingCloseTabId` 선행 소비), `TAB-F010` (`switchTab` `.active` 클래스 교체로 비활성 탭 `dblclick` 복구), `TAB-F011` (`tab.handle` 이름 변경 시 분리), `TAB-F012` (다중 드롭 동기 수집 + 일괄 렌더/저장 + `isSameEntry` 중복 방지), `TAB-F003` (`scrollIntoView`), `TAB-F004` (모바일 터치 타깃), `TAB-F014` (`tablist`/`tab`/`dialog` ARIA + `:focus-visible`)
   - **마크다운/수식/Mermaid/TOC:** `MD-F001` (GFM CSS + 5테마 WCAG AA 대비), `MD-F002` (모바일 3열 스택 + TOC 토글/스플리터), `MD-F003` (`@media print` `.md-toc` 숨김 + `pre` 줄바꿈 + 다크 Mermaid 라이트 재렌더), `MD-F004` + `SEC-F010` (외부 링크 자동 `target="_blank" rel="noopener noreferrer"` + 대소문자 무관 `'A'` + 내부 헤딩 앵커), `MD-F005` + `SEC-F009` (KaTeX 4칸 코드/`~~~`/다중 백틱/`\$`/통화/인라인 보호 + `data-katex-id`/`SANITIZE_NAMED_PROPS` + `ADD_TAGS: ['annotation']` + `.katex-error` + `sw.js` `.woff2`), `MD-F006` (Mermaid SVG 캐시 + `body` 임시 DOM 정리 + `%%` 주석 스킵 CJK), `MD-F007` (TOC 코드블록 제외/`data-source-line` + `.active` 하이라이트 + `maxScroll > 0` 가드)
3. **P2 (보안 위생 · 테스트 보강 · 문서 동기화 · 세부 UX):**
   - `SEC-F011` (`#restore-input` 크기/탭수 상한 + `hasOwnProperty`), `DBG-F010` (E2E 초기 CSP·타이머 플러시·`#restore-input`·5테마, `sw.test.mjs` `install`/`activate`), `IMP-F014` (`IMPLEMENTATION_SUMMARY.md`/`README.md`/`BUILD_GUIDE.md`/`spec.md`/`designs.md` `90키`·`DR-14`·줄번호 동기화), `TAB-F002`/`F006`/`F007`/`F009`/`F013`, `MD-F008`/`F009`

### 복사-붙여넣기용 코더 핸드오프 프롬프트 (`AI_AUDIT_DOC_STANDARD.md` §3.1 규격)

```text
Read the latest Turn 2 re-audit report in `d:\web\webmemo\docs\audit\audit_report_2.md`.
Turn 1 findings (`DBG-F001`, `SEC-F001`~`SEC-F008`, etc.) are verified, so focus on the newly identified Turn 2 findings:
1. First resolve the Section 10 Needs Spec Clarification items in `spec.md`, `DESIGN_DECISIONS.md`, and `designs.md` (including `DR-11` tab DnD vs DropZone, `TabItem.markdownMode`, responsive splitter/TOC toggle, handle-attached tab rename policy, and `IMP-F014` stale `65키`/`emergencyTriggered`/`index.html:257` references).
2. Implement fixes in P0 -> P1 -> P2 order across `index.html`, `styles.css`, `app.js`, and `sw.js` while preserving zero-bundler static execution:
   - P0: `TAB-F001` (fix `document` capture `drop` `stopPropagation()` blocking `.tab` drag reordering and clean `.tab.drag-over`).
   - P1 Tabs: `TAB-F003`, `TAB-F004`, `TAB-F005`, `TAB-F008`, `TAB-F010`, `TAB-F011`, `TAB-F012`, `TAB-F014`.
   - P1 Markdown/KaTeX/Mermaid/TOC: `MD-F001`~`MD-F007`.
   - P2 Security/Test/Docs/UX: `SEC-F009`~`SEC-F011`, `DBG-F010`, `IMP-F014`, `TAB-F002`/`F006`/`F007`/`F009`/`F013`, `MD-F008`/`F009`.
3. Extend `tests/static-contracts.test.mjs`, `tests/sw.test.mjs`, and `tests/e2e.chrome.test.mjs` with deterministic regression tests for every fixed item (including `TAB-F001` DnD, mobile 375px layout, `@media print`, external link non-navigation, KaTeX/Mermaid/TOC edge cases, and `DBG-F010` gaps), run `node --test tests\static-contracts.test.mjs tests\sw.test.mjs tests\e2e.chrome.test.mjs`, and record the exact commands and observed results.
```
