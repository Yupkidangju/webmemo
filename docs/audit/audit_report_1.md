# D3D Audit Report — WebMemo Pro

- **감사 대상:** WebMemo Pro (`d:\web\webmemo`)
- **기준 버전:** `v3.0.1`
- **기준 커밋:** `fe3d1c1` (`fix(v3.0.1): improve drag&drop extension support and eliminate UI thrashing`)
- **감사 일자:** `2026-12-08`
- **적용 감사 표준:** `AI_AUDIT_DOC_STANDARD.md` (3-Pass Cooperative Audit)
- **작업 공간 기준선 메모:** 감사 착수 시점 기준 `git status -sb` 상 문서 동기화 변경분(`M BUILD_GUIDE.md`, `M CHANGELOG.md`, `M README.md`)이 이미 존재하며, 본 감사 수행 중 소스 코드 및 기존 문서는 단 한 줄도 수정하지 않음.
- **검사 문서 목록 (13종):**
  - 거버넌스/표준: `AGENTS.md`, `AI_AUDIT_DOC_STANDARD.md`, `AI_IMPLEMENTATION_DOC_STANDARD.md`, `AI_CODING_STANDARD.md`
  - 프로젝트 기준 문서: `spec.md`, `designs.md`, `IMPLEMENTATION_SUMMARY.md`, `DESIGN_DECISIONS.md`, `audit_roadmap.md`, `LESSONS_LEARNED.md`, `BUILD_GUIDE.md`, `CHANGELOG.md`, `README.md`
- **검사 파일 목록 (7종):**
  - 코어 소스: `index.html` (265줄, 15,522B), `app.js` (2,225줄, 102,607B), `styles.css` (990줄, 22,455B)
  - PWA / 정책 / 설정: `sw.js` (100줄, 3,749B), `manifest.json` (52줄, 1,491B), `privacy.html` (78줄, 2,696B), `.gitignore` (9줄, 91B)

---

## 감사 요약 (Executive Summary)

본 감사는 `AI_AUDIT_DOC_STANDARD.md`에 따라 WebMemo Pro `v3.0.1` (`fe3d1c1`)을 **Pass 1 (Implementation Compliance)**, **Pass 2 (Debug / Engineering Quality)**, **Pass 3 (Security)** 세 개의 독립 패스로 교차 점검한 통합 감사 보고서이다. 특히 실사용 환경에서 제보된 **「크롬 업데이트 이후 다른 사이트 이용 중 백그라운드 탭에서 `webmemo_emergency_*.json` 파일이 자동 다운로드되는 장애」**에 대해 심층 근본 원인 분석(RCA) 및 5단계 수정 설계안을 포함한다.

| 패스 | Critical | Major | Minor | Info | 주요 판정 요지 |
| --- | --- | --- | --- | --- | --- |
| **Pass 1: Implementation Compliance** | 0 | 6 | 6 | 1 | 58 DOM ID·`i18nDict`(5×65)·7종 SRI는 일치하나, 타임머신 UI·`#lang-select` 초기값·다국어 저장·`.modified` 유지·`sw.js` 동기화·복원 훅 중복 및 역방향 명세 갭 존재 |
| **Pass 2: Debug / Engineering Quality** | 1 | 7 | 1 | 0 | **Chrome 백그라운드 `emergency backup` 자동 다운로드(`DBG-F001`)**, `sw.js` 누락, `esm.sh` 버전 비고정, `bootstrap()`/저장취소/다중드롭ID 결함, 자동화 회귀 테스트·DI 심 전면 부재 |
| **Pass 3: Security** | 0 | 6 | 2 | 0 | `renderTabs()` `tab.id` `innerHTML` + 복원 JSON 무검증 DOM-XSS, Mermaid `'loose'` Pre-Sanitize 실행 + 구버전 `DOMPurify@3.0.8`/`KaTeX@0.16.28`, `esm.sh`/`unpkg` 미SRI, `sw.js` `includes()` 스푸핑, `privacy.html` 과장, CSP 부재 |
| **Cross-Pass Conflicts** | - | - | - | - | Pass 간 상충 정책 6건 (`XPF-F001` ~ `XPF-F006`) 식별 |
| **최종 Gate 판정** | **1** | **19** | **9** | **1** | **`HOLD`** (Critical 1건 및 다수 Major 보안/안정성/정합성 결함 미해결) |

---

## 1. Audit Scope

### 1.1 프로젝트 기본 정보 (`AI_AUDIT_DOC_STANDARD.md` §5)
- **프로젝트 경로 및 유형:** `d:\web\webmemo` — 무번들러·무서버 정적 웹 SPA 및 PWA(Progressive Web App)
- **언어 / 프레임워크 / 런타임:**
  - HTML5, CSS3(CSS Custom Properties, Flexbox), Vanilla ES2020+ JavaScript
  - 동적 ESM 에디터 코어: `https://esm.sh` 경유 CodeMirror 6(7종) + `@replit/codemirror-minimap` + `@replit/codemirror-vim`
  - 정적 CDN 라이브러리: `marked@15.0.6`, `dompurify@3.0.8`, `mermaid@11.12.3`, `katex@0.16.28`, `localforage@1.10.0`, `@phosphor-icons/web@2.1.1`, Google Fonts(`Inter`, `JetBrains Mono`)
  - 브라우저 런타임 API: IndexedDB(`localForage`), File System Access API(`showOpenFilePicker`, `showSaveFilePicker`, `getAsFileSystemHandle`), Service Worker, Web App Manifest
- **주요 문서 및 누락 문서:**
  - **존재 문서:** `spec.md`, `designs.md`, `IMPLEMENTATION_SUMMARY.md`, `DESIGN_DECISIONS.md`, `audit_roadmap.md`, `LESSONS_LEARNED.md`, `BUILD_GUIDE.md`, `CHANGELOG.md`, `README.md`, `AGENTS.md`, `AI_AUDIT_DOC_STANDARD.md`, `AI_IMPLEMENTATION_DOC_STANDARD.md`, `AI_CODING_STANDARD.md`
  - **부재 문서:** 독립 `SECURITY.md`, `ADR/` 디렉토리(역할은 `DESIGN_DECISIONS.md`가 수행), `kanban_board.md`, `package.json` / `lockfile`, `.env.example`, CI/CD 워크플로 파일(`.github/workflows/*`), 자동화 테스트 디렉토리(`tests/`)
- **소스 디렉토리 / 파일:** 저장소 루트 단일 계층 (`index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.json`, `privacy.html`)
- **테스트 디렉토리:** 없음 (`tests/` 및 테스트 러너 부재 — `DBG-F008`로 기록)
- **설정 / 매니페스트 / 보안 / 빌드 문서:** `manifest.json`, `.gitignore`, `privacy.html`, `spec.md` §17, `BUILD_GUIDE.md`
- **점검 케이스 (Cases Checked):**
  - `AI_AUDIT_DOC_STANDARD.md` §19 Web/PWA 필수 패턴(`IMP-001`~`IMP-004`, `DBG-001`~`DBG-002`, `BUILD-001`, `DEP-001`, `TEST-001`, `ARCH-001`~`ARCH-002`, `SEC-001`~`SEC-008`, `DOC-BACKFILL-001`, `SPEC-GAP-001`)
  - 58개 DOM ID 일치, `i18nDict` 5개국어 × 65키, 7개 CDN `sha384` SRI, `app.js` 31개 함수(호출 그래프 및 고아 코드 포함), `saveToStorage()` 전체 19개 호출 라인 및 Chrome 백그라운드 수명주기, `innerHTML`/`outerHTML`/`querySelector` 전수, Mermaid/DOMPurify/KaTeX 살균 파이프라인, `sw.js` 라우팅 및 캐시 정책, ReadOnly 경계 전수
- **감사 중 실행한 명령 (모두 읽기 전용):**
  - `git status -sb`, `git log -n 3 --oneline` (커밋 이력 및 무수정 기준선 확인)
  - `Get-ChildItem -Path d:\web\webmemo -Depth 2` (파일 크기/구조 실측)
  - PowerShell `Select-String` / Node 정적 AST·심볼 카운트 점검 (Pass 1/2/3 병렬 수행; 실패한 실행 명령 없음)

---

## 2. Excluded Scope

| 제외 대상 | 제외 사유 (`AI_AUDIT_DOC_STANDARD.md` §5) | 비고 |
| --- | --- | --- |
| `node_modules/`, `dist/`, `target/`, `build/` | 무번들러 순수 정적 웹 프로젝트로 해당 디렉토리 자체가 존재하지 않음 | `.gitignore`에도 미사용 |
| `.git/` 내부 개체 및 `git` 훅 | 버전 관리 내부 메타데이터로 제품 런타임과 무관 (`git log` 요약만 참조) | - |
| `icons/icon-512.png`, `icons/screenshot-desktop.png` 바이너리 내부 | 바이너리 이미지 자산으로 존재 여부·파일 크기·`manifest.json` 선언 일치만 검증하고 픽셀 무결성/메타 청크 해부 제외 | 존재 및 크기 확인 완료 (`156,678B`, `122,516B`) |
| 로컬 데몬/네트워크 바인딩 검증 (`SEC-003`, `SEC-007`) | 백엔드 서버나 로컬 IPC 데몬이 없는 브라우저 전용 정적 SPA/PWA | N/A 처리 |
| 실 브라우저(Chrome/Edge/Safari/Firefox) 동적 E2E 실행 및 네트워크 실측 | 본 감사는 **코드/문서 무수정 정적 감사**로 수행되었으며, 저장소에 Playwright 등 자동화 테스트 스위트가 부재함 (`DBG-F008`) | `Chrome` 백그라운드 `InvalidStateError`/`visibilityState` 및 마크다운/SW 검증은 코드 경로 추적 근거로 판정하고 동적 검증은 `Re-audit Checklist`로 이관 |

---

## 3. Pass 1: Implementation Compliance Findings

### Pass 1 정합성 요약
- **검증 통과 (`Verified`):** `index.html` 58개 DOM ID ↔ `spec.md` §11.4/`designs.md` §6 1:1 일치, `i18nDict` 5개국어 × 65키(`app.js:112-448`), 소스 줄수/바이트 실측 일치, 7개 CDN `sha384` SRI 해시 일치, `loadCM6()` 9개 ESM 모듈 + 6종 `Compartment`, `ReadOnly` 가드 4종(`btn-cut`/`btn-paste`/`btn-replace`/`btn-replace-all`).
- **순방향(문서/UI → 코드) 불일치:** `IMP-F001` ~ `IMP-F009`, `IMP-F012`
- **역방향(코드 → 문서) 분류:**
  - `Accidental / Orphan Code`: `IMP-F010`(`fileInput`, `search-status` 도달 불가 분기), `IMP-F011`(`updateActiveTabContent` 고아 함수 + `IMPLEMENTATION_SUMMARY.md` 요약 노후화)
  - `Intentional but Undocumented` / `Spec Gap`: `IMP-F013`

---

## [IMP-F001] 로컬 타임머신(`webmemo_snapshots`) 복원 UI 부재 및 `README.md` 안내 괴리

- Pass:
  - Implementation
- Pattern: `IMP-001` (순방향 문서→코드: 도메인/저장 계층 vs UI 계층 분리 불일치)
- Area: 영속성 / 로컬 타임머신 UI (`webmemo_snapshots`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: IndexedDB `webmemo_snapshots`에 탭별 최근 10개 스냅샷을 저장·정리하는 백그라운드 쓰기 로직만 존재하고 사용자가 과거 리비전을 조회·복원하는 UI와 소비 경로가 전무하며, `README.md`는 제한 고지 없이 사용자 기능으로 소개한다.
- Evidence:
  - `app.js:496-521`: `saveToStorage()` 내 `localforage.getItem('webmemo_snapshots')`, 탭별 10개 FIFO `push`/`shift` 및 삭제 탭 정리만 수행하며 스냅샷 조회/복원 함수 없음
  - `README.md:18, 43, 68, 93, 118`: 5개국어 모두 "로컬 타임머신: 저장 시 탭별 최근 10개 리비전 스냅샷을 IndexedDB(`webmemo_snapshots`)에 자동 보관" 기재
  - `CHANGELOG.md:60`: `v2.7.0` 로컬 타임머신 추가 기재
  - `spec.md:67, 510`: 비목표 #3 "로컬 타임머신 복원 UI 미구현", `GAP-11`, `audit_roadmap.md:61` (Phase 6 후보)
- Expected: 문서화된 사용자 기능은 UI 계층까지 완결되거나, 미구현 UI 범위가 사용자 문서(`README.md`/`CHANGELOG.md`)에도 명확히 구분 표기되어야 한다.
- Actual: `webmemo_snapshots` 데이터는 생성·유지되지만 앱 내 어떠한 UI·명령·복구 경로에서도 소비되지 않는 write-only 상태이며, `README.md`에는 복원 UI 미구현 사실이 명시되어 있지 않다.
- Impact: 사용자가 `README.md`를 보고 리비전 복원을 기대하더라도 브라우저 DevTools로 IndexedDB를 직접 열지 않는 한 데이터를 복구할 수 없다.
- Suggested Fix: 단기(`v3.0.2` 문서 정합)로 `README.md` 5개국어 및 `CHANGELOG.md`에 "백그라운드 자동 스냅샷 저장만 구현(UI 복원은 Phase 6 예정)" 제약을 명시하고, 장기(Phase 6)로 스냅샷 열람·복원 모달 UI를 구현한다.
- Re-audit Method: `README.md` 제약 고지 또는 스냅샷 복원 UI 진입점·DOM ID·복원 경로가 `spec.md`/`designs.md`/코드에 일치하는지 대조 검증한다.
- Owner:
  - Architect / Coder
- Notes: `spec.md` §4 비목표 및 §18 `GAP-11`과 연동되는 `IMP-001` 계층 분리 이슈다.

---

## [IMP-F002] `#lang-select` 초기값(`'text/plain'`)과 HTML 옵션(`'Plain Text'`) 불일치

- Pass:
  - Implementation
- Pattern: `IMP-001` (순방향 UI-데이터 계약 불일치)
- Area: 구문 강조 드롭다운 및 탭 상태 계약 (`#lang-select`, `TabItem.lang`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `app.js`의 기본/초기 탭 `lang` 값은 `'text/plain'`이나 `index.html` `#lang-select`의 기본 옵션 `value`는 `'Plain Text'`여서 드롭다운 선택 표시가 공백이 되고 옵션이 중복 생성된다.
- Evidence:
  - `index.html:118`: `<option value="Plain Text">Plain Text</option>`
  - `app.js:98`: 초기 탭 `lang: 'text/plain'`
  - `app.js:643`: `autoDetectSyntax` 기본 `let mime = 'text/plain'`
  - `app.js:1038`: `closeTab` 마지막 탭 초기화 `lang: 'text/plain'`
  - `app.js:1057`: `addTab(title = null, content = '', lang = 'text/plain', handle = null)`
  - `app.js:1111, 1119`: `const lName = activeTab.lang || 'text/plain'; ... langSelect.value = activeTab.lang || 'text/plain';`
  - `app.js:1389, 1401, 1954`: `addTab(..., 'text/plain', ...)`
  - `spec.md:259, 505` (`GAP-06`)
- Expected: 초기 탭·새 탭·파일 열기·미인식 확장자 fallback 모두 `#lang-select`의 `<option>` `value`와 동일한 단일 표준 값(`'Plain Text'` 또는 `'text/plain'`)을 사용해야 한다.
- Actual: `loadActiveTabContent()`가 `langSelect.value = 'text/plain'`을 대입할 때 일치하는 옵션이 없어 `<select>`가 빈 칸으로 표시되며, 미인식 확장자 파일의 `autoDetectSyntax()`(`app.js:660-667`) 실행 시에만 `<option value="text/plain">text/plain</option>`이 동적 추가되어 `Plain Text`와 `text/plain` 두 옵션이 공존한다.
- Impact: 기본 평문 탭 및 새 탭에서 현재 구문 강조 언어 표시가 공백으로 보이며 사용자 혼선을 유발한다.
- Suggested Fix: `app.js:98, 643, 1038, 1057, 1111, 1119, 1389, 1401, 1954`의 기본값과 `spec.md` §11.1 `TabItem.lang`을 `'Plain Text'`로 통일하고(기존 IndexedDB 저장값 `'text/plain'` 로드 시 마이그레이션 변환 포함), `index.html:118`과 1:1 일치시킨다.
- Re-audit Method: 앱 초기 구동, 새 탭 추가, 마지막 탭 닫기, 미인식 파일 드롭 후 `document.getElementById('lang-select').value` 및 표시 텍스트가 `'Plain Text'`로 정상 선택되는지 확인한다.
- Owner:
  - Coder
- Notes: 기존 IndexedDB에 `'text/plain'`으로 저장된 탭 데이터 하위 호환 변환 처리가 함께 필요하다.

---

## [IMP-F003] `handleSaveFile()` 비한국어 기본 제목 미감지 (i18n 저장 계약 불일치)

- Pass:
  - Implementation
- Pattern: `IMP-001` (순방향 다국어·파일 저장 계약 → 코드 구현 누락)
- Area: 파일 저장 I/O 및 i18n (`handleSaveFile`, `newTabTitles`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `addTab()`은 UI 언어별로 5개국어 기본 제목을 생성하지만 `handleSaveFile()`은 한국어 `'무제'`와 `'새 문서'`만 검사하여 비한국어 새 탭 저장 시 파일명 프롬프트가 동작하지 않는다.
- Evidence:
  - `app.js:1055-1058`: `newTabTitles = { 'ko': '새 문서', 'en': 'Untitled', 'ja': '新規', 'zh-TW': '新檔案', 'zh-CN': '新文件' }`
  - `app.js:98, 1038`: 초기 탭 및 마지막 탭 재생성 시 `'무제 1'` 하드코딩
  - `app.js:1426, 1455, 1482`: `if (suggestedName.includes('무제') || suggestedName.includes('새 문서'))`
  - `spec.md:231, 507` (`GAP-08`)
- Expected: 5개국어 `newTabTitles`로 생성된 모든 기본 제목(`'무제'`, `'새 문서'`, `'Untitled'`, `'新規'`, `'新檔案'`, `'新文件'`) 저장 시 `prompt-save-name` 프롬프트와 `untitled.txt` 기본 제안명이 일관되게 동작해야 한다.
- Actual: `en`/`ja`/`zh-TW`/`zh-CN` UI에서 새 탭 저장 시 `prompt()`가 호출되지 않고 확장자 없는 `'Untitled'`, `'新規'`, `'新檔案'`, `'新文件'` 그대로 저장·다운로드된다.
- Impact: 비한국어 사용자의 새 문서 저장 UX가 누락되고 확장자 기반 구문 자동 감지(`autoDetectSyntax`)가 작동하지 않는다.
- Suggested Fix: `Object.values(newTabTitles)` 및 `'무제'`를 포괄하는 공용 헬퍼 `isDefaultTabTitle(title)`을 정의해 `app.js:1426, 1455, 1482` 세 분기에 일괄 적용하고, `app.js:98, 1038`의 `'무제 1'`도 `newTabTitles` 기반으로 생성한다. 또한 `app.js:1454, 1481`의 `let suggestedName` 중복 재선언을 정리한다.
- Re-audit Method: `en`/`ja`/`zh-TW`/`zh-CN` 각 언어로 전환 후 `#btn-add-tab` → `Ctrl+S` 실행 시 `prompt-save-name` 프롬프트가 호출되는지 확인한다.
- Owner:
  - Coder
- Notes: `DBG-F007` 항목 5와 동일 증상.

---

## [IMP-F004] `loadActiveTabContent()`의 무조건적 `.modified` 제거 및 `setTheme`/`setFontSize` 중복 호출

- Pass:
  - Implementation
- Pattern: `IMP-001`, `IMP-004` (UI-상태 계약 위반 및 인과 경로 훼손)
- Area: 탭 전환 및 수정 상태 표시 (`isModified`, `loadActiveTabContent`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `loadActiveTabContent()`가 `activeTab.isModified` 여부를 확인하지 않고 `.modified` 클래스를 무조건 제거하며, 매 탭 전환마다 `setTheme()`/`setFontSize()`를 호출해 중복 저장 및 상태바 덮어쓰기를 일으킨다.
- Evidence:
  - `app.js:925`: `renderTabs()`에서 `tab.isModified ? 'modified' : ''` 클래스 부여
  - `app.js:1124-1125`: `loadActiveTabContent()` 내 `setTheme(appData.theme); setFontSize(appData.fontSize);`
  - `app.js:874-875, 901`: `setFontSize()`는 `saveToStorage()` + `showStatus('글꼴 크기: ...')`, `setTheme()`은 `saveToStorage()` + 마크다운 재렌더 호출
  - `app.js:1131-1132`: `if (currentTabUI) currentTabUI.classList.remove('modified');` (`activeTab.isModified` 미확인)
  - `app.js:1008-1009`: `switchTab()`이 `loadActiveTabContent()` 직후 또 `saveToStorage()` 호출
  - `spec.md:333, 506` (`GAP-07`), `designs.md:211`, `LESSONS_LEARNED.md` L-03
- Expected: 탭 전환 시 `activeTab.isModified`가 `true`이면 `.modified`(`*`) 표시가 유지되어야 하며, 에디터 스타일 재적용은 `saveToStorage()`·`showStatus()` 부수 효과 없이 DOM/CM6만 갱신해야 한다.
- Actual: `renderTabs()` 직후 `loadActiveTabContent()`가 활성 탭의 `.modified` 클래스를 지워 미저장 `*` 표시가 사라지고, 탭 전환 1회당 `saveToStorage()`가 3회 호출되며 상태바가 `'글꼴 크기: 14px'`로 덮어써진다.
- Impact: 미저장 탭의 시각적 경고가 소실되어 사용자 데이터 손실 인지성이 떨어지고, 탭 전환 시 불필요한 IndexedDB/스냅샷 I/O와 상태 메시지 손실이 발생한다.
- Suggested Fix: `app.js:1131-1132`를 `if (currentTabUI) currentTabUI.classList.toggle('modified', !!(activeTab && activeTab.isModified));`로 수정하고, `setTheme()`/`setFontSize()`에서 저장·알림 없는 순수 UI 반영 헬퍼를 분리해 `loadActiveTabContent()`에서 호출한다.
- Re-audit Method: 탭 A를 수정해 `*` 표시를 만든 뒤 탭 B로 전환했다가 탭 A로 복귀했을 때 `.tab-title.modified` 클래스가 유지되고 `saveToStorage`가 `switchTab`에서 중복 호출되지 않는지 확인한다.
- Owner:
  - Coder
- Notes: Pass 2 `DBG-F002`와 직접 연결되며 `DBG-F001`의 백그라운드 저장 경합 완화에도 필수적이다.

---

## [IMP-F005] PWA `sw.js` 캐시 버전(`v3.0.0`) 불일치, `unpkg.com` 캐싱 누락 및 `localhost` 미등록

- Pass:
  - Implementation
- Pattern: `IMP-001` (배포·PWA 아티팩트 계약 불일치)
- Area: PWA / Service Worker (`sw.js`, `index.html`, `manifest.json`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `sw.js`의 `CACHE_NAME`이 `v3.0.0`에 머물러 있고, UI 아이콘 라이브러리(`unpkg.com/@phosphor-icons/web@2.1.1`)가 `CDN_RESOURCES` 및 `isCDN`에서 누락되어 완전 오프라인 PWA 계약과 어긋난다.
- Evidence:
  - `sw.js:5`: `const CACHE_NAME = 'webmemo-v3.0.0';` vs `spec.md:4`, `CHANGELOG.md:13`, `BUILD_GUIDE.md:3` (`v3.0.1`)
  - `index.html:60`: `<script src="https://unpkg.com/@phosphor-icons/web@2.1.1"></script>`
  - `sw.js:18-26`: `CDN_RESOURCES` 7개 항목에 `unpkg.com` 없음
  - `sw.js:70-73`: `isCDN` 호스트 검사에 `unpkg.com` 누락
  - `sw.js:8-15`: `APP_SHELL`에 `privacy.html`, `icons/screenshot-desktop.png` 미포함
  - `index.html:257`: `location.protocol === 'https:'` 조건으로 `http://localhost` 제외
  - `manifest.json:4` ("works completely offline"), `spec.md:500-502` (`GAP-01`~`GAP-03`)
- Expected: 앱 릴리스 버전과 `CACHE_NAME`이 동기화되고, 앱 UI가 의존하는 모든 외부 CDN(`unpkg.com` 포함)이 오프라인 캐시 대상에 포함되어야 하며, `localhost` 검증 경로 정책이 문서와 일치해야 한다.
- Actual: 오프라인 PWA 전환 시 Phosphor Icons CSS/웹폰트가 SW 캐시에 저장되지 않아 툴바 아이콘 글리프가 누락될 수 있고, 캐시 키가 `v3.0.0`으로 남아 있다.
- Impact: 오프라인 PWA 모드에서 툴바 핵심 버튼의 시각적 식별성이 손실되고 버전 업그레이드 시 구버전 캐시 정리·갱신 계약이 훼손된다.
- Suggested Fix: `sw.js:5` `CACHE_NAME`을 다음 릴리스 버전에 맞게 갱신하고, `CDN_RESOURCES` 및 `isCDN`(보안상 `SEC-F004` 호스트 정확 일치 allowlist 적용)에 `unpkg.com/@phosphor-icons/web@2.1.1` 관련 리소스를 추가한다. `index.html:257`의 `localhost`/`127.0.0.1` 허용 및 `APP_SHELL` 포함 범위를 결정해 반영한다.
- Re-audit Method: HTTPS 또는 `localhost`에서 SW 설치 후 오프라인 모드 전환 시 모든 툴바 아이콘이 렌더링되고 Cache Storage에 `unpkg.com` 리소스가 존재하는지 확인한다.
- Owner:
  - Coder
- Notes: Pass 2 `DBG-F004`, Pass 3 `SEC-F004`와 함께 수정해야 한다(`XPF-F006`).

---

## [IMP-F006] 툴팁 단축키 `Ctrl+Minus` / `Ctrl+Plus` (`Ctrl+-` / `Ctrl++`) 미구현

- Pass:
  - Implementation
- Pattern: `IMP-001` (순방향 UI 툴팁 계약 → 코드 키 핸들러 누락)
- Area: 키보드 단축키 및 글꼴 확대/축소 CTA
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: HTML과 5개국어 `i18nDict` 툴팁이 `Ctrl+Minus`/`Ctrl+Plus`(`Ctrl+-`/`Ctrl++`) 단축키를 안내하지만 전역 `keydown` 핸들러에 구현되어 있지 않다.
- Evidence:
  - `index.html:101-102`: `#btn-zoom-out` `title="글꼴 축소 (Ctrl+Minus)"`, `#btn-zoom-in` `title="글꼴 확대 (Ctrl+Plus)"`
  - `app.js:129-130, 196-197, 263-264, 330-331, 397-398`: 5개 언어 모두 `Ctrl+-`, `Ctrl++` 표기
  - `app.js:1798-1850`: `keydown` 리스너에 `+`/`=`/`-` 분기 없음
  - `spec.md:341-352, 511` (`GAP-12`)
- Expected: UI 툴팁에 안내된 단축키로 `setFontSize(appData.fontSize ± 2)`가 실행되거나, 브라우저 줌과 분리하기 위해 툴팁에서 단축키 표기를 제거해야 한다.
- Actual: `Ctrl+-` 또는 `Ctrl++` 입력 시 에디터 폰트 크기는 변하지 않고 브라우저 페이지 전체 확대/축소가 동작한다.
- Impact: `Ctrl+-`/`Ctrl++` 단축키를 누른 사용자가 에디터 글꼴 크기 조정을 기대했으나 브라우저 전체 배율이 변경되어 UI 레이아웃·가독성 혼란이 발생한다.
- Suggested Fix: `app.js:1841-1848`에 `modKey` + `'='`/`'+'`/`'-'` 핸들러(`e.preventDefault(); setFontSize(...)`)를 구현하고 `spec.md` §11.6에 추가하거나, 툴팁에서 단축키 문구를 제거한다.
- Re-audit Method: 에디터 포커스 상태에서 `Ctrl/Cmd + =` 및 `Ctrl/Cmd + -` 입력 시 `appData.fontSize`가 ±2px 변경되는지 확인(또는 툴팁 제거 확인)한다.
- Owner:
  - Architect / Coder
- Notes: 브라우저 줌 예약 키 가로채기 정책은 `DR-10` 기조와 함께 결정이 필요하다(§9 참조).

---

## [IMP-F007] 젠 모드(`#btn-zen` / `F11`)의 `requestFullscreen()` 미호출 및 `msg-zen-exit` 인과 경로 단절

- Pass:
  - Implementation
- Pattern: `IMP-001` (순방향 UI 계약 → 코드 인과 경로 불완전)
- Area: 젠 모드 / 전체화면 (`#btn-zen`, `F11`, `fullscreenchange`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: `#btn-zen` 및 `F11` 툴팁이 "전체화면(Fullscreen)"을 표방하고 `Escape`/`fullscreenchange` 코드는 `document.fullscreenElement`를 가정하지만, 정작 진입 핸들러는 `requestFullscreen()`을 호출하지 않으며 해제 시에도 `msg-zen-exit`를 출력하지 않는다.
- Evidence:
  - `index.html:103`: `title="젠 모드 (전체화면) (F11)"`, `app.js:131, 198, 265, 332, 399`
  - `app.js:1540-1544`: `#btn-zen` 핸들러가 `document.body.classList.toggle('zen-mode')` 후 항상 `showStatus(t('msg-zen-toggle'))`만 호출
  - `app.js:1810-1812`: `Escape` 키 핸들러(`if (document.fullscreenElement) document.exitFullscreen(); showStatus(t('msg-zen-exit'));`)
  - `app.js:1821-1823`: `F11` → `document.getElementById('btn-zen').click()`
  - `app.js:1857-1862`: `fullscreenchange` 핸들러
  - `spec.md:512` (`GAP-13`)
- Expected: 젠 모드 진입 시 실제 Fullscreen API를 호출하거나(실패 시 CSS fallback), CSS 전용 젠 모드라면 툴팁·문서·해제 메시지(`msg-zen-toggle` vs `msg-zen-exit`)가 일관되게 동작해야 한다.
- Actual: `#btn-zen` 클릭이나 `F11` 키로 진입 시 네이티브 전체화면으로 전환되지 않고 CSS `zen-mode`만 토글되며, 버튼/`F11` 재입력으로 종료 시 `msg-zen-exit` 대신 `msg-zen-toggle` 메시지가 표시된다.
- Impact: 사용자가 전체화면 버튼을 눌러도 브라우저 전체화면으로 전환되지 않고, 토글 종료 시에도 진입 메시지가 반복 출력되어 상태 피드백이 부정확하다.
- Suggested Fix: `document.body.classList.contains('zen-mode')` 상태에 따라 `requestFullscreen().catch(() => {})` 및 `exitFullscreen()` 연동과 `t('msg-zen-toggle')`/`t('msg-zen-exit')` 분기를 일치시키거나, CSS 집중 모드로만 운용 시 툴팁/문서에서 전체화면 표현을 제거한다.
- Re-audit Method: `#btn-zen` 클릭과 `F11` 토글 시 전체화면 진입/해제 및 상태바 메시지(`msg-zen-toggle` ↔ `msg-zen-exit`) 전환을 확인한다.
- Owner:
  - Architect / Coder
- Notes: `designs.md` §2.2 다이어그램도 `ZenMode --> EditorOnly: F11 / ESC / fullscreenchange`로 기술하고 있어 정책 정합화가 필요하다.

---

## [IMP-F008] `#btn-confirm-cancel` 인라인 스타일 CSS 변수 오타 (`--bg-hover` vs `--btn-hover`)

- Pass:
  - Implementation
- Pattern: `IMP-001` (디자인 토큰 계약 → 마크업 불일치)
- Area: UI 스타일 / 확인 모달 (`#btn-confirm-cancel`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: `#btn-confirm-cancel`의 인라인 `background`가 정의되지 않은 CSS 변수 `var(--bg-hover)`를 참조하고 있다.
- Evidence:
  - `index.html:225`: `style="... background: var(--bg-hover); ..."`
  - `styles.css:17, 30, 44, 57, 70`: 5개 테마 모두 `--btn-hover`로 정의(`--bg-hover` 미정의)
  - `designs.md:105, 271`, `spec.md:503` (`GAP-04`)
- Expected: 5종 테마 토큰(`--btn-hover`)과 동일한 변수를 참조하여 버튼 배경색이 정상 표시되어야 한다.
- Actual: 미정의 변수 참조로 인해 취소 버튼 배경이 투명 fallback으로 렌더링된다.
- Impact: 미저장 탭 닫기 확인 모달의 취소 버튼 배경색이 투명하게 표시되어 테마 일관성 및 시각적 클릭 유도성이 저하된다.
- Suggested Fix: `index.html:225`의 `var(--bg-hover)`를 `var(--btn-hover)`로 수정한다(가능 시 인라인 스타일을 `styles.css` 클래스로 이관).
- Re-audit Method: 5개 테마 각각에서 `#confirm-modal` 표시 시 `#btn-confirm-cancel`의 computed `backgroundColor`가 `--btn-hover` 값과 일치하는지 확인한다.
- Owner:
  - Coder
- Notes: `spec.md` §18 `GAP-04` 및 `designs.md` §11과 일치한다.

---

## [IMP-F009] i18n 미적용 하드코딩 한국어 문자열 잔존 및 누락 번역 키

- Pass:
  - Implementation
- Pattern: `IMP-001` (순방향 5개국어 i18n 계약 → 코드/CSS/HTML 누락)
- Area: 다국어(i18n) 및 UI 텍스트 (`app.js`, `styles.css`, `index.html`, `sw.js`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: 5개국어 i18n 지원을 표방하지만 CSS, HTML 툴팁, JS 상태·에러·치환·초기 탭명 여러 지점에 한국어가 하드코딩되어 있고 일부 UI 툴팁 키가 `i18nDict`에 없다.
- Evidence:
  - `styles.css:447`: `content: '📂 파일을 여기에 놓으세요';`
  - `app.js:98, 1038`: `title: '무제 1'`
  - `app.js:531, 547`: `' - 비상 백업 1회 다운로드'`, `' - 용량 부족 (데이터 정리 필요)'`
  - `app.js:875`: ``showStatus(`글꼴 크기: ${size}px`)`` (`initApp()` 초기 실행 시 비한국어 상태바에도 출력됨)
  - `app.js:1167`: `'⚠️ 문서가 너무 큽니다 (100KB 초과). 마크다운 프리뷰가 비활성화되었습니다.'`
  - `app.js:1296, 1318`: `'⚠️ Mermaid 구문 오류: '`, `'⚠️ KaTeX 오류: '`
  - `app.js:1574`: ``showStatus(`언어: ${...}`)``
  - `app.js:1955`: ``showStatus(`📂 ${file.name} 열림`)``
  - `app.js:2120`: ``searchStatus.textContent = `${window.searchAllMatches.length}개 변경됨` ``
  - `app.js:1749, 1757, 1768, 2085`: 잘라내기/복사/붙여넣기/단건 치환 완료 시 `'status-ready'` 키를 재사용하면서 fallback만 한국어 표기
  - `app.js:589-592`: `initApp()`에서 `setFontSize()` 직후 `applyLanguage()`가 실행되므로 `#status-msg`가 `'글꼴 크기: 14px'`여서 `status-ready` 치환 조건 불발
  - `app.js:626-634, 1581-1585`: `ui-lang-select` 변경 시 `#md-toc`의 `.md-toc-title` 미갱신
  - `index.html:149, 157, 195, 197`: Word Wrap/Vim 토글 컨테이너 `title`은 ID 자체가 없고, `#btn-search-prev`/`#btn-search-next` `title`은 `i18nDict` 키가 없음
  - `sw.js:92`: `'오프라인 - 리소스를 찾을 수 없습니다'`
  - `spec.md:508` (`GAP-09`), `designs.md:272`
- Expected: 모든 사용자 노출 문자열·오류·상태바·드롭존·검색 및 토글 툴팁이 `appData.uiLang`에 따라 5개 언어로 일관되게 표시되어야 한다.
- Actual: 비한국어 브라우저에서도 초기 부팅 상태바(`글꼴 크기: 14px`), 초기 탭 제목(`무제 1`), 드롭존 문구, 100KB 경고, Mermaid/KaTeX 오류, 일괄 치환 카운트, 검색 이전/다음 및 토글 툴팁이 한국어로 노출된다.
- Impact: 영어·일본어·번체/간체 중국어 UI 사용자에게 초기 부팅 시점부터 한국어 상태바·제목·오류·드롭존 문구가 노출되어 다국어 완성도가 저하된다.
- Suggested Fix: 누락된 메시지·툴팁 키를 `i18nDict` 5개 언어에 추가하고, `styles.css:447`은 `data-drop-label` 속성(`content: attr(data-drop-label)`)으로 이관하며, `applyLanguage()`에서 TOC 제목 및 상태바 초기 문구까지 동기화한다. `sw.js:92`는 영문 또는 중립 문구(`Offline - Resource not found`)로 정비한다.
- Re-audit Method: `uiLang='en'`으로 초기 로드 및 언어 전환 후 툴바·모달·드롭존·상태바·프리뷰 오류·치환 카운트에 한국어 문자열이 노출되지 않는지 점검한다.
- Owner:
  - Coder
- Notes: `spec.md` §18 `GAP-09`와 연계.

---

## [IMP-F010] 미사용 DOM 참조 `fileInput` 및 도달 불가 분기(`search-status`) 고아 코드 잔존

- Pass:
  - Implementation
- Pattern: `IMP-002` (역방향 코드→문서: `Accidental / Orphan Code`)
- Area: DOM 바인딩 및 `applyLanguage()` (`app.js`)
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: 존재하지 않는 `#file-input`을 조회하는 `fileInput` 상수와 `applyLanguage()` 내 절대 실행될 수 없는 `search-status` 분기가 잔존한다.
- Evidence:
  - `app.js:478`: `const fileInput = document.getElementById('file-input');` (`index.html`에 `id="file-input"` 없음, `app.js` 내 참조 0건, 실제 열기 fallback은 `app.js:1393` 동적 `<input>` 사용)
  - `app.js:578`: `for (const [id, text] of Object.entries(dict))` 내부의 `if (el.tagName === 'SPAN' && el.id === 'search-status') el.textContent = '';` (`'search-status'`는 `i18nDict` 키가 아니므로 도달 불가)
  - `spec.md:504` (`GAP-05`)
- Expected: 모든 DOM 참조와 조건 분기는 실제 마크업 요소 및 데이터 계약에 연결되어 소비되어야 한다.
- Actual: `fileInput`은 항상 `null`인 미사용 변수이고, `app.js:578`은 실행되지 않는 죽은 분기다.
- Impact: 기능적 오동작은 없으나, 존재하지 않는 DOM 요소(`#file-input`)와 도달 불가능한 조건 분기가 유지보수 시 잘못된 가정을 유발한다.
- Suggested Fix: `app.js:478`의 `fileInput` 선언을 제거하고, `app.js:578`의 도달 불가 분기를 제거하거나 언어 변경 시 `#search-status` 초기화가 의도라면 `for` 루프 밖에서 명시적으로 처리한다.
- Re-audit Method: `app.js`에서 `file-input`/`fileInput` 검색 시 0건이며 `applyLanguage()`에 도달 불가 조건이 없는지 확인한다.
- Owner:
  - Coder
- Notes: 기능적 오동작은 없으나 유지보수 시 잘못된 DOM ID 가정을 유발한다.

---

## [IMP-F011] 미사용 함수 `updateActiveTabContent()` 잔존 및 `IMPLEMENTATION_SUMMARY.md` 요약 불일치

- Pass:
  - Implementation
- Pattern: `IMP-004`, `IMP-002` (보조 요약 문서 노후화 + 역방향 `Accidental / Orphan Code`)
- Area: `app.js` 함수 인벤토리 및 `IMPLEMENTATION_SUMMARY.md`
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: `updateActiveTabContent()` 함수가 코드베이스 어디에서도 호출되지 않는 고아 함수임에도 `IMPLEMENTATION_SUMMARY.md`에 활성 핵심 함수로 등재되어 있다.
- Evidence:
  - `app.js:1143-1151`: `function updateActiveTabContent()` 선언만 존재, 전체 파일 내 호출처 0건(실제 입력 반영은 `app.js:729-751` `EditorView.updateListener`가 수행)
  - `IMPLEMENTATION_SUMMARY.md:74, 97`: `app.js` 31개 함수 레퍼런스에 `updateActiveTabContent()`를 활성 함수로 기재 (`spec.md:148`, `BUILD_GUIDE.md:51`도 31개 함수 표기)
  - 부수 확인: `app.js:1486` 주석 `// Re-use downloadFile logic`과 달리 `handleSaveFile` Blob fallback(`app.js:1487-1494`)은 `downloadFile()`(`app.js:1511`)을 재사용하지 않고 중복 구현함
- Expected: 보조 요약 문서는 실제 호출되는 활성 함수만 핵심 진입점으로 기술해야 하며, 미사용 레거시 함수는 제거되거나 폐기 상태가 명시되어야 한다.
- Actual: 호출되지 않는 CM5 시절 잔재 `updateActiveTabContent()`가 코드에 남아 있고, `IMPLEMENTATION_SUMMARY.md`가 이를 활성 API처럼 문서화하고 있다.
- Impact: `IMPLEMENTATION_SUMMARY.md`를 참고하는 후속 작업자/감사자가 미사용 레거시 함수를 활성 경로로 오인할 수 있고, Blob 다운로드 중복 코드가 유지보수 비용을 높인다.
- Suggested Fix: `app.js:1143-1151`의 미사용 `updateActiveTabContent()`를 삭제하고 `IMPLEMENTATION_SUMMARY.md` §3·§4 및 `spec.md` §8/`BUILD_GUIDE.md` §3의 함수 수 표기를 동기화한다. `handleSaveFile` Blob 다운로드 중복도 `downloadFile()` 또는 공통 헬퍼로 통합한다.
- Re-audit Method: `app.js` 내 모든 최상위 함수의 호출처를 정적 검색해 미사용 함수가 0개인지, `IMPLEMENTATION_SUMMARY.md` 함수 표와 일치하는지 확인한다.
- Owner:
  - Architect / Coder
- Notes: `updateActiveTabContent()`는 `renderTabs()`까지 호출하는 구버전 경로이므로 실수로 연결할 경우 오히려 UI thrashing을 유발할 수 있다.

---

## [IMP-F012] 백업 복원(`#restore-input`) 시 `DOMPurify` 훅 중복 등록 및 토글/마크다운 상태 동기화 누락

- Pass:
  - Implementation
- Pattern: `IMP-001`, `IMP-002` (보안·초기화 1회 계약 위반 및 복원 인과 경로 누락)
- Area: 워크스페이스 복원 (`#restore-input`, `initApp()`)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: 백업 JSON 복원 시 `initApp()`이 재호출되면서 `DOMPurify.addHook`이 중복 등록되고, `markdownMode`/`wordWrap`/`vimMode`의 `false` 방향 또는 `toggle-vim` UI 동기화가 누락된다.
- Evidence:
  - `spec.md:82`, `DESIGN_DECISIONS.md:48`, `app.js:2176`: `DOMPurify.addHook` 1회 등록 계약
  - `app.js:1704-1713`: `restoreInput` change 리스너에서 `appData = parsed` 대입 후 `initApp()` 재호출
  - `app.js:2180-2184`: `initApp()` 내 중복 가드 없이 `DOMPurify.addHook('afterSanitizeAttributes', ...)` 매번 호출
  - `app.js:2197-2207`: `initApp()`이 `appData.markdownMode === true`, `appData.wordWrap === true`일 때만 클래스/체크를 켜고 `false`일 때 끄지 않음
  - `app.js:1625-1628` vs `app.js:2138-2211`: `toggle-vim.checked = appData.vimMode` 동기화가 `setupEventListeners()`에만 있고 `initApp()`에 없음
  - `spec.md:509` (`GAP-10`)
- Expected: `DOMPurify.addHook`은 앱 생명주기 동안 정확히 1회만 등록되어야 하며, 워크스페이스 복원 시 `btn-markdown`, `#preview`, `toggle-wordwrap`, `toggle-vim`의 UI 상태가 복원된 `appData`와 양방향(ON/OFF 모두) 일치해야 한다.
- Actual: 복원을 반복할수록 `DOMPurify` 훅이 누적되며, 복원 전 `markdownMode`/`wordWrap`/`vimMode`가 켜져 있었고 복원 파일에서는 꺼져 있는 경우(또는 반대로 `vimMode: true` 파일 복원 시) 툴바 토글 상태가 실제 에디터 상태와 어긋난다.
- Impact: 워크스페이스 백업 복원을 반복할수록 `DOMPurify` 훅이 누적되어 성능·메모리 저하가 발생하고, `markdownMode`/`wordWrap`/`vimMode` 토글 UI 상태가 실제 에디터 상태와 불일치한다.
- Suggested Fix: `DOMPurify.addHook`을 모듈 레벨 1회 또는 `purifyHookRegistered` 가드로 보호하고, `initApp()`에서 `btnMarkdown`/`preview`/`toggleWordwrap.checked`/`toggleVim.checked`를 boolean 값 그대로(`toggle`/`= !!...`) 동기화한다. 또한 `restoreInput` 스키마 정제와 통합한다(`SEC-F001`, `DBG-F003`, `XPF-F005`).
- Re-audit Method: `markdownMode`/`wordWrap`/`vimMode`를 ON 상태로 둔 뒤 모두 OFF인 백업 JSON을 복원하고(및 반대 경우 포함), `DOMPurify` 훅 호출 횟수가 1회인지와 3개 UI 토글 상태가 일치하는지 검증한다.
- Owner:
  - Coder
- Notes: Pass 2 `DBG-F003` 및 Pass 3 `SEC-F001`과 연동된다.

---

## [IMP-F013] 역방향(코드→문서) 미문서화 동작 및 명세 갭 보강 필요 항목

- Pass:
  - Implementation
- Pattern: `DOC-BACKFILL-001`, `SPEC-GAP-001` (역방향 코드→문서 분류)
- Area: 명세/설계 문서 동기화 (`spec.md`, `designs.md`)
- Severity: `Info`
- Status: `Needs Documentation Recovery`
- Summary: 코드에 존재하나 명세에서 누락되었거나 의도·허용 범위 명시가 필요한 동작들을 `Intentional but Undocumented`와 `Spec Gap`으로 분류한다.
- Evidence:
  - **[Intentional but Undocumented]** `app.js:1112, 1554` vs `app.js:642`: `loadActiveTabContent()` 및 `langSelect` 변경은 `l.alias`까지 검색하나 `autoDetectSyntax()`는 `extensions`와 `name`만 검색.
  - **[Intentional but Undocumented]** `app.js:1802-1849, 2128-2134`: `Escape` 키의 2개 리스너 협력(검색/확인 모달 표시 시 `1806`행 조기 return → `2128`행 검색 모달 닫기) 및 `Shift+T`/`Shift+S`/`F11`/`PageUp`/`PageDown`의 `switch` 선행 평가 순서.
  - **[Intentional but Undocumented]** `app.js:457, 739, 748, 1359, 2016-2018`: `closedTabs`, `statusTimeout`, `window.markdownPreviewTimer`, `window.saveTimer`, `window.searchLastQuery`, `window.searchMatchIndex`, `window.searchAllMatches` 상태 변수가 `spec.md` §11.5 플래그·상태 표에서 누락(`IMPLEMENTATION_SUMMARY.md` §2에는 일부 표기).
  - **[Spec Gap (`Needs Spec Clarification`)]** `app.js:1942-1946` vs `639`: DropZone이 닷파일(`.gitignore`)·무확장자(`Makefile`)를 허용한 뒤 `autoDetectSyntax(file.name)`에 전달하면 `split('.').pop()`이 `'gitignore'`/`'makefile'`을 확장자로 취급하고, `fileOptions`(13종, `app.js:1377`)와 DropZone(32종, `app.js:1916`) 확장자 화이트리스트 분리 정책이 명세에 미정의됨.
  - **[Spec Gap (`Needs Spec Clarification`)]** `app.js:1704-1706`: 워크스페이스 JSON 복원 시 `parsed.tabs` 존재 외 필수 필드(`activeTabId` 유효성, 누락 설정 기본값 병합) 검증 계약이 `spec.md` §12.4에 미정의됨.
- Expected: 다중 소스(코드·주석·구현 요약)로 의도가 뒷받침된 사실은 `spec.md`/`designs.md`에 역방향 복구(Backfill)되고, 확장자·복원 스키마 정책처럼 결정이 필요한 갭은 명세에 명시되어야 한다.
- Actual: 위 구현 세부 계약 및 상태 변수가 `spec.md` §10.4, §11.5, §12.4에 빠져 있어 후속 수정 시 회귀나 판단 모호성을 남긴다.
- Impact: `spec.md` §10.4, §11.5, §11.6, §12.4에 구현 세부 계약과 전역 상태 변수가 누락되어 후속 수정·감사 시 회귀 위험과 판단 모호성이 남는다.
- Suggested Fix: `Intentional but Undocumented` 항목 3건은 `spec.md` §10.4·§11.5·§11.6에 보강 기록하고, `Spec Gap` 2건(확장자 리스트 통일 여부, `restoreInput` 스키마 검증 계약)은 아키텍트 판단 후 `spec.md`에 확정 반영한다.
- Re-audit Method: `spec.md` 개정 후 해당 절(§10.4, §11.5, §11.6, §12.4)과 `app.js` 실제 구현 간 불일치가 없는지 대조한다.
- Owner:
  - Architect
- Notes: `AI_AUDIT_DOC_STANDARD.md` §14~§15 기준에 따라 코드 단독 사실의 무분별한 승격을 피하고 다중 근거 항목과 `Needs Spec Clarification` 대상을 분리 분류했다.

---

## 4. Pass 2: Debug / Engineering Quality Findings

### 크롬 업데이트 후 백그라운드 `emergency backup` JSON 자동 다운로드 현상 — 심층 원인 분석(RCA) 및 수정 설계안

> [!CAUTION]
> 사용자가 WebMemo 탭을 열어둔 채 다른 사이트를 탐색할 때 갑자기 `webmemo_emergency_YYYY-MM-DDTHH-MM-SS.json`이 자동 다운로드되는 현상은 단일 버그가 아니라 **비직렬 다중 저장 + 최신 Chrome 백그라운드 타이머/동결(Freezing) 정책 + `localForage 1.10.0` stale IDB 커넥션 + 포그라운드 가드 없는 `a.click()` + `emergencyTriggered` 리셋 루프**가 결합된 구조적 장애(`DBG-F001`)다.

#### A. 발생 메커니즘 (5단계 인과 체인)
1. **초기화·전환 시 비직렬 다중 `saveToStorage()` 경합 (`app.js:486-550` 외 18개 활성 호출처):**
   - `initApp()` 실행 중 `setTheme()`(`2190`), `setFontSize()`(`2192`), `loadActiveTabContent()`(`2210` → 내부 `1124` `setTheme`, `1125` `setFontSize`)이 `await` 없이 **연속 4회의 `saveToStorage()`**를 동시 발사하며, `addTab()`(`1071-1074`) 역시 최대 4중 동시 호출을 일으킨다. 각 호출은 `webmemo_data` `setItem`과 `webmemo_snapshots` `getItem`/`setItem`을 수행해 최대 8~12개 IndexedDB 트랜잭션이 비직렬 경합한다.
   - 편집 중에는 `EditorView.updateListener`(`749`)가 `2000ms` 디바운스 타이머(`window.saveTimer`)로 `saveToStorage()`를 예약한다.
2. **백그라운드 타이머 스로틀링 지연 발화:**
   - `app.js` 전체에 `visibilitychange`, `pagehide`, `freeze` 선제 플러시 리스너가 전혀 없다. 타이핑 직후 사용자가 다른 사이트 탭으로 이동하면 미만료 `window.saveTimer` 또는 미완료 비동기 저장이 백그라운드로 이월된다.
   - 최신 Chrome의 백그라운드 타이머 스로틀링(Intensive Wake-Up Throttling, 5분 경과 시 최소 1분 간격 정렬) 및 Energy Saver/Tab Freezing은 해당 타이머를 정지시켰다가 정렬 윈도우 또는 해제 시점에 뒤늦게 발화시킨다.
3. **Tab Freezing / Memory Saver에 의한 유휴 IDB 커넥션 종료 및 `localForage` stale 캐시 충돌:**
   - 백그라운드 탭이 유휴·동결(Freeze)되거나 Memory Saver로 상태 전환될 때 Chrome은 내부 `IDBDatabase` 커넥션을 닫거나 closing 상태로 전환한다.
   - `localForage 1.10.0`은 내부 `_dbInfo.db`에 기존 `IDBDatabase` 인스턴스를 캐싱하고 있어, 뒤늦게 깨어난 `saveTimer` 콜백(또는 언로드 복원 시 재실행된 `initApp()` 4중 호출)이 `localforage.setItem(STORAGE_KEY, dataToSave)`(`490`)를 호출할 때 닫힌 커넥션에 `db.transaction()`을 시도하여 **`InvalidStateError` (`The database connection is closing`)** 또는 **`AbortError`**가 발생한다.
4. **부수 실패 벡터 (`DataCloneError` 및 `file://` `localStorage` 폴백 `QuotaExceededError`):**
   - `app.js:488`의 `{ ...appData }`가 `tabs[i].handle`(`FileSystemFileHandle`)을 그대로 포함하고 있어 핸들 무효화·비직렬 컨텍스트에서 `DataCloneError`가 발생하면 동일하게 `catch (err)`로 진입한다.
   - `file://` 실행 시 IndexedDB 차단으로 `localForage`가 `localStorage` 드라이버로 폴백되면 5MB 초과 시 `QuotaExceededError`가 발생하고, `FileSystemFileHandle`이 `{}`로 직렬화되어 추후 `handleSaveFile()`(`1446` `handle.queryPermission`)에서 `TypeError`까지 유발한다.
5. **백그라운드 무차별 `a.click()` 실행 및 `emergencyTriggered` 리셋 루프:**
   - `app.js:525-549`의 `catch (err)` 블록은 `err.name` 구분도, `document.visibilityState === 'visible'` 검사도 없이 `!emergencyTriggered` 조건만으로 `a.click()`(`541`)을 즉시 실행한다. Chromium은 백그라운드 탭의 동일 오리진 `blob:` `<a download>.click()`을 다운로드 매니저로 전달하므로 사용자가 다른 사이트를 보는 중 갑자기 `webmemo_emergency_*.json` 다운로드가 실행된다.
   - 이후 사용자가 WebMemo 탭으로 잠깐 돌아와 저장이 1회라도 성공하면 `app.js:492`가 `emergencyTriggered = false`로 초기화하므로, 다음 백그라운드 전환 시 자동 다운로드가 간헐적으로 반복 재발한다.

#### B. 구체적 수정 설계안 (5단계 아키텍처 전환)
1. **순수 시각 헬퍼 분리 + 직렬화 코얼레싱 큐 (`saveInFlight` / `saveQueued`) 도입:** `setTheme()`/`setFontSize()`에서 `applyThemeVisual()`/`applyFontSizeVisual()`을 분리해 `initApp()`·`loadActiveTabContent()`의 중복 저장을 제거하고, `enqueueSave()` 직렬화 큐로 동시 IDB 트랜잭션 경합을 원천 차단한다.
2. **`InvalidStateError`/`AbortError`/`TransactionInactiveError` 시 `localForage.createInstance()` 재초기화 + 제한 재시도:** `dropInstance()`는 데이터를 삭제하므로 절대 사용 금지. 인스턴스 재생성(`resetStorage()`) 후 `150ms`/`300ms` 백오프로 최대 2회 재시도하고 `resume`/`visibilitychange(visible)` 시 `ready()` 헬스체크를 수행한다.
3. **`DataCloneError` 시 `handle: null` 정제 사본 폴백 저장:** 메모리 상 `appData.tabs[i].handle`은 보존한 채 `buildPersistableState(true)`로 1회 폴백 저장하며, 로드/저장 경로에 `typeof handle.queryPermission === 'function'` 가드를 추가한다.
4. **`visibilitychange` / `pagehide` / `freeze` 선제 플러시 + 백그라운드 `a.click()` 전면 금지:** `hidden`/`pagehide`/`freeze` 시 pending `saveTimer`를 즉시 플러시하고, `catch` 블록의 자동 `a.click()`을 **완전 제거**한다. 최종 실패 시 `pendingEmergencyOffer`만 기록해 두고, 포그라운드(`visibilityState === 'visible'`)에서만 비차단 인앱 복구 배너(`[재시도]`, `[JSON 백업 다운로드]`)를 노출해 사용자 클릭으로만 다운로드한다. *(Cross-Pass 연계: `spec.md` §3.2/§5 `DR-14`/§12.3 선행 개정 필수)*
5. **`QuotaExceededError` 등 영구 오류 분리 처리:** `classifyStorageError(err)`로 일시 오류·복제 오류·용량 오류를 분리하고, `QuotaExceededError` 시 `webmemo_snapshots`를 탭당 2개로 축소(또는 정리)해 주 저장소 공간을 1회 확보 시도한 뒤에도 실패하면 포그라운드 복구 배너를 표시한다.

---

## [DBG-F001] 크롬 업데이트 이후 백그라운드 탭에서 `emergency backup` JSON 자동 다운로드 발생

- Pass:
  - Debug
- Pattern: `DBG-001`, `ARCH-001`
- Area: 영속성 수명주기 (`saveToStorage`, `emergencyTriggered`, `localForage 1.10.0`, Chrome 백그라운드 탭 수명주기)
- Severity: `Critical`
- Status: `Needs Fix`
- Summary: 사용자가 WebMemo 탭을 열어둔 채 다른 사이트를 이용하는 중 갑자기 `webmemo_emergency_*.json` 파일이 자동 다운로드되는 현상은, (1) `initApp()`/`loadActiveTabContent()`/`switchTab()` 등의 비직렬 다중 `saveToStorage()` 호출과 `2000ms` 디바운스 타이머(`window.saveTimer`), (2) 최신 Chrome의 백그라운드 타이머 스로틀링 및 Tab Freezing/Memory Saver에 의한 유휴 IndexedDB 커넥션 종료(`InvalidStateError`/`AbortError`), (3) `localForage 1.10.0`의 stale `IDBDatabase` 커넥션 캐싱, (4) `saveToStorage()` `catch (err)` 블록의 오류 유형(`err.name`) 및 포그라운드 여부(`document.visibilityState`) 미검사 상태에서 무조건 실행되는 `a.click()` 다운로드, (5) 저장 성공 시 `emergencyTriggered = false` 초기화로 인한 반복 루프가 결합되어 발생한다.
- Evidence:
  1. **`saveToStorage()` 호출처 전수 실측 (총 19개 호출 라인 = 18개 활성 호출 + 1개 데드코드, `app.js`):**
     - `app.js:679` (`autoDetectSyntax`)
     - `app.js:749` (`EditorView.updateListener` → `window.saveTimer = setTimeout(() => { saveToStorage(); }, 2000)`)
     - `app.js:874` (`setFontSize`)
     - `app.js:901` (`setTheme`)
     - `app.js:948` (`renderTabs` 탭 이름변경 더블클릭; 활성 탭이면 `946` `autoDetectSyntax`와 2중 호출)
     - `app.js:984` (`renderTabs` 탭 드래그 재정렬)
     - `app.js:1009` (`switchTab`; `1008` `loadActiveTabContent()` 내부 `1124` `setTheme` + `1125` `setFontSize`와 합쳐 **3중 동시 호출**)
     - `app.js:1049` (`closeTab`; `1048` `loadActiveTabContent()` 포함 **3중 동시 호출**)
     - `app.js:1072` (`addTab`; `1071` `loadActiveTabContent()` + `1072` + `1074` `autoDetectSyntax`로 **최대 4중 동시 호출**)
     - `app.js:1087` (`undoCloseTab`; `1086` `loadActiveTabContent()` 포함 **3중 동시 호출**)
     - `app.js:1147` (`updateActiveTabContent` — 호출자 0건 데드코드)
     - `app.js:1477` (`handleSaveFile`; `1474` `autoDetectSyntax`와 2중 호출)
     - `app.js:1573`, `1583`, `1599`, `1615`, `1636`, `1791` (언어/UI언어/마크다운/WordWrap/Vim/ReadOnly 리스너)
     - `app.js:1707` (`restoreInput` → 직후 `1713` `initApp()` 재호출로 추가 4중 호출 유발)
     - 특히 `initApp()` (`app.js:2190` `setTheme`, `2192` `setFontSize`, `2210` `loadActiveTabContent()` → `1124` `setTheme` + `1125` `setFontSize`)은 단일 초기화 동안 **`await` 없이 4회의 `saveToStorage()`를 동시 발사**한다(최대 8~12개 IDB 트랜잭션 비직렬 경합).
  2. **영속성 및 비상 백업 로직 (`app.js:484-550`):**
     - `484`: `let emergencyTriggered = false;`
     - `488`: `const dataToSave = { ...appData };` (얕은 복사만 수행하며 `tabs[i].handle`에 `FileSystemFileHandle` 객체 포함)
     - `490`: `await localforage.setItem(STORAGE_KEY, dataToSave);`
     - `492`: `emergencyTriggered = false;` (단 1회라도 저장 성공하면 플래그 즉시 리셋)
     - `525-549`: `catch (err)`가 `err.name` 및 `document.visibilityState` 검사 없이 `if (!emergencyTriggered)` 진입 후 `541` `a.click()`으로 `webmemo_emergency_*.json` 즉시 다운로드 실행.
  3. **생명주기 이벤트 미연동:** `app.js` 전체에 `visibilitychange`, `pagehide`, `freeze`, `resume` 이벤트 리스너가 전무함.
- Expected:
  1. IndexedDB 저장 호출은 직렬화 큐로 통합되고, 탭 전환·초기화 시 중복 저장이 발생하지 않는다.
  2. 백그라운드 전환/동결 전 pending 저장이 선제 플러시된다.
  3. Chrome의 일시적 IDB 커넥션 종료(`InvalidStateError`/`AbortError`)는 `localForage` 인스턴스 재초기화 및 재시도로 자동 복구된다.
  4. `document.visibilityState !== 'visible'`인 백그라운드 탭에서는 어떠한 경우에도 `a.click()` 자동 다운로드가 실행되지 않으며, 복구 다운로드는 포그라운드에서 사용자의 명시적 클릭으로만 수행된다.
- Actual: 상단 RCA 5단계 메커니즘에 의해 타 사이트 이용 중 백그라운드 탭에서 `webmemo_emergency_*.json` 자동 다운로드가 반복 발생하며, 일시적 IDB 커넥션 끊김도 자동 복구되지 않는다.
- Impact: 타 사이트 작업 중 예기치 않은 JSON 파일 무단 다운로드로 인한 심각한 UX 저하 및 신뢰성 의구심 유발, 일시적 IDB 오류 미복구 시 Memory Saver 탭 폐기 때 최근 편집분 유실 위험.
- Suggested Fix: 상단 "구체적 수정 설계안 (5단계 아키텍처 전환)" 및 아래 핵심 코드 구조를 `app.js`에 적용한다(사전 `spec.md` §3.2/`DR-14`/§12.3 개정 동반).
  ```js
  let saveInFlight = null;
  let saveQueued = false;
  let storageInstance = null;

  function getStorage() {
      if (!storageInstance) {
          storageInstance = localforage.createInstance({
              name: 'WebMemoPro',
              storeName: 'workspace_data'
          });
      }
      return storageInstance;
  }

  function resetStorage() {
      // 주의: dropInstance()는 데이터 삭제를 유발하므로 절대 호출하지 않는다.
      storageInstance = localforage.createInstance({
          name: 'WebMemoPro',
          storeName: 'workspace_data'
      });
      return storageInstance;
  }

  function buildPersistableState(stripHandles = false) {
      return {
          ...appData,
          tabs: appData.tabs.map(t => ({
              ...t,
              handle: stripHandles ? null : (t.handle && typeof t.handle.queryPermission === 'function' ? t.handle : null)
          }))
      };
  }

  function enqueueSave() {
      if (saveInFlight) {
          saveQueued = true;
          return saveInFlight;
      }
      saveInFlight = (async () => {
          do {
              saveQueued = false;
              await executeSaveWithRecovery(); // Transient: resetStorage()+재시도(2회), Clone: handle=null 1회, Permanent: 스냅샷 정리 후 포그라운드 배너
          } while (saveQueued);
      })().finally(() => {
          saveInFlight = null;
      });
      return saveInFlight;
  }
  ```
  - `visibilitychange`(`hidden` 시 `flushPendingSave()`, `visible` 시 `getStorage().ready().catch(resetStorage)` 및 보류된 `pendingEmergencyOffer` 배너 표시), `pagehide`, `freeze`, `resume` 리스너를 등록하고, `catch` 내 `a.click()` 자동 다운로드를 전면 제거한다.
- Re-audit Method:
  1. `initApp()`, `switchTab()`, `addTab()`, `closeTab()` 수행 시 IndexedDB `setItem` 호출이 코얼레싱 큐 내 직렬 1사이클만 실행되는지 확인.
  2. 테스트 심(`DBG-F009`) 또는 DevTools에서 `InvalidStateError('The database connection is closing')`를 1회 throw하도록 주입 시 인스턴스 재생성 후 복구 성공 및 `a.click()` 미호출 확인.
  3. `document.visibilityState === 'hidden'` 모의 상태에서 `QuotaExceededError`/`InvalidStateError` 주입 시 백그라운드 다운로드 `0`건, `visible` 복귀 시 복구 배너 노출 및 사용자 클릭 시에만 JSON 다운로드 실행 확인.
  4. `DataCloneError` 주입 시 `handle: null` 사본 저장 성공 및 메모리 상 `activeTab.handle` 유지 확인.
- Owner:
  - Architect / Coder
- Notes: 기존 `spec.md` §3.2/§5 `DR-14`/§12.3 및 `LESSONS_LEARNED.md` L-13의 "1회 자동 다운로드" 명세와 상충하므로 코드 수정 전 또는 동일 작업 단위에서 스펙 갱신 필수(`XPF-F001`).

---

## [DBG-F002] `loadActiveTabContent()`의 `.modified` 클래스 무조건 제거 및 중복 `setTheme`/`setFontSize` 호출

- Pass:
  - Debug
- Pattern: `ARCH-001`, `DBG-001`
- Area: 탭 전환 상태 동기화 및 UI/영속성 관심사 분리
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `loadActiveTabContent()`가 탭 전환 시마다 `setTheme()`/`setFontSize()`를 호출하여 중복 저장(`saveToStorage`), 중복 프리뷰 렌더링(`updateMarkdownPreview`), 상태바 덮어쓰기를 유발하고, 동시에 `activeTab.isModified` 상태를 확인하지 않고 `.modified` 클래스를 무조건 제거해 미저장 `*` 표시가 사라진다.
- Evidence:
  - `app.js:1123-1125`: `setTheme(appData.theme); setFontSize(appData.fontSize);`
  - `app.js:874-875` (`setFontSize`): ``saveToStorage(); showStatus(`글꼴 크기: ${size}px`);``
  - `app.js:901, 905-907` (`setTheme`): `saveToStorage();` + `if (appData.markdownMode ...) updateMarkdownPreview();` (이후 `1127`에서 `updateMarkdownPreview()`를 또 호출)
  - `app.js:1130-1132`: ``const currentTabUI = document.querySelector(`.tab[data-id="${appData.activeTabId}"] .tab-title`); if (currentTabUI) currentTabUI.classList.remove('modified');``
- Expected: `loadActiveTabContent()`는 영속화나 상태바 알림 없이 순수 UI/에디터 시각 속성만 재적용하며, `.modified` 클래스는 `activeTab.isModified === true`이면 유지되어야 한다.
- Actual: 수정된(`isModified: true`) 탭으로 전환하거나 `loadActiveTabContent()`가 실행될 때마다 `*` 표시가 즉시 지워지고, 탭 닫기/복구/초기화 직후 `saveToStorage()`가 2~4회 중복 실행되며 상태바가 `'글꼴 크기: 14px'`로 덮어써진다.
- Impact: 사용자가 미저장 변경사항 여부를 탭 제목에서 식별할 수 없고, 불필요한 IndexedDB 쓰기/스냅샷 트랜잭션이 누적되어 `DBG-F001` 경합을 악화시킨다.
- Suggested Fix: `applyThemeVisual(themeName)` / `applyFontSizeVisual(size)`를 분리해 `loadActiveTabContent()` 및 `initApp()`에서는 시각 적용만 수행하고, `app.js:1131-1132`를 `if (currentTabUI) currentTabUI.classList.toggle('modified', !!(activeTab && activeTab.isModified));`로 수정한다.
- Re-audit Method: 탭 A 수정(`*` 표시 확인) → 탭 B 전환 → 탭 A 복귀 시 `.tab-title.modified` 유지 및 상태바/IDB 중복 호출 제거 여부 확인.
- Owner:
  - Coder
- Notes: `spec.md` §18 `GAP-07` 및 Pass 1 `IMP-F004`와 동일 지점.

---

## [DBG-F003] `restoreInput` 백업 복원 시 `initApp()` 비동기 미대기 재호출로 인한 `DOMPurify.addHook` 중복 등록 및 토글 UI 역동기화 누락

- Pass:
  - Debug
- Pattern: `DBG-001`, `ARCH-001`
- Area: 백업 복원 생명주기 및 초기화 멱등성
- Severity: `Major`
- Status: `Needs Fix`
- Summary: 워크스페이스 JSON 복원(`#restore-input`)이 `await` 없이 `initApp()`을 재호출함에 따라 `DOMPurify.addHook`이 복원 횟수만큼 중복 등록되고, 비동기 초기화와 상태바 메시지 타이밍이 충돌하며, `markdownMode`/`wordWrap`/`vimMode`가 `false`로 복원될 때 툴바 UI 상태가 역동기화되지 않는다.
- Evidence:
  - `app.js:1706-1715`: `appData = parsed; await saveToStorage(); cm.destroy(); editorTextarea.value = ''; closedTabs = []; initApp(); showStatus(t('msg-backup-restored'));` (`initApp()`에 `await` 없음)
  - `app.js:2180-2184`: `initApp()` 내부에서 가드 없이 매번 `DOMPurify.addHook('afterSanitizeAttributes', ...)` 등록
  - `app.js:2186`: `await loadFromStorage()` 재실행(만약 `1707` `saveToStorage()`가 실패했으면 기존 스토리지 데이터로 복원분을 덮어씀)
  - `app.js:2197-2207`: `if (appData.markdownMode)`와 `if (toggleWordwrap && appData.wordWrap)`가 `true`일 때만 클래스/체크박스를 켜고 `false`일 때 끄지 않음
  - `app.js:1628`: `toggleVim.checked = appData.vimMode`가 `setupEventListeners()`에만 위치해 `initApp()` 재호출 시 동기화되지 않음
- Expected: `DOMPurify.addHook`은 앱 생명주기 동안 정확히 1회만 등록되며, 백업 복원은 `await initApp({ skipStorageLoad: true })` 완료 후 복원 완료 상태를 표시하고, `true`/`false` 양방향으로 모든 토글 UI(`#btn-markdown`, `#preview`, `#toggle-wordwrap`, `#toggle-vim`)를 동기화한다.
- Actual: 복원 N회 시 `DOMPurify` 훅이 N+1개 누적되고, `markdownMode: true` 상태에서 `markdownMode: false` 백업 복원 시 프리뷰 패널이 열린 채 잔류하며, `toggle-vim` 체크박스가 어긋난다. 또한 저장 실패 시 `loadFromStorage()`가 복원 데이터를 되돌린다.
- Impact: 반복 복원 시 마크다운 살균 성능 저하/메모리 누수 및 UI 상태 불일치 발생.
- Suggested Fix: `let purifyHookRegistered = false;` 가드로 `DOMPurify.addHook` 1회 등록을 보장(또는 `bootstrap()` 단계로 분리)하고, `restoreInput`에서 `await initApp({ skipStorageLoad: true })`로 직렬화하며, `initApp()`에서 `btnMarkdown.classList.toggle(...)`, `preview.classList.toggle(...)`, `toggleWordwrap.checked = !!appData.wordWrap`, `toggleVim.checked = !!appData.vimMode`로 양방향 동기화한다.
- Re-audit Method: `markdownMode: true, wordWrap: true, vimMode: true` 상태에서 모두 `false`인 JSON 백업 파일을 3회 연속 복원 후 툴바 토글 상태, 프리뷰 가시성, `DOMPurify` 훅 실행 횟수(1회) 검증.
- Owner:
  - Coder
- Notes: Pass 1 `IMP-F012` 및 Pass 3 `SEC-F001`과 통합 수정 필요(`XPF-F005`).

---

## [DBG-F004] `sw.js` `CACHE_NAME` 불일치(`v3.0.0` vs `v3.0.1`), `unpkg.com` Phosphor Icons 캐싱 누락 및 `localhost` SW 미등록

- Pass:
  - Debug
- Pattern: `BUILD-001`, `DEP-001`
- Area: PWA Service Worker 캐시 수명주기 및 오프라인 자산 정합성
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `sw.js`의 캐시 버전이 `v3.0.0`에 머물러 있고, `index.html:60`이 의존하는 `unpkg.com/@phosphor-icons/web@2.1.1` 및 동적 폰트/CSS가 `CDN_RESOURCES`·`isCDN`에서 누락되어 오프라인 PWA 실행 시 아이콘이 깨지며, `index.html:257` 조건이 `http://localhost`를 배제하고 `cache.put` 완료를 보장하지 않는다.
- Evidence:
  - `sw.js:5`: `const CACHE_NAME = 'webmemo-v3.0.0';` (`spec.md`/`CHANGELOG.md`/`BUILD_GUIDE.md`는 `v3.0.1`)
  - `index.html:60`: `<script src="https://unpkg.com/@phosphor-icons/web@2.1.1"></script>`
  - `sw.js:18-26` (`CDN_RESOURCES`), `sw.js:70-73` (`isCDN`): `cdn.jsdelivr.net`, `cdnjs.cloudflare.com`, `fonts.googleapis.com`, `fonts.gstatic.com`만 포함되고 `unpkg.com` 부재
  - `index.html:257`: `if ('serviceWorker' in navigator && location.protocol === 'https:')` (`BUILD_GUIDE.md:38`에서도 localhost 미등록 명시)
  - `sw.js:80-89`: `cache.put(request, clone)`가 반환 Promise를 `event.waitUntil`로 감싸지 않고 fire-and-forget으로 실행됨
- Expected: 앱 릴리스 버전과 `CACHE_NAME`이 동기화되고, `unpkg.com` Phosphor Icons 스크립트 및 후속 CSS/woff2 요청이 오프라인 캐싱되며, `http://localhost`/`127.0.0.1`에서도 SW 등록 및 오프라인 검증이 가능하고 `cache.put`이 `event.waitUntil`로 보장된다.
- Actual: 오프라인 PWA 환경에서 Phosphor Icons 글리프가 누락되고, `v3.0.1` 배포 후에도 캐시 키가 `webmemo-v3.0.0`으로 유지되며, 로컬 개발 서버(`http://localhost:8080`)에서 SW 테스트가 불가능하다.
- Impact: 오프라인 PWA 핵심 툴바 가독성 저하 및 로컬 환경에서의 SW 회귀 검증 차단.
- Suggested Fix: `sw.js` `CACHE_NAME`을 차기 패치 버전(예: `'webmemo-v3.0.2'`)으로 갱신하고, `CDN_RESOURCES` 및 호스트 정확 일치 allowlist(`SEC-F004`)에 `unpkg.com` 리소스를 추가하며, `event.waitUntil(caches.open(CACHE_NAME).then(c => c.put(request, clone)))`로 캐시 기록 완료를 보장한다. `index.html:257`(이관 후 `app.js`) 조건을 `https:` 또는 `localhost`/`127.0.0.1`로 확장한다.
- Re-audit Method: `http://localhost:8080`에서 SW 등록 확인 → DevTools Network Offline 전환 후 새로고침 시 툴바 Phosphor 아이콘 정상 렌더링 및 콘솔 503 오류 0건 확인.
- Owner:
  - Coder
- Notes: Pass 1 `IMP-F005` 및 Pass 3 `SEC-F004`와 함께 수정(`XPF-F006`).

---

## [DBG-F005] `esm.sh` CodeMirror 6 모듈 9종 버전 비고정으로 인한 의존성 불일치 및 확장 충돌 위험

- Pass:
  - Debug
- Pattern: `DEP-001`
- Area: 외부 ESM 의존성 버전 고정 및 런타임 재현성
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `index.html`의 정적 CDN 스크립트(`marked`, `dompurify`, `mermaid`, `katex`, `localforage`, `@phosphor-icons/web`)는 모두 정확한 버전이 고정되어 있으나, `app.js:26-54`의 `esm.sh` 동적 `import()` 9종은 버전과 공통 의존성(`?deps=`)이 고정되지 않아 업스트림 업데이트나 부분 캐싱 시 CodeMirror 6 모듈 간 버전 불일치로 부팅이 깨질 수 있다.
- Evidence:
  - `app.js:26-54`: `https://esm.sh/@codemirror/state`, `@codemirror/view`, `@codemirror/commands`, `@codemirror/language-data`, `@codemirror/search`, `@codemirror/language`, `@codemirror/autocomplete`, `@replit/codemirror-minimap`, `@replit/codemirror-vim` (모두 버전 태그 없음)
  - `sw.js:68, 77-88`: `isESM` 요청을 Network-First로 개별 URL 단위 캐싱
- Expected: Eager(`index.html`)와 Lazy(`app.js` `esm.sh` `import()`) 경로 모두 동일한 버전 고정 정책을 따르며, CM6 패키지들이 단일 `@codemirror/state` 및 호환 마이너/패치 버전을 공유하도록 결정적으로 고정된다.
- Actual: 무버전 `esm.sh` URL은 접속 시점마다 최신 릴리스로 리다이렉트될 수 있고, 오프라인 캐시 갱신 중 일부 모듈만 새 버전이 캐싱되면 CM6 `Extension`/`StateField` 중복 인스턴스 오류로 에디터 초기화가 실패할 수 있다.
- Impact: 외부 CDN 릴리스에 따른 비결정적 런타임 장애 및 PWA 부분 캐시 상태에서의 부팅 불능 위험.
- Suggested Fix: `app.js:26-54`의 9개 `esm.sh` import URL을 검증된 구체 semver 버전으로 고정하고, `esm.sh` `?deps=@codemirror/state@x.y.z,@codemirror/view@x.y.z` 파라미터로 단일 코어 인스턴스를 강제(또는 로컬 벤더링 이관 — `SEC-F003` 참조)하며, `BUILD_GUIDE.md` §4 및 `sw.js` 정책과 동기화한다.
- Re-audit Method: `app.js:26-54` 모든 `esm.sh` URL에 명시적 semver 고정 확인 및 `BUILD_GUIDE.md` §4 버전 표와 1:1 일치 검증.
- Owner:
  - Architect / Coder
- Notes: Pass 3 `SEC-F003`과 연계.

---

## [DBG-F006] `bootstrap()` 예외 무방어, 미저장 탭 닫기 저장 취소 시 탭 강제 닫힘, 다중 드롭 `Date.now()` 탭 ID 충돌

- Pass:
  - Debug
- Pattern: `DBG-001`
- Area: 시작 체인 오류 복구, 탭 닫기 제어 흐름, 식별자 생성
- Severity: `Major`
- Status: `Needs Fix`
- Summary: (1) `bootstrap()`에 `try/catch`가 없어 `loadCM6()` 실패 시 앱이 무반응 상태에 빠지고, (2) `#btn-confirm-save`가 `handleSaveFile(false)`의 내부 오류/취소 포획 때문에 저장이 취소되어도 미저장 탭을 닫아버리며, (3) 다중 파일 드롭 시 `Date.now()` 기반 탭 ID가 동일 밀리초 내 충돌할 수 있다.
- Evidence:
  - `app.js:2214-2219`: `bootstrap()` 내부 `await loadCM6(); await initApp(); setupEventListeners(); setupSearchController();`에 오류 처리 부재 (`index.html:184` `<textarea id="editor" style="display:none;">`, `239` `'준비됨'` 상태로 정지)
  - `app.js:1966-1972` (`#btn-confirm-save`): `try { await handleSaveFile(false); closeTab(pendingCloseTabId); pendingCloseTabId = null; } catch (e) { ... }`
  - `app.js:1416-1508` (`handleSaveFile`): 제목 프롬프트 취소 시 `return;` (`1436`), 예외(`AbortError` / 권한 거부) 시 `catch (err)` (`1502-1507`)가 에러를 삼키고 `undefined`(이행된 Promise)를 반환함
  - `app.js:98, 1038, 1060`: `id: 'tab_' + Date.now()` — `app.js:1918-1956` 다중 파일 드롭 루프에서 1ms 이내 연속 호출 시 동일 `tab.id` 생성 가능
- Expected: `bootstrap()` 실패 시 사용자에게 오프라인/CDN 로드 실패 안내 및 재시도 경로를 표시하고, 미저장 탭 닫기 모달에서 `[저장]` 후 파일 저장을 취소하거나 실패하면 탭을 유지하며, 모든 생성 탭은 동일 밀리초 내 연속 생성되어도 고유한 `id`를 갖는다.
- Actual: CDN 차단/첫 오프라인 실행 시 무반응 침묵 장애가 발생하고, 미저장 탭 닫기 → `[저장]` → OS 파일 저장 취소 시에도 `closeTab()`이 실행되며, 다중 소형 파일 동시 드롭 시 동일 `tab.id`가 생성되어 탭 선택·스냅샷·DOM 셀렉터가 충돌할 수 있다.
- Impact: (1) CDN 장애/오프라인 부팅 시 사용자가 원인을 알 수 없는 무반응 상태에 방치되고, (2) 미저장 탭 닫기 후 저장을 취소해도 탭이 닫혀 편집 내용이 `closedTabs`로 밀려나며, (3) 다중 파일 동시 드롭 시 `tab.id` 중복으로 탭 선택·스냅샷·DOM 업데이트가 충돌한다.
- Suggested Fix:
  1. `bootstrap()` 전체를 `try/catch`로 감싸 실패 시 상태바/안내 배너와 재시도 버튼을 표시한다.
  2. `handleSaveFile()`이 실제 저장 완료 여부(`boolean`: 저장 시 `true`, 취소/실패 시 `false`)를 반환하도록 수정하고, `#btn-confirm-save`는 `const saved = await handleSaveFile(false); if (saved) { closeTab(targetId); pendingCloseTabId = null; }`로 분기한다.
  3. 탭 ID 생성 헬퍼 `createTabId()`를 도입해 `tab_${Date.now()}_${++tabSeq}`(또는 `crypto.randomUUID()`)로 유일성을 보장한다.
- Re-audit Method: (1) `esm.sh` 차단 상태에서 부팅 시 오류 안내 UI 표시 확인, (2) 미저장 탭 닫기 → 저장 → 파일 선택기 취소 시 탭 잔존 확인, (3) 5개 소형 파일 동시 드롭 시 모든 `appData.tabs` `id` 유일성 확인.
- Owner:
  - Coder
- Notes: 없음.

---

## [DBG-F007] `newTabTitles` TDZ 의존성, `updateActiveTabContent()` 데드코드, 코드블록 `$$` 복원 치환 버그 등 코드/DOM 정합성 결함

- Pass:
  - Debug
- Pattern: `DBG-001`, `ARCH-001`
- Area: 초기화 순서 안전성, 데드코드, 마크다운/DOM/CSS/i18n 정합성
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: 런타임 안정성 및 유지보수성을 저해하는 다수의 정적/동적 코드 정합성 결함이 존재한다: `newTabTitles` TDZ 선언 순서, 미사용 `updateActiveTabContent()`/`fileInput` 잔존, 초기 `lang`과 `#lang-select` 값 불일치, `#btn-confirm-cancel` CSS 변수 오타, 다국어 새 탭 저장 프롬프트 누락, **코드블록 내 `$$` 복원 손상(`String.prototype.replace` 특수 패턴)**, 단축키/젠모드 UI 불일치.
- Evidence:
  1. **TDZ 의존 (`app.js:919` vs `1055`):** `renderTabs()`(`919`)가 참조하는 `const newTabTitles`가 `app.js:1055`에 뒤늦게 선언됨(`98`, `1038`은 `'무제 1'` 하드코딩).
  2. **데드코드/죽은 참조 (`app.js:478, 1143-1151`):** `updateActiveTabContent()`(`1143-1151`, 참조 0건)와 `fileInput`(`478`, `#file-input` 미존재, 참조 0건) 잔존.
  3. **구문 셀렉트 불일치 (`app.js:98, 1038, 1057, 1119` vs `index.html:118`):** 탭 초기 `lang`은 `'text/plain'`이나 `#lang-select` 옵션 `value`는 `'Plain Text'`.
  4. **CSS 토큰 오타 (`index.html:225` vs `styles.css:17`):** `#btn-confirm-cancel` 인라인 스타일이 미정의 `var(--bg-hover)` 참조(`--btn-hover`가 정식 토큰).
  5. **다국어 새 탭 저장 프롬프트 누락 (`app.js:1426, 1455, 1482`):** `'무제'`, `'새 문서'`만 검사해 비한국어 기본 제목 저장 프롬프트 미동작.
  6. **코드블록 `$$` 복원 손상 (`app.js:1211-1216`):** ``katexProtected.replace(`<!--${ph.id}-->`, ph.content)``에서 두 번째 인자가 문자열이므로 코드블록 내부 `echo $$`의 `$$`가 JS `String.prototype.replace` 치환 패턴 규칙에 의해 단일 `$`로 축약됨(`() => ph.content` 함수 전달 필요).
  7. **단축키/젠모드 UI 불일치 (`index.html:101-103`, `app.js:129-130, 1540, 1798-1850`):** 글꼴 확대/축소 키다운 핸들러 및 `#btn-zen` `requestFullscreen()` 미연동.
- Expected: 상수 선언이 모든 소비 함수보다 선행하고, 데드코드/죽은 DOM 참조가 제거되며, 코드블록 내 `$$`가 온전히 보존되고, CSS 변수·셀렉트 값·다국어 제목·단축키 안내가 실제 동작과 일치한다.
- Actual: 리팩터링 시 TDZ `ReferenceError` 잠재 위험, 코드블록 내 `$$` → `$` 손상, 초기 `#lang-select` 공백, 취소 버튼 배경 투명 등 국소 결함이 잔존한다.
- Impact: 마크다운 코드블록 내 셸/정규식 `$$` 표기가 훼손되며, 다국어/UX 완성도가 저하된다.
- Suggested Fix: `newTabTitles` 상단 이동, 데드코드 제거, `'Plain Text'` 통일, `--btn-hover` 수정, `isDefaultTabTitle()` 도입, `app.js:1212, 1215`를 ``.replace(`<!--${ph.id}-->`, () => ph.content)``로 수정, 단축키/젠모드 정책 정합화.
- Re-audit Method: 정적 검색으로 데드코드/`--bg-hover` 미존재 확인, `en` UI에서 새 탭 저장 프롬프트 호출 확인, 마크다운 프리뷰 `` ```bash\necho $$\n``` `` 출력에 `$$` 두 개 온전 보존 확인.
- Owner:
  - Coder
- Notes: Pass 1 `IMP-F002`·`IMP-F003`·`IMP-F006`·`IMP-F007`·`IMP-F008`·`IMP-F010`·`IMP-F011`과 중복/연계되는 항목 중 코드블록 `$$` replace 패턴 손상과 `newTabTitles` TDZ는 Pass 2에서 추가 확인된 품질 결함이다.

---

## [DBG-F008] 자동화 단위/통합/E2E 회귀 테스트 스위트 전면 부재

- Pass:
  - Debug
- Pattern: `TEST-001`
- Area: 회귀 테스트 자동화 및 장애 모드 잠금
- Severity: `Major`
- Status: `Needs Fix`
- Summary: 저장소에 자동화된 단위·통합·E2E 테스트가 단 1건도 없어 과거 7차례 감사 패치 및 신규 Chrome 백그라운드 저장 버그를 수동 체크리스트(`spec.md` §16.2)에만 의존하고 있다.
- Evidence:
  - `d:\web\webmemo` 내 테스트 디렉토리, 테스트 파일, `package.json`, CI 설정 부재 (`IMPLEMENTATION_SUMMARY.md:154`에서도 자동화 테스트 부재 명시)
  - `CHANGELOG.md:45-116` 및 `LESSONS_LEARNED.md`에 기록된 주요 장애 모드(History Bleed, ReadOnly `dispatch` 우회, 비상 백업 무한 루프, 백그라운드 `InvalidStateError`, `DataCloneError`, CJK Mermaid, 쌍둥이 헤딩 TOC, `restoreInput` 훅 누적, 코드블록 `$$`) 중 자동화 회귀 테스트로 고정된 항목 0건
- Expected: 핵심 실패 모드(스토리지 장애/백그라운드 억제, 탭 전환 History 격리 및 `.modified` 유지, 복원 멱등성/스키마 검증, ReadOnly 경계, 마크다운/XSS/Mermaid 이중 살균, 코드블록 `$$`)를 명시적 이름으로 고정하는 자동화 회귀 테스트가 존재하고 로컬/CI에서 재현 실행 가능하다.
- Actual: 모든 검증이 수동 브라우저 점검에 의존해 리팩터링/패치 시 회귀를 사전에 차단할 수 없다.
- Impact: `DBG-F001`과 같은 Chrome 환경 변화 및 보안·안정성 패치 적용 후 부작용을 결정적으로 검증·방어할 수 없다.
- Suggested Fix: 프로덕션 런타임(`index.html`/`app.js`/`styles.css`)의 무번들러·0의존성 구조를 유지하면서 별도 개발 전용(`tests/` 디렉토리, Playwright E2E + 순수 함수 단위 테스트) 회귀 스위트를 도입한다. 최소 우선 회귀 케이스: (1) Storage 장애 4종(`InvalidStateError` 복구, `DataCloneError` 핸들 스트리핑, `QuotaExceededError` 스냅샷 정리, `hidden` 상태 `a.click()` 미호출), (2) 탭 전환 History 격리 및 `.modified` 보존, (3) 백업 복원 3회 반복 시 훅 1회·토글 역동기화·악성 `tab.id` 차단, (4) `confirm-modal` 저장 취소 시 탭 보존, (5) 마크다운 코드블록 `$$`/XSS/Mermaid 살균.
- Re-audit Method: 테스트 실행 명령(예: `npx playwright test`)을 실행해 모든 회귀 케이스가 스킵 없이 통과하는 실행 로그 확인.
- Owner:
  - Architect / Coder
- Notes: `XPF-F004` 연계.

---

## [DBG-F009] 결정적 디버깅 인터페이스 및 스토리지/수명주기 테스트 심(Seam) 부재

- Pass:
  - Debug
- Pattern: `DBG-002`
- Area: 결정적 재현성, 진단 인터페이스, 의존성 주입 심
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `saveToStorage()`, `loadCM6()`, `updateMarkdownPreview()`, `window.saveTimer`가 전역 `localforage`, `document.visibilityState`, `document.createElement('a').click()`, `setTimeout`에 직접 결합되어 있어 UI 수동 조작이나 브라우저 DevTools 변조 없이는 Chrome 백그라운드 IDB 오류, 타이머 스로틀링, 비동기 렌더 레이스를 결정적으로 재현·검증할 수 없다.
- Evidence:
  - `app.js:490, 497, 518, 555`: 전역 `localforage` 직접 호출(주입 어댑터 없음)
  - `app.js:537-541`: 함수 내부에서 `document.createElement('a')` 및 `a.click()` 직접 수행
  - `app.js:749`: 익명 `window.saveTimer` 직접 스케줄링(상태 조회/강제 플러시 API 미노출)
  - `app.js:1159-1357`: `renderToken` 및 DOM 전역에 직접 의존해 헤드리스 상태 스냅샷/진단 덤프 불가
- Expected: 영속성 어댑터, 다운로드 트리거, 가시성 상태 조회를 얇은 DI/테스트 심으로 분리하고, 진단 인터페이스(예: `getDiagnostics()` 또는 테스트용 어댑터 오버라이드)를 통해 저장 큐 상태, `pendingEmergencyOffer`, `renderToken`, 마지막 스토리지 오류 코드를 결정적으로 조회·주입할 수 있다.
- Actual: `InvalidStateError`/`DataCloneError`/`QuotaExceededError` 및 백그라운드 `visibilityState === 'hidden'` 시나리오를 코드 레벨에서 결정적으로 재현할 공식 인터페이스가 전혀 없다.
- Impact: 크롬 버그(`DBG-F001`) 수정 후에도 회귀 테스트 및 사후 장애 진단이 불투명하다.
- Suggested Fix: `storageAdapter` / `lifecycleAdapter` / `downloadAdapter`를 기본 브라우저 구현으로 바인딩하되 테스트에서 교체 가능한 얇은 심으로 추출하고, 진단 상태 스냅샷 함수(`getDiagnostics()`: 큐 상태, 활성 드라이버명, 최근 오류 분류, pending 백업 제안 여부, 등록된 훅 수)를 제공한다.
- Re-audit Method: UI 조작 없이 테스트 심을 통해 동일 입력 + `InvalidStateError`/`DataCloneError`/`hidden` 픽스처 주입 시 매회 동일한 복구 상태 및 진단 스냅샷이 출력되는지 검증.
- Owner:
  - Architect / Coder
- Notes: `DBG-F001` 및 `DBG-F008`과 결합하여 결정적 재현성 확보.

---

## 5. Pass 3: Security Findings

### Pass 3 보안 감사 요약
- `SEC-001` (하드코딩 비밀정보 부재) 및 `SEC-002` (개발 우회 플래그 부재): 특이사항 없음 (`Verified`)
- `SEC-003` / `SEC-007` (로컬 서버 바인딩): 무서버 정적 PWA 구조상 `N/A`
- `SEC-004` / `SEC-005` / `SEC-006` / `SEC-008`: 총 8건 식별 (`Major` 6건, `Minor` 2건)

---

## [SEC-F001] `renderTabs()`의 `tab.id` `innerHTML` 보간 및 `restoreInput` JSON 무검증으로 인한 저장형 DOM-XSS

- Pass:
  - Security
- Pattern: `SEC-008`
- Area: DOM-XSS, 백업 JSON 복원 입력 검증, IndexedDB 영속 상태 무결성
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `renderTabs()`가 `tab.id`를 `tabEl.innerHTML` 문자열의 `data-id` 속성에 직접 보간하고 있으며, `#restore-input` JSON 복원 경로가 `parsed.tabs` 존재 여부만 확인한 채 스키마와 `tab.id` 형식을 검증하지 않고 `appData`에 대입·저장하므로 악성 백업 JSON 가져오기 시 저장형 DOM-XSS가 발생한다.
- Evidence:
  - `app.js:924-927`: ``tabEl.innerHTML = `... <button class="tab-close" data-id="${tab.id}"><i class="ph ph-x"></i></button>`;`` (`917`행은 `tabEl.dataset.id = tab.id`, `928`행은 `textContent`로 `displayTitle`을 보호했으나 `926`행 `tab.id` 보간이 누락됨; `988`행은 클로저로 `tab.id`를 직접 참조하므로 버튼의 `data-id` 속성 자체가 불필요함)
  - `app.js:1704-1716`: `const parsed = JSON.parse(event.target.result); if (parsed.tabs) { appData = parsed; await saveToStorage(); ... initApp(); }` — `Array.isArray(parsed.tabs)`, 각 탭 필드의 타입(`id`, `title`, `content`, `readonly` 등), 허용 스키마 및 프로토타입 키(`__proto__`, `constructor`) 검증 부재
  - `app.js:555-560`: `loadFromStorage()`가 IndexedDB 데이터를 `appData = { ...appData, ...parsed }`로 복원하므로 오염된 `tab.id`가 영속화되어 매 재방문 시 실행됨
  - `app.js:744, 1131, 1472, 1497`: ``document.querySelector(`.tab[data-id="${activeTab.id}"] .tab-title`)`` — 비정제 `id`가 CSS 셀렉터에 직접 보간되어 특수문자 포함 시 `DOMException` 유발 가능
  - `app.js:515-516`: `snapshots[tab.id]` 저장 시 일반 객체 키 접근 사용 (`tab.id`가 `__proto__` 등일 때 키 충돌 위험)
  - `spec.md:489` (§17.5): "DOM-XSS 차단: ... innerHTML 보간 대신 textContent 및 document.createElement 사용" 주장과 불일치
- Expected: `renderTabs()`는 `innerHTML` 문자열 보간 없이 `document.createElement`와 `dataset`/`textContent` API로만 DOM을 구성해야 하며, `restoreInput`은 엄격한 화이트리스트 스키마(`Array.isArray(tabs)`, 안전한 `tab.id` 패턴 정규화/재발급, 허용된 `theme`/`uiLang`/숫자 범위, `handle: null` 강제) 검증을 통과한 경우에만 `appData`를 갱신해야 한다.
- Actual: 외부 파일(`#restore-input`)에서 읽은 JSON의 `tab.id`가 무검증으로 IndexedDB에 저장되고 `tabEl.innerHTML`의 `data-id="${tab.id}"`에 그대로 삽입된다.
- Impact: 사용자가 외부에서 공유받은 악성 `.json` 백업 파일을 복원하면 `tab.id` 속성 따옴표 탈출을 통해 임의 HTML/이벤트 핸들러가 삽입·실행(DOM-XSS)되며, IndexedDB에 영속 저장되어 이후 브라우저 재실행 시마다 동일 오리진 권한(IndexedDB 전체 메모 및 `FileSystemFileHandle` 접근)으로 스크립트가 재실행된다.
- Suggested Fix:
  1. `app.js:924-927`의 `tabEl.innerHTML`을 `document.createElement('span')`, `document.createElement('button')`, `document.createElement('i')` 기반 DOM 생성으로 교체하고 `textContent` / `classList` / `dataset.id`만 사용한다.
  2. `app.js:1704-1716` 및 `loadFromStorage()`(`app.js:555-560`)에 `sanitizeWorkspaceData(parsed)` 검증 함수를 도입해 `tabs` 배열 검증, `tab.id` 정규식(`/^tab_[a-zA-Z0-9_-]+$/`) 강제(불일치 시 안전한 신규 ID 재발급), 허용 필드만 추출, `theme`/`uiLang`/`fontSize` 화이트리스트 검증을 적용한다.
  3. `app.js:744, 1131, 1472, 1497`의 `querySelector`에 `CSS.escape()` 적용 또는 참조 맵을 사용하고, `snapshots`는 `Object.create(null)` 또는 `Map` 기반으로 처리한다.
- Re-audit Method: `app.js` 내 모든 `innerHTML`/`outerHTML`/`querySelector` 검색 시 비정제 복원 데이터 보간 0건 확인 및 속성 탈출 문자열이 포함된 `tab.id` JSON을 `#restore-input`으로 입력 시 스키마 거부 또는 안전 ID 재발급 및 스크립트 미실행 확인.
- Owner:
  - Coder / Auditor
- Notes: 사용자 상호작용(백업 파일 가져오기)이 선행되나 IndexedDB 영속화 및 `spec.md` §17.5/`SEC-008` 직접 위반이므로 `Major`로 분류.

---

## [SEC-F002] Mermaid `securityLevel: 'loose'` 렌더링 시점(Pre-Sanitize DOM 실행) 및 `DOMPurify@3.0.8` / `KaTeX@0.16.28` 살균 경계 결함

- Pass:
  - Security
- Pattern: `SEC-008`, `SEC-005`
- Area: 마크다운·다이어그램·수식 렌더링 살균 파이프라인
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `mermaid.initialize()`에 `securityLevel: 'loose'`가 설정되어 있어 `DOMPurify.sanitize(svg, ...)` 2차 살균이 호출되기 전 `mermaid.render()` 내부 DOM 측정 단계에서 비살균 HTML/이벤트 핸들러가 실행될 수 있으며, 2차 살균에 사용된 `DOMPurify@3.0.8` + `ADD_TAGS: ['foreignObject']` 조합과 비살균 `KaTeX@0.16.28` `outerHTML` 삽입 역시 우회·오염 경계를 가진다.
- Evidence:
  - `app.js:888, 2162`: `securityLevel: 'loose'` 설정 (주석 `886-887`: `classDef` 스타일링 허용 목적, 보안은 2차 살균이 담당한다고 기술)
  - `app.js:1284-1292`: ``const { svg } = await mermaid.render(`mermaid-svg-${block.id}`, processedCode);`` 호출 후 `1288`행에서 `DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, ADD_TAGS: ['foreignObject'], FORBID_ATTR: ['onclick', 'onload', 'onerror', 'onmouseover'] })` 수행
  - `index.html:25`: `dompurify@3.0.8` 버전 고정 (3.0.x 구버전)
  - `app.js:1313-1316, 1326-1331` 및 `index.html:38-45`: `katex@0.16.28` 사용, `placeholder.outerHTML = katex.renderToString(block.formula, { displayMode: true, throwOnError: false })` 및 `renderMathInElement(preview, ...)`에 `DOMPurify.sanitize()` 미적용 및 `trust: false` 미명시
  - `spec.md:483-486` (§17.2) 및 `README.md:22, 47`: 이중 살균을 하드 보안 경계로 기술
- Expected: Mermaid는 `securityLevel: 'strict'`(또는 샌드박스 격리)로 동작해야 하며, 다이어그램 내 `%%{init}%%` 오버라이드가 차단되고, 최신 패치된 `DOMPurify`와 일관된 HTML/SVG 프로파일 및 `KaTeX` `trust: false` 명시·출력 살균이 적용되어야 한다.
- Actual:
  1. `securityLevel: 'loose'`에서 `mermaid.render()`는 자체 내부 DOMPurify 패스를 건너뛰며, SVG `getBBox()` 등 레이아웃 측정을 위해 비살균 노드(`htmlLabels` 내 HTML/이벤트 핸들러)를 임시 DOM에 삽입하므로 `app.js:1288`의 2차 살균 실행 **이전에** 스크립트가 실행될 수 있다.
  2. `DOMPurify@3.0.8`에서 `ADD_TAGS: ['foreignObject']`를 허용하는 구성은 3.0.x 계열의 SVG/MathML/`<foreignObject>` 네임스페이스 혼선 mXSS 우회 취약 구버전에 해당하며, `FORBID_ATTR` 4개 속성(`onclick`, `onload`, `onerror`, `onmouseover`) 나열은 불완전한 블랙리스트 형태다(또한 `html: true` 없이 `foreignObject`만 허용 시 Mermaid `htmlLabels`의 내부 `<div>`/`<span>`이 제거되는 프로파일 부조화 존재).
  3. `katex@0.16.28`은 `0.18.2` 미만의 취약 영향권에 있으며 `trust: false` 미명시 및 출력 살균 미적용 상태다.
- Impact: 신뢰할 수 없는 `.md` 파일을 열어 마크다운 프리뷰를 켜면 Mermaid 렌더링 과정의 Pre-Sanitize 실행 또는 구버전 `DOMPurify@3.0.8` mXSS 경계를 통해 DOM-XSS가 발생할 수 있다.
- Suggested Fix:
  1. `mermaid.initialize()`의 `securityLevel`을 `'strict'`로 변경하고(필요 시 `%%{init}%%` 지시어 차단/검증 및 `classDef` 제한 허용 여부를 `DR-06`/`spec.md` §17.2에 맞춰 재정의), `DOMPurify`를 최신 안정 버전(3.x 최신 패치 이상)으로 업그레이드(SRI 재계산 포함)한다.
  2. KaTeX를 `0.18.2+`로 업그레이드(SRI 재계산)하고 `katex.renderToString(..., { displayMode: true, throwOnError: false, trust: false })` 및 `renderMathInElement`에 `trust: false` 명시(또는 렌더링 결과를 `DOMPurify.sanitize` 통과 후 삽입)한다.
- Re-audit Method: `app.js`에서 `securityLevel` 값이 `'strict'`임을 확인하고, 악성 HTML/이벤트 포함 Mermaid/KaTeX 블록 렌더링 시 Pre-Sanitize 단계 및 Post-Sanitize DOM 모두에서 스크립트가 실행되지 않는지 검증, `index.html` 버전 및 SRI 해시 확인.
- Owner:
  - Architect / Coder
- Notes: `DR-06`에서 `classDef` 스타일링 허용을 위해 `'loose'`를 선택했으나 Pre-Sanitize `mermaid.render()` 실행 경계와 `DOMPurify@3.0.8` 구버전 리스크가 문서화되지 않음(`XPF-F002`).

---

## [SEC-F003] 핵심 에디터(`esm.sh` 9개 모듈) 및 아이콘(`unpkg.com`) 스크립트의 버전 미고정·SRI 미적용 공급망 리스크

- Pass:
  - Security
- Pattern: `SEC-005`, `SEC-006`
- Area: 제3자 CDN 공급망 무결성 (SRI 및 버전 고정)
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `index.html`의 7개 주요 라이브러리는 버전 고정 및 `sha384` SRI가 적용되었으나, 애플리케이션 핵심 에디터 엔진을 구성하는 `app.js`의 `esm.sh` 동적 `import()` 9개 모듈(및 동적 언어 로더)은 버전 고정과 SRI가 모두 없고, `index.html`의 `@phosphor-icons/web@2.1.1` `<script>`와 Google Fonts 역시 SRI 없이 실행/로드되어 공급망 변조 시 임의 코드 실행으로 직결된다.
- Evidence:
  - `app.js:26, 29, 32, 35, 38, 41, 44, 49, 54`: `await import("https://esm.sh/@codemirror/state")` 등 9개 모듈 모두 `@version` 고정 및 SRI 없음(`@codemirror/language-data`는 `app.js:647, 1114, 1556`의 `langDesc.load()` 시 추가 하위 청크를 `esm.sh`에서 동적 로드)
  - `index.html:60`: `<script src="https://unpkg.com/@phosphor-icons/web@2.1.1"></script>` — 실행형 `<script>`임에도 `integrity` 및 `crossorigin="anonymous"` 누락
  - `index.html:55-57`: Google Fonts `<link>` — SRI 미적용 (`fonts.googleapis.com` 및 `fonts.gstatic.com`)
  - `README.md:22, 47`: "SRI 해시 고정"을 주요 보안 기능으로 강조 (`spec.md:513` `GAP-14`와 상충)
- Expected: 원격에서 실행되는 모든 JavaScript(`esm.sh` ESM 모듈 및 `@phosphor-icons/web`)는 최소한 정확한 버전 고정 및 무결성 검증(로컬 벤더링, `<script type="importmap">` + `integrity`, 또는 정적 CSS `@font-face` + SRI)을 갖추어야 하며, 미적용 예외 범위는 보안 문서에 명확히 고지되어야 한다.
- Actual: 코어 에디터(`CM6`/`Vim`/`Minimap`) 9개+α ESM 모듈이 `esm.sh`의 유동(`@latest`) 경로에서 무결성 검증 없이 로드되며, `@phosphor-icons/web@2.1.1` `<script>` 역시 SRI 없이 실행된다.
- Impact: `esm.sh` 또는 `unpkg.com` CDN 침해, 업스트림 npm 패키지 계정 탈취, 또는 `esm.sh` 트랜지티브 의존성 오염 시 사용자 브라우저에서 즉각적인 임의 JavaScript 실행(IndexedDB 전체 문서·`FileSystemFileHandle` 탈취)이 발생한다.
- Suggested Fix:
  1. `@phosphor-icons/web@2.1.1`은 실행 `<script>` 대신 정적 CSS 링크(`style.css` + 폰트)에 `integrity` SRI를 부여하거나 로컬 에셋으로 벤더링한다.
  2. `esm.sh` 의존성은 단기적으로 정확한 `major.minor.patch` 버전 및 `?deps=` 고정 + `<script type="importmap">` `integrity` 또는 로컬 벤더 ESM 파일(`vendor/` 등 빌드리스 정적 서빙 호환) 이관을 검토한다.
  3. `README.md` 및 `spec.md` §17에 SRI 적용 대상과 미적용 예외 범위를 정확히 구분 기술한다.
- Re-audit Method: `app.js`와 `index.html`의 모든 외부 `<script>` 및 `import()` URL에 대해 버전 고정, SRI 또는 로컬 벤더링 여부 전수 검사.
- Owner:
  - Architect / Coder
- Notes: `spec.md` §18 `GAP-14`와 `DBG-F005`·`XPF-F003`에 연계.

---

## [SEC-F004] Service Worker(`sw.js`)의 부분 문자열 `includes()` URL 매칭으로 인한 호스트 스푸핑 및 캐시 오염 위험

- Pass:
  - Security
- Pattern: `SEC-004`, `SEC-005`
- Area: PWA Service Worker 요청 라우팅 및 캐시 무결성
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `sw.js`의 `fetch` 이벤트 핸들러가 허용 출처/CDN을 `new URL()` 기반 정확한 `origin`/`hostname` 비교가 아닌 `request.url.includes(...)` 부분 문자열 매칭으로 판별하며, 캐시 저장 시 `response.type`과 `Content-Type`을 검증하지 않아 호스트 스푸핑 및 비정상 200 응답 캐시 오염 위험이 있다.
- Evidence:
  - `sw.js:68-75`:
    - `request.url.includes('esm.sh')`
    - `request.url.includes('cdn.jsdelivr.net') || request.url.includes('cdnjs.cloudflare.com') || request.url.includes('fonts.googleapis.com') || request.url.includes('fonts.gstatic.com')`
    - `request.url.includes(self.location.origin)`
  - `sw.js:80-88`: `if (response.ok)`만 검사 후 `cache.put(request, clone)` 수행 (`response.type`, `response.redirected`, `Content-Type`, 프로토콜 `https:` 미검증)
- Expected: `sw.js`는 `const url = new URL(request.url)`로 파싱한 뒤 `url.origin === self.location.origin` 또는 `url.protocol === 'https:' && ALLOWED_CDN_HOSTS.has(url.hostname)`처럼 정확한 호스트/오리진 일치만 허용해야 하며, 캐싱 전 `response.ok && (response.type === 'basic' || response.type === 'cors')` 및 기대 `Content-Type`을 확인해야 한다.
- Actual: `https://evil.example/esm.sh`, `https://cdn.jsdelivr.net.evil.com/...`, `https://evil.com/?r=https://app.example` 등 임의 URL이 `isESM`/`isCDN`/`isLocal`로 오인되어 SW 네트워크 프록시 및 `CacheStorage` 저장 대상이 된다. 또한 캡티브 포털/프록시의 200 OK HTML 오류 페이지가 JS/CSS 요청 키로 캐싱될 수 있다.
- Impact: 앱 내 취약점이나 리다이렉트로 비신뢰 URL이 요청될 때 `sw.js`가 해당 응답을 신뢰된 `webmemo` 캐시에 영구 저장할 수 있으며, 캡티브 포털 환경에서는 정상 CDN 캐시가 HTML로 덮어써져 앱 구동 장애가 발생할 수 있다.
- Suggested Fix:
  1. `sw.js:68-75`를 `const url = new URL(request.url);` 기반으로 변경하고 `ALLOWED_HOSTS = new Set(['esm.sh', 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com'])`에 대해 `url.origin === self.location.origin || (url.protocol === 'https:' && ALLOWED_HOSTS.has(url.hostname))`로 정확 비교한다.
  2. `sw.js:82` 조건을 `response.ok && (response.type === 'basic' || response.type === 'cors')`로 강화하고, `.js`/ESM 요청에 `text/html` 응답이 반환된 경우 캐싱을 거부한다.
- Re-audit Method: `sw.js` 내 `includes(` 기반 URL 판별 0건 확인 및 스푸핑 URL(쿼리/경로/서브도메인에 `esm.sh` 포함) 요청 시 SW 가로채기/캐싱이 수행되지 않음을 단위/브라우저 테스트로 확인.
- Owner:
  - Coder / Auditor
- Notes: Pass 2 `DBG-F004`와 통합 수정 필요(`XPF-F006`).

---

## [SEC-F005] `privacy.html` 및 `README.md`의 "100% 오프라인 · 외부 전송 0%" 주장과 실제 5개 외부 CDN 통신 간 문서 과장

- Pass:
  - Security
- Pattern: `SEC-005`
- Area: 개인정보처리방침·보안 문서 정확성 및 네트워크 프라이버시 경계
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `privacy.html`, `README.md`, `manifest.json`은 앱이 "100% 오프라인으로 동작"하고 "외부 전송 0%"라고 명시하나, 실제로는 최초/비캐시 구동 및 온라인 재방문(`Network First`) 시 5개 외부 CDN 계열로 자동 HTTP 요청이 발생하며, 파일 언어 변경 시 `esm.sh`로 편집 파일 언어 메타데이터 성격의 동적 요청까지 전송된다.
- Evidence:
  - `privacy.html:48-49`: "WebMemo Pro는 서버 없이 사용자의 기기에서 100% 오프라인으로 동작하는 로컬 네이티브 애플리케이션입니다. 당사(YupSoft)는 사용자의 어떠한 개인정보, 앱 사용 기록, 문서 내용도 수집, 저장, 또는 외부로 전송하지 않습니다." (영문 `63-64`행 동일)
  - `README.md:5, 23, 48`: "서버 전송 0%, 100% 로컬 처리 (`privacy.html` 제공)"
  - `manifest.json:4`: `"works completely offline"`
  - 실제 네트워크 요청 근거: `index.html:21-60` (`cdn.jsdelivr.net`, `cdnjs.cloudflare.com`, `fonts.googleapis.com`/`fonts.gstatic.com`, `unpkg.com`), `app.js:26-54` (`esm.sh` 9개 동적 `import()`), `app.js:647, 1114, 1556` (`langDesc.load()` 시 선택 언어 청크 `esm.sh` 동적 요청), `index.html:257` (`file://`/`localhost` SW 미등록), `BUILD_GUIDE.md:15` ("최초 구동 시 외부 CDN 접근을 위한 인터넷 연결" 필요 명시)
- Expected: `privacy.html`과 `README.md`는 "YupSoft 자사 백엔드 서버로의 문서·개인정보 전송 없음"이라는 실제 경계와 "초기 로드·언어 모듈 로드·온라인 갱신 시 제3자 CDN(`esm.sh`, `jsDelivr`, `Cloudflare cdnjs`, `unpkg`, `Google Fonts`)으로 표준 HTTP 요청(IP, User-Agent, 요청 리소스 URL 등)이 발생할 수 있음" 및 "`file://` 최초 구동 시 온라인 필요" 조건을 정직하게 구분해 명시해야 한다(`SEC-005`).
- Actual: 스토어 제출용 `privacy.html`과 `README.md`가 제3자 CDN 네트워크 통신과 온라인 의존성을 전혀 언급하지 않은 채 "100% 오프라인", "외부 전송 없음 / 서버 전송 0%"로 단정하고 있다.
- Impact: 프라이버시 민감 사용자 또는 에어갭 환경 사용자가 외부 통신이 전혀 발생하지 않는 것으로 오인할 수 있으며, 스토어 심사(Microsoft Store 등) 및 보안 감사에서 프라이버시 정책과 실제 네트워크 트래픽 불일치로 `Hold` 사유가 될 수 있다.
- Suggested Fix:
  1. `privacy.html`(한/영) 및 `README.md`에 "개발사 서버 무전송 및 문서 로컬 저장"과 "정적 라이브러리/폰트/아이콘 로드를 위한 제3자 CDN 접속 발생(초기 실행 및 미캐시 언어 확장 로드 시)"을 명확히 분리 기재한다.
  2. 진정한 100% 오프라인·무외부통신 동작이 목표라면 모든 CDN/폰트/ESM 의존성을 로컬 패키지 자산으로 동봉(Self-Hosting)하도록 아키텍처 전환한다.
- Re-audit Method: 브라우저 DevTools Network 탭(최초 방문 및 `.py`/`.rs` 파일 오픈 시)에서 발생하는 실제 외부 도메인 요청 목록과 `privacy.html`·`README.md` 기재 내용이 100% 일치하는지 대조 검증.
- Owner:
  - Architect / Human
- Notes: `XPF-F003` 및 §9 참조.

---

## [SEC-F006] Content Security Policy (CSP) 부재 및 인라인 스크립트·스타일로 인한 XSS 피해 증폭

- Pass:
  - Security
- Pattern: `SEC-005`, `SEC-008`
- Area: 심층 방어(Defense-in-Depth) 브라우저 보안 정책
- Severity: `Major`
- Status: `Needs Fix`
- Summary: `index.html`에 `<meta http-equiv="Content-Security-Policy">`가 전혀 설정되어 있지 않고 정적 호스팅용 CSP 헤더 가이드도 없어, XSS 취약점이나 제3자 CDN 오염 시 임의 인라인 스크립트 실행 및 외부 도메인으로의 데이터 유출(`connect-src`)을 막는 브라우저 차원의 2차 방어선이 없다.
- Evidence:
  - `index.html:1-265`: `Content-Security-Policy` 메타 태그 부재
  - `index.html:256-262`: SW 등록용 인라인 `<script>` 블록 존재
  - `index.html:158, 184, 213-226, 251`: 인라인 `style="..."` 속성 다수 존재(또한 CM6, Mermaid SVG, KaTeX가 런타임 인라인 스타일 사용)
- Expected: 정적 SPA/PWA 특성(`file://` 및 HTTPS 호스팅)을 고려한 최소 권한 CSP 정책(SW 등록 인라인 스크립트를 `app.js`로 이관하여 `script-src`에서 `'unsafe-inline'` 제거, `object-src 'none'`, `base-uri 'self'`, `connect-src` 허용 도메인 최소화)이 적용되거나, 적용 불가 지점의 트레이드오프가 명시적으로 승인되어야 한다.
- Actual: CSP가 전면 부재하여 모든 출처의 `fetch`/`XHR`/이미지/스크립트 실행이 브라우저 정책상 무제한 허용된다.
- Impact: `SEC-F001`, `SEC-F002`, `SEC-F003` 중 하나라도 악용될 경우 공격자가 임의 외부 서버로 사용자의 IndexedDB 메모 전체와 `FileSystemFileHandle` 내용을 즉시 전송하거나 악성 후속 페이로드를 로드하는 것을 막을 심층 방어 계층이 없다.
- Suggested Fix:
  1. `index.html:256-262`의 Service Worker 등록 스크립트를 `app.js`로 이동해 HTML 내 인라인 `<script>`를 0개로 제거한다.
  2. `<meta http-equiv="Content-Security-Policy">`를 추가한다: `default-src 'self'; script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com https://esm.sh; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com https://unpkg.com; font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net https://unpkg.com data:; img-src 'self' data: blob:; connect-src 'self' https://esm.sh https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com; object-src 'none'; base-uri 'self';` (정적 호스팅 서버 설정 가능 시 HTTP 응답 헤더로 `frame-ancestors 'none'` 병행 권장).
  3. `esm.sh`/`unpkg.com` 로컬 벤더링 시 `script-src 'self'` 및 `connect-src 'self'`까지 축소 가능.
- Re-audit Method: `index.html`에 CSP 메타 태그 적용 후 모든 5종 테마·마크다운(Mermaid/KaTeX)·Vim·SW 등록이 CSP 콘솔 위반 오류 0건으로 동작하는지 확인, 임의 인라인 `<script>` 및 비허용 도메인 `fetch()` 차단 검증.
- Owner:
  - Architect / Coder
- Notes: `style-src 'unsafe-inline'` 트레이드오프는 §8 Accepted Risks 후보로 기록.

---

## [SEC-F007] ReadOnly 잠금 경계의 부분적 누락 및 탭 메타데이터/복원 경로 비차단

- Pass:
  - Security
- Pattern: `SEC-008`, `SEC-004`
- Area: 읽기 전용(`tab.readonly`) 상태 무결성 및 변경 경계 일관성
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: `btn-cut`, `btn-paste`, `btn-replace`, `btn-replace-all`에는 `activeTab.readonly` 가드가 구현되어 있으나, 탭 제목 변경(`dblclick`), 구문 언어 변경(`#lang-select`), `btn-undo`/`btn-redo` UI 가드, Vim 한글 프록시/Ex 명령, 백업 복원 경로에서는 `readonly` 상태 확인이 누락되어 있다.
- Evidence:
  - 가드 존재 경로: `app.js:1742-1744` (`btn-cut`), `1762-1764` (`btn-paste`), `2069-2071` (`btn-replace`), `2092-2094` (`btn-replace-all`), `1118, 1787` (`EditorState.readOnly.of(!!activeTab.readonly)`)
  - 가드 누락 경로:
    - `app.js:938-951`: 탭 더블클릭 이름 변경 시 `tab.readonly` 미확인 → 잠금 탭의 `tab.title`, `tab.lang`, `appData.markdownMode`가 변경되고 `saveToStorage()` 호출됨
    - `app.js:1550-1576`: `#lang-select` `change` 이벤트에서 `activeTab.readonly` 미확인 → 잠금 탭의 `lang` 및 마크다운 모드 변경 허용
    - `app.js:1729-1730`: `btn-undo`/`btn-redo`가 `activeTab.readonly` UI 가드(`msg-readonly-locked` 표시) 없이 CM6 `undo(cm)`/`redo(cm)` 내부 동작에만 의존
    - `app.js:61-68, 851`: Vim `:wq` 및 한글 IME `Vim.handleKey(cmAdapter, mapped)`가 앱 수준 `activeTab.readonly` 가드 없이 미고정 외부 모듈(`@replit/codemirror-vim`)의 내부 `readOnly` 준수에 전적으로 의존
    - `app.js:1698-1723`: `#restore-input`이 확인 절차나 잠금 탭 보호 없이 전체 `appData`를 덮어씀
- Expected: 읽기 전용 잠금이 설정된 탭은 본문 편집(`Undo`/`Redo`/`Vim` 포함)뿐만 아니라 탭 이름/구문 속성 변경도 일관되게 차단하거나 잠금 범위를 명시해야 하며, 잠금 상태에서 편집 도구 클릭 시 `msg-readonly-locked` 안내를 일관되게 제공해야 한다.
- Actual: 본문 일부 명령은 차단되나 탭 제목·구문 언어 변경이 허용되고, `btn-undo`/`btn-redo`/Vim 프록시는 앱 레벨 가드 없이 외부 CM6/Vim 내부 구현에 위임되어 있다.
- Impact: 사용자가 실수로 잠금 탭의 제목·확장자·구문 모드를 변경하거나, 외부 `esm.sh` `@replit/codemirror-vim` 업데이트 시 `readOnly` 우회가 유입될 여지가 남는다(로컬 단일 사용자 UI 보호 경계 약화).
- Suggested Fix:
  1. `app.js:938` (`dblclick` 이름 변경) 및 `app.js:1550` (`lang-select` 변경)에 `if (tab.readonly) { showStatus(t('msg-readonly-locked')); return; }` 가드를 추가(또는 `spec.md`에 메타데이터 변경 허용 여부를 명확히 규정)한다.
  2. `app.js:1729-1730` (`btn-undo`/`btn-redo`)에 `activeTab.readonly` 명시 가드를 추가한다.
  3. `app.js:851` 한글 Vim 프록시에서 변경성 키 입력 전 `activeTab.readonly`를 확인하거나 `EditorState.transactionFilter`로 `readOnly` 상태에서의 모든 `docChanged` 트랜잭션을 코어 차원에서 강제 차단한다.
- Re-audit Method: `readonly: true` 탭에서 타이핑, `Ctrl+Z`/`Ctrl+Y`, `btn-undo`/`btn-redo`, `btn-cut`/`btn-paste`, `btn-replace`/`btn-replace-all`, Vim Normal/한글 명령(`dd`, `x`, `p`, `u`), 탭 이름 변경, 언어 변경이 모두 차단됨을 검증.
- Owner:
  - Coder / Auditor
- Notes: 없음.

---

## [SEC-F008] `tocEl.innerHTML` 및 에러 메시지 템플릿 `innerHTML`/`outerHTML` 잔존 (`SEC-008` 코딩 위생)

- Pass:
  - Security
- Pattern: `SEC-008`
- Area: 렌더러 DOM API 일관성
- Severity: `Minor`
- Status: `Needs Fix`
- Summary: `tocEl.innerHTML`과 Mermaid/KaTeX 에러 출력이 현재 정적 사전(`i18nDict`) 또는 `DOMPurify.sanitize()`를 거치고 있으나, 여전히 템플릿 문자열 기반 `innerHTML`/`outerHTML` 대입을 유지하여 `spec.md` §17.5 및 `SEC-008` 예방 기준("향후 외부 입력 혼입 가능성을 고려해 금지 패턴 잔존 금지")에 어긋난다.
- Evidence:
  - `app.js:1340`: ``tocEl.innerHTML = `<div class="md-toc-title">📑 ${t('toc-title', '목차')}</div>`;``
  - `app.js:1296`: ``placeholder.innerHTML = `<div class="mermaid-error">⚠️ Mermaid 구문 오류: ${DOMPurify.sanitize(err.message)}</div>`;``
  - `app.js:1318`: ``placeholder.outerHTML = `<div class="katex-error">⚠️ KaTeX 오류: ${DOMPurify.sanitize(e.message)}</div>`;``
  - `app.js:912`: `tabContainer.innerHTML = '';`
- Expected: 평문 텍스트·에러 메시지·제목 요소 생성에는 `document.createElement`, `textContent`, `replaceWith` DOM API를 사용하여 HTML 파서 개입 자체를 제거해야 한다.
- Actual: 정적 텍스트나 에러 문자열 출력에도 `innerHTML`/`outerHTML` 문자열 보간이 사용되고 있다.
- Impact: 현시점 직접적 악용 경로는 낮으나(`t()`는 정적 사전, `err.message`/`e.message`는 `DOMPurify` 경유), `DOMPurify@3.0.8` 결함 또는 향후 `i18n`/에러 메시지 확장 시 잠재적 DOM-XSS 표면으로 남는다.
- Suggested Fix:
  1. `app.js:1340`: `tocEl.textContent = '';` 후 `document.createElement('div')` + ``textContent = `📑 ${t('toc-title', '목차')}` ``로 대체한다.
  2. `app.js:1296, 1318`: `document.createElement('div')` 생성 후 `className`과 `textContent`로 에러 메시지를 삽입한다(`1318`은 `placeholder.replaceWith(errDiv)` 사용).
  3. `app.js:912`: `tabContainer.textContent = '';`로 대체한다.
- Re-audit Method: `app.js` 전체 `innerHTML`/`outerHTML` 검색 시 오직 살균이 필수인 마크다운 본문(`preview.innerHTML`) 및 SVG(`placeholder.innerHTML`) 출력 지점 외에는 0건인지 확인한다.
- Owner:
  - Coder
- Notes: 없음.

---

## 6. Cross-Pass Conflicts

## [XPF-F001] IndexedDB 실패 시 비상 JSON 자동 다운로드 계약 vs 백그라운드 탭 무단 다운로드 장애

- Related Findings: `DBG-F001`, `IMP-F009`, `IMP-F013` (및 `spec.md` §3.2/§5 `DR-14`/§12.3, `LESSONS_LEARNED.md` L-13)
- Conflict: Pass 1 기준 문서(`spec.md` §3.2, `DR-14`, §12.3, `LESSONS_LEARNED.md` L-13)는 `saveToStorage()` 예외 시 세션당 1회 `webmemo_emergency_*.json` 자동 다운로드를 의도된 복구 정책으로 규정한다. 반면 Pass 2(`DBG-F001`)는 최신 Chrome의 백그라운드 타이머 스로틀링/Tab Freezing 환경에서 `InvalidStateError`가 발생하고 `visibilityState !== 'visible'` 검사 없이 `a.click()`이 실행되어 사용자가 다른 사이트 이용 중 반복 무단 다운로드가 발생함을 입증했다.
- Resolution: `AI_AUDIT_DOC_STANDARD.md` §13에 따라 안전·UX 장애를 유발하는 기존 문서 계약도 함께 수정한다. 백그라운드 `a.click()` 자동 다운로드를 전면 폐지하고, (1) 직렬화 저장 큐 + 중복 저장 제거, (2) `InvalidStateError`/`AbortError` 시 `localForage.createInstance()` 재초기화 복구, (3) 포그라운드(`visible`) 전용 인앱 복구 배너(사용자 클릭 시에만 다운로드)로 전환하며, `spec.md`·`DESIGN_DECISIONS.md`·`LESSONS_LEARNED.md`를 선행/동시 개정한다.
- Gate Impact: **Critical Gate (`HOLD`)** — `spec.md` 계약 변경 및 코드 수정, 백그라운드/IDB 오류 회귀 검증 완료 전까지 PASS 불가.
- Required Fix Before PASS: `spec.md` §3.2/§5 `DR-14`/§12.3 및 `DESIGN_DECISIONS.md` `DR-14` 개정 + `DBG-F001` 5단계 수정 구현 + E2E 회귀 검증.

---

## [XPF-F002] Mermaid `securityLevel: 'loose'` 표현력(`DR-06`) vs Pre-Sanitize DOM 실행 및 `DOMPurify@3.0.8` mXSS 경계

- Related Findings: `SEC-F002` (vs `spec.md` §5 `DR-06`/§17.2, `DESIGN_DECISIONS.md` `DR-06`)
- Conflict: Pass 1 문서(`DR-06`, `spec.md` §17.2)는 `classDef` 스타일링 허용을 위해 `mermaid.initialize({ securityLevel: 'loose' })`를 의도적으로 선택하고 DOMPurify 2차 살균으로 보안을 담보한다고 기술한다. 그러나 Pass 3(`SEC-F002`)은 `mermaid.render()`가 `DOMPurify.sanitize(svg)` 실행 **이전에** 임시 DOM 측정(`getBBox()`) 단계에서 비살균 노드를 렌더링할 수 있어 이중 살균 경계가 불완전하며, `DOMPurify@3.0.8` + `ADD_TAGS: ['foreignObject']` 및 `KaTeX@0.16.28` 역시 구버전/무살균 경계 결함을 갖는다고 판정했다.
- Resolution: `AI_AUDIT_DOC_STANDARD.md` §13 규칙("문서에 명시된 의도된 동작이라도 보안 경계가 약하면 `Needs Fix`이며 문서도 함께 교정")에 따라, `securityLevel`을 `'strict'`로 상향(또는 샌드박스 격리 및 `%%{init}%%` 차단), `DOMPurify` 최신 3.x 패치 업그레이드 및 `KaTeX` `0.18.2+`·`trust: false` 적용 후 `DR-06` 및 `spec.md` §17.2를 동기화한다.
- Gate Impact: **Security Gate (`HOLD`)** — 신뢰 불가 `.md` 파일 열람 시 XSS 위험이 남으므로 수정 또는 보안 경계 재확정 전까지 PASS 불가.
- Required Fix Before PASS: `app.js:888, 2162` `securityLevel: 'strict'` 전환 및 `index.html:25, 38-45` `DOMPurify`/`KaTeX` 업그레이드(+ SRI 재계산), `spec.md` §17.2/`DR-06` 갱신.

---

## [XPF-F003] "100% 오프라인 · 서버 전송 0% · SRI 해시 고정" 문서 주장 vs 실제 5개 외부 CDN/ESM 통신 및 비SRI 의존성

- Related Findings: `IMP-F005`, `DBG-F004`, `DBG-F005`, `SEC-F003`, `SEC-F005` (vs `privacy.html`, `README.md`, `manifest.json`, `spec.md` §17)
- Conflict: `privacy.html`, `README.md`, `manifest.json`은 "100% 오프라인, 외부 전송 없음, SRI 해시 고정"을 핵심 신뢰 경계로 홍보한다. 반면 Pass 2와 Pass 3는 (1) 초기 로드 및 `langDesc.load()` 시 5개 외부 CDN(`esm.sh`, `cdn.jsdelivr.net`, `cdnjs.cloudflare.com`, `unpkg.com`, `fonts.googleapis.com`)으로 HTTP 요청이 발생하고, (2) `esm.sh` 9개+α 모듈과 `@phosphor-icons/web@2.1.1` `<script>`에 SRI 및(`esm.sh`의 경우) 버전 고정조차 없으며, (3) `sw.js`에서 `unpkg.com`이 빠져 오프라인 아이콘이 깨짐을 확인했다.
- Resolution: 두 가지 선택지 중 아키텍트/사용자 결정이 필요하다: (안 A) `privacy.html`·`README.md`를 "자사 서버 무수집 / 제3자 CDN 정적 에셋 요청 발생"으로 정직화하고 `esm.sh` 버전 고정 + `unpkg` CSS SRI/로컬화 + `sw.js` 완성, 또는 (안 B) 진정한 100% 오프라인·무외부통신 달성 시 모든 CDN/폰트/ESM 의존성을 로컬 `vendor/`로 동봉. 어느 안을 택하든 `SEC-005` 과장 문구는 즉시 수정되어야 한다.
- Gate Impact: **Security & Deployment Gate (`HOLD`)** — `privacy.html` 과장(`SEC-F005`) 및 `esm.sh`/`unpkg` 무SRI(`SEC-F003`) 미해결 시 PASS 불가.
- Required Fix Before PASS: `privacy.html`/`README.md`/`spec.md` §17 정직화(또는 전량 로컬 벤더링 결정) + `esm.sh` 버전 고정/무결성 보강 + `sw.js` `unpkg.com` 포함.

---

## [XPF-F004] 무번들러·무테스트 정적 원칙(`spec.md` §4, `DR-01`) vs 자동화 회귀 테스트 및 DI 테스트 심 필수화

- Related Findings: `DBG-F008`, `DBG-F009` (vs `spec.md` §4 비목표 #2, `DR-01`, `BUILD_GUIDE.md` §1)
- Conflict: 프로젝트는 "Node.js/npm/번들러 없는 순수 정적 3코어 파일 실행"을 핵심 정체성(`DR-01`, `spec.md` §4 비목표 #2)으로 삼고 있으나, Pass 2(`DBG-F008`, `DBG-F009`)는 잦은 감사 회귀와 Chrome 백그라운드 저장 결함을 막기 위해 자동화 회귀 테스트 스위트와 DI/진단 심 도입이 필수(`Major`)라고 판정했다.
- Resolution: 프로덕션 배포 아티팩트(`index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.json`, `privacy.html`)는 번들러·런타임 npm 의존성 0개 및 `file://` 더블클릭 실행 원칙을 100% 유지하면서, 개발·검증 전용 `tests/`(Playwright E2E + 순수 함수 테스트)와 프로덕션 오버헤드 없는 얇은 어댑터 심(`storageAdapter`/`lifecycleAdapter`/`downloadAdapter`)을 도입한다. `spec.md` §4 비목표 #2는 "프로덕션 빌드 파이프라인 없음(단, 개발/감사 검증용 분리 테스트 스위트 허용)"으로 명확화한다.
- Gate Impact: **Engineering Quality Gate (`HOLD`)** — 특히 `DBG-F001` 수정 후 백그라운드/`InvalidStateError`/`DataCloneError` 회귀 잠금 테스트 없이는 재발 방지를 보증할 수 없음.
- Required Fix Before PASS: 얇은 DI 어댑터·진단 인터페이스 도입(`DBG-F009`) + 핵심 실패 모드 회귀 테스트 구축 및 통과 로그 확보(`DBG-F008`).

---

## [XPF-F005] 백업 복원(`#restore-input`) 안정화(`IMP-F012`/`DBG-F003`/`DBG-F006`) vs 저장형 DOM-XSS(`SEC-F001`)

- Related Findings: `IMP-F012`, `IMP-F013`, `DBG-F003`, `DBG-F006`, `SEC-F001`
- Conflict: Pass 1과 Pass 2 관점에서는 `restoreInput`의 `await initApp()` 누락, `DOMPurify.addHook` 중복 등록, 토글 역동기화 누락, `Date.now()` ID 충돌이 기능/상태 버그로 식별되나, Pass 3 관점에서는 `parsed` JSON의 `tab.id` 무검증 대입과 `renderTabs()`의 `data-id="${tab.id}"` `innerHTML` 보간이 결합되어 영구 저장형 DOM-XSS 취약점을 형성한다.
- Resolution: `initApp()` `await` 및 훅 가드만 고치는 부분 패치로는 보안 게이트를 통과할 수 없다. 반드시 `renderTabs()`의 `innerHTML` 완전 제거(DOM API 전환) + `sanitizeWorkspaceData(parsed)` 화이트리스트 스키마 검증(`tab.id` 정규화/재발급, `handle: null` 강제, `__proto__` 방어) + `createTabId()` 유일성 보장을 단일 수정 단위로 통합 구현해야 한다.
- Gate Impact: **Security & Quality Gate (`HOLD`)** — `SEC-F001` 해소 전까지 PASS 불가.
- Required Fix Before PASS: `renderTabs()` DOM API 전환 + `sanitizeWorkspaceData()` 도입(복원 및 스토리지 로드 공통 적용) + `initApp({ skipStorageLoad })` 멱등성/양방향 토글 동기화.

---

## [XPF-F006] `sw.js` 오프라인 기능 확장(`IMP-F005`/`DBG-F004`) vs 부분 문자열 `includes()` 보안 라우팅 결함(`SEC-F004`)

- Related Findings: `IMP-F005`, `DBG-F004`, `SEC-F004`
- Conflict: Pass 1/Pass 2는 `sw.js`에 `unpkg.com`을 추가하고 `index.html`에서 `http://localhost` SW 등록을 허용할 것을 요구하지만, 현재 `sw.js:68-75`는 `request.url.includes(...)` 부분 문자열 매칭과 `response.ok` 단독 검사를 사용하고 있어 호스트를 늘릴수록 스푸핑 및 캐시 오염 표면이 함께 커진다.
- Resolution: `unpkg.com` 추가와 `localhost` 등록 허용은 반드시 `new URL(request.url)` 기반 `origin`/`hostname` 정확 일치 allowlist 및 `response.type`·`Content-Type` 검증(`SEC-F004`)과 동시에 구현해야 한다.
- Gate Impact: **Security & PWA Gate (`HOLD`)** — `sw.js` 라우팅 보안 강화 없이 기능만 추가할 수 없음.
- Required Fix Before PASS: `sw.js` `CACHE_NAME` 동기화 + `new URL()` 정확 호스트 allowlist(`unpkg.com` 포함) + `response.type`/`Content-Type` 검증 + `event.waitUntil(cache.put)` 보강.

---

## 7. Required Fixes Before PASS

| 우선순위 | 관련 Finding ID | 대상 파일 (위치) | 구체적 수정 명세 |
| --- | --- | --- | --- |
| **P0 (즉시/차단)** | `DBG-F001`, `XPF-F001` | `spec.md` (§3.2, `DR-14`, §12.3), `DESIGN_DECISIONS.md`, `LESSONS_LEARNED.md`, `app.js` (`484-550, 867-908, 1123-1125, 1444, 2190-2210`) | 문서 계약 선행 개정 후: (1) `applyThemeVisual`/`applyFontSizeVisual` 분리로 중복 저장 제거, (2) 직렬화 코얼레싱 큐(`enqueueSave`) 도입, (3) `InvalidStateError`/`AbortError` 시 `createInstance()` 재초기화 + 제한 재시도(`dropInstance` 금지), (4) `DataCloneError` 시 `handle: null` 사본 폴백 + `queryPermission` 타입 가드, (5) `visibilitychange`/`pagehide`/`freeze` 선제 플러시 및 `catch` 내 백그라운드 `a.click()` 전면 제거 + 포그라운드 인앱 복구 배너 전환, (6) `QuotaExceededError` 시 스냅샷 축소 후 재시도 |
| **P0 (보안 차단)** | `SEC-F001`, `IMP-F012`, `DBG-F003`, `XPF-F005` | `app.js` (`515-516, 553-564, 744, 912, 924-929, 1131, 1472, 1497, 1698-1723, 2138-2211`) | (1) `renderTabs()`의 `tabEl.innerHTML` 제거 → `document.createElement`/`textContent`/`dataset` 전환, (2) `sanitizeWorkspaceData()`로 `#restore-input` 및 `loadFromStorage()` 입력 화이트리스트·`tab.id` 정규화·프로토타입 키 방어·`handle: null` 강제, (3) `CSS.escape()` 및 `Object.create(null)` 적용, (4) `DOMPurify.addHook` 1회 가드 + `await initApp({ skipStorageLoad: true })` + `markdownMode`/`wordWrap`/`vimMode` 양방향 토글 동기화 |
| **P0 (보안 차단)** | `SEC-F002`, `XPF-F002` | `index.html` (`25, 38-45`), `app.js` (`888, 1284-1297, 1313-1331, 2162`), `spec.md` (§17.2), `DESIGN_DECISIONS.md` (`DR-06`) | `mermaid` `securityLevel: 'strict'` 전환(및 `%%{init}%%` 차단/정책 재정의), `DOMPurify` 최신 3.x 및 `KaTeX` `0.18.2+` 업그레이드(SRI 재계산), `KaTeX` `trust: false` 명시 및 필요 시 출력 살균 |
| **P1 (주요 결함)** | `SEC-F003`, `DBG-F005`, `XPF-F003` | `app.js` (`25-57`), `index.html` (`55-60`), `privacy.html`, `README.md`, `BUILD_GUIDE.md`, `spec.md` (§17) | `esm.sh` 9개 모듈 정확한 semver + `?deps=` 고정(또는 로컬 벤더링 이관 검토), `@phosphor-icons/web@2.1.1` 정적 CSS + SRI(또는 로컬화), `privacy.html`/`README.md` 제3자 CDN 통신 정직 기술 |
| **P1 (주요 결함)** | `SEC-F004`, `IMP-F005`, `DBG-F004`, `XPF-F006` | `sw.js` (`5, 8-26, 68-96`), `index.html` (`256-262` → `app.js` 이관) | `CACHE_NAME` 차기 버전 동기화, `new URL()` 정확한 `origin`/`hostname` allowlist(`unpkg.com` 포함) 적용, `response.type`·`Content-Type` 검증 및 `event.waitUntil(cache.put)` 보강, `localhost`/`127.0.0.1` SW 등록 조건 검토·반영 |
| **P1 (주요 결함)** | `SEC-F006` | `index.html` (`1-61, 256-262`), `app.js` | 인라인 SW 등록 `<script>`를 `app.js`로 이동하고 `<meta http-equiv="Content-Security-Policy">` 추가(및 `style-src 'unsafe-inline'` 트레이드오프 문서화) |
| **P1 (주요 결함)** | `IMP-F004`, `DBG-F002` | `app.js` (`867-908, 1008-1009, 1123-1132`) | `loadActiveTabContent()`의 `.modified` 무조건 제거를 `activeTab.isModified` 조건부 `classList.toggle`로 수정 및 순수 시각 헬퍼 사용으로 중복 저장 제거 |
| **P1 (주요 결함)** | `IMP-F002`, `IMP-F003`, `DBG-F006` | `app.js` (`98, 643, 1038, 1057, 1111, 1119, 1389, 1401, 1416-1508, 1954, 1966-1972, 2214-2219`) | `#lang-select` `'Plain Text'` 통일(하위호환 변환 포함), 5개국어 `isDefaultTabTitle()` 저장 프롬프트 적용, `bootstrap()` `try/catch` 오류 안내, `handleSaveFile()` `boolean` 반환 및 저장 취소 시 탭 보존, `createTabId()` 유일성 보장 |
| **P1 (검증 체계)** | `DBG-F008`, `DBG-F009`, `XPF-F004` | `app.js`, 신규 `tests/`, `spec.md` (§4, §16), `audit_roadmap.md` | 얇은 DI 어댑터(`storageAdapter`/`lifecycleAdapter`/`downloadAdapter`) 및 `getDiagnostics()` 심 추출, 핵심 실패 모드(Chrome IDB 장애·백그라운드 억제·XSS·복원·탭 전환·코드블록 `$$`) 자동화 회귀 테스트 구축 및 통과 확인 |
| **P1 (문서 정합)** | `IMP-F001` | `README.md` (5개국어), `CHANGELOG.md` (단기) / `index.html`, `app.js` (장기 Phase 6) | 단기: `README.md`/`CHANGELOG.md`에 타임머신 UI 복원 미구현(Phase 6 예정) 명시. 장기: 스냅샷 열람·복원 모달 구현 |
| **P2 (경미/위생)** | `IMP-F006`~`IMP-F011`, `IMP-F013`, `DBG-F007`, `SEC-F007`, `SEC-F008` | `index.html` (`101-103, 149, 157, 195, 197, 225`), `styles.css` (`447`), `app.js` (`478, 578, 912, 919, 938, 1055, 1143-1151, 1212, 1215, 1296, 1318, 1340, 1486-1494, 1540, 1550, 1729-1730, 1841-1848`), `IMPLEMENTATION_SUMMARY.md`, `spec.md` | (1) `app.js:1212, 1215` 코드블록 `$$` 복원 함수형 replace 수정, (2) `--bg-hover` → `--btn-hover`, (3) `newTabTitles` 상단 이동, `fileInput`/`updateActiveTabContent()`/`search-status` 데드코드 제거 및 `IMPLEMENTATION_SUMMARY.md` 함수 목록 동기화, (4) `tocEl`/`mermaid-error`/`katex-error` DOM API 전환, (5) ReadOnly 메타데이터/Undo·Redo/Vim 프록시 가드 보강, (6) 미번역 문자열/툴팁 i18n 이관, (7) `Ctrl+Minus/Plus`·젠 모드 정책 정합화 및 `spec.md` 역방향 백필 |

---

## 8. Accepted Risks

> [!IMPORTANT]
> `AI_AUDIT_DOC_STANDARD.md` §7·§8 기준에 따라, 현재 `Critical` 1건과 `Major` 다수 결함이 미해결이므로 전체 감사 판정은 **`HOLD`** 이며, 아래 항목들도 현 시점에서는 즉시 승인된 예외가 아니라 **P0/P1 수정 및 문서 반영 완료 후 `PASS WITH KNOWN RISKS` 전환 시 소유자·근거·만료/재검토 조건을 명시해 수용 검토할 후보 트레이드오프**로 기록한다.

1. **`style-src 'unsafe-inline'` CSP 트레이드오프 (`SEC-F006` 일부)**
   - **상태:** `Hold` (CSP 미적용 상태; CSP 메타 태그 도입 후 아래 조건 충족 시 `Accepted Risk` 전환 가능)
   - **위험 설명:** `index.html`에 CSP를 도입하더라도 CodeMirror 6, KaTeX, Mermaid SVG가 런타임에 동적 인라인 `style` 속성을 생성하므로 `style-src 'unsafe-inline'` 허용이 현실적으로 필요하다.
   - **영향 범위:** `script-src`가 엄격히 차단된 상태에서 CSS 인젝션 표면만 제한적으로 잔존함(데이터 유출 가능성은 CSS `url()` 제어 시에만 국한).
   - **소유자 (`Owner`):** Architect / Human
   - **근거 (`Rationale`):** 무번들러·동적 스타일 에디터(CM6/KaTeX/Mermaid) 호환성을 유지하면서 `script-src`/`connect-src`/`object-src` 방어를 우선 확보하기 위한 실용적 경계.
   - **만료 조건 (`Expiry Condition`):** 차기 메이저 릴리스(`v3.1.0` 또는 Phase 6 완료 시) 또는 CSP Level 3 `unsafe-hashes`/CSSOM 전환 검토 시 만료.
   - **재검토 조건 (`Review Condition`):** (a) `index.html` 인라인 `<script>` 제거 및 CSP 메타 태그 적용 완료, (b) `index.html` 정적 인라인 `style="..."` 속성을 `styles.css`로 이관 완료, (c) `KaTeX`/`Mermaid`/`CM6` 메이저 업그레이드 시 재평가.

2. **Google Fonts CSS 동적 응답 특성에 따른 SRI 미적용 (`SEC-F003` 일부)**
   - **상태:** `Hold` (현재 `unpkg.com`·`esm.sh`까지 미SRI 상태이므로 전체 공급망 수정 완료 전까지 보류; 정적 폰트만 남을 경우 조건부 `Accepted Risk` 전환 가능)
   - **위험 설명:** `index.html:55-57`의 `fonts.googleapis.com` 스타일시트는 요청 브라우저의 `User-Agent`에 따라 다른 `@font-face` CSS를 동적 반환하므로 정적 `integrity` SRI 해시를 부여할 수 없다.
   - **영향 범위:** 스크립트 실행 권한이 없는 폰트 CSS/WOFF2 리소스 로딩(`Inter`, `JetBrains Mono`)에 한정.
   - **소유자 (`Owner`):** Architect / Human
   - **근거 (`Rationale`):** 시스템 폰트 폴백이 CSS에 이미 정의되어 있으며, `fonts.googleapis.com`은 CSS 전용 리소스로 JS 실행 경계와 분리되어 있음(단, `privacy.html`에는 외부 폰트 요청 사실이 반드시 명시되어야 함).
   - **만료 조건 (`Expiry Condition`):** `v3.1.0` 릴리스 시점 또는 에어갭/완전 무외부통신 프로파일 전환 시 만료.
   - **재검토 조건 (`Review Condition`):** (a) `privacy.html`/`README.md`의 제3자 CDN 통신 고지 완료(`SEC-F005`), (b) `esm.sh` 및 `unpkg.com` 무결성·버전 고정 완료(`SEC-F003`), (c) 폰트 파일 로컬 번들링 전환 시 즉시 폐기.

---

## 9. Needs Spec Clarification

다음 항목들은 코드·문서 간 의도나 제품 정책이 확정되지 않아 구현 전 아키텍트/제품 소유자의 명세 확정이 필요하다:

1. **`privacy.html` · `README.md` 제3자 CDN 통신 정책 선택 (`SEC-F005`, `SEC-F003`, `XPF-F003`):**
   - "자사 서버 무전송 + 초기 구동/언어 확장 시 제3자 CDN 접속 발생"으로 문서를 정직화할지, 아니면 `esm.sh`/`unpkg`/`jsdelivr`/`cdnjs`/Google Fonts 전량을 로컬 `vendor/` 자산으로 동봉해 진정한 100% 무외부통신 오프라인 패키지로 전환할지 결정 필요.
2. **Mermaid `securityLevel: 'strict'` 전환 시 `classDef` 표현력 처리 (`SEC-F002`, `XPF-F002`):**
   - `securityLevel: 'strict'`로 전환할 경우 기존 사용자 문서의 `classDef` 커스텀 스타일링 제한을 수용할지, 아니면 `iframe` `sandbox` 격리 + `%%{init}%%` 차단으로 별도 구현할지 `DR-06` 및 `spec.md` §17.2 확정 필요.
3. **ReadOnly(`tab.readonly`) 잠금 범위 정의 (`SEC-F007`):**
   - 읽기 전용 잠금을 "본문 편집만 차단"으로 볼지, 아니면 "탭 이름 변경(`dblclick`)·구문 언어 변경(`#lang-select`)·마크다운 모드 전환까지 포함해 탭 전체 불변"으로 규정할지 `spec.md` §11.5 확정 필요.
4. **백업 복원(`#restore-input`) JSON 스키마 및 검증 계약 (`IMP-F013`, `SEC-F001`):**
   - `spec.md` §12.4에 `parsed.tabs` 배열 검증, `tab.id` 허용 패턴, `activeTabId` 무효 시 fallback, 누락 필드 기본값 병합 규칙, 기존 잠금 탭 보호/확인 모달 필요 여부 명세 필요.
5. **DropZone 닷파일/무확장자 구문 감지와 파일 열기 확장자 일치 여부 (`IMP-F013`):**
   - `fileOptions`(13종)와 DropZone `textExtensions`(32종)의 분리 의도 여부 및 `.gitignore`/`Makefile` 같은 닷파일·무확장자 파일의 `autoDetectSyntax()` 처리 규칙을 `spec.md` §10.4에 확정 필요.
6. **글꼴 단축키(`Ctrl+-`/`Ctrl++`) 및 젠 모드 Fullscreen API 정책 (`IMP-F006`, `IMP-F007`):**
   - 브라우저 기본 페이지 줌과 분리하기 위해 툴팁에서 `(Ctrl+Minus/Plus)`를 제거할지 키 핸들러를 구현할지(`DR-10` 연계), 그리고 `#btn-zen` 클릭 시 네이티브 `requestFullscreen()`을 강제할지 CSS 집중 모드로 문구/메시지를 정리할지 확정 필요.
7. **Service Worker `localhost` 등록 및 `APP_SHELL` 포함 범위 (`IMP-F005`, `DBG-F004`):**
   - `index.html:257`(이관 후 `app.js`)에서 `localhost`/`127.0.0.1` SW 등록을 허용할지 및 `privacy.html`·`icons/screenshot-desktop.png`를 `APP_SHELL`에 포함할지 확정 필요.

---

## 10. Re-audit Checklist

`AI_AUDIT_DOC_STANDARD.md` §16 재감사 매핑에 따라 수정 완료 후 다음 항목을 순서대로 재검증한다:

### 10.1 Pass 1 재감사 (문서-코드 정합성)
- [ ] `spec.md` (§3.2, §4, §5 `DR-06`/`DR-14`, §10.4, §11.1, §11.5, §11.6, §12.3, §12.4, §17.2, §17.5, §18), `DESIGN_DECISIONS.md`, `LESSONS_LEARNED.md`, `IMPLEMENTATION_SUMMARY.md`, `BUILD_GUIDE.md`, `README.md`, `CHANGELOG.md`, `privacy.html`이 코드와 1:1 일치하는가?
- [ ] `IMP-F001`~`IMP-F013` 각 항목의 수정 여부(타임머신 제약 고지 또는 UI 구현, `#lang-select` `'Plain Text'` 통일, 5개국어 `isDefaultTabTitle()`, 데드코드 제거, 5개국어 i18n 완결, `--btn-hover` 통일, 단축키/젠모드 일치화)가 확인되는가?

### 10.2 Pass 2 재감사 (안정성 · 빌드 · 회귀 테스트)
- [ ] **`DBG-F001` (Critical):**
  - `initApp()`, `switchTab()`, `addTab()`, `closeTab()` 실행 시 `saveToStorage()`가 직렬 코얼레싱 큐 내 1사이클로만 실행되고 중복 저장이 없는가?
  - 테스트 심으로 `InvalidStateError('The database connection is closing')` 1회 주입 시 `localForage.createInstance()` 재초기화 후 자동 복구되고 `a.click()`이 호출되지 않는가?
  - `document.visibilityState === 'hidden'` 상태에서 `QuotaExceededError`/`InvalidStateError` 주입 시 자동 다운로드 `0`건이며, `visible` 복귀 시 인앱 복구 배너가 표시되고 사용자 클릭 시에만 다운로드되는가?
  - `DataCloneError` 주입 시 메모리 `activeTab.handle`을 보존한 채 `handle: null` 사본 저장이 성공하는가?
- [ ] **`DBG-F002`~`DBG-F009`:**
  - 수정된(`*`) 탭 전환·복귀 시 `.tab-title.modified` 클래스가 유지되는가?
  - 백업 복원 3회 연속 수행 후 `DOMPurify` 훅 실행 횟수가 1회이며 `markdownMode`/`wordWrap`/`vimMode` ON/OFF 토글이 양방향 일치하는가?
  - 마크다운 코드블록 `` ```bash\necho $$\n``` `` 프리뷰 출력에 `$$` 두 개가 온전히 보존되는가?
  - 미저장 탭 닫기 → `[저장]` → 파일 선택기 취소 시 탭이 닫히지 않고 유지되는가?
  - 5개 소형 파일 동시 드롭 시 모든 `tab.id`가 유일한가?
  - `esm.sh` 차단 부팅 시 침묵 정지 대신 오류 안내 UI가 표시되는가?
  - `tests/` 자동화 회귀 테스트 실행 로그에서 스킵/완화된 assertion 없이 전 케이스 통과가 확인되는가?

### 10.3 Pass 3 재감사 (보안 경계)
- [ ] **`SEC-F001`:** `app.js` 내 `renderTabs()`, `tocEl`, 에러 출력 등에 비정제/템플릿 `innerHTML`/`outerHTML`이 제거되었고, 악성 `tab.id` 속성 탈출 백업 JSON 복원 시 차단 또는 안전 ID 재발급 및 스크립트 미실행이 확인되는가?
- [ ] **`SEC-F002`:** `mermaid` `securityLevel: 'strict'` 적용, `DOMPurify` 최신 3.x 및 `KaTeX` `0.18.2+` 업그레이드 + `trust: false` + SRI 해시 일치가 확인되며 악성 다이어그램/수식 payload가 실행되지 않는가?
- [ ] **`SEC-F003`:** `esm.sh` 버전+`?deps=` 고정(또는 로컬 벤더링) 및 `@phosphor-icons/web@2.1.1` 무결성/로컬화가 확인되는가?
- [ ] **`SEC-F004`:** `sw.js` 내 `includes(` 기반 URL 판별이 0건이고 `new URL()` 정확 호스트 allowlist(`unpkg.com` 포함)·`response.type`·`Content-Type` 검증·`CACHE_NAME` 동기화가 확인되는가?
- [ ] **`SEC-F005`:** `privacy.html`·`README.md`가 실제 브라우저 Network 탭 외부 요청과 100% 모순 없이 일치하는가?
- [ ] **`SEC-F006`:** HTML 인라인 `<script>`가 0건이고 유효한 CSP 정책이 적용되어 5종 테마·마크다운·Mermaid·KaTeX·Vim·SW가 CSP 오류 0건으로 동작하는가?
- [ ] **`SEC-F007`~`SEC-F008`:** 잠금 탭 메타데이터/`btn-undo`/`btn-redo`/한글 Vim 프록시 경계 및 DOM API 위생이 확인되는가?

---

## 11. Final Decision

- **최종 판정:** **`HOLD`**
- **판정 근거 (`AI_AUDIT_DOC_STANDARD.md` §9 기준):**
  1. **미해결 `Critical` 결함 1건 존재 (`DBG-F001`):** 최신 Chrome 백그라운드 타이머 스로틀링/Tab Freezing 환경에서 `InvalidStateError`와 무가드 `a.click()`이 결합해 타 사이트 사용 중 `webmemo_emergency_*.json`이 반복 자동 다운로드되는 치명적 장애가 실코드(`app.js:484-550`)에 존재한다.
  2. **미해결 `Major` 보안 결함 6건 존재 (`SEC-F001`~`SEC-F006`):** 백업 JSON 기반 저장형 DOM-XSS, Mermaid `'loose'` Pre-Sanitize 실행 및 구버전 `DOMPurify@3.0.8`/`KaTeX@0.16.28`, `esm.sh`/`unpkg.com` 미SRI·버전 비고정, `sw.js` `includes()` 스푸핑, `privacy.html` 과장, CSP 전면 부재 등 독립 보안 게이트 차단 사유가 다수 남아 있다.
  3. **미해결 `Major` 품질·정합성 결함 및 테스트 부재 (`IMP-F001`~`IMP-F005`, `IMP-F012`, `DBG-F002`~`DBG-F006`, `DBG-F008`~`DBG-F009`):** `sw.js` 오프라인 아이콘 누락, `.modified` 소실·중복 저장, 복원 훅 누적, 저장 취소 시 탭 강제 닫힘, 자동화 회귀 테스트 및 DI 테스트 심 전면 부재로 변경 후 안정성을 결정적으로 입증할 수 없다.
  4. **명세 확정 필요 항목 존재 (§9 `Needs Spec Clarification` 7건 및 `XPF-F001`~`XPF-F006`):** 비상 백업 정책, Mermaid 보안 수준, 외부 CDN/프라이버시 정책 등 문서-코드 계약의 선행 정리가 필요하다.
- **잔여 리스크 요약:** 위 `P0`~`P1` 항목 및 §9 명세 확정 사항이 해소되지 않은 상태에서 `v3.0.1`을 배포·패키징할 경우, Chrome 사용자에게 백그라운드 무단 파일 다운로드가 지속 재발하며 악성 백업 JSON 또는 악성 마크다운 파일 열람 시 DOM-XSS가 발생할 수 있다.
- **재감사 통과 조건 (PASS 조건):**
  - 모든 `Critical`(1건) 및 `P0`/`P1` `Major`(19건) 결함 수정 또는 문서화된 `Accepted Risk`(소유자·근거·만료/재검토 조건 완비) 전환 완료
  - §9 `Needs Spec Clarification` 7건에 대한 `spec.md`·`DESIGN_DECISIONS.md`·`privacy.html`·`README.md` 동기화 완료
  - §10 Re-audit Checklist 전 항목(특히 `DBG-F001` 백그라운드 억제/IDB 재초기화 및 `SEC-F001`~`SEC-F006` 보안 검증)에 대한 실행 증거 및 회귀 테스트 통과 로그 확보

---

## 12. Coder Handoff

### 수정 우선순위 요약
1. **P0 (최우선 — 장애 및 XSS 차단):**
   - `spec.md` §3.2/`DR-14`/§12.3 선행 개정 → `DBG-F001` (직렬 저장 큐, 순수 시각 헬퍼 분리, `localForage` 재초기화 재시도, `DataCloneError` 핸들 정제 폴백, `visibilitychange`/`pagehide`/`freeze` 플러시, 백그라운드 `a.click()` 전면 금지 + 포그라운드 복구 배너)
   - `SEC-F001` + `DBG-F003` + `IMP-F012` (`renderTabs()` DOM API 전환, `sanitizeWorkspaceData()` 스키마 검증, `DOMPurify.addHook` 1회 가드, `await initApp({ skipStorageLoad: true })`, 토글 양방향 동기화)
   - `SEC-F002` (`mermaid` `securityLevel: 'strict'`, `DOMPurify` 최신 3.x + `KaTeX` `0.18.2+` 업그레이드 및 SRI 재계산, `trust: false`)
2. **P1 (주요 보안 · PWA · 정합성 · 회귀 테스트):**
   - `SEC-F003` + `DBG-F005` + `SEC-F005` (`esm.sh` 버전/deps 고정 또는 로컬 벤더링, `@phosphor-icons/web` SRI/로컬화, `privacy.html`·`README.md` CDN 통신 정직화)
   - `SEC-F004` + `DBG-F004` + `IMP-F005` (`sw.js` `CACHE_NAME` 동기화, `new URL()` 정확 allowlist + `unpkg.com`, `response.type`/`Content-Type` 검증, `event.waitUntil(cache.put)`, `localhost` SW 등록 검토)
   - `SEC-F006` (인라인 SW 스크립트 `app.js` 이관 + `<meta http-equiv="Content-Security-Policy">` 추가)
   - `IMP-F004`/`DBG-F002` (`.modified` 유지), `IMP-F002` (`'Plain Text'` 통일), `IMP-F003` (다국어 기본 제목 저장), `DBG-F006` (`bootstrap()` `try/catch`, 저장 취소 시 탭 유지, `createTabId()`), `IMP-F001` (`README.md` 타임머신 제약 고지)
   - `DBG-F008` + `DBG-F009` (DI 어댑터/진단 심 추출 및 `tests/` 자동화 회귀 테스트 도입)
3. **P2 (위생 · UX · 역방향 문서 백필):**
   - `DBG-F007` (`app.js:1212, 1215` 코드블록 `$$` 함수형 replace, `newTabTitles` TDZ 이동), `IMP-F008` (`--btn-hover`), `IMP-F010`/`IMP-F011` (데드코드 제거 및 `IMPLEMENTATION_SUMMARY.md` 동기화), `SEC-F007` (ReadOnly 경계 보강), `SEC-F008` (DOM API 위생), `IMP-F006`/`IMP-F007`/`IMP-F009`/`IMP-F013`

### 복사-붙여넣기용 코더 핸드오프 프롬프트 (`AI_AUDIT_DOC_STANDARD.md` §3.1 규격)

```text
Read the latest audit findings in `d:\web\webmemo\docs\audit\audit_report_1.md`.
Compare each finding (especially P0 `DBG-F001` Chrome background emergency backup RCA, `SEC-F001`~`SEC-F006`, `XPF-F001`~`XPF-F006`, and Section 9 Needs Spec Clarification items) with `spec.md`, `DESIGN_DECISIONS.md`, `LESSONS_LEARNED.md`, `privacy.html`, `README.md`, and the actual source code (`index.html`, `app.js`, `styles.css`, `sw.js`).
Update the governing documents first where contracts must change (such as `DR-14` emergency backup behavior, `DR-06` Mermaid securityLevel, and `privacy.html`/`README.md` CDN disclosure), then implement the fixes in P0 -> P1 -> P2 order while preserving zero-bundler static execution.
Finally, add/run deterministic regression tests (`tests/`) and manual/browser verification for every fixed finding, and record the exact verification commands and observed results.
```
