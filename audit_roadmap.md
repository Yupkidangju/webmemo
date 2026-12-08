# WebMemo Pro 감사 및 로드맵 프레임워크 (audit_roadmap.md)

- **문서 상태:** 현행 기준선 (Baseline)
- **프로젝트 버전:** `v3.0.3`
- **문서 동기화 일자:** `2026-12-08`
- **적용 표준:** `AI_IMPLEMENTATION_DOC_STANDARD.md` §9, `AI_AUDIT_DOC_STANDARD.md`
- **연계 문서:** `spec.md`, `designs.md`, `IMPLEMENTATION_SUMMARY.md`, `DESIGN_DECISIONS.md`, `LESSONS_LEARNED.md`

---

## 1. 4대 감사 요약 (v3.0.1 기준)

### 1.1 일관성 감사 (Consistency Audit)
- **코드 vs 문서 정합성 (문서화 착수 전 기존 상태):** `README.md`에 테마 수량 오기("6종"), `BUILD_GUIDE.md`에 `dompurify@3.2.4` 및 미존재 파일 `sri_hash.ps1` 기재, `CHANGELOG.md`에 v3.0.0 후속 커밋(`manifest.json`, `sw.js`, `privacy.html`, 한글 Vim 키맵, Mac Cmd, 드롭 핸들 기억) 누락이 확인되어 본 동기화 작업에서 모두 실제 코드 기준으로 교정한다.
- **코드 내부 일관성:** `spec.md` §18 및 `audit_report_1.md` / `audit_report_2.md` / `audit_report_3.md`에 식별된 Turn 1~3 P0~P2 결함 및 잔여 `Minor` 5건(`TAB-F002`, `MD-F008`, `IMP-F015`, `DBG-F010`, `SEC-F010`)까지 `v3.0.3`에서 모두 해소했다 (`GAP-11` 타임머신 복원 UI는 Phase 6 이관 및 `README.md` 고지 유지).

### 1.2 리스크 감사 (Risk Audit)
- **보안 경계 및 `Accepted Risks` 해소:** CodeMirror 6(`vendor/cm6-bundle.js`)와 `Inter`/`JetBrains Mono` 폰트(`fonts/`)를 자체 호스팅하여 Turn 1~3의 **Google Fonts 무SRI 예외** 및 **`esm.sh` 동적 ESM 무SRI 예외** `Accepted Risk` 2건을 완전 해소했다. 또한 1차 `DOMPurify`에 `FORBID_TAGS: ['style']`/`FORBID_ATTR: ['style']`과 Mermaid SVG `xlink:href` `target`/`rel` 보호를 추가하고 CSP에 `form-action 'none'`을 적용했다.
- **오프라인 PWA 리스크:** `sw.js` `CACHE_NAME = 'webmemo-v3.0.3'`에 자체 호스팅 `vendor/cm6-bundle.js`, `fonts/fonts.css`+5 `.woff2`, `privacy.html`(`APP_SHELL` 14종) 및 `KaTeX_*.woff2` 20종 포함 28개 CDN 리소스를 고정했으며 `ALLOWED_CDN_HOSTS`를 3개 SRI 호스트(`cdn.jsdelivr.net`, `cdnjs.cloudflare.com`, `unpkg.com`)로 축소했다.

### 1.3 아키텍처 감사 (Architecture Audit)
- 단일 `EditorView` + `cm.setState()` + 6종 `Compartment` 구조에 `applyThemeVisual`/`applyFontSizeVisual` 순수 시각 헬퍼 분리, `enqueueSave()` 직렬화 코얼레싱 큐, `InvalidStateError`/`DataCloneError`/`QuotaExceededError` 복구, 포그라운드 전용 `#recovery-banner`, `window.WebMemo` DI/진단 심이 결합되었다.

### 1.4 로드맵 감사 (Roadmap Audit)
- Phase 1~4 (`v1.0.0`~`v3.0.1`) 핵심 기능과 Phase 5 (`v3.0.2`) 감사 수정 및 `tests/` 회귀 테스트 스위트 구축 완료.
- 차기 Phase 6 (`v3.1.0`)은 로컬 타임머신 복원 UI 구현(`GAP-11`)이 목표다.

---

## 2. 완료된 Phase 이력 및 통과 기준

| Phase | 버전 | 목표 | 핵심 구현 항목 | 검증 포인트 (실측 상태) |
| --- | --- | --- | --- | --- |
| **Phase 1** | `v1.0.0`–`v1.4.0` | 기본 웹 메모장 & 영속성 | 다중 탭, 5종 테마, File System Access API, IndexedDB(`localForage`), 5개국어 i18n, 커스텀 검색 모달 | `localStorage`→IndexedDB 이전 완료 |
| **Phase 2** | `v2.0.0`–`v2.4.0` | CM6 전환 & 에디터 UX | CM6 ESM 로딩, DOMPurify 1차 도입, 확인 모달, `marked@15.0.6` (`breaks: true`), 미니맵, Word Wrap 스위치 | `loadCM6()`, 6종 `Compartment` 기반 확립 |
| **Phase 3** | `v2.5.0`–`v2.9.0` | 7차 보안/안정성 감사 & 확장 기능 | SRI 1차, 1~7차 감사 패치(History Bleed·OOB·DOM-XSS·인쇄·젠탈출·ReadOnly가드·쌍둥이TOC), 탭 DnD/스크롤 저장, DropZone, TOC, 타임머신 저장, Vim 모드, `t()` i18n | `git log` 기준 7차 감사 패치 전부 코드 반영 확인 |
| **Phase 4** | `v3.0.0`–`v3.0.1` | 시각 엔진·한글 Vim·PWA·드롭 개선 | Mermaid 11.12.3 + KaTeX 0.16.28 9단계 이중 살균, CJK 전처리기, `renderToken`/150ms 디바운스, Vim 한글 229 프록시, Mac Cmd, PWA(`sw.js`/`manifest.json`/`privacy.html`), `getAsFileSystemHandle()`, 닷파일/무확장자 지원 | `app.js`, `index.html`, `styles.css`, `sw.js`, `manifest.json`, `privacy.html` 실측 확인 완료 |
| **Phase 5** | `v3.0.2`–`v3.0.3` (감사 패치) | `audit_report_1.md`~`audit_report_3.md` 전수 해소 + CM6/폰트 자체 호스팅 | `Accepted Risks #2,#3` 해소, `TAB-F001`~`14`(터치 DnD 포함), `MD-F001`~`09`(다중행 수식 포함), `SEC-F001`~`11`(`xlink:href`/사용자 CSS 차단), `IMP-F014`~`15`, `DBG-F001`~`10`, `tests/` 26건 | `node --test tests/static-contracts.test.mjs tests/sw.test.mjs tests/e2e.chrome.test.mjs` (`26 pass / 0 fail`) |

---

## 3. 차기 Phase 실행 계획 (Phase 5 & Phase 6)

### 3.1 Phase 5: `v3.0.2` 안정화 및 실측 갭 해소
- **목표:** `spec.md` §18에 기록된 14개 코드 갭(`GAP-01`~`GAP-14`) 중 즉시 수정 가능한 정합성·UX·PWA 결함을 해소한다.
- **구현 항목 및 알고리즘 노트:**
  1. `GAP-01`/`GAP-02`/`GAP-03` (`sw.js`, `index.html`): `CACHE_NAME`을 `'webmemo-v3.0.2'`로 올리고 `unpkg.com` Phosphor Icons CSS/폰트를 `CDN_RESOURCES`·`isCDN`에 추가하며, SW 등록 조건을 `location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1'`로 확장한다.
  2. `GAP-04`/`GAP-05` (`index.html`, `app.js`): `#btn-confirm-cancel`의 `var(--bg-hover)`를 `var(--btn-hover)`로 수정하고, 미사용 `fileInput` 참조를 제거한다.
  3. `GAP-06`/`GAP-07` (`app.js`): 초기 탭 `lang`을 `'Plain Text'`로 통일하고, `loadActiveTabContent()`에서는 `saveToStorage()`/`showStatus()` 부수 효과 없는 내부 DOM 적용 헬퍼(`applyThemeVisual`, `applyFontSizeVisual`)만 호출하며 `activeTab.isModified` 상태에 따라 `.modified` 클래스를 동기화한다.
  4. `GAP-08`/`GAP-09` (`app.js`, `styles.css`, `sw.js`): `handleSaveFile()`에서 5개국어 `newTabTitles` 전체(`무제`, `새 문서`, `Untitled`, `新規`, `新檔案`, `新文件`)를 감지하도록 확장하고, 잔존 하드코딩 한국어 12개 지점을 `i18nDict`/`t()` 및 CSS `data-drop-label` 속성으로 이관한다.
  5. `GAP-10` (`app.js`): `DOMPurify.addHook`을 `initApp()` 외부 모듈 초기화 1회로 이동하거나 가드 플래그(`let purifyHookRegistered = false`)로 중복 등록을 차단한다.
  6. `GAP-12`/`GAP-13` (`app.js`, `index.html`): `modKey + '='`/`'-'` 글꼴 단축키 또는 툴팁 일치화, `#btn-zen`과 `requestFullscreen()` 동작 정책을 일관화한다.
- **Phase 5 통과 검증 포인트:**
  - 오프라인 네트워크 차단(DevTools Offline) 상태에서 PWA 재로드 시 Phosphor Icons 정상 렌더링 확인.
  - 5개 언어 UI 각각에서 새 탭 저장 시 파일명 프롬프트 정상 호출 및 `.modified` 상태 탭 전환 시 별표 유지 확인.
  - 워크스페이스 복원(`#restore-input`) 3회 연속 수행 후 `DOMPurify` 훅이 1회만 등록되어 있는지 확인.

### 3.2 Phase 6: `v3.1.0` 타임머신 UI 및 자동화 검증 체계
- **목표:** 백그라운드에만 저장되는 `webmemo_snapshots`를 사용자가 복원 가능하게 만들고, 무테스트 상태를 탈피한다.
- **구현 항목:**
  1. `GAP-11`: 활성 탭의 최근 10개 스냅샷 목록(시간·제목·미리보기)을 열람하고 선택한 리비전을 현재 탭에 복원하는 타임머신 모달 구현.
  2. `GAP-14`: Playwright 기반 헤드리스 브라우저 E2E 테스트 추가(부트스트랩, 탭 전환 History 격리, 마크다운 XSS/Mermaid/KaTeX, DropZone, Vim 한글 명령, 검색/치환, 인쇄).
  3. 가능 범위 내 `esm.sh` 메이저/패치 버전 고정(`@codemirror/state@6.x` 등) 검토.

---

## 4. 체크포인트 통과 정책 (Checkpoint Gate Policy)

1. **문서 선행 규칙 (`AGENTS.md` §4):** 코드 변경 전 `spec.md`/`designs.md` 계약을 먼저 갱신한다.
2. **Pass 1 (구현 일치):** 모든 신규 ID, 키, 상수가 `spec.md` 및 `designs.md`와 1:1 일치해야 한다.
3. **Pass 2 (엔지니어링 품질):** 비동기 렌더링은 `renderToken` 가드를, DOM 동적 생성은 이벤트 위임을, 상태 교체는 부수 효과 격리를 유지해야 한다.
4. **Pass 3 (보안 경계):** `innerHTML`에 비살균 입력 직접 대입 금지, Mermaid SVG는 반드시 2차 `DOMPurify.sanitize()` 통과, 새 CDN 리소스는 SRI 해시 필수.
5. **실행 증거 원칙:** 직접 실행해 통과를 확인한 검증만 완료로 보고하며, 미실행 항목은 미검증으로 분리 보고한다.

---

## 5. 현재 핵심 잔여 리스크 요약

| 리스크 ID | 심각도 | 근거 | 영향 요약 | 목표 해결 Phase |
| --- | --- | --- | --- | --- |
| `GAP-11` | 하 | `app.js`, `README.md` | 로컬 타임머신 스냅샷 열람/복원 UI 미구현 (`README.md` 제약 고지 완료) | Phase 6 (`v3.1.0`) |
| `style-src 'unsafe-inline'` (서드파티 라이브러리 런타임) | 하 | `index.html`, `DESIGN_DECISIONS.md` (`DR-16`) | 정적 호스트 `<meta>` CSP 상 CM6(`style-mod`/`crelt`)·KaTeX·Mermaid 동적 인라인 스타일용 바닥선(HTML 정적 인라인 0건, 마크다운 사용자 `<style>`/`style` 차단 완료) | `Accepted Risk` (`v3.1.0` 재검토) |
