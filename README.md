# WebMemo Pro
[🇰🇷 한국어](#한국어) | [🇺🇸 English](#english) | [🇯🇵 日本語](#日本語) | [🇹🇼 繁體中文](#繁體中文) | [🇨🇳 简体中文](#简体中文)
---
## 🇰🇷 한국어
웹 브라우저에서 서버 없이 완벽하게 구동되는 로컬 네이티브 노트패드 및 PWA 애플리케이션입니다.

### 기능 (Features)
- **무설치 로컬 환경 & PWA**: 순수 HTML/JS/CSS 코어 3파일과 PWA 자산(`manifest.json`, `sw.js`)으로 구성. `index.html` 더블 클릭(`file://`)은 물론 `http://` 및 HTTPS 설치형 PWA(`Network First` 오프라인 캐시) 환경에서 즉시 구동.
- **📱 모바일 완벽 지원**: 스마트폰·태블릿 브라우저(`max-width: 768px`)에서 데스크톱과 동일한 에디터 기능. 터치 최적화 UX 및 툴바 세로 스크롤 차단(`touch-action: pan-x`).
- **네이티브 파일 시스템 연동**: File System Access API로 `Ctrl+S` / `Cmd+S` 덮어쓰기 저장. 차단 시 Blob 다운로드 자동 Fallback.
- **자동 구문 강조 (Auto-Syntax)**: 자체 호스팅 **CodeMirror 6**(`vendor/cm6-bundle.js`) 탑재로 외부 ESM 요청 없이 100+종 언어 자동 인식.
- **무제한 백그라운드 저장**: IndexedDB(`localForage`) 기반으로 5MB 제약 돌파. `FileSystemFileHandle` 상태까지 안전 보존.
- **⌨️ Vim 모드**: `@replit/codemirror-vim` 탑재(Opt-in). Normal/Insert/Visual 모드, `:w`(저장), `:wq`(저장+닫기). **한글 키맵 프록시 지원** — 한글 IME 상태(`keyCode 229`)에서도 Normal/Visual Vim 명령어 자동 인식.
- **📊 Mermaid 다이어그램**: flowchart, sequence, gantt, pie, mindmap, quadrantChart, xychart-beta 등 **13종+** 다이어그램을 마크다운 내 실시간 SVG 렌더링 (CJK 전처리 및 테마 연동 포함).
- **📐 KaTeX 수학 수식**: 인라인(`$E=mc^2$`) 및 블록(`$$...$$`) 수학 공식 렌더링 (코드블록 보호 파이프라인 적용).
- **마크다운 Floating TOC**: 마크다운 모드에서 `h1~h6` 헤딩 기반 목차를 우측에 자동 생성. 클릭 시 프리뷰 내부 스크롤 + 에디터 커서 동시 이동(동일 이름 헤딩 구분 지원).
- **파일 드래그&드롭**: 탐색기에서 텍스트 파일을 브라우저에 끌어다 놓으면 새 탭으로 즉시 오픈. `getAsFileSystemHandle()` 지원 시 원본 위치를 기억해 `Ctrl+S` 바로 덮어쓰기 가능.
- **로컬 타임머신**: 저장 시 탭별 최근 10개 리비전 스냅샷을 IndexedDB(`webmemo_snapshots`)에 자동 보관. *(현재 백그라운드 자동 스냅샷 저장만 구현되어 있으며, 열람·복원 UI 모달은 Phase 6 예정)*
- **고급 에디터 UX**: 다중 탭(드래그 순서 변경, 탭별 스크롤 복원), **5종 테마**(White, Dark, Monokai, Solarized Light, Solarized Dark), 미니맵, Word Wrap 토글, 젠 모드(F11/ESC), 닫은 탭 복구(최대 20개), 플로팅 검색/치환, 인쇄(`Ctrl+P`, 평문/마크다운 다중 페이지 지원).
- **🖥️ 크로스 플랫폼**: Windows(`Ctrl`), Mac(`Cmd`), Linux — 주요 단축키(`modKey`) 플랫폼 자동 대응.
- **5개국어 i18n**: 한국어, English, 日本語, 繁體中文, 简体中文 UI 완벽 지원 (101개 UI 키).
- **🔒 이중 살균 및 CSP 보안**: 정적 CDN 7종 SRI 해시 고정(`marked`, `DOMPurify`, `Mermaid`, `KaTeX`, `localForage`, `Phosphor Icons CSS`) + CodeMirror 6·폰트(`Inter`, `JetBrains Mono`) 자체 호스팅, `Mermaid` `securityLevel: 'strict'`, `DOMPurify` HTML+SVG 이중 살균(사용자 `<style>`/`style` 및 SVG `xlink:href` 외부 링크 보호 포함) 및 `KaTeX` `trust: false`, `SANITIZE_NAMED_PROPS: true` 및 `data-*` 속성 기반 DOM Clobbering 차단, DOM-XSS 방지, `<meta>` CSP(`form-action 'none'`) 적용, 비동기 `renderToken` 레이스 컨디션 방어.
- **🛡️ 개인정보 보호**: 개발사 백엔드 서버 전송 0%, 모든 문서 100% 로컬 처리. CodeMirror 6와 폰트는 앱에 자체 호스팅되며, 최초 로드·온라인 갱신 시에는 SRI 해시로 검증되는 제3자 정적 CDN(`cdn.jsdelivr.net`, `cdnjs.cloudflare.com`, `unpkg.com`) 정적 리소스 요청만 발생 ([privacy.html](privacy.html) 참조).

### 문제 해결 (Troubleshooting)
- **드래그 앤 드롭으로 닷파일(.cursor, .gitignore 등) 및 무확장자 파일(Makefile 등) 열기**: `v3.0.1`부터 닷파일과 확장자 없는 파일도 텍스트로 정상 인식되어 열립니다. 다중 파일 드롭 시 중복 구문감지/렌더링 부하가 제거되었고, `getAsFileSystemHandle()`을 통해 `Ctrl+S` 바로 저장이 지원됩니다.

---
## 🇺🇸 English
A pure local notepad and PWA application operating directly in a web browser without any backend server.

### Features
- **Zero-Install Local & PWA**: Built with 3 core files (HTML/JS/CSS) plus PWA assets (`manifest.json`, `sw.js`). Double-click `index.html` for `file://` execution, or run over `http://` / installable HTTPS PWA (`Network First` offline caching).
- **📱 Full Mobile Support**: Identical editor functionality on mobile viewports (`max-width: 768px`) with touch-sized targets and horizontal-only toolbar swipe (`touch-action: pan-x`).
- **Native File System Access**: Uses File System Access API for `Ctrl+S` / `Cmd+S` direct overwrite save, with automatic Blob download fallback.
- **Auto-Syntax Highlighting**: Powered by self-hosted **CodeMirror 6** (`vendor/cm6-bundle.js`), recognizing 100+ languages with zero external ESM requests.
- **Unlimited Storage**: Powered by IndexedDB (`localForage`), breaking the 5MB `localStorage` limit and preserving `FileSystemFileHandle` across reloads.
- **⌨️ Vim Mode**: Opt-in `@replit/codemirror-vim` integration with Normal/Insert/Visual modes, `:w` (save), `:wq` (save & close), and a **Korean IME keymap proxy** (`keyCode 229` bypass).
- **📊 Mermaid Diagrams**: Live SVG rendering for **13+ diagram types** (flowchart, sequence, gantt, pie, mindmap, quadrantChart, xychart-beta, etc.) with CJK preprocessing and theme sync.
- **📐 KaTeX Math**: Fast inline (`$E=mc^2$`) and block (`$$...$$`) math rendering with code-block/inline-code protection.
- **Markdown Floating TOC**: Auto-generated `h1~h6` table of contents. Clicking sync-scrolls the preview container and moves the editor cursor (accurately handling duplicate heading titles).
- **File Drag & Drop**: Drag text files from your explorer into the browser to open in new tabs. Preserves `getAsFileSystemHandle()` for immediate `Ctrl+S` overwrite saves.
- **Local Time Machine**: Automatically snapshots the latest 10 revisions per tab on save in IndexedDB (`webmemo_snapshots`). *(Currently records background snapshots automatically; a revision-restore UI modal is planned for Phase 6.)*
- **Advanced UX**: Multi-tab drag reordering, per-tab scroll restoration, **5 themes** (White, Dark, Monokai, Solarized Light, Solarized Dark), minimap, Word Wrap toggle, Zen mode (F11/ESC), closed tab recovery (up to 20), floating find/replace, and multi-page Print (`Ctrl+P` for both Markdown and plain text).
- **🖥️ Cross-Platform**: Windows (`Ctrl`), Mac (`Cmd`), Linux — unified `modKey` shortcuts.
- **5-Language i18n**: Korean, English, Japanese, Traditional Chinese, Simplified Chinese UI (101 translation keys each).
- **🔒 Double-Sanitize & CSP Security**: Pinned SRI hashes on all 7 static CDN assets (`marked`, `DOMPurify`, `Mermaid`, `KaTeX`, `localForage`, `Phosphor Icons CSS`), self-hosted CodeMirror 6 & fonts (`Inter`, `JetBrains Mono`), `Mermaid` `securityLevel: 'strict'`, DOMPurify HTML+SVG double sanitization (including user `<style>`/`style` stripping & SVG `xlink:href` protection) & `KaTeX` `trust: false`, `SANITIZE_NAMED_PROPS: true` + `data-*` attributes preventing DOM Clobbering, DOM-XSS prevention, `<meta>` CSP (`form-action 'none'`), and async `renderToken` race-condition protection.
- **🛡️ Privacy First**: Zero developer server transmission; all documents stored 100% locally. CodeMirror 6 and UI/editor fonts are self-hosted; standard HTTP requests occur only to SRI-pinned static CDNs (`cdn.jsdelivr.net`, `cdnjs.cloudflare.com`, `unpkg.com`) on initial load or online PWA updates ([privacy.html](privacy.html)).

### Troubleshooting
- **Drag & Drop for Dotfiles (e.g., `.cursor`, `.gitignore`) & Extensionless Files (`Makefile`)**: Starting in `v3.0.1`, dotfiles and extensionless files are natively recognized as text. Duplicate re-rendering thrashing on multi-file drops has been eliminated, and `getAsFileSystemHandle()` enables instant `Ctrl+S` overwrite saving.

---
## 🇯🇵 日本語
サーバーなしでウェブブラウザ上で動作するローカルメモ帳およびPWAアプリケーションです。

### 特徴 (Features)
- **インストール不要 & PWA対応**: コア3ファイル(HTML/JS/CSS)とPWA資産(`manifest.json`, `sw.js`)で構成。`index.html`のダブルクリック(`file://`)、ローカルHTTP、HTTPSインストール型PWA(`Network First`キャッシュ)すべてで動作。
- **📱 モバイル完全対応**: モバイル画面(`max-width: 768px`)でタッチ最適化ターゲットとツールバー縦スクロール防止(`touch-action: pan-x`)を提供。
- **ネイティブファイル操作**: File System Access APIで`Ctrl+S`/`Cmd+S`ローカル上書き保存。非対応環境ではBlobダウンロードへ自動Fallback。
- **自動構文ハイライト**: セルフホスト済み **CodeMirror 6** (`vendor/cm6-bundle.js`) により外部ESM通信なしで100+言語を自動認識。
- **無制限ストレージ**: IndexedDB(`localForage`)により5MB制限を突破し、`FileSystemFileHandle`も保持。
- **⌨️ Vimモード**: `@replit/codemirror-vim`統合(Opt-in)。`:w`保存、`:wq`保存して閉じる、**韓国語IMEキーマッププロキシ**(`keyCode 229`バイパス)対応。
- **📊 Mermaidダイアグラム**: flowchart、sequence、gantt、quadrantChart、xychart-betaなど**13種以上**をリアルタイムSVGレンダリング(CJK前処理・テーマ連動)。
- **📐 KaTeX数式**: インライン(`$E=mc^2$`)・ブロック(`$$...$$`)数式レンダリング(コードブロック保護付き)。
- **マークダウンFloating TOC**: `h1~h6`見出しから目次を自動生成。クリックでプレビュー内スクロール＋エディタカーソル同期(重複見出し区別対応)。
- **ファイルドラッグ&ドロップ**: エクスプローラーから直接ドロップして新タブで開く。`getAsFileSystemHandle()`対応時は`Ctrl+S`上書き保存が可能。
- **ローカルタイムマシン**: 保存時にタブごとに最新10件のスナップショットをIndexedDB(`webmemo_snapshots`)へ自動保存。*(現在はバックグラウンド自動保存のみ実装されており、履歴閲覧・復元UIはPhase 6で提供予定)*
- **高度なUX**: タブドラッグ並べ替え、スクロール位置復元、**5テーマ**(White, Dark, Monokai, Solarized Light, Solarized Dark)、ミニマップ、折返しトグル、禅モード(F11/ESC)、閉じたタブ復元(最大20件)、検索/置換、複数ページ印刷(`Ctrl+P`)。
- **🖥️ クロスプラットフォーム**: Windows(`Ctrl`)、Mac(`Cmd`)、Linux対応。
- **5言語i18n**: 韓国語、英語、日本語、繁体字中国語、簡体字中国語UI完全対応(各101キー)。
- **🔒 二重サニタイズ & CSPセキュリティ**: 静的CDN 7種のSRIハッシュ固定(`marked`、`DOMPurify`、`Mermaid`、`KaTeX`、`localForage`、`Phosphor Icons CSS`)＋CodeMirror 6・フォント(`Inter`・`JetBrains Mono`)のセルフホスト、`Mermaid` `securityLevel: 'strict'`、DOMPurify HTML+SVG二重消毒(ユーザー`<style>`/`style`除外・SVG `xlink:href`保護)＆`KaTeX` `trust: false`、`SANITIZE_NAMED_PROPS: true`＋`data-*`属性によるDOM Clobbering防止、DOM-XSS防止、`<meta>` CSP(`form-action 'none'`)、`renderToken`競合防止。
- **🛡️ プライバシー保護**: 開発元サーバーへの送信ゼロ・文書は100%ローカル保存。CodeMirror 6とフォントはアプリに同梱され、初回起動・オンライン更新時はSRI検証済みのサードパーティ静的CDN(`cdn.jsdelivr.net`、`cdnjs.cloudflare.com`、`unpkg.com`)へのみ標準HTTPリクエストが発生します([privacy.html](privacy.html))。

### トラブルシューティング (Troubleshooting)
- **ドットファイル(.cursor等)と拡張子なしファイル(Makefile等)のドラッグ＆ドロップ**: `v3.0.1`より正常にテキストとして開かれます。複数ファイルドロップ時の重複レンダリング負荷を解消し、`getAsFileSystemHandle()`による直接上書き保存にも対応しました。

---
## 🇹🇼 繁體中文
無需伺服器，可在網頁瀏覽器中運行的純本機記事本與 PWA 應用程式。

### 功能特色 (Features)
- **無須安裝與 PWA 支援**: 由核心 3 檔案 (HTML/JS/CSS) 與 PWA 資源 (`manifest.json`, `sw.js`) 組成。支援雙擊 `index.html` (`file://`) 與 HTTPS 安裝型 PWA (`Network First` 離線快取)。
- **📱 完整行動裝置支援**: 行動版面 (`max-width: 768px`) 提供觸控最佳化按鈕與工具列橫向滑動鎖定 (`touch-action: pan-x`)。
- **原生檔案系統**: File System Access API 支援 `Ctrl+S`/`Cmd+S` 本機覆蓋儲存，不支援時自動回退至 Blob 下載。
- **自動語法高亮**: 內建自託管 **CodeMirror 6** (`vendor/cm6-bundle.js`)，無需外部 ESM 請求即可自動識別 100+ 語言。
- **無限制儲存**: IndexedDB (`localForage`) 突破 5MB 限制並保留 `FileSystemFileHandle`。
- **⌨️ Vim 模式**: `@replit/codemirror-vim` 整合 (Opt-in)。支援 `:w` 儲存、`:wq` 儲存並關閉，以及 **韓文 IME 鍵位代理** (`keyCode 229` 繞過)。
- **📊 Mermaid 圖表**: 即時 SVG 渲染流程圖、序列圖、甘特圖、象限圖等 **13種以上**圖表 (含 CJK 前處理與主題同步)。
- **📐 KaTeX 數學公式**: 行內 (`$E=mc^2$`) 與區塊 (`$$...$$`) 公式渲染，具備程式碼區塊保護機制。
- **Markdown 浮動目錄**: 依 `h1~h6` 標題自動生成目錄，點擊同步捲動預覽與編輯器游標 (支援重複標題定位)。
- **檔案拖放**: 直接拖放文字檔案開啟新分頁，支援透過 `getAsFileSystemHandle()` 記憶原始位置以進行 `Ctrl+S` 覆蓋儲存。
- **本機時光機**: 儲存時自動於 IndexedDB (`webmemo_snapshots`) 保留每個分頁最近 10 個快照。*(目前僅實作背景自動快照儲存，歷史檢視與還原 UI 預計於 Phase 6 提供)*
- **進階 UX**: 分頁拖放排序、分頁捲動位置還原、**5 種主題** (White, Dark, Monokai, Solarized Light, Solarized Dark)、小地圖、自動換行開關、禪模式 (F11/ESC)、關閉分頁復原 (最多 20 個)、搜尋取代、多頁列印 (`Ctrl+P`)。
- **🖥️ 跨平台**: Windows (`Ctrl`)、Mac (`Cmd`)、Linux 快捷鍵自動適配。
- **5 語言 i18n**: 韓文、英文、日文、繁體中文、簡體中文 UI 完整支援 (各 101 鍵)。
- **🔒 雙重消毒與 CSP 安全**: 7 項靜態 CDN 資源固定 SRI 雜湊 (`marked`, `DOMPurify`, `Mermaid`, `KaTeX`, `localForage`, `Phosphor Icons CSS`)＋自託管 CodeMirror 6 與字型 (`Inter`, `JetBrains Mono`)、`Mermaid` `securityLevel: 'strict'`、DOMPurify HTML+SVG 雙重消毒 (含阻擋 `<style>`/`style` 與保護 SVG `xlink:href`) 與 `KaTeX` `trust: false`、`SANITIZE_NAMED_PROPS: true` 與 `data-*` 屬性防 DOM Clobbering、DOM-XSS 防禦、`<meta>` CSP (`form-action 'none'`) 與非同步 `renderToken` 競態保護。
- **🛡️ 隱私權保護**: 開發者伺服器零傳輸，文件 100% 儲存於本機。CodeMirror 6 與字型已隨附本機資源，初次載入與線上更新時僅向受 SRI 驗證的第三方靜態 CDN (`cdn.jsdelivr.net`, `cdnjs.cloudflare.com`, `unpkg.com`) 發出標準請求 ([privacy.html](privacy.html))。

### 疑難排解 (Troubleshooting)
- **拖放點檔案（如 `.cursor`）與無副檔名檔案（如 `Makefile`）**: 自 `v3.0.1` 起可正常識別為純文字開啟，同時消除多檔案拖放重複渲染負荷並支援 `getAsFileSystemHandle()` 直接覆蓋儲存。

---
## 🇨🇳 简体中文
无需服务器即可在 Web 浏览器中运行的纯本地记事本与 PWA 应用程序。

### 功能 (Features)
- **免安装本地环境与 PWA**: 由核心 3 文件 (HTML/JS/CSS) 与 PWA 资源 (`manifest.json`, `sw.js`) 组成。支持双击 `index.html` (`file://`) 与 HTTPS 可安装 PWA (`Network First` 离线缓存)。
- **📱 完整移动端支持**: 移动端布局 (`max-width: 768px`) 提供触控优化按钮与工具栏横向滑动锁定 (`touch-action: pan-x`)。
- **原生文件系统**: File System Access API 支持 `Ctrl+S`/`Cmd+S` 本地覆盖保存，受限时自动回退至 Blob 下载。
- **自动语法高亮**: 搭载自托管 **CodeMirror 6** (`vendor/cm6-bundle.js`)，无需外部 ESM 请求即可自动识别 100+ 种语言。
- **无限制存储**: 采用 IndexedDB (`localForage`) 解除 5MB 限制并持久保留 `FileSystemFileHandle`。
- **⌨️ Vim 模式**: `@replit/codemirror-vim` 集成 (Opt-in)。支持 `:w` 保存、`:wq` 保存并关闭，以及 **韩语 IME 键位代理** (`keyCode 229` 绕过)。
- **📊 Mermaid 图表**: 实时 SVG 渲染流程图、序列图、甘特图、象限图等 **13种以上**图表 (含 CJK 预处理与主题同步)。
- **📐 KaTeX 数学公式**: 行内 (`$E=mc^2$`) 与块级 (`$$...$$`) 公式渲染，具备代码块保护管线。
- **Markdown 浮动目录**: 从 `h1~h6` 标题自动生成目录，点击同步滚动预览与编辑器光标 (支持同名标题精确定位)。
- **文件拖放**: 直接拖放文本文件打开新标签页，支持通过 `getAsFileSystemHandle()` 记住原文件位置以便 `Ctrl+S` 直接覆盖保存。
- **本地时光机**: 保存时自动在 IndexedDB (`webmemo_snapshots`) 为每个标签保留最近 10 个快照。*(目前仅实现后台自动快照保存，历史查看与恢复 UI 计划在 Phase 6 提供)*
- **高级 UX**: 多标签拖放排序、标签滚动位置恢复、**5 种主题** (White, Dark, Monokai, Solarized Light, Solarized Dark)、迷你地图、自动换行开关、禅模式 (F11/ESC)、关闭标签恢复 (最多 20 个)、查找替换、多页打印 (`Ctrl+P`)。
- **🖥️ 跨平台**: Windows (`Ctrl`)、Mac (`Cmd`)、Linux 快捷键自动适配。
- **5 语言 i18n**: 韩语、英语、日语、繁体中文、简体中文 UI 完整支持 (各 101 键)。
- **🔒 双重消毒与 CSP 安全**: 7 项静态 CDN 资源固定 SRI 哈希 (`marked`, `DOMPurify`, `Mermaid`, `KaTeX`, `localForage`, `Phosphor Icons CSS`)＋自托管 CodeMirror 6 与字体 (`Inter`, `JetBrains Mono`)、`Mermaid` `securityLevel: 'strict'`、DOMPurify HTML+SVG 双重消毒 (含拦截 `<style>`/`style` 与保护 SVG `xlink:href`) 与 `KaTeX` `trust: false`、`SANITIZE_NAMED_PROPS: true` 与 `data-*` 属性防 DOM Clobbering、DOM-XSS 防御、`<meta>` CSP (`form-action 'none'`) 与异步 `renderToken` 竞态保护。
- **🛡️ 隐私保护**: 开发者服务器零传输，文档 100% 本地存储。CodeMirror 6 与字体均已自托管，首次加载与在线更新时仅向经 SRI 校验的第三方静态 CDN (`cdn.jsdelivr.net`, `cdnjs.cloudflare.com`, `unpkg.com`) 发送标准请求 ([privacy.html](privacy.html))。

### 疑难解答 (Troubleshooting)
- **拖放点文件（如 `.cursor`）与无扩展名文件（如 `Makefile`）**: 从 `v3.0.1` 开始可正常识别为纯文本打开，同时消除了多文件拖放重复渲染负载并支持 `getAsFileSystemHandle()` 直接覆盖保存。
