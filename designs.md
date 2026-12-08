# WebMemo Pro UI/UX 및 구조 설계서 (designs.md)

- **문서 상태:** 현행 기준선 (Baseline)
- **프로젝트 버전:** `v3.0.3`
- **문서 동기화 일자:** `2026-12-08`
- **적용 표준:** `AGENTS.md` §6.6, `AI_IMPLEMENTATION_DOC_STANDARD.md` §5
- **연계 문서:** `spec.md`, `IMPLEMENTATION_SUMMARY.md`, `DESIGN_DECISIONS.md`
- **참조 소스 파일:** `index.html` (282줄), `styles.css` (1,394줄), `app.js` (3,962줄)

---

## 1. 핵심 사용자 경험 (Core Experience)

WebMemo Pro는 **로컬 네이티브 텍스트 에디터(VS Code / Notepad++)와 실시간 시각 마크다운 뷰어를 단일 브라우저 창에 통합**한 무설치 워크스페이스다.
- **즉시성:** 별도 시작 화면이나 로그인 없이 앱 로드 즉시 활성 탭의 CodeMirror 6 에디터에 포커스를 둘 수 있는 작업 화면으로 진입한다.
- **시각 일관성:** `body[data-theme]` 속성 하나로 툴바, 탭바, 에디터, 미니맵, 마크다운 프리뷰, Floating TOC, 검색/확인 모달이 동일 CSS 변수를 공유하며, 테마 전환 시 Mermaid 다이어그램(`default` ↔ `dark`)까지 즉시 재렌더링된다.
- **비차단 워크플로:** 검색/치환과 미저장 닫기 확인은 별도 브라우저 팝업 대신 에디터 내부 플로팅 모달(`#search-modal`, `#confirm-modal`)로 처리한다.

---

## 2. 전체 화면 구조 및 상태 전이

### 2.1 데스크톱 기본 레이아웃 (ASCII 다이어그램)

```text
+---------------------------------------------------------------------------------------------------+
| #toolbar (48px, overflow-x: auto, touch-action: pan-x)                                            |
| [Notebook WebMemo] | [New Open Save SaveAs Backup Restore Print] | [Undo Redo Search] |         |
| [Cut Copy Paste CopyAll Lock] | [Zoom- Zoom+ Zen] | [Lang] [Syntax] [Theme] | [Markdown][TOC][W][V]|
+---------------------------------------------------------------------------------------------------+
| #tab-bar (40px)                                                                                   |
| [<] [Tab 1 * x] [🔒 Tab 2 x] [>] [+] [↺]                                                          |
+---------------------------------------------------------------------------------------------------+
| #recovery-banner (hidden unless foreground storage failure; role="alert")                          |
+---------------------------------------------------------------------------------------------------+
| #content-area (flex-grow: 1, position: relative, overflow: hidden)                                |
| +-----------------------------+-+----------------------------+----------------------------------+ |
| | .editor-wrapper (flex: 1)   |#| #preview (flex-basis: 50%) | #md-toc (200px, toggleable)      | |
| | - #boot-error (hidden)      |#| - hidden when !markdownMode| - hidden when !markdownMode/0 hdgs |
| | - CodeMirror 6 (.cm-editor) |#| - GFM + Mermaid + KaTeX    | - button.md-toc-item.md-toc-h1..6|
| | - #search-modal (z:1000)    |#| - padding-bottom: 50vh     | - mobile <=768px overlay drawer  |
| +-----------------------------+-+----------------------------+----------------------------------+ |
|   (#panel-resizer: desktop splitter 5px)                                                          |
| [Overlay] .content-area.file-drop-active::after (z:999, pointer-events: none)                     |
+---------------------------------------------------------------------------------------------------+
| #confirm-backdrop (position: fixed, inset: 0, z:2000, centered #confirm-modal role="dialog")      |
+---------------------------------------------------------------------------------------------------+
| #status-bar (24px, bg: --accent, color: #ffffff)                                                  |
| [Left] #status-msg ("준비됨")          | [Right] #char-count | #word-count | #cursor-pos | UTF-8 |
+---------------------------------------------------------------------------------------------------+
```

### 2.2 화면·모드·모달 전이 흐름 (Mermaid)

```mermaid
stateDiagram-v2
    [*] --> EditorOnly: bootstrap() 완료 (markdownMode=false)
    EditorOnly --> MarkdownSplit: btn-markdown / Ctrl+M / .md 열기
    MarkdownSplit --> EditorOnly: btn-markdown / Ctrl+M / 비마크다운 언어 선택

    state MarkdownSplit {
        [*] --> PreviewNoTOC: 헤딩 0개 또는 >100KB
        PreviewNoTOC --> PreviewWithTOC: h1~h6 >= 1개 & <=100KB
        PreviewWithTOC --> PreviewNoTOC: 헤딩 0개 또는 >100KB
    }

    EditorOnly --> ZenMode: btn-zen / F11 (body.zen-mode)
    MarkdownSplit --> ZenMode: btn-zen / F11 (body.zen-mode)
    ZenMode --> EditorOnly: F11 / ESC(모달 없음) / fullscreenchange

    EditorOnly --> SearchOpen: btn-search / Ctrl+F (#search-modal)
    SearchOpen --> EditorOnly: btn-search-close / ESC

    EditorOnly --> ConfirmCloseOpen: tab-close on isModified=true (#confirm-modal)
    ConfirmCloseOpen --> EditorOnly: Save / Discard / Cancel
```

---

## 3. 레이어 및 Z-Index 구조

| 레이어 순서 | 셀렉터 / ID | `position` | `z-index` | 표시 조건 | 비고 |
| --- | --- | --- | --- | --- | --- |
| 1 (배경) | `.app-container`, `#content-area` | `flex` / `relative` | `auto` | 항상 표시 | `height: 100vh`, `overflow: hidden` |
| 2 (작업면) | `.editor-wrapper`, `#panel-resizer`, `#preview`, `#md-toc` | `flex` / `relative` | `auto` | `#preview`·`#md-toc`·`#panel-resizer` 조건부 | 모바일 `<=768px`에서 `#md-toc`는 `position: absolute; z-index: 900` 드로어 |
| 3 (드롭존) | `.content-area.file-drop-active::after` | `absolute` (`inset: 0`) | `999` | 외부 파일 드래그 중 (`dragCounter > 0`) | `pointer-events: none`, 점선 테두리 |
| 4 (검색) | `#search-modal` | `absolute` (`top: 10px; right: 20px`) | `1000` | `.hidden` 제거 시 | 모바일에서는 `width: 90%; left: 5%; right: 5%; top: 8px` |
| 5 (확인) | `#confirm-backdrop` / `#confirm-modal` | `fixed` (`inset: 0`) / 중앙 `flex` | `2000` | 미저장 탭 닫기 요청 시 | 배경 입력 차단 백드롭 + 중앙 정렬 `role="dialog"` |

---

## 4. 디자인 토큰 (색상 · 타이포그래피 · 미니맵)

### 4.1 5종 테마 CSS 변수 매트릭스 (`styles.css:1-76`)

| 토큰명 | `white` (기본) | `dark` | `monokai` | `solarized-light` | `solarized-dark` |
| --- | --- | --- | --- | --- | --- |
| `--bg-main` | `#ffffff` | `#1e1e1e` | `#272822` | `#fdf6e3` | `#002b36` |
| `--bg-toolbar` | `#f3f3f3` | `#333333` | `#1e1f1c` | `#eee8d5` | `#073642` |
| `--bg-tab-bar` | `#e5e5e5` | `#252526` | `#171814` | `#e2dcc5` | `#001f27` |
| `--bg-tab` | `#d1d1d1` | `#2d2d2d` | `#34352f` | `#d4cfb9` | `#052c36` |
| `--bg-tab-active` | `#ffffff` | `#1e1e1e` | `#272822` | `#fdf6e3` | `#002b36` |
| `--text-main` | `#333333` | `#cccccc` | `#f8f8f2` | `#4a5e65` | `#9cb0b3` |
| `--text-muted` | `#666666` | `#999999` | `#a6a79f` | `#5c6e74` | `#7f979a` |
| `--border-color` | `#cccccc` | `#444444` | `#49483e` | `#ccc4b0` | `#164c5a` |
| `--accent` | `#0078d4` | `#007fd4` | `#a6e22e` | `#268bd2` | `#2aa198` |
| `--link-color` | `#005fb8` | `#4fc3f7` | `#a6e22e` | `#1968a5` | `#38c4ba` |
| `--btn-hover` | `#e0e0e0` | `#4d4d4d` | `#49483e` | `#dfd8c4` | `#0b4554` |

### 4.2 타이포그래피 및 보조 색상 토큰
- `--font-ui`: `'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`
- `--font-mono`: `'JetBrains Mono', 'Courier New', Courier, monospace`
- `.cm-editor` 기본 글꼴 크기: `14px`, `line-height: 1.6` (실행 중 `setFontSize()`로 `10px`~`40px` 동적 적용)
- `.cm-activeLine`: 라이트 계열 `rgba(0, 0, 0, 0.05)`, 다크 계열(`dark`, `monokai`, `solarized-dark`) `rgba(255, 255, 255, 0.05)`
- `.cm-selectionBackground`: `rgba(0, 120, 212, 0.45)`
- `.cm-minimap-overlay`:
  - 라이트 계열: 배경 `rgba(0, 120, 212, 0.3)`, 테두리 `rgba(0, 120, 212, 0.5)`, 호버 `rgba(0, 120, 212, 0.4)`
  - 다크 계열: 배경 `rgba(100, 180, 255, 0.25)`, 테두리 `rgba(100, 180, 255, 0.4)`, 호버 `rgba(100, 180, 255, 0.35)`
  - `monokai` 추가 테두리: `rgba(166, 226, 46, 0.3)`
- `.mermaid-error`: 글자 `#ef4444`, 배경 `rgba(239, 68, 68, 0.1)`, 폰트 `'JetBrains Mono', monospace`
- `#btn-confirm-discard`: 배경 `#e74c3c`, 글자 `white`

---

## 5. 레이아웃 수치 기준

| 영역 | 데스크톱 | 모바일 (`max-width: 768px`) | 주요 CSS 속성 |
| --- | --- | --- | --- |
| `.toolbar` | `height: 48px`, `padding: 0 16px` | `height: 44px`, `padding: 0 8px` | `overflow-x: auto; overflow-y: hidden; touch-action: pan-x` |
| `.toolbar button` | `32px × 32px` | `36px × 36px` | `border-radius: 4px`, `.toggle-btn`은 `width: auto; padding: 0 12px` |
| `.toggle-switch` | `36px × 20px` (핀 `14px × 14px`, `left: 3px; bottom: 3px`) | 동일 | 체크 시 핀 `translateX(16px)` |
| `.tab-bar` | `height: 40px`, `padding: 0 8px` | `height: 40px`, `padding: 0 4px` | `align-items: flex-end`, 오버플로 시 `scrollIntoView` + 휠/화살표 스크롤 |
| `.tab` | `height: 34px`, `min-width: 120px`, `max-width: 200px`, `font-size: 13px` | `height: 34px`, `min-width: 112px`, `padding: 0 8px 0 10px`, `font-size: 12px` | `role="tab"`, 별도 `.tab-dirty-indicator` |
| `.tab-close` | `20px × 20px` | `28px × 28px` | `border-radius: 50%`, `aria-label` 제공 |
| `.markdown-preview` | `flex: 1`, `padding: 16px 32px 50vh 32px` | `width: 100%`, `padding: 12px 16px 25vh 16px` | 데스크톱 `#panel-resizer` 조절 가능, 모바일 세로 스택 |
| `.md-toc` | `width: 200px`, `min-width: 200px`, `padding: 12px 8px`, `font-size: 12px` | 오버레이 드로어 (`z-index: 900`, 기본 접힘) | `#btn-toc-toggle` 토글, `button.md-toc-item` |
| `.search-modal` | `width: 320px`, `top: 10px`, `right: 20px` | `width: 90%`, `left: 5%`, `right: 5%`, `top: 8px` | `border-radius: 6px` |
| `.status-bar` | `height: 24px`, `padding: 0 16px`, `font-size: 12px` | `padding: 0 8px`, `font-size: 10px` | `.status-right` `gap: 16px` (모바일 `8px`) |
| `body.zen-mode .content-area` | `padding: 20px 10%` | 동일 | `.toolbar`, `.tab-bar`, `.status-bar` `display: none !important` |

---

## 6. 전체 DOM 요소 인벤토리 및 데이터 연결표 (정적 74개 ID)

| DOM ID | 태그/역할 | 읽는 데이터 | 갱신/발생 이벤트 |
| --- | --- | --- | --- |
| `app` | `div.app-container` | - | 전체 플렉스 컨테이너 |
| `toolbar` | `header.toolbar` | - | Zen 모드 시 숨김 |
| `btn-new` | `button` | `appData.uiLang` (`title`) | `addTab()` 호출 |
| `btn-open` | `button` | `appData.uiLang` (`title`) | `handleOpenFile()` 호출 |
| `btn-save` | `button` | `appData.uiLang` (`title`) | `handleSaveFile(false)` |
| `btn-save-as` | `button` | `appData.uiLang` (`title`) | `handleSaveFile(true)` |
| `btn-backup` | `button` | `appData.uiLang` (`title`) | `backupWorkspace()` |
| `btn-restore` | `button` | `appData.uiLang` (`title`) | `#restore-input.click()` |
| `btn-print` | `button` | `appData.uiLang` (`title`) | `window.print()` |
| `btn-undo` | `button` | `appData.uiLang` (`title`) | `undo(cm)` |
| `btn-redo` | `button` | `appData.uiLang` (`title`) | `redo(cm)` |
| `btn-search` | `button` | `appData.uiLang` (`title`) | `#search-modal` 열기 |
| `btn-cut` | `button` | `activeTab.readonly`, 선택 영역 | 클립보드 쓰기 + 선택 삭제 |
| `btn-copy` | `button` | 선택 영역 | 클립보드 쓰기 |
| `btn-paste` | `button` | `activeTab.readonly` | 클립보드 읽기 + 삽입 |
| `btn-copy-all` | `button` | `cm.state.doc` | 전체 텍스트 클립보드 복사 |
| `btn-readonly` | `button` | `activeTab.readonly` | 잠금 토글 (`active` 클래스 + `readOnlyConf`) |
| `btn-zoom-out` | `button` | `appData.fontSize` | `setFontSize(fontSize - 2)` |
| `btn-zoom-in` | `button` | `appData.fontSize` | `setFontSize(fontSize + 2)` |
| `btn-zen` | `button` | `body.classList` | `zen-mode` 토글 |
| `ui-lang-select` | `select` (`ko, en, ja, zh-TW, zh-CN`) | `appData.uiLang` | `applyLanguage()`, `saveToStorage()` |
| `lang-select` | `select` (기본 12옵션 + 동적 추가) | `activeTab.lang` | `languageConf.reconfigure()`, Markdown 시 프리뷰 활성 |
| `theme-select` | `select` (5옵션) | `appData.theme` | `setTheme()` |
| `btn-markdown` | `button.toggle-btn` | `activeTab.markdownMode` | 마크다운 모드 토글 + 프리뷰/스플리터/TOC 동기화 |
| `label-markdown` | `span` | `"Markdown"` | `applyLanguage()`에서 `"Markdown"` 유지 |
| `btn-toc-toggle` | `button.toggle-btn` | `userTocOpen`, `markdownMode` | TOC 표시 토글 (`aria-expanded`) |
| `label-toc-toggle` | `span` | `i18nDict['label-toc-toggle']` | 다국어 TOC 토글 라벨 갱신 |
| `wrap-toggle-container` | `div.wrap-toggle-container` | `appData.uiLang` (`title`) | 다국어 툴팁 동기화 |
| `label-wordwrap` | `span` | `i18nDict['label-wordwrap']` | 다국어 라벨 갱신 |
| `toggle-wordwrap` | `input[type=checkbox]` | `appData.wordWrap` | `wrapConf.reconfigure()` |
| `vim-toggle-container` | `div.wrap-toggle-container` | `appData.uiLang` (`title`) | 다국어 툴팁 동기화 |
| `label-vim` | `span` | `"Vim"` | 고정 라벨 |
| `toggle-vim` | `input[type=checkbox]` | `appData.vimMode` | `vimConf.reconfigure()` |
| `recovery-banner` | `div.recovery-banner` | `pendingEmergencyOffer`, `visibilityState` | 포그라운드 전용 저장 복구 배너 |
| `recovery-banner-msg` | `span` | `i18nDict['msg-recovery-banner']` | 다국어 복구 안내 |
| `btn-recovery-retry` | `button` | `appData.uiLang` | `enqueueSave()` 재시도 |
| `btn-recovery-download` | `button` | `appData.uiLang` | 사용자 클릭 기반 비상 JSON 백업 다운로드 |
| `btn-recovery-dismiss` | `button` | `appData.uiLang` | 배너 닫기 및 `pendingEmergencyOffer = false` |
| `boot-error` | `div.boot-error` | `lastBootError` | `loadCM6()`/`initApp()` 부팅 실패 안내 |
| `boot-error-msg` | `span` | `i18nDict['msg-boot-failed']` | 다국어 부팅 실패 문구 |
| `btn-boot-retry` | `button` | `appData.uiLang` | `bootstrap()` 재시도 |
| `tab-bar` | `nav.tab-bar` | - | Zen 모드 시 숨김 |
| `btn-tab-scroll-left` | `button.tab-scroll-btn` | `tabContainer.scrollLeft` | 탭 바 좌측 스크롤 (-180px) |
| `tab-container` | `div.tabs` (`role="tablist"`) | `appData.tabs`, `appData.activeTabId` | `renderTabs()` 동적 생성 (클릭/중클릭/더블클릭/마우스·터치 DnD/키보드) |
| `btn-tab-scroll-right` | `button.tab-scroll-btn` | `tabContainer.scrollLeft`, `scrollWidth` | 탭 바 우측 스크롤 (+180px) |
| `btn-add-tab` | `button.add-tab` | `appData.uiLang` | `addTab()` |
| `btn-undo-tab` | `button.add-tab` | `closedTabs` | `undoCloseTab()` (`closedTabs.length === 0` 시 `disabled`) |
| `content-area` | `main.content-area` | `dragCounter` | `.file-drop-active` 토글 |
| `panel-resizer` | `div.panel-resizer` (`role="separator"`) | `appData.markdownMode`, `editorSplitPercent` | 데스크톱 에디터-프리뷰 분할 비율(20~80%) 조절 |
| `editor` | `textarea` (`display: none`) | - | CM6 마운트 후 숨김 유지 |
| `search-modal` | `div.search-modal` | `.hidden` | 검색/치환 모달 컨테이너 |
| `search-title` | `span` | `i18nDict['search-title']` | 다국어 제목 |
| `btn-search-close` | `button.icon-btn` | - | 모달 숨김 + `cm.focus()` |
| `search-input` | `input[type=text]` | 사용자 입력 | `Enter`: 다음 / `Shift+Enter`: 이전 / `Esc`: 닫기 |
| `btn-search-prev` | `button.icon-btn` | `searchAllMatches` | `doSearch(true)` |
| `btn-search-next` | `button.icon-btn` | `searchAllMatches` | `doSearch(false)` |
| `replace-input` | `input[type=text]` | 사용자 입력 | 치환 대상 문자열 |
| `btn-replace` | `button` | `activeTab.readonly`, 선택 텍스트 | 일치 시 단건 치환, 아니면 `doSearch(false)` |
| `btn-replace-all` | `button` | `activeTab.readonly`, `searchAllMatches` | 일괄 치환 및 다중 선택 |
| `search-status` | `span` | `searchMatchIndex`, `searchAllMatches.length` | `"N / M"` 또는 `"N개 변경됨"` / 오류 표시 |
| `confirm-backdrop` | `div.modal-backdrop` | `pendingCloseTabId` | 전체 화면 백드롭 오버레이 (바깥 클릭 시 닫기 취소) |
| `confirm-modal` | `div.confirm-modal` (`role="dialog"`) | `pendingCloseTabId` | 미저장 닫기 확인 모달 (`Escape` 취소 / 포커스 트랩) |
| `confirm-msg` | `p` | `i18nDict['confirm-msg']` | `textContent` + `<br>` DOM 생성 |
| `btn-confirm-save` | `button` | `pendingCloseTabId` | 저장 후 `closeTab()` |
| `btn-confirm-discard` | `button` | `pendingCloseTabId` | 저장 없이 `closeTab()` |
| `btn-confirm-cancel` | `button` | `pendingCloseTabId` | 모달 닫기 + `pendingCloseTabId = null` |
| `preview` | `div.markdown-preview` | `appData.markdownMode`, `cm.state.doc` | HTML+SVG+KaTeX 렌더 또는 인쇄용 `<pre>` |
| `md-toc` | `nav.md-toc` | `preview` 헤딩(`h1..h6`) | 이벤트 위임 클릭 시 프리뷰/에디터 동시 이동 |
| `status-bar` | `footer.status-bar` | - | Zen 모드/인쇄 시 숨김 |
| `status-msg` | `span` | `statusTimeout` | `showStatus()` 후 `2000ms` 뒤 `status-ready` 복귀 |
| `char-count` | `span` | `cm.state.doc.length` | `updateStats()` |
| `word-count` | `span` | `text.trim().split(/\s+/).length` | `updateStats()` |
| `cursor-pos` | `span` | `selection.main.head` | `Ln: X | Col: Y` |
| `restore-input` | `input[type=file]` (`accept=".json"`, `display:none`) | 선택된 JSON 파일 | 워크스페이스 복원 실행 |

---

## 7. CTA (버튼 · 모달 · 토글) 상태 전이 정책

| CTA 요소 | 활성/가드 조건 | 클릭 시 동작 | 갱신 상태 / 피드백 |
| --- | --- | --- | --- |
| `#btn-cut`, `#btn-paste` | `activeTab.readonly === false` (잠금 시 `msg-readonly-locked` 표시 후 중단) | 클립보드 연동 + 선택 교체 | `docChanged` 트리거 또는 거부 시 `msg-clipboard-denied` |
| `#btn-replace`, `#btn-replace-all` | `activeTab.readonly === false` (잠금 시 중단) | `cm.dispatch()` 치환 실행 | `#search-status` 갱신 + `searchLastQuery = null` |
| `.tab-close` | `#confirm-modal.hidden === true` | `isModified`이면 모달 오픈, 아니면 즉시 `closeTab()` | `pendingCloseTabId` 또는 `closedTabs` 갱신 |
| `#btn-confirm-save` | `pendingCloseTabId !== null` | 대상 탭 전환(필요 시) → `await handleSaveFile(false)` → `closeTab()` | 성공 시 모달 닫고 `pendingCloseTabId = null`; 예외 시 탭 유지 |
| `#btn-confirm-discard` | `pendingCloseTabId !== null` | 모달 닫고 `closeTab(pendingCloseTabId)` | `pendingCloseTabId = null` |
| `#btn-confirm-cancel` | 항상 활성 | 모달 닫고 `pendingCloseTabId = null` | 문서/탭 변화 없음 |
| `#btn-markdown` | 항상 활성 | `appData.markdownMode` 반전 | `.active`, `#preview.hidden`, `updateMarkdownPreview()`, `saveToStorage()` |
| `#toggle-wordwrap` | 항상 활성 | `wrapConf.reconfigure()` | `appData.wordWrap`, `saveToStorage()`, `"줄바꿈 ON/OFF"` |
| `#toggle-vim` | 항상 활성 | `vimConf.reconfigure()` | `appData.vimMode`, `saveToStorage()`, `msg-vim-on`/`msg-vim-off` |
| `#btn-readonly` | 활성 탭 존재 시 | `activeTab.readonly` 반전 + `readOnlyConf.reconfigure()` | `.active`, `.tab-title.readonly`, `saveToStorage()` |

---

## 8. 인터랙션 및 모션 규칙

1. **트랜지션 규격:**
   - `html, body`: `background-color 0.2s, color 0.2s`
   - `.toolbar button`: `background 0.1s`
   - `.toggle-slider` 및 `::before` 핀: `0.25s ease`
   - `.tab`: `opacity 0.15s, border-color 0.15s`
   - `.cm-minimap`: 기본 `opacity: 0.85` → 호버 `1` (`0.2s ease`), `.cm-minimap-overlay`: `background-color 0.15s ease`
   - `.search-modal`: `opacity 0.2s, transform 0.2s` (`.hidden` 시 `opacity: 0; pointer-events: none; transform: translateY(-10px)`)
   - `.md-toc-item`: `background 0.1s, color 0.1s`
2. **탭 드래그&드롭 피드백:** 드래그 시작 `.tab.dragging` (`opacity: 0.4`), 드롭 대상 `.tab.drag-over` (`border-left: 2px solid var(--accent)`).
3. **스크롤 동기화:** 마크다운 모드에서 에디터 스크롤 시 `cm.scrollDOM`의 백분율을 `#preview.scrollTop`에 비례 매핑.
4. **TOC Smooth Scroll:** `#md-toc` 아이템 클릭 시 `#preview.scrollTo({ top: Math.max(0, top - 16), behavior: 'smooth' })` + 에디터 커서 이동(`scrollIntoView: true`).

---

## 9. UI vs 코어 엔진 책임 분리

| 영역 | UI 계층 (`index.html`, `styles.css`, DOM 컨트롤러) | 코어 엔진 (CodeMirror 6 + `app.js` 상태/파이프라인) |
| --- | --- | --- |
| **툴바/탭바/상태바** | 버튼·드롭다운·스위치 렌더링, 5종 테마 CSS 변수 적용 | `appData` 상태 변경, `renderTabs()`, `showStatus()`, `updateStats()` |
| **텍스트 편집** | `.editor-wrapper` 플렉스 크기 제공, 폰트 크기/테마 CSS 변수 상속 | `EditorView`, `EditorState`, `history()`, `Compartment`, `showMinimap`, `vim()` |
| **검색/확인 모달** | 플로팅 패널 배치 및 입력창/버튼 UI | `SearchCursor` 매칭, `pendingCloseTabId` 상태 전이 |
| **마크다운/수식/다이어그램** | `#preview`·`#md-toc` 레이아웃 및 SVG/KaTeX 스타일 | 9단계 살균 파이프라인, `renderToken`, `150ms` 디바운스, CJK 전처리 |

---

## 10. 특수 모드 설계 (젠 · 모바일 · 인쇄)

1. **젠 모드 (`body.zen-mode`, `styles.css:98-107`):** `.toolbar`, `.tab-bar`, `.status-bar`를 `display: none !important`로 숨기고 `.content-area`에 `padding: 20px 10%`를 부여한다. ESC 키(모달 비표시 시) 또는 `fullscreenchange`에서 해제된다.
2. **모바일 반응형 (`@media (max-width: 768px)`, `styles.css`):**
   - `.toolbar` 높이 `44px`, 버튼 터치 타깃 `36px × 36px` 확대, `touch-action: pan-x`로 가로 스와이프 허용 및 세로 스크롤 차단.
   - `.tab-bar` 높이 `40px`, `.tab` 최소 폭 `112px`, `.tab-close` 터치 타깃 `28px × 28px`, `.add-tab` `32px × 32px`, `.search-modal` 폭 `90%` 중앙 배치.
   - `.content-area`는 `flex-direction: column` 세로 스택으로 전환하고 `#panel-resizer`를 숨기며 `#md-toc`는 기본 접힘 상태의 우측 오버레이 드로어(`z-index: 900`)로 동작한다.
3. **인쇄 모드 (`@media print`, `styles.css` + `app.js`):**
   - `html, body, .app-container, .content-area`의 `height: auto !important; overflow: visible !important`로 SPA 1페이지 잘림 방지.
   - `.toolbar, .tab-bar, .status-bar, .editor-wrapper, .md-toc, .panel-resizer, .recovery-banner, .boot-error, .modal-backdrop` 숨김, `.markdown-preview`를 `width: 100%`, `padding: 0`, 라이트 인쇄 CSS 변수 오버라이드(`#fff`/`#000`), `pre` 줄바꿈, `table` 전체 출력으로 강제 표시.
   - 다크 계열 테마에서 마크다운 인쇄 시 `beforeprint`에서 Mermaid를 일시적으로 `theme: 'default'`로 재렌더링하고 `afterprint`에서 복원한다. 평문 모드(및 강제 프리뷰 미활성 대용량 문서)는 `<pre>` 요소를 `textContent`로 조립해 인쇄한다.

---

## 11. 접근성 · 오류 표시 · 알려진 UI 갭

- **접근성:** 체크박스 토글(`#toggle-wordwrap`, `#toggle-vim`)에 `aria-label` 지정, 모든 아이콘 버튼에 다국어 `title` 속성 동기화.
- **명도 대비 보완:** `.theme-selector select`에 `background-color: var(--bg-toolbar)` 및 `option` 명시적 배경/글자색 지정으로 다크 테마 가독성 확보 (`styles.css:291-306`).
- **오류 표시 규칙:**
  - `docText.length > 100000`: `#preview.textContent`에 100KB 초과 경고 출력.
  - Mermaid 구문 오류: `.mermaid-error` 박스에 `DOMPurify.sanitize(err.message)` 출력.
  - KaTeX 오류: `throwOnError: false` (인라인) 또는 `.katex-error` 박스(블록).
- **해소된 기존 UI 갭:**
  - `#btn-confirm-cancel` 배경색이 `.confirm-btn-cancel` (`var(--btn-hover)`)로 수정되고 `index.html` 정적 인라인 `style="..."`이 모두 `styles.css`로 이관되었다 (`IMP-F008`, `SEC-F006`).
  - `.content-area.file-drop-active::after`가 `content: attr(data-drop-label)`을 사용하여 5개국어 i18n에 연동된다 (`IMP-F009`).
