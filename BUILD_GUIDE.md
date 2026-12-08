# 빌드 및 실행 가이드 (BUILD_GUIDE.md)

- **프로젝트 버전:** `v3.0.1`
- **기준 Git 커밋:** `fe3d1c1`
- **문서 동기화 일자:** `2026-12-08`
- **연계 문서:** `spec.md`, `IMPLEMENTATION_SUMMARY.md`, `README.md`, `CHANGELOG.md`

---

## 1. 개요 및 사전 요구사항

- **WebMemo Pro**는 Node.js, Webpack, Vite, Rollup 등 번들러와 백엔드 서버가 전혀 필요 없는 **순수 정적(Static) 웹 애플리케이션 / PWA**입니다.
- **최소 요구사항:**
  - 최신 웹 브라우저 (Chrome / Edge 86+ 권장 — `showOpenFilePicker`, `showSaveFilePicker`, `getAsFileSystemHandle()` 등 File System Access API 완전 지원)
  - 최초 구동 시 외부 CDN(`esm.sh`, `cdn.jsdelivr.net`, `cdnjs.cloudflare.com`, `unpkg.com`, `fonts.googleapis.com`) 접근을 위한 인터넷 연결
- **빌드 명령:** 없음 (정적 파일 직접 서빙 또는 로컬 열기).

---

## 2. 실행 방법 (실행 모드별 동작)

### 2.1 방법 A — 무설치 직접 실행 (`file://`)
1. 프로젝트 루트의 `index.html` 파일을 더블클릭하여 브라우저로 엽니다.
2. `app.js`의 `registerServiceWorker()`가 `location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1'` 조건을 검사하므로 `file://` 모드에서는 오류 없이 건너뛰며 `http://localhost`에서도 SW 오프라인 캐싱 테스트가 가능합니다.
3. 브라우저 정책상 `showOpenFilePicker`/`showSaveFilePicker`가 제한되는 경우 `<input type="file">` 및 Blob 다운로드 호환 모드로 자동 폴백됩니다.

### 2.2 방법 B — 로컬 HTTP 서버 실행 (`http://localhost`, 권장 개발/검증 경로)
CORS 제약 없이 File System Access API 및 드래그&드롭 파일 핸들(`getAsFileSystemHandle()`)을 테스트하려면 아래 중 하나를 실행합니다:

```powershell
# Python 3 내장 HTTP 서버
python -m http.server 8080

# 또는 Node.js npx serve
npx serve .
```

브라우저에서 `http://localhost:8080/index.html`로 접속합니다. *(참고: `app.js`의 `registerServiceWorker()`가 `localhost` 및 `127.0.0.1`을 허용하므로 로컬 HTTP 서버에서도 `sw.js` 오프라인 캐싱을 테스트할 수 있습니다.)*

### 2.3 방법 C — HTTPS 정적 호스팅 및 PWA 설치
HTTPS 호스팅 환경(예: GitHub Pages, 정적 호스팅)에 루트 파일 전체를 업로드하면 `app.js`의 `registerServiceWorker()`에서 `./sw.js`가 자동 등록됩니다.
- `sw.js` (`CACHE_NAME = 'webmemo-v3.0.2'`)가 앱 쉘(`index.html`, `app.js`, `styles.css`, `manifest.json`, `privacy.html`, `icons/icon-512.png`)과 CDN/ESM 리소스를 **Network First + Cache Fallback** 전략으로 캐싱하여 오프라인 PWA 실행을 지원합니다.

---

## 3. 프로젝트 파일 구조 (실측 기준)

```text
WebMemo/
├── index.html                  # 메인 HTML 엔트리 (289줄, <meta> CSP, 8종 CDN+SRI, WAI-ARIA/리사이저/백드롭)
├── app.js                      # 애플리케이션 전체 로직 (3,853줄, i18n 5×101, Turn 2 탭/마크다운/보안 하드닝, SW 등록)
├── styles.css                  # 전체 스타일시트 (1,392줄, 5종 테마 토큰, AA 대비/포커스링/모바일/인쇄/TOC)
├── sw.js                       # PWA Service Worker (139줄, Network First + CDN 29종 + new URL() allowlist)
├── manifest.json               # PWA 매니페스트 (52줄, id/icons/screenshots/shortcuts)
├── privacy.html                # 한/영 개인정보처리방침 (98줄, 제3자 CDN 고지 포함)
├── tests/                      # 무의존성 회귀 테스트 (static-contracts, sw, e2e.chrome)
├── icons/
│   ├── icon-512.png            # 512×512 PNG 앱 아이콘 (any / maskable)
│   └── screenshot-desktop.png  # 1264×705 PNG 데스크톱 와이드 스크린샷
├── .gitignore                  # 비밀정보(.env, *.pem, *.key 등), 압축파일, 캐시/임시파일 제외 (프로젝트 문서는 Git 추적)
├── README.md                   # 5개국어 소개 문서 (Git 추적)
├── CHANGELOG.md                # SemVer 변경 이력 (Git 추적)
├── BUILD_GUIDE.md              # 이 파일 (Git 추적)
└── [D3D 프로젝트 문서 및 감사 기록 (Git 추적)]
    ├── spec.md                 # 마스터 명세서
    ├── designs.md              # UI/UX 및 구조 설계서
    ├── IMPLEMENTATION_SUMMARY.md
    ├── DESIGN_DECISIONS.md
    ├── LESSONS_LEARNED.md
    ├── audit_roadmap.md
    └── docs/audit/             # 3-Pass 감사 및 재감사 보고서
```

---

## 4. 외부 CDN 의존성 및 SRI 해시 (`index.html`, `app.js` 실측)

| 패키지 / 리소스 | 정확한 버전 / URL | 로딩 방식 | SRI (`integrity`) |
| --- | --- | --- | --- |
| `marked.js` | `15.0.6` (`cdn.jsdelivr.net/npm/marked@15.0.6/marked.min.js`) | `<script>` 동기 | `sha384-b5hg04N6F0rvyz1a/GVoPPY0JcqGTARCmEuFCqwQKX3zq7LsxhV+n+6Ykh2pQOCH` |
| `DOMPurify` | `3.5.1` (`cdn.jsdelivr.net/npm/dompurify@3.5.1/dist/purify.min.js`) | `<script>` 동기 | `sha384-0wW2WsM7JTc/TTsxe+kNSzU+dvZH64ADzDeTAofsegjyZ0zHFqR13c2PNlRYidAV` |
| `Mermaid.js` | `11.12.3` (`cdn.jsdelivr.net/npm/mermaid@11.12.3/dist/mermaid.min.js`) | `<script defer>` | `sha384-jFhLSLFn4m565eRAS0CDMWubMqOtfZWWbE8kqgGdU+VHbJ3B2G/4X8u+0BM8MtdU` |
| `KaTeX CSS` | `0.19.1` (`cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css`) | `<link rel="stylesheet">` | `sha384-WwGtaC6ywCHxA5cstpj/3+xIZvTez8dq2IcBQaXRkenHZ7FVVq1ZROtURwfbtTlG` |
| `KaTeX JS` | `0.19.1` (`cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.js`) | `<script defer>` | `sha384-a1WQdjRj162i159OYq041X6I4K8NenkrI09LlPmiHg0YOb7CR+wJOraXwK9abpnE` |
| `KaTeX auto-render` | `0.19.1` (`cdn.jsdelivr.net/npm/katex@0.19.1/dist/contrib/auto-render.min.js`) | `<script defer>` | `sha384-bjyGPfbij8/NDKJhSGZNP/khQVgtHUE5exjm4Ydllo42FwIgYsdLO2lXGmRBf5Mz` |
| `localForage` | `1.10.0` (`cdnjs.cloudflare.com/ajax/libs/localforage/1.10.0/localforage.min.js`) | `<script>` 동기 | `sha384-MTDrIlFOzEqpmOxY6UIA/1Zkh0a64UlmJ6R0UrZXqXCPx99siPGi8EmtQjIeCcTH` |
| `Phosphor Icons` | `2.1.1` (`unpkg.com/@phosphor-icons/web@2.1.1/src/regular/style.css`) | `<link rel="stylesheet">` | `sha384-6p9AefaqUhEVheRlj1mpAkbngHXy9mbYMrIdcIt4Jlc9lOLIablJq3bBsLOjGwZ7` |
| `Google Fonts` | `Inter` (400;500;600) + `JetBrains Mono` (400;500) | `<link rel="stylesheet">` | 미적용 (UA별 동적 응답 예외) |
| `@codemirror/state` | `esm.sh/@codemirror/state@6.7.6` | `app.js` ESM `import()` | 버전 고정 (`6.7.6`) |
| `@codemirror/view` | `esm.sh/@codemirror/view@6.44.2?deps=@codemirror/state@6.7.6` | `app.js` ESM `import()` | 버전 + `?deps=` 고정 |
| `@codemirror/commands` | `esm.sh/@codemirror/commands@6.11.2?deps=...` | `app.js` ESM `import()` | 버전 + `?deps=` 고정 |
| `@codemirror/language-data` | `esm.sh/@codemirror/language-data@6.5.2?deps=...` | `app.js` ESM `import()` | 버전 + `?deps=` 고정 |
| `@codemirror/search` | `esm.sh/@codemirror/search@6.7.3?deps=...` | `app.js` ESM `import()` | 버전 + `?deps=` 고정 |
| `@codemirror/language` | `esm.sh/@codemirror/language@6.13.1?deps=...` | `app.js` ESM `import()` | 버전 + `?deps=` 고정 |
| `@codemirror/autocomplete` | `esm.sh/@codemirror/autocomplete@6.20.4?deps=...` | `app.js` ESM `import()` | 버전 + `?deps=` 고정 |
| `@replit/codemirror-minimap` | `esm.sh/@replit/codemirror-minimap@0.5.2?deps=...` | `app.js` ESM `import()` | 버전 + `?deps=` 고정 |
| `@replit/codemirror-vim` | `esm.sh/@replit/codemirror-vim@6.4.0?deps=...` | `app.js` ESM `import()` | 버전 + `?deps=` 고정 |

---

## 5. PWA / 스토어 패키징 요건 (`manifest.json`, `privacy.html`)

- `manifest.json` 주요 규격:
  - `id`: `"/webmemo/"`
  - `name` 및 `short_name`: `"WebMemo Pro"` (스토어 등록 일치 요건 충족)
  - `start_url`: `"./index.html"`, `display`: `"standalone"`
  - `icons`: `icons/icon-512.png` (`512x512`, `image/png`)를 `purpose: "any"`와 `purpose: "maskable"` 항목으로 분리 선언
  - `screenshots`: `icons/screenshot-desktop.png` (`1264x705`, `image/png`, `form_factor: "wide"`)
  - `shortcuts`: `New Document` (`./index.html`)
- `privacy.html`: 한국어/영어 개인정보처리방침 포함 (`YupSoft`, `yupkidangju@gmail.com`).

---

## 6. 배포 전 검증 체크리스트

1. `index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.json`, `privacy.html`, `icons/icon-512.png`, `icons/screenshot-desktop.png` 경로와 대소문자 일치 확인.
2. `file://` 직접 오픈 및 `http://localhost:8080` 실행 시 브라우저 콘솔 오류 `0`건 확인.
3. 마크다운 프리뷰(Mermaid + KaTeX + TOC + XSS payload), Vim 한글 키맵, 드래그&드롭(`.gitignore`, `Makefile`, 핸들 저장), 인쇄(`Ctrl+P`), 5종 테마 전환 동작 확인.
4. 자동화 회귀 테스트 실행: `node --test tests/static-contracts.test.mjs tests/sw.test.mjs tests/e2e.chrome.test.mjs`로 모든 게이트 통과 여부를 확인합니다.
