// Global CodeMirror 6 Dependencies
let EditorState, Compartment, StateEffect, EditorSelection;
let EditorView, keymap, lineNumbers, highlightActiveLineGutter, drawSelection;
let defaultKeymap, history, historyKeymap, indentWithTab, undo, redo;
let languages;
let SearchCursor;
let syntaxHighlighting, defaultHighlightStyle, bracketMatching;
let closeBrackets;
// [v2.3.0] 미니맵 (스크롤 미니뷰) 확장 의존성
let showMinimap;
// [v2.8.0] Vim 에뮬레이터 (@replit/codemirror-vim)
let vim;
let Vim; // [v3.0.0] Vim API 전역 참조 (handleKey용)
let getCM; // [v3.0.0] CM6 EditorView → Vim adapter 변환 함수

let languageConf;
let readOnlyConf;
let themeConf;
let fontConf;
// [v2.4.0] Word Wrap(자동 줄바꿈) 동적 토글용 Compartment
let wrapConf;
// [v2.8.0] Vim 모드 동적 토글용 Compartment
let vimConf;

const CM6_BUNDLE_PATH = './vendor/cm6-bundle.js';

function loadCM6BundleScript() {
    if (window.WebMemoCM6) return Promise.resolve(window.WebMemoCM6);
    return new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-webmemo-cm6="1"]');
        if (existing && existing.parentNode) {
            existing.parentNode.removeChild(existing);
        }
        const script = document.createElement('script');
        script.src = CM6_BUNDLE_PATH;
        script.dataset.webmemoCm6 = '1';
        script.onload = () => {
            if (window.WebMemoCM6 && window.WebMemoCM6.EditorState && window.WebMemoCM6.EditorView) {
                resolve(window.WebMemoCM6);
            } else {
                reject(new Error('CM6 bundle loaded without WebMemoCM6 export'));
            }
        };
        script.onerror = () => {
            if (script.parentNode) script.parentNode.removeChild(script);
            reject(new Error(`Failed to load ${CM6_BUNDLE_PATH}`));
        };
        document.head.appendChild(script);
    });
}

async function loadCM6() {
    if (EditorState && EditorView && Vim) return;

    const cm6 = await loadCM6BundleScript();
    ({
        EditorState, Compartment, StateEffect, EditorSelection,
        EditorView, keymap, lineNumbers, highlightActiveLineGutter, drawSelection,
        defaultKeymap, history, historyKeymap, indentWithTab, undo, redo,
        languages,
        SearchCursor,
        syntaxHighlighting, defaultHighlightStyle, bracketMatching,
        closeBrackets,
        showMinimap,
        vim, Vim, getCM
    } = cm6);

    // [v2.8.0 패치] Vim :w/:wq 커맨드 → WebMemo 네이티브 저장 브릿지
    Vim.defineEx('write', 'w', () => {
        handleSaveFile(false);
    });
    Vim.defineEx('wq', 'wq', async () => {
        const saved = await handleSaveFile(false);
        if (saved) {
            requestCloseTab(appData.activeTabId);
        }
    });

    languageConf = new Compartment();
    readOnlyConf = new Compartment();
    themeConf = new Compartment();
    fontConf = new Compartment();
    wrapConf = new Compartment();
    vimConf = new Compartment();
}

// ==========================================
// WebMemo Pro Logic - App.js
// ==========================================

const STORAGE_KEY = 'webmemo_data';
const SNAPSHOTS_KEY = 'webmemo_snapshots';
const ALLOWED_THEMES = new Set(['white', 'dark', 'monokai', 'solarized-light', 'solarized-dark']);
const TAB_ID_REGEX = /^tab_[a-zA-Z0-9_-]{1,64}$/;
const MAX_RESTORE_FILE_BYTES = 50 * 1024 * 1024;
const MAX_RESTORE_TABS = 200;
const MAX_TAB_TITLE_LEN = 255;
const MAX_TAB_LANG_LEN = 64;
const MAX_PREVIEW_CHARS = 100000;
const MERMAID_CACHE_LIMIT = 50;
const TEXT_EXTENSIONS = new Set([
    'txt', 'md', 'markdown', 'js', 'ts', 'jsx', 'tsx', 'css', 'html', 'htm', 'xml', 'json',
    'py', 'java', 'c', 'cpp', 'h', 'rs', 'go', 'rb', 'php', 'sh', 'bat', 'yaml', 'yml',
    'toml', 'ini', 'cfg', 'log', 'csv', 'sql', 'svg'
]);
const WEBMEMO_ESC_DOLLAR_TOKEN = 'WEBMEMO_ESC_DOLLAR_9F3A7C';

let tabIdSeq = 0;
function createTabId() {
    return `tab_${Date.now()}_${++tabIdSeq}`;
}

// [5차 감사 4] 새 탭 제목 i18n 연동 (TDZ 방지를 위해 상단 선언)
const newTabTitles = { 'ko': '새 문서', 'en': 'Untitled', 'ja': '新規', 'zh-TW': '新檔案', 'zh-CN': '新文件' };

function detectInitialLanguage() {
    const navLang = (navigator.language || 'en').toLowerCase();
    if (navLang.startsWith('ko')) return 'ko';
    if (navLang.startsWith('ja')) return 'ja';
    if (navLang.startsWith('zh-tw') || navLang.startsWith('zh-hk')) return 'zh-TW';
    if (navLang.startsWith('zh')) return 'zh-CN';
    return 'en'; // Fallback
}

function getDefaultTabTitle(index = 1, langCode = null) {
    const lang = langCode || (typeof appData !== 'undefined' ? appData.uiLang : 'ko');
    const base = newTabTitles[lang] || 'Untitled';
    return `${base} ${index}`;
}

function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isDefaultTabTitle(title) {
    if (typeof title !== 'string') return false;
    const trimmed = title.trim();
    const prefixes = ['무제', ...Object.values(newTabTitles)];
    return prefixes.some((prefix) => new RegExp(`^${escapeRegExp(prefix)}(?:\\s*\\d+)?$`).test(trimmed));
}

// Default Data Structure
const initialUiLang = detectInitialLanguage();
let appData = {
    tabs: [
        {
            id: createTabId(),
            title: getDefaultTabTitle(1, initialUiLang),
            content: '',
            lang: 'Plain Text',
            markdownMode: false,
            readonly: false,
            isModified: false,
            handle: null,
            scrollTop: 0,
            previewScrollTop: 0
        }
    ],
    activeTabId: null,
    theme: 'white',
    markdownMode: false,
    fontSize: 14,
    uiLang: initialUiLang,
    wordWrap: false,
    vimMode: false
};

// ==========================================
// i18n Dictionary (5 Languages)
// ==========================================
const i18nDict = {
    'ko': {
        'btn-new': '새 파일 (Ctrl+N)',
        'btn-open': '파일 열기 (Ctrl+O)',
        'btn-save': '파일 저장 (Ctrl+S)',
        'btn-save-as': '다른 이름으로 저장 (Ctrl+Shift+S)',
        'btn-backup': '작업 공간 전체 백업 (.json)',
        'btn-restore': '작업 공간 복원',
        'btn-print': 'PDF 인쇄 (Ctrl+P)',
        'btn-undo': '실행 취소 (Ctrl+Z)',
        'btn-redo': '다시 실행 (Ctrl+Y)',
        'btn-search': '검색/찾아 바꾸기 (Ctrl+F)',
        'btn-cut': '잘라내기 (Ctrl+X)',
        'btn-copy': '복사 (Ctrl+C)',
        'btn-paste': '붙여넣기 (Ctrl+V)',
        'btn-copy-all': '전체 텍스트 복사',
        'btn-readonly': '읽기 전용 잠금',
        'btn-zoom-out': '글꼴 축소 (Ctrl+-)',
        'btn-zoom-in': '글꼴 확대 (Ctrl++)',
        'btn-zen': '젠 모드 (전체화면) (F11)',
        'btn-markdown': '마크다운 모드 전환 (Ctrl+M)',
        'btn-toc-toggle': '목차 (TOC) 토글',
        'label-toc-toggle': '목차',
        'btn-tab-scroll-left': '이전 탭으로 스크롤',
        'btn-tab-scroll-right': '다음 탭으로 스크롤',
        'label-close-tab': '탭 닫기',
        'label-tabs': '열린 문서 탭',
        'label-preview': '마크다운 미리보기',
        'label-resizer': '에디터와 미리보기 크기 조절',
        'btn-add-tab': '새 탭',
        'btn-undo-tab': '방금 닫은 탭 복구 (Ctrl+Shift+T)',
        'ui-lang-select': '인터페이스 언어',
        'lang-select': '언어 구문 강조',
        'theme-select': '테마 변경',
        'wrap-toggle-container': '자동 줄바꿈 (Word Wrap)',
        'vim-toggle-container': 'Vim 모드 (Terminal-style Editing)',
        'status-ready': '준비됨',
        'status-saving': '저장중...',
        'status-saved': '저장됨',
        'status-error': '오류 발생',
        'search-title': '찾기 / 바꾸기',
        'search-placeholder': '검색어 입력...',
        'replace-placeholder': '바꿀 내용...',
        'btn-search-prev': '이전 찾기',
        'btn-search-next': '다음 찾기',
        'btn-replace': '바꾸기',
        'btn-replace-all': '모두 바꾸기',
        'stats-char': '글자',
        'stats-word': '단어',
        'stats-line': '줄',
        'stats-col': '열',
        'confirm-msg': '저장하지 않은 변경사항이 있습니다.<br>저장하시겠습니까?',
        'btn-confirm-save': '저장',
        'btn-confirm-discard': '저장 안함',
        'btn-confirm-cancel': '닫기 취소',
        'label-wordwrap': '줄바꿈',
        'prompt-rename': '탭 이름 변경 (확장자 포함 시 구문 색상이 자동 감지됩니다):',
        'msg-tab-renamed': '탭 이름 변경됨',
        'msg-tab-renamed-detached': '이름 변경됨 (원본 파일 연결 해제): {name}',
        'msg-tab-reordered': '탭 순서 변경됨',
        'msg-tab-closed': '탭 닫힘',
        'msg-tab-restored': '닫은 탭 복구됨',
        'msg-no-tab-restore': '복구할 탭이 없습니다',
        'msg-file-opened': '파일 열기 성공',
        'msg-file-opened-name': '📂 {name} 열림',
        'msg-file-saved': '저장 성공',
        'msg-file-downloaded': '다운로드 저장 성공 (호환 모드)',
        'msg-file-save-failed': '저장 실패 (권한 필요)',
        'msg-backup-done': '워크스페이스 백업 완료',
        'msg-backup-restored': '워크스페이스 복원됨',
        'msg-backup-invalid': '유효하지 않은 백업 파일입니다',
        'msg-clipboard-copied': '전체 클립보드 복사됨',
        'msg-clipboard-denied': '클립보드 권한 거부됨',
        'msg-readonly-locked': '🔒 읽기 전용 모드',
        'msg-zen-toggle': '젠 모드 (F11)',
        'msg-zen-exit': '젠 모드 종료',
        'msg-vim-on': '⌨️ Vim 모드 켜짐 (ESC → 명령 모드)',
        'msg-vim-off': '일반 모드',
        'msg-text-only': '텍스트 파일만 열 수 있습니다',
        'prompt-save-name': '파일 이름을 지정해주세요 (구문 색상이 자동 적용됩니다):',
        'toc-title': '목차',
        'msg-drop-files': '📂 파일을 여기에 놓으세요',
        'msg-font-size': '글꼴 크기: {size}px',
        'msg-lang-changed': '언어: {lang}',
        'msg-preview-too-large': '⚠️ 문서가 너무 큽니다 (100KB 초과). 마크다운 프리뷰가 비활성화되었습니다.',
        'msg-mermaid-error': '⚠️ Mermaid 구문 오류:',
        'msg-katex-error': '⚠️ KaTeX 오류:',
        'msg-replaced-one': '1개 변경됨',
        'msg-replaced-count': '{count}개 변경됨',
        'msg-search-no-results': '결과 없음',
        'msg-cut-done': '잘라내기 완료',
        'msg-copy-done': '복사 완료',
        'msg-paste-done': '붙여넣기 완료',
        'msg-recovery-banner': '브라우저 저장소 저장에 실패했습니다. 재시도하거나 JSON 백업을 다운로드하세요.',
        'btn-recovery-retry': '재시도',
        'btn-recovery-download': 'JSON 백업 다운로드',
        'btn-recovery-dismiss': '닫기',
        'msg-recovery-downloaded': '비상 JSON 백업을 다운로드했습니다',
        'msg-boot-failed': '에디터 모듈을 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 다시 시도하세요.',
        'btn-boot-retry': '다시 시도',
        'btn-force-preview': '그래도 미리보기',
        'msg-restore-too-large': '백업 파일이 너무 큽니다 (최대 50MB)',
        'confirm-restore': '현재 작업 공간에 미저장 변경사항이나 읽기 전용 탭이 있습니다. 백업 파일로 덮어쓰시겠습니까?'
    },
    'en': {
        'btn-new': 'New File (Ctrl+N)',
        'btn-open': 'Open File (Ctrl+O)',
        'btn-save': 'Save (Ctrl+S)',
        'btn-save-as': 'Save As (Ctrl+Shift+S)',
        'btn-backup': 'Backup Workspace (.json)',
        'btn-restore': 'Restore Workspace',
        'btn-print': 'Print to PDF (Ctrl+P)',
        'btn-undo': 'Undo (Ctrl+Z)',
        'btn-redo': 'Redo (Ctrl+Y)',
        'btn-search': 'Find / Replace (Ctrl+F)',
        'btn-cut': 'Cut (Ctrl+X)',
        'btn-copy': 'Copy (Ctrl+C)',
        'btn-paste': 'Paste (Ctrl+V)',
        'btn-copy-all': 'Copy All Text',
        'btn-readonly': 'Toggle Read-Only',
        'btn-zoom-out': 'Zoom Out (Ctrl+-)',
        'btn-zoom-in': 'Zoom In (Ctrl++)',
        'btn-zen': 'Zen Mode (Fullscreen) (F11)',
        'btn-markdown': 'Toggle Markdown (Ctrl+M)',
        'btn-toc-toggle': 'Toggle Table of Contents (TOC)',
        'label-toc-toggle': 'TOC',
        'btn-tab-scroll-left': 'Scroll tabs left',
        'btn-tab-scroll-right': 'Scroll tabs right',
        'label-close-tab': 'Close tab',
        'label-tabs': 'Open document tabs',
        'label-preview': 'Markdown preview',
        'label-resizer': 'Resize editor and preview panes',
        'btn-add-tab': 'New Tab',
        'btn-undo-tab': 'Restore Closed Tab (Ctrl+Shift+T)',
        'ui-lang-select': 'UI Language',
        'lang-select': 'Syntax Highlighting',
        'theme-select': 'Change Theme',
        'wrap-toggle-container': 'Word Wrap',
        'vim-toggle-container': 'Vim Mode (Terminal-style Editing)',
        'status-ready': 'Ready',
        'status-saving': 'Saving...',
        'status-saved': 'Saved',
        'status-error': 'Error Occurred',
        'search-title': 'Find & Replace',
        'search-placeholder': 'Find...',
        'replace-placeholder': 'Replace with...',
        'btn-search-prev': 'Previous Match',
        'btn-search-next': 'Next Match',
        'btn-replace': 'Replace',
        'btn-replace-all': 'Replace All',
        'stats-char': 'Char',
        'stats-word': 'Word',
        'stats-line': 'Ln',
        'stats-col': 'Col',
        'confirm-msg': 'You have unsaved changes.<br>Do you want to save?',
        'btn-confirm-save': 'Save',
        'btn-confirm-discard': 'Discard',
        'btn-confirm-cancel': 'Cancel',
        'label-wordwrap': 'Wrap',
        'prompt-rename': 'Rename tab (include extension for auto syntax detection):',
        'msg-tab-renamed': 'Tab renamed',
        'msg-tab-renamed-detached': 'Renamed (detached from file): {name}',
        'msg-tab-reordered': 'Tab reordered',
        'msg-tab-closed': 'Tab closed',
        'msg-tab-restored': 'Closed tab restored',
        'msg-no-tab-restore': 'No tab to restore',
        'msg-file-opened': 'File opened',
        'msg-file-opened-name': '📂 Opened {name}',
        'msg-file-saved': 'Saved successfully',
        'msg-file-downloaded': 'Downloaded (compatibility mode)',
        'msg-file-save-failed': 'Save failed (permission required)',
        'msg-backup-done': 'Workspace backup complete',
        'msg-backup-restored': 'Workspace restored',
        'msg-backup-invalid': 'Invalid backup file',
        'msg-clipboard-copied': 'All text copied to clipboard',
        'msg-clipboard-denied': 'Clipboard permission denied',
        'msg-readonly-locked': '🔒 Read-only mode',
        'msg-zen-toggle': 'Zen Mode (F11)',
        'msg-zen-exit': 'Exited Zen Mode',
        'msg-vim-on': '⌨️ Vim mode ON (ESC → Normal mode)',
        'msg-vim-off': 'Normal mode',
        'msg-text-only': 'Only text files can be opened',
        'prompt-save-name': 'Enter file name (syntax coloring will apply):',
        'toc-title': 'Contents',
        'msg-drop-files': '📂 Drop files here',
        'msg-font-size': 'Font size: {size}px',
        'msg-lang-changed': 'Language: {lang}',
        'msg-preview-too-large': '⚠️ Document too large (>100KB). Markdown preview is disabled.',
        'msg-mermaid-error': '⚠️ Mermaid syntax error:',
        'msg-katex-error': '⚠️ KaTeX error:',
        'msg-replaced-one': 'Replaced 1 match',
        'msg-replaced-count': 'Replaced {count} matches',
        'msg-search-no-results': 'No results',
        'msg-cut-done': 'Cut to clipboard',
        'msg-copy-done': 'Copied to clipboard',
        'msg-paste-done': 'Pasted from clipboard',
        'msg-recovery-banner': 'Saving to browser storage failed. Retry or download a JSON backup.',
        'btn-recovery-retry': 'Retry',
        'btn-recovery-download': 'Download JSON Backup',
        'btn-recovery-dismiss': 'Dismiss',
        'msg-recovery-downloaded': 'Emergency JSON backup downloaded',
        'msg-boot-failed': 'Failed to load editor modules. Check your network connection and retry.',
        'btn-boot-retry': 'Retry',
        'btn-force-preview': 'Preview Anyway',
        'msg-restore-too-large': 'Backup file is too large (max 50MB)',
        'confirm-restore': 'Current workspace has unsaved changes or read-only tabs. Overwrite with backup?'
    },
    'ja': {
        'btn-new': '新規ファイル (Ctrl+N)',
        'btn-open': 'ファイルを開く (Ctrl+O)',
        'btn-save': '保存 (Ctrl+S)',
        'btn-save-as': '名前を付けて保存 (Ctrl+Shift+S)',
        'btn-backup': 'ワークスペースのバックアップ',
        'btn-restore': 'ワークスペースの復元',
        'btn-print': 'PDF 印刷 (Ctrl+P)',
        'btn-undo': '元に戻す (Ctrl+Z)',
        'btn-redo': 'やり直し (Ctrl+Y)',
        'btn-search': '検索 / 置換 (Ctrl+F)',
        'btn-cut': '切り取り (Ctrl+X)',
        'btn-copy': 'コピー (Ctrl+C)',
        'btn-paste': '貼り付け (Ctrl+V)',
        'btn-copy-all': 'すべてコピー',
        'btn-readonly': '読み取り専用',
        'btn-zoom-out': '縮小 (Ctrl+-)',
        'btn-zoom-in': '拡大 (Ctrl++)',
        'btn-zen': '禅モード (全画面) (F11)',
        'btn-markdown': 'Markdown 切り替え (Ctrl+M)',
        'btn-toc-toggle': '目次 (TOC) 切り替え',
        'label-toc-toggle': '目次',
        'btn-tab-scroll-left': '左にスクロール',
        'btn-tab-scroll-right': '右にスクロール',
        'label-close-tab': 'タブを閉じる',
        'label-tabs': '開いているドキュメントタブ',
        'label-preview': 'Markdown プレビュー',
        'label-resizer': 'エディターとプレビューの幅を調整',
        'btn-add-tab': '新しいタブ',
        'btn-undo-tab': '閉じたタブを復元 (Ctrl+Shift+T)',
        'ui-lang-select': 'UI 言語',
        'lang-select': '構文のハイライト',
        'theme-select': 'テーマの変更',
        'wrap-toggle-container': '折り返し (Word Wrap)',
        'vim-toggle-container': 'Vim モード (Terminal-style Editing)',
        'status-ready': '準備完了',
        'status-saving': '保存中...',
        'status-saved': '保存しました',
        'status-error': 'エラー発生',
        'search-title': '検索と置換',
        'search-placeholder': '検索...',
        'replace-placeholder': '置換...',
        'btn-search-prev': '前を検索',
        'btn-search-next': '次を検索',
        'btn-replace': '置換',
        'btn-replace-all': 'すべて置換',
        'stats-char': '文字',
        'stats-word': '単語',
        'stats-line': '行',
        'stats-col': '列',
        'confirm-msg': '保存されていない変更があります。<br>保存しますか？',
        'btn-confirm-save': '保存',
        'btn-confirm-discard': '破棄',
        'btn-confirm-cancel': 'キャンセル',
        'label-wordwrap': '折返し',
        'prompt-rename': 'タブ名を変更 (拡張子を含めると構文が自動検出されます):',
        'msg-tab-renamed': 'タブ名を変更しました',
        'msg-tab-renamed-detached': '名前変更 (元ファイル連携解除): {name}',
        'msg-tab-reordered': 'タブの順序を変更しました',
        'msg-tab-closed': 'タブを閉じました',
        'msg-tab-restored': '閉じたタブを復元しました',
        'msg-no-tab-restore': '復元するタブがありません',
        'msg-file-opened': 'ファイルを開きました',
        'msg-file-opened-name': '📂 {name} を開きました',
        'msg-file-saved': '保存しました',
        'msg-file-downloaded': 'ダウンロード保存 (互換モード)',
        'msg-file-save-failed': '保存に失敗しました (権限が必要)',
        'msg-backup-done': 'ワークスペースのバックアップ完了',
        'msg-backup-restored': 'ワークスペースを復元しました',
        'msg-backup-invalid': '無効なバックアップファイルです',
        'msg-clipboard-copied': 'すべてクリップボードにコピー',
        'msg-clipboard-denied': 'クリップボードの権限が拒否されました',
        'msg-readonly-locked': '🔒 読み取り専用モード',
        'msg-zen-toggle': '禅モード (F11)',
        'msg-zen-exit': '禅モードを終了しました',
        'msg-vim-on': '⌨️ Vimモード ON (ESC → ノーマルモード)',
        'msg-vim-off': 'ノーマルモード',
        'msg-text-only': 'テキストファイルのみ開けます',
        'prompt-save-name': 'ファイル名を入力してください (構文カラーが自動適用されます):',
        'toc-title': '目次',
        'msg-drop-files': '📂 ここにファイルをドロップ',
        'msg-font-size': 'フォントサイズ: {size}px',
        'msg-lang-changed': '言語: {lang}',
        'msg-preview-too-large': '⚠️ ドキュメントが大きすぎます (100KB超過)。Markdownプレビューを無効化しました。',
        'msg-mermaid-error': '⚠️ Mermaid 構文エラー:',
        'msg-katex-error': '⚠️ KaTeX エラー:',
        'msg-replaced-one': '1件置換しました',
        'msg-replaced-count': '{count}件置換しました',
        'msg-search-no-results': '結果なし',
        'msg-cut-done': '切り取りました',
        'msg-copy-done': 'コピーしました',
        'msg-paste-done': '貼り付けました',
        'msg-recovery-banner': 'ブラウザストレージへの保存に失敗しました。再試行するか JSON バックアップをダウンロードしてください。',
        'btn-recovery-retry': '再試行',
        'btn-recovery-download': 'JSONバックアップをダウンロード',
        'btn-recovery-dismiss': '閉じる',
        'msg-recovery-downloaded': '緊急 JSON バックアップをダウンロードしました',
        'msg-boot-failed': 'エディターモジュールの読み込みに失敗しました。ネットワーク接続を確認して再試行してください。',
        'btn-boot-retry': '再試行',
        'btn-force-preview': 'プレビューを表示',
        'msg-restore-too-large': 'バックアップファイルが大きすぎます (最大 50MB)',
        'confirm-restore': '現在のワークスペースに未保存の変更または読み取り専用タブがあります。バックアップで上書きしますか？'
    },
    'zh-TW': {
        'btn-new': '新檔案 (Ctrl+N)',
        'btn-open': '開啟檔案 (Ctrl+O)',
        'btn-save': '儲存 (Ctrl+S)',
        'btn-save-as': '另存新檔 (Ctrl+Shift+S)',
        'btn-backup': '備份工作區 (.json)',
        'btn-restore': '還原工作區',
        'btn-print': '列印 PDF (Ctrl+P)',
        'btn-undo': '復原 (Ctrl+Z)',
        'btn-redo': '重做 (Ctrl+Y)',
        'btn-search': '尋找與取代 (Ctrl+F)',
        'btn-cut': '剪下 (Ctrl+X)',
        'btn-copy': '複製 (Ctrl+C)',
        'btn-paste': '貼上 (Ctrl+V)',
        'btn-copy-all': '複製全部',
        'btn-readonly': '唯讀模式',
        'btn-zoom-out': '縮小 (Ctrl+-)',
        'btn-zoom-in': '放大 (Ctrl++)',
        'btn-zen': '全螢幕模式 (F11)',
        'btn-markdown': '切換 Markdown (Ctrl+M)',
        'btn-toc-toggle': '切換目錄 (TOC)',
        'label-toc-toggle': '目錄',
        'btn-tab-scroll-left': '向左捲動分頁',
        'btn-tab-scroll-right': '向右捲動分頁',
        'label-close-tab': '關閉分頁',
        'label-tabs': '已開啟的文件分頁',
        'label-preview': 'Markdown 預覽',
        'label-resizer': '調整編輯器與預覽寬度',
        'btn-add-tab': '新增分頁',
        'btn-undo-tab': '還原關閉的分頁 (Ctrl+Shift+T)',
        'ui-lang-select': '介面語言',
        'lang-select': '語法高亮',
        'theme-select': '變更主題',
        'wrap-toggle-container': '自動換行 (Word Wrap)',
        'vim-toggle-container': 'Vim 模式 (Terminal-style Editing)',
        'status-ready': '準備就緒',
        'status-saving': '儲存中...',
        'status-saved': '已儲存',
        'status-error': '發生錯誤',
        'search-title': '尋找與取代',
        'search-placeholder': '尋找...',
        'replace-placeholder': '取代為...',
        'btn-search-prev': '上一個',
        'btn-search-next': '下一個',
        'btn-replace': '取代',
        'btn-replace-all': '全部取代',
        'stats-char': '字元',
        'stats-word': '單字',
        'stats-line': '行',
        'stats-col': '列',
        'confirm-msg': '您有未儲存的變更。<br>是否要儲存？',
        'btn-confirm-save': '儲存',
        'btn-confirm-discard': '不儲存',
        'btn-confirm-cancel': '取消',
        'label-wordwrap': '換行',
        'prompt-rename': '重新命名分頁 (包含副檔名可自動偵測語法):',
        'msg-tab-renamed': '分頁已重新命名',
        'msg-tab-renamed-detached': '已重新命名 (已解除原檔連結): {name}',
        'msg-tab-reordered': '分頁已重新排序',
        'msg-tab-closed': '分頁已關閉',
        'msg-tab-restored': '已還原關閉的分頁',
        'msg-no-tab-restore': '沒有可還原的分頁',
        'msg-file-opened': '檔案已開啟',
        'msg-file-opened-name': '📂 已開啟 {name}',
        'msg-file-saved': '儲存成功',
        'msg-file-downloaded': '下載儲存成功 (相容模式)',
        'msg-file-save-failed': '儲存失敗 (需要權限)',
        'msg-backup-done': '工作區備份完成',
        'msg-backup-restored': '工作區已還原',
        'msg-backup-invalid': '無效的備份檔案',
        'msg-clipboard-copied': '全部複製到剪貼簿',
        'msg-clipboard-denied': '剪貼簿權限被拒絕',
        'msg-readonly-locked': '🔒 唯讀模式',
        'msg-zen-toggle': '全螢幕模式 (F11)',
        'msg-zen-exit': '已退出全螢幕模式',
        'msg-vim-on': '⌨️ Vim 模式開啟 (ESC → 命令模式)',
        'msg-vim-off': '一般模式',
        'msg-text-only': '僅能開啟文字檔案',
        'prompt-save-name': '請輸入檔案名稱 (語法色彩將自動套用):',
        'toc-title': '目錄',
        'msg-drop-files': '📂 將檔案拖放至此處',
        'msg-font-size': '字型大小: {size}px',
        'msg-lang-changed': '語言: {lang}',
        'msg-preview-too-large': '⚠️ 文件過大 (超過 100KB)，已停用 Markdown 預覽。',
        'msg-mermaid-error': '⚠️ Mermaid 語法錯誤:',
        'msg-katex-error': '⚠️ KaTeX 錯誤:',
        'msg-replaced-one': '已取代 1 處',
        'msg-replaced-count': '已取代 {count} 處',
        'msg-search-no-results': '找不到結果',
        'msg-cut-done': '已剪下',
        'msg-copy-done': '已複製',
        'msg-paste-done': '已貼上',
        'msg-recovery-banner': '儲存至瀏覽器空間失敗，請重試或下載 JSON 備份。',
        'btn-recovery-retry': '重試',
        'btn-recovery-download': '下載 JSON 備份',
        'btn-recovery-dismiss': '關閉',
        'msg-recovery-downloaded': '已下載緊急 JSON 備份',
        'msg-boot-failed': '無法載入編輯器模組，請檢查網路連線後重試。',
        'btn-boot-retry': '重試',
        'btn-force-preview': '仍然預覽',
        'msg-restore-too-large': '備份檔案過大 (上限 50MB)',
        'confirm-restore': '目前工作區有未儲存變更或唯讀分頁，確定要用備份覆蓋嗎？'
    },
    'zh-CN': {
        'btn-new': '新文件 (Ctrl+N)',
        'btn-open': '打开文件 (Ctrl+O)',
        'btn-save': '保存 (Ctrl+S)',
        'btn-save-as': '另存为 (Ctrl+Shift+S)',
        'btn-backup': '备份工作区 (.json)',
        'btn-restore': '恢复工作区',
        'btn-print': '打印 PDF (Ctrl+P)',
        'btn-undo': '撤销 (Ctrl+Z)',
        'btn-redo': '重做 (Ctrl+Y)',
        'btn-search': '查找与替换 (Ctrl+F)',
        'btn-cut': '剪切 (Ctrl+X)',
        'btn-copy': '复制 (Ctrl+C)',
        'btn-paste': '粘贴 (Ctrl+V)',
        'btn-copy-all': '复制全部',
        'btn-readonly': '只读模式',
        'btn-zoom-out': '缩小 (Ctrl+-)',
        'btn-zoom-in': '放大 (Ctrl++)',
        'btn-zen': '全屏模式 (F11)',
        'btn-markdown': '切换 Markdown (Ctrl+M)',
        'btn-toc-toggle': '切换目录 (TOC)',
        'label-toc-toggle': '目录',
        'btn-tab-scroll-left': '向左滚动标签页',
        'btn-tab-scroll-right': '向右滚动标签页',
        'label-close-tab': '关闭标签页',
        'label-tabs': '打开的文档标签页',
        'label-preview': 'Markdown 预览',
        'label-resizer': '调整编辑器与预览宽度',
        'btn-add-tab': '新标签页',
        'btn-undo-tab': '恢复关闭的标签页 (Ctrl+Shift+T)',
        'ui-lang-select': '界面语言',
        'lang-select': '语法高亮',
        'theme-select': '更改主题',
        'wrap-toggle-container': '自动换行 (Word Wrap)',
        'vim-toggle-container': 'Vim 模式 (Terminal-style Editing)',
        'status-ready': '准备就绪',
        'status-saving': '保存中...',
        'status-saved': '已保存',
        'status-error': '发生错误',
        'search-title': '查找与替换',
        'search-placeholder': '查找...',
        'replace-placeholder': '替换为...',
        'btn-search-prev': '上一个',
        'btn-search-next': '下一个',
        'btn-replace': '替换',
        'btn-replace-all': '全部替换',
        'stats-char': '字符',
        'stats-word': '单词',
        'stats-line': '行',
        'stats-col': '列',
        'confirm-msg': '您有未保存的更改。<br>是否要保存？',
        'btn-confirm-save': '保存',
        'btn-confirm-discard': '不保存',
        'btn-confirm-cancel': '取消',
        'label-wordwrap': '换行',
        'prompt-rename': '重命名标签页 (包含扩展名可自动检测语法):',
        'msg-tab-renamed': '标签页已重命名',
        'msg-tab-renamed-detached': '已重命名 (已解除原文件关联): {name}',
        'msg-tab-reordered': '标签页已重新排序',
        'msg-tab-closed': '标签页已关闭',
        'msg-tab-restored': '已恢复关闭的标签页',
        'msg-no-tab-restore': '没有可恢复的标签页',
        'msg-file-opened': '文件已打开',
        'msg-file-opened-name': '📂 已打开 {name}',
        'msg-file-saved': '保存成功',
        'msg-file-downloaded': '下载保存成功 (兼容模式)',
        'msg-file-save-failed': '保存失败 (需要权限)',
        'msg-backup-done': '工作区备份完成',
        'msg-backup-restored': '工作区已恢复',
        'msg-backup-invalid': '无效的备份文件',
        'msg-clipboard-copied': '全部复制到剪贴板',
        'msg-clipboard-denied': '剪贴板权限被拒绝',
        'msg-readonly-locked': '🔒 只读模式',
        'msg-zen-toggle': '全屏模式 (F11)',
        'msg-zen-exit': '已退出全屏模式',
        'msg-vim-on': '⌨️ Vim 模式已开启 (ESC → 命令模式)',
        'msg-vim-off': '普通模式',
        'msg-text-only': '仅能打开文本文件',
        'prompt-save-name': '请输入文件名 (语法颜色将自动应用):',
        'toc-title': '目录',
        'msg-drop-files': '📂 将文件拖放到此处',
        'msg-font-size': '字体大小: {size}px',
        'msg-lang-changed': '语言: {lang}',
        'msg-preview-too-large': '⚠️ 文档过大 (超过 100KB)，已禁用 Markdown 预览。',
        'msg-mermaid-error': '⚠️ Mermaid 语法错误:',
        'msg-katex-error': '⚠️ KaTeX 错误:',
        'msg-replaced-one': '已替换 1 处',
        'msg-replaced-count': '已替换 {count} 处',
        'msg-search-no-results': '无结果',
        'msg-cut-done': '已剪切',
        'msg-copy-done': '已复制',
        'msg-paste-done': '已粘贴',
        'msg-recovery-banner': '保存到浏览器存储失败，请重试或下载 JSON 备份。',
        'btn-recovery-retry': '重试',
        'btn-recovery-download': '下载 JSON 备份',
        'btn-recovery-dismiss': '关闭',
        'msg-recovery-downloaded': '已下载紧急 JSON 备份',
        'msg-boot-failed': '无法加载编辑器模块，请检查网络连接后重试。',
        'btn-boot-retry': '重试',
        'btn-force-preview': '仍然预览',
        'msg-restore-too-large': '备份文件过大 (上限 50MB)',
        'confirm-restore': '当前工作区有未保存更改或只读标签页，确定要用备份覆盖吗？'
    }
};

function t(key, fallback) {
    const dict = i18nDict[appData.uiLang] || i18nDict['ko'];
    return dict[key] || fallback || key;
}

function tf(key, vars = {}) {
    let text = t(key);
    for (const [k, v] of Object.entries(vars)) {
        text = text.replace(`{${k}}`, String(v));
    }
    return text;
}

let closedTabs = []; // For Undo Tab Close
let cm; // CodeMirror instance

if (!appData.activeTabId && appData.tabs.length > 0) {
    appData.activeTabId = appData.tabs[0].id;
}

// DOM Elements
const editorTextarea = document.getElementById('editor');
const preview = document.getElementById('preview');
const tocEl = document.getElementById('md-toc');
const tabBar = document.getElementById('tab-bar');
const tabContainer = document.getElementById('tab-container');
const btnAddTab = document.getElementById('btn-add-tab');
const btnUndoTab = document.getElementById('btn-undo-tab');
const btnTabScrollLeft = document.getElementById('btn-tab-scroll-left');
const btnTabScrollRight = document.getElementById('btn-tab-scroll-right');
const panelResizer = document.getElementById('panel-resizer');
const cursorPosEl = document.getElementById('cursor-pos');
const wordCountEl = document.getElementById('word-count');
const charCountEl = document.getElementById('char-count');
const statusMsgEl = document.getElementById('status-msg');
const themeSelect = document.getElementById('theme-select');
const langSelect = document.getElementById('lang-select');
const btnMarkdown = document.getElementById('btn-markdown');
const btnTocToggle = document.getElementById('btn-toc-toggle');
const btnReadonly = document.getElementById('btn-readonly');
const restoreInput = document.getElementById('restore-input');
const confirmBackdrop = document.getElementById('confirm-backdrop');
const confirmModal = document.getElementById('confirm-modal');

// Turn 2 UI / Session State
let draggingTabId = null;
let userTocOpen = typeof window !== 'undefined' ? window.innerWidth > 768 : true;
let editorSplitPercent = 50;
const forcedPreviewTabIds = new Set();
const tabEditorStates = new Map();
const mermaidSvgCache = new Map();
let lastFocusedBeforeConfirm = null;
let activeRenameCommit = null;

// ==========================================
// Runtime DI Adapters & Diagnostics (DBG-F001 / DBG-F009)
// ==========================================
let storageInstance = null;
let saveInFlight = null;
let saveQueued = false;
let saveCycleCount = 0;
let pendingEmergencyOffer = false;
let lastStorageError = null;
let lastBootError = null;
let purifyHookRegistered = false;
let purifyHookCount = 0;
let eventListenersBound = false;
let searchControllerBound = false;
let lifecycleListenersBound = false;
let bootRetryBound = false;

function createStorageInstance() {
    if (typeof localforage === 'undefined') {
        throw new Error('localforage is not available');
    }
    return localforage.createInstance({
        name: 'WebMemoPro',
        storeName: 'workspace_data'
    });
}

function createDefaultAdapters() {
    return {
        storageAdapter: {
            ensureInstance() {
                if (!storageInstance) {
                    storageInstance = createStorageInstance();
                }
                return storageInstance;
            },
            reset() {
                // 주의: dropInstance()는 데이터를 삭제하므로 절대 호출하지 않는다.
                storageInstance = createStorageInstance();
                return storageInstance;
            },
            async getItem(key) {
                return this.ensureInstance().getItem(key);
            },
            async setItem(key, value) {
                return this.ensureInstance().setItem(key, value);
            },
            async ready() {
                return this.ensureInstance().ready();
            },
            driver() {
                return storageInstance && typeof storageInstance.driver === 'function' ? storageInstance.driver() : null;
            }
        },
        lifecycleAdapter: {
            getVisibilityState() {
                return document.visibilityState;
            },
            delay(ms) {
                return new Promise((resolve) => setTimeout(resolve, ms));
            }
        },
        downloadAdapter: {
            downloadBlob(content, filename, mimeType) {
                const blob = new Blob([content], { type: mimeType });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                setTimeout(() => {
                    if (a.parentNode) a.parentNode.removeChild(a);
                    URL.revokeObjectURL(url);
                }, 100);
            }
        },
        confirmAdapter: {
            confirm(message) {
                return window.confirm(message);
            }
        }
    };
}

let runtimeAdapters = createDefaultAdapters();

function classifyStorageError(err) {
    const name = err && err.name ? String(err.name) : '';
    const msg = err && err.message ? String(err.message) : '';
    if (
        name === 'InvalidStateError' ||
        name === 'AbortError' ||
        name === 'TransactionInactiveError' ||
        /closing|transaction|database connection/i.test(msg)
    ) {
        return 'transient';
    }
    if (name === 'DataCloneError' || /could not be cloned|DataCloneError/i.test(msg)) {
        return 'clone';
    }
    if (
        name === 'QuotaExceededError' ||
        name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        /quota/i.test(msg)
    ) {
        return 'quota';
    }
    return 'other';
}

function buildPersistableState(stripHandles = false) {
    return {
        tabs: appData.tabs.map((tab) => ({
            id: tab.id,
            title: tab.title,
            content: tab.content,
            lang: tab.lang,
            markdownMode: !!tab.markdownMode,
            readonly: !!tab.readonly,
            isModified: !!tab.isModified,
            handle: stripHandles ? null : (tab.handle && typeof tab.handle.queryPermission === 'function' ? tab.handle : null),
            scrollTop: Number.isFinite(tab.scrollTop) ? tab.scrollTop : 0,
            previewScrollTop: Number.isFinite(tab.previewScrollTop) ? tab.previewScrollTop : 0
        })),
        activeTabId: appData.activeTabId,
        theme: appData.theme,
        markdownMode: !!appData.markdownMode,
        fontSize: appData.fontSize,
        uiLang: appData.uiLang,
        wordWrap: !!appData.wordWrap,
        vimMode: !!appData.vimMode
    };
}

function sanitizeWorkspaceData(raw, options = {}) {
    const { preserveHandles = false, requireTabs = false } = options;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new Error('Invalid workspace payload');
    }

    const rawTabs = raw.tabs;
    if (requireTabs && (!Array.isArray(rawTabs) || rawTabs.length === 0)) {
        throw new Error('Workspace tabs must be a non-empty array');
    }
    if (requireTabs && rawTabs.length > MAX_RESTORE_TABS) {
        throw new Error(`Workspace exceeds max tab limit (${MAX_RESTORE_TABS})`);
    }

    const uiLang = typeof raw.uiLang === 'string' && Object.prototype.hasOwnProperty.call(i18nDict, raw.uiLang)
        ? raw.uiLang
        : detectInitialLanguage();
    const theme = typeof raw.theme === 'string' && ALLOWED_THEMES.has(raw.theme) ? raw.theme : 'white';
    const rawFontSize = Number(raw.fontSize);
    const fontSize = Number.isFinite(rawFontSize) ? Math.min(40, Math.max(10, Math.round(rawFontSize))) : 14;

    const usedIds = new Set();
    const idMap = new Map();
    const sourceTabs = (Array.isArray(rawTabs) && rawTabs.length > 0 ? rawTabs : appData.tabs).slice(0, MAX_RESTORE_TABS);
    const requestedActiveId = typeof raw.activeTabId === 'string' ? raw.activeTabId : '';

    const sanitizedTabs = sourceTabs.map((item, idx) => {
        const src = item && typeof item === 'object' && !Array.isArray(item) ? item : {};
        const rawId = typeof src.id === 'string' ? src.id : '';
        let safeId = (TAB_ID_REGEX.test(rawId) && !usedIds.has(rawId)) ? rawId : createTabId();
        while (usedIds.has(safeId)) {
            safeId = createTabId();
        }
        usedIds.add(safeId);
        if (rawId && !idMap.has(rawId)) {
            idMap.set(rawId, safeId);
        }

        const rawTitle = typeof src.title === 'string' && src.title.trim() !== ''
            ? src.title.trim().slice(0, MAX_TAB_TITLE_LEN)
            : getDefaultTabTitle(idx + 1, uiLang);
        const rawLang = typeof src.lang === 'string' && src.lang.trim() !== ''
            ? src.lang.trim().slice(0, MAX_TAB_LANG_LEN)
            : 'Plain Text';
        const migratedLang = rawLang === 'text/plain' ? 'Plain Text' : rawLang;
        const safeHandle = preserveHandles && src.handle && typeof src.handle.queryPermission === 'function' ? src.handle : null;
        const tabMarkdownMode = typeof src.markdownMode === 'boolean'
            ? src.markdownMode
            : (migratedLang === 'Markdown' || ((rawId === requestedActiveId || (!requestedActiveId && idx === 0)) && !!raw.markdownMode));

        return {
            id: safeId,
            title: rawTitle,
            content: typeof src.content === 'string' ? src.content : '',
            lang: migratedLang,
            markdownMode: tabMarkdownMode,
            readonly: !!src.readonly,
            isModified: !!src.isModified,
            handle: safeHandle,
            scrollTop: Number.isFinite(src.scrollTop) ? Math.max(0, src.scrollTop) : 0,
            previewScrollTop: Number.isFinite(src.previewScrollTop) ? Math.max(0, src.previewScrollTop) : 0
        };
    });

    const remappedActiveId = idMap.get(requestedActiveId) || requestedActiveId;
    const activeTab = sanitizedTabs.find((t) => t.id === remappedActiveId) || sanitizedTabs[0];

    return {
        tabs: sanitizedTabs,
        activeTabId: activeTab.id,
        theme,
        markdownMode: !!activeTab.markdownMode,
        fontSize,
        uiLang,
        wordWrap: !!raw.wordWrap,
        vimMode: !!raw.vimMode
    };
}

function showRecoveryBanner() {
    const banner = document.getElementById('recovery-banner');
    const msgEl = document.getElementById('recovery-banner-msg');
    if (msgEl) msgEl.textContent = t('msg-recovery-banner');
    if (banner) banner.classList.remove('hidden');
}

function hideRecoveryBanner() {
    const banner = document.getElementById('recovery-banner');
    if (banner) banner.classList.add('hidden');
}

function downloadEmergencyBackupManual() {
    const backupData = buildPersistableState(true);
    const filename = `webmemo_emergency_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
    runtimeAdapters.downloadAdapter.downloadBlob(JSON.stringify(backupData, null, 2), filename, 'application/json');
    pendingEmergencyOffer = false;
    hideRecoveryBanner();
    showStatus(t('msg-recovery-downloaded'));
}

async function shrinkSnapshotsForQuota() {
    try {
        const existing = await runtimeAdapters.storageAdapter.getItem(SNAPSHOTS_KEY);
        if (!existing || typeof existing !== 'object' || Array.isArray(existing)) return;
        const trimmed = Object.create(null);
        const activeIds = new Set(appData.tabs.map((tab) => tab.id));
        for (const tabId of activeIds) {
            if (!Object.prototype.hasOwnProperty.call(existing, tabId)) continue;
            const list = existing[tabId];
            if (Array.isArray(list) && list.length > 0) {
                trimmed[tabId] = list.slice(-2);
            }
        }
        await runtimeAdapters.storageAdapter.setItem(SNAPSHOTS_KEY, trimmed);
    } catch (e) {
        try {
            await runtimeAdapters.storageAdapter.setItem(SNAPSHOTS_KEY, {});
        } catch (ignored) { }
    }
}

async function updateTimeMachineSnapshots() {
    try {
        const rawSnapshots = await runtimeAdapters.storageAdapter.getItem(SNAPSHOTS_KEY);
        const snapshots = Object.create(null);
        const activeIds = new Set(appData.tabs.map((tab) => tab.id));

        if (rawSnapshots && typeof rawSnapshots === 'object' && !Array.isArray(rawSnapshots)) {
            for (const id of activeIds) {
                if (Object.prototype.hasOwnProperty.call(rawSnapshots, id) && Array.isArray(rawSnapshots[id])) {
                    snapshots[id] = rawSnapshots[id].slice();
                }
            }
        }

        appData.tabs.forEach((tab) => {
            if (!snapshots[tab.id]) snapshots[tab.id] = [];
            const historyList = snapshots[tab.id];
            const lastSnap = historyList.length > 0 ? historyList[historyList.length - 1] : null;
            if (!lastSnap || lastSnap.content !== tab.content) {
                historyList.push({
                    content: tab.content,
                    title: tab.title,
                    timestamp: new Date().toISOString()
                });
            }
            while (historyList.length > 10) historyList.shift();
        });

        await runtimeAdapters.storageAdapter.setItem(SNAPSHOTS_KEY, snapshots);
    } catch (snapErr) {
        console.warn('Snapshot save failed (non-critical)', snapErr);
    }
}

async function saveMainDataWithRecovery() {
    let stripHandles = false;
    try {
        await runtimeAdapters.storageAdapter.setItem(STORAGE_KEY, buildPersistableState(stripHandles));
        return;
    } catch (err) {
        const category = classifyStorageError(err);
        if (category === 'transient') {
            const backoffs = [150, 300];
            let lastErr = err;
            for (let attempt = 0; attempt < backoffs.length; attempt++) {
                await runtimeAdapters.lifecycleAdapter.delay(backoffs[attempt]);
                runtimeAdapters.storageAdapter.reset();
                try {
                    await runtimeAdapters.storageAdapter.setItem(STORAGE_KEY, buildPersistableState(stripHandles));
                    return;
                } catch (retryErr) {
                    lastErr = retryErr;
                    if (classifyStorageError(retryErr) === 'clone') {
                        stripHandles = true;
                        await runtimeAdapters.storageAdapter.setItem(STORAGE_KEY, buildPersistableState(true));
                        return;
                    }
                    if (classifyStorageError(retryErr) !== 'transient') {
                        throw retryErr;
                    }
                }
            }
            throw lastErr;
        }
        if (category === 'clone') {
            await runtimeAdapters.storageAdapter.setItem(STORAGE_KEY, buildPersistableState(true));
            return;
        }
        if (category === 'quota') {
            await shrinkSnapshotsForQuota();
            await runtimeAdapters.storageAdapter.setItem(STORAGE_KEY, buildPersistableState(stripHandles));
            return;
        }
        throw err;
    }
}

async function executeSaveWithRecovery() {
    saveCycleCount++;
    try {
        await saveMainDataWithRecovery();
        lastStorageError = null;
        pendingEmergencyOffer = false;
        hideRecoveryBanner();
        await updateTimeMachineSnapshots();
        showStatus(t('status-saved'));
    } catch (err) {
        console.error('Save to IndexedDB failed', err);
        lastStorageError = {
            name: err && err.name ? err.name : 'Error',
            message: err && err.message ? err.message : String(err),
            category: classifyStorageError(err)
        };
        pendingEmergencyOffer = true;
        showStatus(t('status-error'));
        // 백그라운드 탭에서는 절대 a.click() 자동 다운로드를 실행하지 않음 (DBG-F001)
        if (runtimeAdapters.lifecycleAdapter.getVisibilityState() === 'visible') {
            showRecoveryBanner();
        }
    }
}

function enqueueSave() {
    if (saveInFlight) {
        saveQueued = true;
        return saveInFlight;
    }
    saveInFlight = (async () => {
        do {
            saveQueued = false;
            await executeSaveWithRecovery();
        } while (saveQueued);
    })().finally(() => {
        saveInFlight = null;
    });
    return saveInFlight;
}

async function saveToStorage() {
    return enqueueSave();
}

function flushPendingSave() {
    if (window.saveTimer) {
        clearTimeout(window.saveTimer);
        window.saveTimer = null;
        return enqueueSave();
    }
    return saveInFlight || Promise.resolve();
}

// Load from IndexedDB
async function loadFromStorage() {
    try {
        const data = await runtimeAdapters.storageAdapter.getItem(STORAGE_KEY);
        if (data) {
            const parsed = typeof data === 'string' ? JSON.parse(data) : data;
            appData = sanitizeWorkspaceData(parsed, { preserveHandles: true, requireTabs: false });
        }
    } catch (e) {
        console.error('Failed to parse local storage data', e);
    }
}

function getActiveTab() {
    return appData.tabs.find((t) => t.id === appData.activeTabId) || null;
}

function syncDirtyVisual(tabId, isModified) {
    if (!tabId) return;
    const selector = `.tab[data-id="${CSS.escape(tabId)}"]`;
    const tabEl = document.querySelector(selector);
    if (tabEl) {
        tabEl.classList.toggle('modified', !!isModified);
        const titleEl = tabEl.querySelector('.tab-title');
        if (titleEl) titleEl.classList.toggle('modified', !!isModified);
    }
}

function syncUndoTabState() {
    if (btnUndoTab) {
        btnUndoTab.disabled = closedTabs.length === 0;
    }
}

function syncTocVisibility(hasHeadings) {
    const isMd = !!appData.markdownMode;
    if (btnTocToggle) {
        btnTocToggle.classList.toggle('hidden', !isMd);
        btnTocToggle.classList.toggle('active', !!(isMd && userTocOpen));
        btnTocToggle.setAttribute('aria-expanded', (isMd && userTocOpen && hasHeadings) ? 'true' : 'false');
        btnTocToggle.disabled = !hasHeadings;
    }
    if (tocEl) {
        tocEl.classList.toggle('hidden', !(isMd && hasHeadings && userTocOpen));
    }
}

function applySplitLayout() {
    const editorWrapper = document.querySelector('.editor-wrapper');
    if (!editorWrapper || !preview) return;
    if (appData.markdownMode) {
        editorWrapper.style.flex = `0 0 ${editorSplitPercent}%`;
        preview.style.flex = '1 1 0%';
    } else {
        editorWrapper.style.flex = '';
        preview.style.flex = '';
    }
}

function syncMarkdownModeUI(tab = getActiveTab()) {
    const enabled = !!(tab && tab.markdownMode);
    appData.markdownMode = enabled;
    btnMarkdown.classList.toggle('active', enabled);
    btnMarkdown.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    preview.classList.toggle('hidden', !enabled);
    if (panelResizer) panelResizer.classList.toggle('hidden', !enabled);
    applySplitLayout();
    if (!enabled) {
        syncTocVisibility(false);
    }
}

function applyLanguage(langCode) {
    if (!i18nDict[langCode]) langCode = 'ko'; // fallback
    const dict = i18nDict[langCode];

    const previousReadyStrings = new Set(Object.values(i18nDict).map((d) => d['status-ready']));

    // Toolbars, Buttons & Banners
    for (const [id, text] of Object.entries(dict)) {
        const el = document.getElementById(id);
        if (el) {
            if (el.hasAttribute('title')) el.setAttribute('title', text);
            if (el.hasAttribute('aria-label')) el.setAttribute('aria-label', text);
            if (
                (el.tagName === 'SPAN' && (el.id === 'search-title' || el.id === 'recovery-banner-msg' || el.id === 'boot-error-msg')) ||
                (el.tagName === 'BUTTON' && (
                    el.id === 'btn-replace' ||
                    el.id === 'btn-replace-all' ||
                    el.id === 'btn-recovery-retry' ||
                    el.id === 'btn-recovery-download' ||
                    el.id === 'btn-recovery-dismiss' ||
                    el.id === 'btn-boot-retry' ||
                    el.id === 'btn-force-preview'
                ))
            ) {
                el.textContent = text;
            }
        }
    }

    if (tabBar) tabBar.setAttribute('aria-label', dict['label-tabs'] || 'Open document tabs');
    if (tabContainer) tabContainer.setAttribute('aria-label', dict['label-tabs'] || 'Open document tabs');
    if (preview) preview.setAttribute('aria-label', dict['label-preview'] || 'Markdown preview');
    if (tocEl) tocEl.setAttribute('aria-label', dict['toc-title'] || 'Contents');
    if (panelResizer) panelResizer.setAttribute('aria-label', dict['label-resizer'] || 'Resize panes');
    document.querySelectorAll('.tab-close').forEach((btn) => {
        const tabTitle = btn.closest('.tab')?.querySelector('.tab-title')?.textContent || '';
        btn.setAttribute('aria-label', tabTitle ? `${dict['label-close-tab']}: ${tabTitle}` : dict['label-close-tab']);
    });

    const searchStatusEl = document.getElementById('search-status');
    if (searchStatusEl && !searchStatusEl.closest('#search-modal:not(.hidden)')) {
        searchStatusEl.textContent = '';
    }

    // Placeholders
    const searchInput = document.getElementById('search-input');
    const replaceInput = document.getElementById('replace-input');
    if (searchInput) searchInput.setAttribute('placeholder', dict['search-placeholder']);
    if (replaceInput) replaceInput.setAttribute('placeholder', dict['replace-placeholder']);

    // DropZone label
    const contentArea = document.getElementById('content-area');
    if (contentArea) {
        contentArea.setAttribute('data-drop-label', dict['msg-drop-files']);
    }

    // TOC title sync
    const tocTitleEl = document.querySelector('#md-toc .md-toc-title');
    if (tocTitleEl) {
        tocTitleEl.textContent = `📑 ${dict['toc-title']}`;
    }

    // Status Default
    const statusMsg = document.getElementById('status-msg');
    if (statusMsg && previousReadyStrings.has(statusMsg.textContent)) {
        statusMsg.textContent = dict['status-ready'];
    }

    // [감사 1-2] confirm modal innerHTML → textContent + DOM API로 변경
    const cMsg = document.getElementById('confirm-msg');
    if (cMsg) {
        cMsg.textContent = '';
        const parts = (dict['confirm-msg'] || '').split('<br>');
        parts.forEach((part, i) => {
            cMsg.appendChild(document.createTextNode(part));
            if (i < parts.length - 1) cMsg.appendChild(document.createElement('br'));
        });
    }
    const cSave = document.getElementById('btn-confirm-save');
    if (cSave) cSave.textContent = dict['btn-confirm-save'];
    const cDiscard = document.getElementById('btn-confirm-discard');
    if (cDiscard) cDiscard.textContent = dict['btn-confirm-discard'];
    const cCancel = document.getElementById('btn-confirm-cancel');
    if (cCancel) cCancel.textContent = dict['btn-confirm-cancel'];

    // Label override
    const mdLabel = document.getElementById('label-markdown');
    if (mdLabel) mdLabel.textContent = "Markdown";
    const tocToggleLabel = document.getElementById('label-toc-toggle');
    if (tocToggleLabel) tocToggleLabel.textContent = dict['label-toc-toggle'] || 'TOC';
    const wrapLabel = document.getElementById('label-wordwrap');
    if (wrapLabel) wrapLabel.textContent = dict['label-wordwrap'] || 'Wrap';

    // Update active dropdown
    const uiLangSelect = document.getElementById('ui-lang-select');
    if (uiLangSelect) uiLangSelect.value = langCode;

    appData.uiLang = langCode;

    // Force stats update on language change
    if (cm) {
        updateStats();
        const head = cm.state.selection.main.head;
        const line = cm.state.doc.lineAt(head);
        const strLine = i18nDict[appData.uiLang]['stats-line'] || 'Ln';
        const strCol = i18nDict[appData.uiLang]['stats-col'] || 'Col';
        cursorPosEl.textContent = `${strLine}: ${line.number} | ${strCol}: ${head - line.from + 1}`;
    }
}

function detectLanguageNameFromFilename(filename) {
    const hasDot = typeof filename === 'string' && filename.includes('.');
    const ext = hasDot ? filename.split('.').pop().toLowerCase() : '';
    const langDesc = ext && typeof languages !== 'undefined' && Array.isArray(languages)
        ? languages.find((l) => (l.extensions && l.extensions.includes(ext)) || l.name.toLowerCase() === ext)
        : null;
    const langName = langDesc ? langDesc.name : 'Plain Text';
    const isMarkdown = ext === 'md' || ext === 'markdown' || langName === 'Markdown';
    return { ext, langDesc, langName, isMarkdown: !!isMarkdown };
}

function ensureLangOption(langName) {
    if (!langSelect) return;
    const optionExists = Array.from(langSelect.options).some((opt) => opt.value === langName);
    if (!optionExists) {
        const newOption = document.createElement('option');
        newOption.value = langName;
        newOption.textContent = langName;
        langSelect.appendChild(newOption);
    }
    langSelect.value = langName;
}

async function reconfigureEditorLanguage(langName, expectedTabId = null) {
    if (!cm || !languageConf) return;
    const safeLang = !langName || langName === 'text/plain' ? 'Plain Text' : langName;
    const langDesc = safeLang === 'Plain Text' || typeof languages === 'undefined' || !Array.isArray(languages)
        ? null
        : languages.find((l) => l.name === safeLang || l.name.toLowerCase() === safeLang.toLowerCase() || (l.alias && l.alias.includes(safeLang.toLowerCase())));
    if (langDesc) {
        try {
            const ls = await langDesc.load();
            if (expectedTabId && appData.activeTabId !== expectedTabId) return;
            cm.dispatch({ effects: languageConf.reconfigure(ls) });
        } catch (e) {
            console.error('Failed to load language', e);
        }
    } else {
        cm.dispatch({ effects: languageConf.reconfigure([]) });
    }
}

// Language Map for Auto Detection
async function autoDetectSyntax(filename, options = {}) {
    const { skipSave = false, tab = getActiveTab() } = options;
    const detected = detectLanguageNameFromFilename(filename);

    if (!tab) return;
    tab.lang = detected.langName;
    tab.markdownMode = detected.isMarkdown;

    if (tab.id === appData.activeTabId) {
        await reconfigureEditorLanguage(detected.langName, tab.id);
        ensureLangOption(detected.langName);
        syncMarkdownModeUI(tab);
        updateMarkdownPreview();
    }
    if (!skipSave) {
        saveToStorage();
    }
}

// [5차 감사 1] 에디터 확장 배열 생성 함수 분리
function getEditorExtensions() {
    const createMinimap = () => {
        const dom = document.createElement('div');
        return { dom };
    };

    return [
        lineNumbers(),
        highlightActiveLineGutter(),
        drawSelection(),
        history(),
        bracketMatching(),
        closeBrackets(),
        keymap.of([indentWithTab, ...historyKeymap, ...defaultKeymap]),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        languageConf.of([]),
        readOnlyConf.of(EditorState.readOnly.of(false)),
        // [SEC-F007] 코어 차원 읽기 전용 보호: 프로그래매틱 dispatch/Vim 변조 차단
        EditorState.transactionFilter.of((tr) => {
            const activeTab = appData.tabs.find(t => t.id === appData.activeTabId);
            if (activeTab && activeTab.readonly && tr.docChanged) {
                showStatus(t('msg-readonly-locked'));
                return [];
            }
            return tr;
        }),
        themeConf.of([]),
        fontConf.of([]),
        wrapConf.of(appData.wordWrap ? EditorView.lineWrapping : []),
        vimConf.of(appData.vimMode ? vim() : []),
        EditorView.domEventHandlers({
            keydown(e, view) {
                if (!appData.vimMode || !getCM) return false;
                const cmAdapter = getCM(view);
                const vimState = cmAdapter?.state?.vim;
                if (vimState && !vimState.insertMode && e.key === 'Enter') {
                    e.preventDefault();
                    return false;
                }
                return false;
            }
        }),
        EditorState.allowMultipleSelections.of(true),
        showMinimap.compute(['doc'], () => ({
            create: createMinimap,
            displayText: 'blocks',
            showOverlay: 'always',
        })),
        EditorView.updateListener.of((update) => {
            if (update.docChanged) {
                window.searchLastQuery = null;
                window.searchAllMatches = [];

                const activeTab = getActiveTab();
                if (activeTab && activeTab.content !== cm.state.doc.toString()) {
                    activeTab.content = cm.state.doc.toString();
                    clearTimeout(window.markdownPreviewTimer);
                    window.markdownPreviewTimer = setTimeout(() => {
                        updateMarkdownPreview();
                    }, 150);
                    updateStats();
                    activeTab.isModified = true;
                    syncDirtyVisual(activeTab.id, true);
                    showStatus(t('status-saving'));
                    clearTimeout(window.saveTimer);
                    window.saveTimer = setTimeout(() => {
                        window.saveTimer = null;
                        saveToStorage();
                    }, 2000);
                }
            }
            if (update.selectionSet || update.docChanged) {
                const head = update.state.selection.main.head;
                const line = update.state.doc.lineAt(head);
                const strLine = i18nDict[appData.uiLang]['stats-line'] || 'Ln';
                const strCol = i18nDict[appData.uiLang]['stats-col'] || 'Col';
                cursorPosEl.textContent = `${strLine}: ${line.number} | ${strCol}: ${head - line.from + 1}`;
            }
        }),
        EditorView.domEventHandlers({
            scroll: (e, view) => {
                if (!appData.markdownMode) return;
                const scrollInfo = view.scrollDOM;
                const maxEditorScroll = scrollInfo.scrollHeight - scrollInfo.clientHeight;
                const maxPreviewScroll = preview.scrollHeight - preview.clientHeight;
                if (maxEditorScroll > 0 && maxPreviewScroll > 0) {
                    const scrollPercentage = scrollInfo.scrollTop / maxEditorScroll;
                    preview.scrollTop = scrollPercentage * maxPreviewScroll;
                }
            }
        })
    ];
}

// CodeMirror 6 초기화
function initCodeMirror() {
    cm = new EditorView({
        state: EditorState.create({
            doc: "",
            extensions: getEditorExtensions()
        }),
        parent: document.querySelector('.editor-wrapper')
    });
    editorTextarea.classList.add('editor-fallback-textarea');

    // [v3.0.0] Vim 한글 키맵 프록시 (capture 단계 리스너)
    cm.dom.addEventListener('keydown', (e) => {
        if (!appData.vimMode || !Vim || e.keyCode !== 229) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;

        const cmAdapter = getCM ? getCM(cm) : null;
        const vimState = cmAdapter?.state?.vim;
        if (!vimState) return;

        const isNormal = !vimState.insertMode && !vimState.visualMode;
        const isVisual = !!vimState.visualMode;
        if (!isNormal && !isVisual) return;

        const codeToVim = {
            'KeyQ': 'q', 'KeyW': 'w', 'KeyE': 'e', 'KeyR': 'r', 'KeyT': 't',
            'KeyY': 'y', 'KeyU': 'u', 'KeyI': 'i', 'KeyO': 'o', 'KeyP': 'p',
            'KeyA': 'a', 'KeyS': 's', 'KeyD': 'd', 'KeyF': 'f', 'KeyG': 'g',
            'KeyH': 'h', 'KeyJ': 'j', 'KeyK': 'k', 'KeyL': 'l',
            'Semicolon': ';', 'Quote': "'",
            'KeyZ': 'z', 'KeyX': 'x', 'KeyC': 'c', 'KeyV': 'v', 'KeyB': 'b',
            'KeyN': 'n', 'KeyM': 'm',
            'Comma': ',', 'Period': '.', 'Slash': '/',
            'Digit0': '0', 'Digit1': '1', 'Digit2': '2', 'Digit3': '3',
            'Digit4': '4', 'Digit5': '5', 'Digit6': '6', 'Digit7': '7',
            'Digit8': '8', 'Digit9': '9',
            'Minus': '-', 'Equal': '=',
            'BracketLeft': '[', 'BracketRight': ']',
            'Backslash': '\\', 'Backquote': '`',
            'Space': ' ', 'Escape': 'Escape'
        };
        const shiftCodeToVim = {
            'KeyQ': 'Q', 'KeyW': 'W', 'KeyE': 'E', 'KeyR': 'R', 'KeyT': 'T',
            'KeyY': 'Y', 'KeyU': 'U', 'KeyI': 'I', 'KeyO': 'O', 'KeyP': 'P',
            'KeyA': 'A', 'KeyS': 'S', 'KeyD': 'D', 'KeyF': 'F', 'KeyG': 'G',
            'KeyH': 'H', 'KeyJ': 'J', 'KeyK': 'K', 'KeyL': 'L',
            'Semicolon': ':', 'Quote': '"',
            'KeyZ': 'Z', 'KeyX': 'X', 'KeyC': 'C', 'KeyV': 'V', 'KeyB': 'B',
            'KeyN': 'N', 'KeyM': 'M',
            'Comma': '<', 'Period': '>', 'Slash': '?',
            'Digit1': '!', 'Digit2': '@', 'Digit3': '#', 'Digit4': '$',
            'Digit5': '%', 'Digit6': '^', 'Digit7': '&', 'Digit8': '*',
            'Digit9': '(', 'Digit0': ')',
            'Minus': '_', 'Equal': '+',
            'BracketLeft': '{', 'BracketRight': '}',
            'Backslash': '|', 'Backquote': '~'
        };

        const mapped = e.shiftKey ? shiftCodeToVim[e.code] : codeToVim[e.code];
        if (mapped) {
            e.preventDefault();
            e.stopImmediatePropagation();
            const activeTab = appData.tabs.find(t => t.id === appData.activeTabId);
            const readOnlyAllowedKeys = new Set(['h', 'j', 'k', 'l', 'w', 'b', 'e', '0', '$', 'G', 'g', '/', '?', 'n', 'N', ':', 'Escape', ' ']);
            if (activeTab && activeTab.readonly && !readOnlyAllowedKeys.has(mapped)) {
                showStatus(t('msg-readonly-locked'));
                return;
            }
            Vim.handleKey(cmAdapter || cm, mapped);
        }
    }, true);
}

function updateStats() {
    const text = cm.state.doc.toString();
    const chars = text.length;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const strChar = i18nDict[appData.uiLang]['stats-char'] || 'Char';
    const strWord = i18nDict[appData.uiLang]['stats-word'] || 'Word';
    charCountEl.textContent = `${strChar}: ${chars}`;
    wordCountEl.textContent = `${strWord}: ${words}`;
}

function applyFontSizeVisual(size) {
    if (size < 10) size = 10;
    if (size > 40) size = 40;
    appData.fontSize = size;
    const cmEditorEl = document.querySelector('.cm-editor');
    if (cmEditorEl) cmEditorEl.style.fontSize = `${size}px`;
    preview.style.fontSize = `${size}px`;
    return size;
}

function setFontSize(size) {
    const applied = applyFontSizeVisual(size);
    saveToStorage();
    showStatus(tf('msg-font-size', { size: applied }));
}

function configureMermaidForTheme(themeName) {
    if (typeof mermaid === 'undefined') return;
    const isDark = ['dark', 'monokai', 'solarized-dark'].includes(themeName);
    mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        secure: ['secure', 'securityLevel', 'startOnLoad', 'maxTextSize'],
        theme: isDark ? 'dark' : 'default',
        fontFamily: "'Inter', sans-serif",
        quadrantChart: {
            quadrantTextTopPadding: 15,
            xAxisLabelPadding: 20,
            yAxisLabelPadding: 20,
            quadrantPadding: 10,
            titlePadding: 15
        }
    });
}

function applyThemeVisual(themeName, options = {}) {
    const { rerenderMarkdown = false } = options;
    const safeTheme = ALLOWED_THEMES.has(themeName) ? themeName : 'white';
    appData.theme = safeTheme;
    document.body.setAttribute('data-theme', safeTheme);
    configureMermaidForTheme(safeTheme);

    if (rerenderMarkdown && appData.markdownMode && typeof cm !== 'undefined' && cm) {
        updateMarkdownPreview();
    }
}

function setTheme(themeName) {
    applyThemeVisual(themeName, { rerenderMarkdown: true });
    saveToStorage();
}

// Tab Management (DOM-XSS safe: 0 innerHTML interpolation)
function clearTabDragIndicators() {
    document.querySelectorAll('.tab.drag-over, .tab.drag-over-left, .tab.drag-over-right')
        .forEach((el) => el.classList.remove('drag-over', 'drag-over-left', 'drag-over-right'));
}

function isUntouchedEmptyDefaultTab(tab) {
    return appData.tabs.length === 1 &&
        !!tab &&
        tab.content === '' &&
        !tab.isModified &&
        !tab.handle &&
        !tab.readonly &&
        isDefaultTabTitle(tab.title);
}

function updateTabScrollButtons() {
    if (!tabContainer || !btnTabScrollLeft || !btnTabScrollRight) return;
    const hasOverflow = tabContainer.scrollWidth > tabContainer.clientWidth + 2;
    btnTabScrollLeft.classList.toggle('hidden', !hasOverflow);
    btnTabScrollRight.classList.toggle('hidden', !hasOverflow);
    if (hasOverflow) {
        btnTabScrollLeft.disabled = tabContainer.scrollLeft <= 1;
        btnTabScrollRight.disabled = tabContainer.scrollLeft + tabContainer.clientWidth >= tabContainer.scrollWidth - 1;
    }
}

function scrollActiveTabIntoView() {
    if (!tabContainer || !appData.activeTabId) return;
    const activeEl = tabContainer.querySelector(`.tab[data-id="${CSS.escape(appData.activeTabId)}"]`);
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
        activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    updateTabScrollButtons();
}

function saveActiveTabViewState() {
    const currentTab = getActiveTab();
    if (!currentTab || !cm) return;
    currentTab.scrollTop = cm.scrollDOM ? cm.scrollDOM.scrollTop : 0;
    currentTab.previewScrollTop = preview ? preview.scrollTop : 0;
    tabEditorStates.set(currentTab.id, {
        state: cm.state,
        previewScrollTop: currentTab.previewScrollTop
    });
}

function startTabRename(tab, tabEl, titleSpan) {
    if (tab.readonly) {
        showStatus(t('msg-readonly-locked'));
        return;
    }
    if (activeRenameCommit) {
        activeRenameCommit();
    }
    const currentName = tab.title || titleSpan.textContent;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'tab-rename-input';
    input.value = currentName;
    input.setAttribute('aria-label', t('prompt-rename'));

    titleSpan.hidden = true;
    tabEl.insertBefore(input, titleSpan);
    input.focus();
    const dotIdx = currentName.lastIndexOf('.');
    if (dotIdx > 0) {
        input.setSelectionRange(0, dotIdx);
    } else {
        input.select();
    }

    let finished = false;
    const cleanup = () => {
        activeRenameCommit = null;
        if (input.parentNode) input.parentNode.removeChild(input);
        titleSpan.hidden = false;
    };

    const commit = async (applyChanges = true) => {
        if (finished) return;
        finished = true;
        const raw = input.value;
        cleanup();
        if (!applyChanges) return;

        const cleaned = raw.trim().replace(/[\\/:*?"<>|]/g, '_').slice(0, MAX_TAB_TITLE_LEN);
        if (!cleaned) return;

        let detached = false;
        if (tab.handle && cleaned !== tab.handle.name) {
            tab.handle = null;
            tab.isModified = true;
            detached = true;
        }
        tab.title = cleaned;

        const detected = detectLanguageNameFromFilename(tab.title);
        tab.lang = detected.langName;
        tab.markdownMode = detected.isMarkdown;

        renderTabs();
        if (tab.id === appData.activeTabId) {
            await reconfigureEditorLanguage(tab.lang, tab.id);
            ensureLangOption(tab.lang);
            syncMarkdownModeUI(tab);
            updateMarkdownPreview();
        }
        saveToStorage();
        showStatus(detached
            ? tf('msg-tab-renamed-detached', { name: tab.title })
            : `${t('msg-tab-renamed')}: ${tab.title}`);
    };

    activeRenameCommit = () => commit(true);

    input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
            e.preventDefault();
            commit(true);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            commit(false);
        }
    });
    input.addEventListener('click', (e) => e.stopPropagation());
    input.addEventListener('dblclick', (e) => e.stopPropagation());
    input.addEventListener('blur', () => commit(true));
}

function renderTabs() {
    tabContainer.textContent = '';
    tabContainer.setAttribute('role', 'tablist');
    const closeLabelPrefix = t('label-close-tab', 'Close tab');

    appData.tabs.forEach((tab, index) => {
        const isActive = tab.id === appData.activeTabId;
        const tabEl = document.createElement('div');
        tabEl.className = 'tab' + (isActive ? ' active' : '') + (tab.isModified ? ' modified' : '');
        tabEl.dataset.id = tab.id;
        tabEl.setAttribute('role', 'tab');
        tabEl.setAttribute('aria-selected', isActive ? 'true' : 'false');
        tabEl.setAttribute('tabindex', isActive ? '0' : '-1');

        const displayTitle = tab.title || getDefaultTabTitle(index + 1);

        const titleSpan = document.createElement('span');
        titleSpan.className = 'tab-title';
        if (tab.readonly) titleSpan.classList.add('readonly');
        if (tab.isModified) titleSpan.classList.add('modified');
        titleSpan.textContent = displayTitle;
        titleSpan.setAttribute('title', displayTitle);

        const dirtyIndicator = document.createElement('span');
        dirtyIndicator.className = 'tab-dirty-indicator';
        dirtyIndicator.setAttribute('aria-hidden', 'true');
        dirtyIndicator.textContent = '*';

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'tab-close';
        closeBtn.dataset.id = tab.id;
        closeBtn.setAttribute('aria-label', `${closeLabelPrefix}: ${displayTitle}`);
        const closeIcon = document.createElement('i');
        closeIcon.className = 'ph ph-x';
        closeIcon.setAttribute('aria-hidden', 'true');
        closeBtn.appendChild(closeIcon);

        tabEl.appendChild(titleSpan);
        tabEl.appendChild(dirtyIndicator);
        tabEl.appendChild(closeBtn);

        // 탭 클릭 → 탭 전환 (TAB-F010)
        tabEl.addEventListener('click', (e) => {
            if (e.target.closest('.tab-close, .tab-rename-input')) return;
            switchTab(tab.id);
        });

        // 미들 클릭 → 탭 닫기 (TAB-F013)
        tabEl.addEventListener('mousedown', (e) => {
            if (e.button === 1) e.preventDefault();
        });
        tabEl.addEventListener('auxclick', (e) => {
            if (e.button === 1) {
                e.preventDefault();
                e.stopPropagation();
                requestCloseTab(tab.id);
            }
        });

        // WAI-ARIA 키보드 내비게이션 및 Shift+Alt+Arrow 순서 변경 (TAB-F002 / TAB-F014)
        tabEl.addEventListener('keydown', (e) => {
            if (e.target.closest('.tab-rename-input')) return;
            const tabEls = Array.from(tabContainer.querySelectorAll('.tab'));
            const currentPos = tabEls.indexOf(tabEl);
            if (currentPos === -1) return;
            if (e.shiftKey && e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
                e.preventDefault();
                const dir = e.key === 'ArrowRight' ? 1 : -1;
                const targetIdx = currentPos + dir;
                if (targetIdx >= 0 && targetIdx < appData.tabs.length) {
                    const [moved] = appData.tabs.splice(currentPos, 1);
                    appData.tabs.splice(targetIdx, 0, moved);
                    renderTabs();
                    saveToStorage();
                    showStatus(t('msg-tab-reordered'));
                    const refocusEl = tabContainer.querySelector(`.tab[data-id="${CSS.escape(tab.id)}"]`);
                    if (refocusEl) refocusEl.focus();
                }
                return;
            }
            if (e.key === 'ArrowRight') {
                e.preventDefault();
                tabEls[(currentPos + 1) % tabEls.length].focus();
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                tabEls[(currentPos - 1 + tabEls.length) % tabEls.length].focus();
            } else if (e.key === 'Home') {
                e.preventDefault();
                tabEls[0].focus();
            } else if (e.key === 'End') {
                e.preventDefault();
                tabEls[tabEls.length - 1].focus();
            } else if (e.key === 'Enter' || e.key === ' ') {
                if (e.target === tabEl) {
                    e.preventDefault();
                    switchTab(tab.id);
                }
            }
        });

        // 더블클릭 → 인라인 탭 이름 변경 + 구문 자동 감지 (TAB-F011)
        tabEl.addEventListener('dblclick', (e) => {
            if (e.target.closest('.tab-close, .tab-rename-input')) return;
            e.preventDefault();
            startTabRename(tab, tabEl, titleSpan);
        });

        // 탭 드래그&드롭 순서 변경 + 터치 Pointer Events 지원 (TAB-F001 / TAB-F002 / DR-11)
        const applyTabReorder = (draggedId, targetTabId, clientX, clientY) => {
            clearTabDragIndicators();
            if (!draggedId || draggedId === targetTabId) return false;
            const fromIdx = appData.tabs.findIndex((item) => item.id === draggedId);
            const toIdx = appData.tabs.findIndex((item) => item.id === targetTabId);
            if (fromIdx === -1 || toIdx === -1) return false;

            const targetEl = tabContainer.querySelector(`.tab[data-id="${CSS.escape(targetTabId)}"]`);
            const rect = targetEl ? targetEl.getBoundingClientRect() : { left: 0, width: 0 };
            const useSyntheticFallback = clientX === 0 && clientY === 0;
            const placeAfter = useSyntheticFallback ? (fromIdx < toIdx) : (rect.width > 0 ? clientX >= rect.left + rect.width / 2 : fromIdx < toIdx);
            let insertIdx = fromIdx < toIdx ? (placeAfter ? toIdx : toIdx - 1) : (placeAfter ? toIdx + 1 : toIdx);
            insertIdx = Math.max(0, Math.min(appData.tabs.length - 1, insertIdx));
            if (insertIdx === fromIdx) return false;

            const [moved] = appData.tabs.splice(fromIdx, 1);
            appData.tabs.splice(insertIdx, 0, moved);
            renderTabs();
            saveToStorage();
            showStatus(t('msg-tab-reordered'));
            return true;
        };

        let touchState = null;
        const clearTouchDrag = () => {
            if (!touchState) return;
            if (touchState.holdTimer) clearTimeout(touchState.holdTimer);
            if (touchState.active) {
                draggingTabId = null;
                tabEl.classList.remove('dragging');
                clearTabDragIndicators();
            }
            touchState = null;
        };
        tabEl.addEventListener('pointerdown', (e) => {
            if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
            if (e.target.closest('.tab-close, .tab-rename-input')) return;
            clearTouchDrag();
            const state = {
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                active: false,
                hoverTabId: null,
                holdTimer: null
            };
            state.holdTimer = setTimeout(() => {
                if (!touchState || touchState !== state) return;
                state.active = true;
                draggingTabId = tab.id;
                tabEl.classList.add('dragging');
            }, 220);
            touchState = state;
        });
        tabEl.addEventListener('pointermove', (e) => {
            if (!touchState || e.pointerId !== touchState.pointerId) return;
            if (!touchState.active) {
                if (Math.hypot(e.clientX - touchState.startX, e.clientY - touchState.startY) > 10) {
                    clearTouchDrag();
                }
                return;
            }
            e.preventDefault();
            const under = document.elementFromPoint(e.clientX, e.clientY);
            const targetEl = under ? under.closest('#tab-container .tab') : null;
            clearTabDragIndicators();
            if (targetEl && targetEl.dataset.id && targetEl.dataset.id !== tab.id) {
                const targetId = targetEl.dataset.id;
                touchState.hoverTabId = targetId;
                const rect = targetEl.getBoundingClientRect();
                const fromIdx = appData.tabs.findIndex((item) => item.id === tab.id);
                const toIdx = appData.tabs.findIndex((item) => item.id === targetId);
                const placeAfter = rect.width > 0 ? e.clientX >= rect.left + rect.width / 2 : fromIdx < toIdx;
                targetEl.classList.add(placeAfter ? 'drag-over-right' : 'drag-over-left');
            } else {
                touchState.hoverTabId = null;
            }
        });
        tabEl.addEventListener('pointerup', (e) => {
            if (!touchState || e.pointerId !== touchState.pointerId) return;
            const wasActive = touchState.active;
            const hoverId = touchState.hoverTabId;
            clearTouchDrag();
            if (!wasActive) return;
            const under = document.elementFromPoint(e.clientX, e.clientY);
            const targetEl = under ? under.closest('#tab-container .tab') : null;
            const finalTargetId = (targetEl && targetEl.dataset.id && targetEl.dataset.id !== tab.id) ? targetEl.dataset.id : hoverId;
            if (finalTargetId) {
                applyTabReorder(tab.id, finalTargetId, e.clientX, e.clientY);
            }
        });
        tabEl.addEventListener('pointercancel', clearTouchDrag);

        tabEl.setAttribute('draggable', 'true');
        tabEl.addEventListener('dragstart', (e) => {
            draggingTabId = tab.id;
            if (e.dataTransfer) {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', tab.id);
            }
            tabEl.classList.add('dragging');
        });
        tabEl.addEventListener('dragend', () => {
            draggingTabId = null;
            tabEl.classList.remove('dragging');
            clearTabDragIndicators();
        });
        tabEl.addEventListener('dragover', (e) => {
            const types = e.dataTransfer && e.dataTransfer.types ? Array.from(e.dataTransfer.types) : [];
            if (draggingTabId === null && types.includes('Files')) return;
            e.preventDefault();
            const draggedId = draggingTabId;
            if (draggedId === tab.id) {
                clearTabDragIndicators();
                return;
            }
            const rect = tabEl.getBoundingClientRect();
            const fromIdx = draggedId ? appData.tabs.findIndex((item) => item.id === draggedId) : -1;
            const toIdx = appData.tabs.findIndex((item) => item.id === tab.id);
            const useSyntheticFallback = e.clientX === 0 && e.clientY === 0 && fromIdx !== -1 && toIdx !== -1;
            const placeAfter = useSyntheticFallback ? (fromIdx < toIdx) : (rect.width > 0 ? e.clientX >= rect.left + rect.width / 2 : fromIdx < toIdx);
            clearTabDragIndicators();
            tabEl.classList.add(placeAfter ? 'drag-over-right' : 'drag-over-left');
        });
        tabEl.addEventListener('dragleave', (e) => {
            if (e.relatedTarget && tabEl.contains(e.relatedTarget)) return;
            tabEl.classList.remove('drag-over', 'drag-over-left', 'drag-over-right');
        });
        tabEl.addEventListener('drop', (e) => {
            const types = e.dataTransfer && e.dataTransfer.types ? Array.from(e.dataTransfer.types) : [];
            if (draggingTabId === null && types.includes('Files')) return;
            e.preventDefault();
            e.stopPropagation();
            const draggedId = (e.dataTransfer && e.dataTransfer.getData('text/plain')) || draggingTabId;
            draggingTabId = null;
            applyTabReorder(draggedId, tab.id, e.clientX, e.clientY);
        });

        closeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            requestCloseTab(tab.id);
        });

        tabContainer.appendChild(tabEl);
    });

    requestAnimationFrame(() => updateTabScrollButtons());
}

function switchTab(id) {
    if (id === appData.activeTabId) {
        scrollActiveTabIntoView();
        return;
    }
    if (!appData.tabs.some((tab) => tab.id === id)) return;

    saveActiveTabViewState();
    appData.activeTabId = id;

    const renderedTabs = Array.from(tabContainer.querySelectorAll('.tab'));
    if (renderedTabs.length === appData.tabs.length) {
        renderedTabs.forEach((el) => {
            const active = el.dataset.id === id;
            el.classList.toggle('active', active);
            el.setAttribute('aria-selected', active ? 'true' : 'false');
            el.setAttribute('tabindex', active ? '0' : '-1');
        });
    } else {
        renderTabs();
    }

    scrollActiveTabIntoView();
    loadActiveTabContent();
    saveToStorage();
}

let pendingCloseTabId = null;

function openConfirmModal(tabId) {
    pendingCloseTabId = tabId;
    lastFocusedBeforeConfirm = document.activeElement;
    if (confirmBackdrop) confirmBackdrop.classList.remove('hidden');
    if (confirmModal) confirmModal.classList.remove('hidden');
    const saveBtn = document.getElementById('btn-confirm-save');
    if (saveBtn) saveBtn.focus();
}

function closeConfirmModal(restoreFocus = true) {
    if (confirmBackdrop) confirmBackdrop.classList.add('hidden');
    if (confirmModal) confirmModal.classList.add('hidden');
    if (restoreFocus && lastFocusedBeforeConfirm && typeof lastFocusedBeforeConfirm.focus === 'function') {
        lastFocusedBeforeConfirm.focus();
    }
    lastFocusedBeforeConfirm = null;
}

function requestCloseTab(id) {
    if ((confirmBackdrop && !confirmBackdrop.classList.contains('hidden')) ||
        (confirmModal && !confirmModal.classList.contains('hidden'))) {
        return;
    }

    const tab = appData.tabs.find(t => t.id === id);
    if (!tab) return;

    if (tab.isModified) {
        openConfirmModal(id);
    } else {
        closeTab(id);
    }
}

function closeTab(id) {
    const tabToClose = appData.tabs.find(t => t.id === id);
    if (!tabToClose) return;

    if (tabToClose.id === appData.activeTabId) {
        saveActiveTabViewState();
    }

    const skipUndoHistory = isUntouchedEmptyDefaultTab(tabToClose);
    if (!skipUndoHistory) {
        closedTabs.push({ ...tabToClose });
        if (closedTabs.length > 20) closedTabs.shift();
    }
    tabEditorStates.delete(id);
    forcedPreviewTabIds.delete(id);

    if (appData.tabs.length === 1) {
        appData.tabs = [{
            id: createTabId(),
            title: getDefaultTabTitle(1),
            content: '',
            lang: 'Plain Text',
            markdownMode: false,
            readonly: false,
            isModified: false,
            handle: null,
            scrollTop: 0,
            previewScrollTop: 0
        }];
        appData.activeTabId = appData.tabs[0].id;
    } else {
        const index = appData.tabs.findIndex(t => t.id === id);
        appData.tabs = appData.tabs.filter(t => t.id !== id);
        if (appData.activeTabId === id) {
            appData.activeTabId = appData.tabs[Math.max(0, index - 1)].id;
        }
    }
    syncUndoTabState();
    renderTabs();
    scrollActiveTabIntoView();
    loadActiveTabContent();
    saveToStorage();
    showStatus(t('msg-tab-closed'));
}

function addTab(title = null, content = '', lang = 'Plain Text', handle = null) {
    saveActiveTabViewState();
    const defaultTitle = title || getDefaultTabTitle(appData.tabs.length + 1);
    const detected = title ? detectLanguageNameFromFilename(title) : null;
    const safeLang = detected && detected.langName !== 'Plain Text'
        ? detected.langName
        : (!lang || lang === 'text/plain' ? 'Plain Text' : lang);
    const isMd = safeLang === 'Markdown' || !!(detected && detected.isMarkdown);
    const newTab = {
        id: createTabId(),
        title: defaultTitle,
        content: content,
        lang: safeLang,
        markdownMode: isMd,
        readonly: false,
        isModified: false,
        handle: handle,
        scrollTop: 0,
        previewScrollTop: 0
    };
    appData.tabs.push(newTab);
    appData.activeTabId = newTab.id;
    renderTabs();
    scrollActiveTabIntoView();
    loadActiveTabContent();
    saveToStorage();
    if (cm) cm.focus();
    return newTab.id;
}

async function addTabsBatch(fileEntries, options = {}) {
    const { focusEditor = true } = options;
    if (!Array.isArray(fileEntries) || fileEntries.length === 0) return [];

    saveActiveTabViewState();
    const touchedIds = [];

    for (const entry of fileEntries) {
        if (!entry || typeof entry.name !== 'string') continue;

        let duplicateTab = null;
        if (entry.handle && typeof entry.handle.isSameEntry === 'function') {
            for (const existing of appData.tabs) {
                if (existing.handle && typeof existing.handle.isSameEntry === 'function') {
                    try {
                        if (await existing.handle.isSameEntry(entry.handle)) {
                            duplicateTab = existing;
                            break;
                        }
                    } catch (ignored) { }
                }
            }
        }
        if (duplicateTab) {
            appData.activeTabId = duplicateTab.id;
            touchedIds.push(duplicateTab.id);
            continue;
        }

        const detected = detectLanguageNameFromFilename(entry.name);
        const safeLang = entry.lang && entry.lang !== 'text/plain' && entry.lang !== 'Plain Text'
            ? entry.lang
            : detected.langName;
        const isMd = safeLang === 'Markdown' || detected.isMarkdown;

        if (isUntouchedEmptyDefaultTab(appData.tabs[0])) {
            const target = appData.tabs[0];
            tabEditorStates.delete(target.id);
            forcedPreviewTabIds.delete(target.id);
            target.title = entry.name.slice(0, MAX_TAB_TITLE_LEN);
            target.content = typeof entry.content === 'string' ? entry.content : '';
            target.lang = safeLang;
            target.markdownMode = isMd;
            target.readonly = false;
            target.isModified = false;
            target.handle = entry.handle || null;
            target.scrollTop = 0;
            target.previewScrollTop = 0;
            appData.activeTabId = target.id;
            touchedIds.push(target.id);
        } else {
            const newTab = {
                id: createTabId(),
                title: entry.name.slice(0, MAX_TAB_TITLE_LEN),
                content: typeof entry.content === 'string' ? entry.content : '',
                lang: safeLang,
                markdownMode: isMd,
                readonly: false,
                isModified: false,
                handle: entry.handle || null,
                scrollTop: 0,
                previewScrollTop: 0
            };
            appData.tabs.push(newTab);
            appData.activeTabId = newTab.id;
            touchedIds.push(newTab.id);
        }
    }

    if (touchedIds.length > 0) {
        renderTabs();
        scrollActiveTabIntoView();
        loadActiveTabContent();
        saveToStorage();
        if (focusEditor && cm) cm.focus();
    }
    return touchedIds;
}

function undoCloseTab() {
    if (closedTabs.length > 0) {
        saveActiveTabViewState();
        const tabToRestore = closedTabs.pop();
        if (typeof tabToRestore.markdownMode !== 'boolean') {
            tabToRestore.markdownMode = tabToRestore.lang === 'Markdown';
        }
        tabEditorStates.delete(tabToRestore.id);
        appData.tabs.push(tabToRestore);
        appData.activeTabId = tabToRestore.id;
        syncUndoTabState();
        renderTabs();
        scrollActiveTabIntoView();
        loadActiveTabContent();
        saveToStorage();
        showStatus(t('msg-tab-restored'));
    } else {
        syncUndoTabState();
        showStatus(t('msg-no-tab-restore'));
    }
}

function loadActiveTabContent() {
    window.searchLastQuery = null;
    window.searchAllMatches = [];
    const searchStatusEl = document.getElementById('search-status');
    if (searchStatusEl) searchStatusEl.textContent = '';

    const activeTab = getActiveTab();
    if (activeTab && cm) {
        const expectedContent = activeTab.content || '';
        const cached = tabEditorStates.get(activeTab.id);
        if (cached && cached.state && cached.state.doc.toString() === expectedContent) {
            cm.setState(cached.state);
        } else {
            const freshState = EditorState.create({
                doc: expectedContent,
                extensions: getEditorExtensions()
            });
            tabEditorStates.set(activeTab.id, {
                state: freshState,
                previewScrollTop: Number.isFinite(activeTab.previewScrollTop) ? activeTab.previewScrollTop : 0
            });
            cm.setState(freshState);
        }

        const rawLang = activeTab.lang || 'Plain Text';
        const lName = rawLang === 'text/plain' ? 'Plain Text' : rawLang;
        activeTab.lang = lName;
        if (typeof activeTab.markdownMode !== 'boolean') {
            activeTab.markdownMode = lName === 'Markdown';
        }

        reconfigureEditorLanguage(lName, activeTab.id);
        cm.dispatch({ effects: readOnlyConf.reconfigure(EditorState.readOnly.of(!!activeTab.readonly)) });
        cm.dispatch({ effects: wrapConf.reconfigure(appData.wordWrap ? EditorView.lineWrapping : []) });
        cm.dispatch({ effects: vimConf.reconfigure(appData.vimMode && vim ? vim() : []) });

        ensureLangOption(lName);

        if (btnReadonly) {
            btnReadonly.classList.toggle('active', !!activeTab.readonly);
        }

        applyThemeVisual(appData.theme, { rerenderMarkdown: false });
        applyFontSizeVisual(appData.fontSize);
        syncMarkdownModeUI(activeTab);
    }

    syncUndoTabState();
    updateMarkdownPreview();
    if (cm) updateStats();

    if (cm) {
        const head = cm.state.selection.main.head;
        const line = cm.state.doc.lineAt(head);
        const strLine = i18nDict[appData.uiLang]['stats-line'] || 'Ln';
        const strCol = i18nDict[appData.uiLang]['stats-col'] || 'Col';
        cursorPosEl.textContent = `${strLine}: ${line.number} | ${strCol}: ${head - line.from + 1}`;
    }

    syncDirtyVisual(appData.activeTabId, !!(activeTab && activeTab.isModified));

    if (activeTab && cm) {
        requestAnimationFrame(() => {
            if (cm && cm.scrollDOM) {
                cm.scrollDOM.scrollTop = activeTab.scrollTop || 0;
            }
            if (preview && Number.isFinite(activeTab.previewScrollTop)) {
                preview.scrollTop = activeTab.previewScrollTop;
            }
        });
    }
}

function sanitizeMermaidDirectives(code) {
    return String(code || '').replace(/%%\{[\s\S]*?\}%%/g, (directive) => {
        if (/\b(securityLevel|secure)\b/i.test(directive)) {
            return '';
        }
        return directive;
    });
}

function preprocessMermaidCJK(code) {
    const cjkPattern = /[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/;
    const processedCode = String(code || '');
    if (!cjkPattern.test(processedCode)) return processedCode;

    const firstLine = processedCode.split('\n').find((l) => {
        const tLine = l.trim();
        return tLine && !tLine.startsWith('%%');
    })?.trim() || '';
    const isXYChart = firstLine.startsWith('xychart');

    return processedCode.split('\n').map(line => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('%%')) {
            return line;
        }

        if (/^title\s+[^"]/.test(trimmed) && cjkPattern.test(trimmed) && isXYChart) {
            return line.replace(/^(\s*title\s+)(.+)$/, '$1"$2"');
        }

        if (/^[xy]-axis\s+[^"\[]/.test(trimmed) && cjkPattern.test(trimmed)) {
            if (trimmed.includes('-->')) {
                return line.replace(/^(\s*[xy]-axis\s+)([^"]+?)\s*-->\s*([^"]+)$/, '$1"$2" --> "$3"');
            }
        }

        if (/^quadrant-[1-4]\s+[^"]/.test(trimmed) && cjkPattern.test(trimmed)) {
            return line.replace(/^(\s*quadrant-[1-4]\s+)(.+)$/, '$1"$2"');
        }

        if (isXYChart && /^\s*x-axis\s+\[/.test(trimmed) && cjkPattern.test(trimmed)) {
            return line.replace(/\[([^\]]+)\]/, (m, inner) => {
                const items = inner.split(',').map(s => {
                    const v = s.trim();
                    return (v.startsWith('"') || !cjkPattern.test(v)) ? v : `"${v}"`;
                });
                return `[${items.join(', ')}]`;
            });
        }

        return line;
    }).join('\n');
}

function slugifyHeading(text) {
    return String(text || '')
        .toLowerCase()
        .trim()
        .replace(/[^\p{L}\p{N}\s-]/gu, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-') || 'section';
}

function extractSourceHeadings(docText) {
    const lines = String(docText || '').split('\n');
    const headings = [];
    const slugCounts = new Map();
    let inFence = false;
    let fenceChar = '';
    let fenceLen = 0;

    const pushHeading = (level, rawTitle, lineNum) => {
        const clean = rawTitle.replace(/\s+#+[ \t]*$/, '').trim();
        const base = slugifyHeading(clean);
        const count = slugCounts.get(base) || 0;
        slugCounts.set(base, count + 1);
        const slug = count === 0 ? base : `${base}-${count}`;
        headings.push({ level, text: clean, line: lineNum, slug });
    };

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const fenceMatch = line.match(/^[ ]{0,3}(`{3,}|~{3,})(.*)$/);
        if (!inFence && fenceMatch) {
            inFence = true;
            fenceChar = fenceMatch[1][0];
            fenceLen = fenceMatch[1].length;
            continue;
        }
        if (inFence) {
            const closeRe = new RegExp(`^[ ]{0,3}${escapeRegExp(fenceChar)}{${fenceLen},}[ \\t]*$`);
            if (closeRe.test(line)) {
                inFence = false;
                fenceChar = '';
                fenceLen = 0;
            }
            continue;
        }

        const atx = line.match(/^[ ]{0,3}(#{1,6})(?:[ \t]+(.*)|[ \t]*)$/);
        if (atx) {
            pushHeading(atx[1].length, atx[2] || '', i + 1);
            continue;
        }

        if (i > 0 && lines[i - 1].trim() !== '' && !/^[ ]{0,3}(?:>|[-*+] |\d+[.)] |```|~~~)/.test(lines[i - 1])) {
            const setext = line.match(/^[ ]{0,3}(=+|-+)[ \t]*$/);
            if (setext && !/^---+$/.test(lines[i - 1].trim())) {
                const level = setext[1][0] === '=' ? 1 : 2;
                pushHeading(level, lines[i - 1], i);
            }
        }
    }
    return headings;
}

function setMermaidCache(key, svgHtml) {
    if (mermaidSvgCache.has(key)) {
        mermaidSvgCache.delete(key);
    } else if (mermaidSvgCache.size >= MERMAID_CACHE_LIMIT) {
        const oldestKey = mermaidSvgCache.keys().next().value;
        if (oldestKey !== undefined) mermaidSvgCache.delete(oldestKey);
    }
    mermaidSvgCache.set(key, svgHtml);
}

function cleanupLeakedMermaidElements() {
    document.querySelectorAll('body > [id^="dmermaid-"], body > [id^="mermaid-svg-"], body > [id^="mermaid-print-"]')
        .forEach((el) => {
            if (!el.closest('#preview') && el.parentNode) {
                el.parentNode.removeChild(el);
            }
        });
}

function splitFencedBlocksForPreview(docText) {
    const lines = String(docText || '').split('\n');
    const segments = [];
    let buffer = [];
    let fenceBuffer = null;
    let fenceChar = '';
    let fenceLen = 0;
    let fenceInfo = '';

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!fenceBuffer) {
            const openMatch = line.match(/^[ ]{0,3}(`{3,}|~{3,})(.*)$/);
            if (openMatch) {
                if (buffer.length > 0) {
                    segments.push({ type: 'text', content: buffer.join('\n') });
                    buffer = [];
                }
                fenceChar = openMatch[1][0];
                fenceLen = openMatch[1].length;
                fenceInfo = (openMatch[2] || '').trim();
                fenceBuffer = [line];
                continue;
            }
            buffer.push(line);
        } else {
            fenceBuffer.push(line);
            const closeRe = new RegExp(`^[ ]{0,3}${escapeRegExp(fenceChar)}{${fenceLen},}[ \\t]*$`);
            if (closeRe.test(line)) {
                const isMermaid = /^mermaid(?:\s|$)/i.test(fenceInfo);
                segments.push({
                    type: isMermaid ? 'mermaid' : 'codefence',
                    content: fenceBuffer.join('\n'),
                    code: isMermaid ? fenceBuffer.slice(1, -1).join('\n').trim() : ''
                });
                fenceBuffer = null;
            }
        }
    }
    if (fenceBuffer) {
        const isMermaid = /^mermaid(?:\s|$)/i.test(fenceInfo);
        segments.push({
            type: isMermaid ? 'mermaid' : 'codefence',
            content: fenceBuffer.join('\n'),
            code: isMermaid ? fenceBuffer.slice(1).join('\n').trim() : ''
        });
    } else if (buffer.length > 0) {
        segments.push({ type: 'text', content: buffer.join('\n') });
    }
    return segments;
}

function extractMathAndCodeForPreview(docText) {
    const segments = splitFencedBlocksForPreview(docText);
    const katexItems = [];
    const mermaidBlocks = [];
    const codePhs = [];

    const rebuilt = segments.map((seg) => {
        if (seg.type === 'mermaid') {
            const idx = mermaidBlocks.length;
            mermaidBlocks.push({ idx, code: seg.code });
            return `\n<div class="mermaid-placeholder" data-mermaid-id="${idx}"></div>\n`;
        }
        if (seg.type === 'codefence') {
            const token = `<!--wb-cf-${codePhs.length}-->`;
            codePhs.push({ token, content: seg.content });
            return token;
        }

        // Non-fenced markdown segment: protect inline code spans (multi-backtick aware) and indented code
        const inlinePhs = [];
        let part = seg.content.replace(/(`+)([\s\S]*?)\1/g, (match) => {
            const token = `<!--wb-ic-${inlinePhs.length}-->`;
            inlinePhs.push({ token, content: match });
            return token;
        });
        part = part.replace(/(^|\n\n)((?: {4}|\t)[^\n]+(?:\n(?: {4}|\t)[^\n]+)*)/g, (match, prefix, block) => {
            const token = `<!--wb-ind-${inlinePhs.length}-->`;
            inlinePhs.push({ token, content: block });
            return `${prefix}${token}`;
        });

        // Preserve escaped dollar signs (\$) outside code
        part = part.replace(/\\\$/g, WEBMEMO_ESC_DOLLAR_TOKEN);

        // Extract block math $$...$$ (blockquote > prefix stripped inside formula)
        part = part.replace(/\$\$([\s\S]*?)\$\$/g, (match, rawFormula) => {
            const formula = rawFormula.replace(/^[ \t]*>[ \t]?/gm, '').trim();
            const idx = katexItems.length;
            katexItems.push({ idx, formula, displayMode: true });
            return `<div class="katex-placeholder" data-katex-block="${idx}"></div>`;
        });

        // Extract inline math $...$ (MD-F008: allow line-wrapped math without blank lines; exclude currency patterns like $10 and $20 or $10\n$20)
        part = part.replace(/\$(?!\s)((?:[^$\n]|(?:\n(?!\s*\n)))*?\S)\$(?!\d)/g, (match, rawFormula) => {
            const formula = rawFormula.replace(/\r?\n/g, ' ').trim();
            if (!formula) return match;
            if (/\n/.test(rawFormula) && /^\d+(?:[.,]\d+)?(?:\s|\n)/.test(rawFormula)) {
                return match;
            }
            const idx = katexItems.length;
            katexItems.push({ idx, formula, displayMode: false });
            return `<span class="katex-inline-placeholder" data-katex-inline="${idx}"></span>`;
        });

        for (let i = inlinePhs.length - 1; i >= 0; i--) {
            part = part.replace(inlinePhs[i].token, () => inlinePhs[i].content);
        }
        return part;
    }).join('\n');

    let finalMarkdown = rebuilt;
    for (let i = codePhs.length - 1; i >= 0; i--) {
        finalMarkdown = finalMarkdown.replace(codePhs[i].token, () => codePhs[i].content);
    }

    return { markdownText: finalMarkdown, katexItems, mermaidBlocks };
}

function restoreEscapedDollarsInDom(rootEl) {
    if (!rootEl || typeof document.createTreeWalker !== 'function') return;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
        if (node.nodeValue && node.nodeValue.includes(WEBMEMO_ESC_DOLLAR_TOKEN)) {
            node.nodeValue = node.nodeValue.split(WEBMEMO_ESC_DOLLAR_TOKEN).join('$');
        }
    }
}

function getCleanHeadingText(headingEl) {
    const clone = headingEl.cloneNode(true);
    clone.querySelectorAll('.katex-mathml, annotation').forEach((n) => n.remove());
    return clone.textContent.trim();
}

function updateActiveTocItem() {
    if (!tocEl || tocEl.classList.contains('hidden')) return;
    const headings = Array.from(preview.querySelectorAll('h1, h2, h3, h4, h5, h6'));
    const tocButtons = Array.from(tocEl.querySelectorAll('.md-toc-item'));
    if (headings.length === 0 || tocButtons.length === 0) return;

    const scrollTop = preview.scrollTop + 28;
    let activeIdx = 0;
    for (let i = 0; i < headings.length; i++) {
        let top = 0;
        let el = headings[i];
        while (el && el !== preview) {
            top += el.offsetTop;
            el = el.offsetParent;
        }
        if (top <= scrollTop) {
            activeIdx = i;
        } else {
            break;
        }
    }
    tocButtons.forEach((btn, idx) => {
        btn.classList.toggle('active', idx === activeIdx);
    });
}

// [v3.0.0 패치] 렌더링 버전 토큰 (레이스 컨디션 방지) 및 Mermaid 직렬화 큐
let renderToken = 0;
let mermaidRenderQueue = Promise.resolve();

function enqueueMermaidTask(taskFn) {
    const run = mermaidRenderQueue.then(taskFn, taskFn);
    mermaidRenderQueue = run.catch(() => { });
    return run;
}

// [5차 감사 3] 마크다운 프리뷰 갱신 함수
async function updateMarkdownPreview() {
    const currentToken = ++renderToken;
    const activeTab = getActiveTab();

    if (appData.markdownMode) {
        const docText = cm ? (cm.state.doc.toString() || '') : '';
        const prevScrollTop = preview.scrollTop;

        if (docText.length > MAX_PREVIEW_CHARS && !(activeTab && forcedPreviewTabIds.has(activeTab.id))) {
            preview.textContent = '';
            const warnBox = document.createElement('div');
            warnBox.className = 'preview-large-warning';
            const warnMsg = document.createElement('span');
            warnMsg.textContent = t('msg-preview-too-large');
            const forceBtn = document.createElement('button');
            forceBtn.type = 'button';
            forceBtn.id = 'btn-force-preview';
            forceBtn.className = 'recovery-btn';
            forceBtn.textContent = t('btn-force-preview', 'Preview Anyway');
            forceBtn.addEventListener('click', () => {
                if (activeTab) {
                    forcedPreviewTabIds.add(activeTab.id);
                    updateMarkdownPreview();
                }
            });
            warnBox.appendChild(warnMsg);
            warnBox.appendChild(forceBtn);
            preview.appendChild(warnBox);
            syncTocVisibility(false);
            return;
        }

        const { markdownText, katexItems, mermaidBlocks } = extractMathAndCodeForPreview(docText);

        // marked 파싱 → DOMPurify 1차 살균 (SEC-F009: id 미허용 + SANITIZE_NAMED_PROPS + user CSS 차단)
        const parsedHtml = marked.parse(markdownText);
        preview.innerHTML = DOMPurify.sanitize(parsedHtml, {
            ADD_TAGS: ['div', 'span', 'input'],
            ADD_ATTR: ['class', 'data-katex-block', 'data-katex-inline', 'data-mermaid-id', 'type', 'checked', 'disabled'],
            FORBID_TAGS: ['style'],
            FORBID_ATTR: ['style'],
            SANITIZE_NAMED_PROPS: true
        });
        restoreEscapedDollarsInDom(preview);

        // Mermaid 렌더링 (strict 모드 + 지시어 제거 + LRU 캐시 + DOM 누수 정리)
        if (mermaidBlocks.length > 0 && typeof mermaid !== 'undefined') {
            const isDark = ['dark', 'monokai', 'solarized-dark'].includes(appData.theme);
            const activeThemeKey = isDark ? 'dark' : 'default';

            for (const block of mermaidBlocks) {
                const placeholder = preview.querySelector(`[data-mermaid-id="${block.idx}"]`);
                if (!placeholder) continue;
                try {
                    const directiveSafe = sanitizeMermaidDirectives(block.code);
                    const processedCode = preprocessMermaidCJK(directiveSafe);
                    const cacheKey = `${activeThemeKey}:${processedCode}`;
                    let sanitizedSvg = mermaidSvgCache.get(cacheKey);
                    if (!sanitizedSvg) {
                        sanitizedSvg = await enqueueMermaidTask(async () => {
                            if (currentToken !== renderToken) return null;
                            try {
                                configureMermaidForTheme(appData.theme);
                                const renderId = `mermaid-svg-${currentToken}-${block.idx}`;
                                const { svg } = await mermaid.render(renderId, processedCode);
                                const clean = DOMPurify.sanitize(svg, {
                                    USE_PROFILES: { html: true, svg: true, svgFilters: true },
                                    FORBID_TAGS: ['script', 'iframe', 'object', 'embed']
                                });
                                setMermaidCache(cacheKey, clean);
                                return clean;
                            } finally {
                                cleanupLeakedMermaidElements();
                            }
                        });
                    } else {
                        setMermaidCache(cacheKey, sanitizedSvg);
                    }
                    if (!sanitizedSvg || currentToken !== renderToken) return;

                    // 다크 테마 인쇄용 light SVG 사전 캐시 (MD-F003)
                    if (isDark && !mermaidSvgCache.has(`default:${processedCode}`)) {
                        await enqueueMermaidTask(async () => {
                            if (currentToken !== renderToken) return;
                            try {
                                configureMermaidForTheme('white');
                                const { svg: printSvgRaw } = await mermaid.render(`mermaid-print-${currentToken}-${block.idx}`, processedCode);
                                const sanitizedPrintSvg = DOMPurify.sanitize(printSvgRaw, {
                                    USE_PROFILES: { html: true, svg: true, svgFilters: true },
                                    FORBID_TAGS: ['script', 'iframe', 'object', 'embed']
                                });
                                setMermaidCache(`default:${processedCode}`, sanitizedPrintSvg);
                            } catch (ignored) {
                            } finally {
                                cleanupLeakedMermaidElements();
                                configureMermaidForTheme(appData.theme);
                            }
                        });
                    }

                    if (currentToken !== renderToken) return;
                    placeholder.innerHTML = sanitizedSvg;
                    placeholder.dataset.mermaidCacheKey = processedCode;
                    placeholder.classList.add('mermaid-rendered');
                } catch (err) {
                    if (currentToken !== renderToken) return;
                    const errDiv = document.createElement('div');
                    errDiv.className = 'mermaid-error';
                    errDiv.textContent = `${t('msg-mermaid-error')} ${err && err.message ? err.message : String(err)}`;
                    placeholder.textContent = '';
                    placeholder.appendChild(errDiv);
                }
            }
        }

        if (currentToken !== renderToken) return;

        // KaTeX 블록 & 인라인 수식 복원 (trust: false + annotation 허용 + DOMPurify 살균)
        if (katexItems.length > 0 && typeof katex !== 'undefined') {
            for (const item of katexItems) {
                const attr = item.displayMode ? 'data-katex-block' : 'data-katex-inline';
                const placeholder = preview.querySelector(`[${attr}="${item.idx}"]`);
                if (!placeholder) continue;
                try {
                    const renderedMath = katex.renderToString(item.formula, {
                        displayMode: item.displayMode,
                        throwOnError: false,
                        trust: false
                    });
                    const sanitizedMath = DOMPurify.sanitize(renderedMath, {
                        USE_PROFILES: { html: true, mathMl: true, svg: true },
                        ADD_TAGS: ['annotation'],
                        ADD_ATTR: ['encoding']
                    });
                    const wrapper = document.createElement(item.displayMode ? 'div' : 'span');
                    wrapper.innerHTML = sanitizedMath;
                    placeholder.replaceWith(...wrapper.childNodes);
                } catch (e) {
                    const errEl = document.createElement(item.displayMode ? 'div' : 'span');
                    errEl.className = 'katex-error';
                    errEl.textContent = `${t('msg-katex-error')} ${e && e.message ? e.message : String(e)}`;
                    placeholder.replaceWith(errEl);
                }
            }
        }

        // Floating TOC 생성 (DOM API 전용 + button 요소 + sourceLine 정확 매핑)
        const headings = preview.querySelectorAll('h1, h2, h3, h4, h5, h6');
        const sourceHeadings = extractSourceHeadings(docText);
        if (tocEl && headings.length > 0) {
            tocEl.textContent = '';
            const tocTitle = document.createElement('div');
            tocTitle.className = 'md-toc-title';
            tocTitle.textContent = `📑 ${t('toc-title', '목차')}`;
            tocEl.appendChild(tocTitle);

            headings.forEach((h, idx) => {
                const level = parseInt(h.tagName[1], 10);
                const cleanText = getCleanHeadingText(h);
                const srcInfo = sourceHeadings[idx];
                h.dataset.headingSlug = srcInfo ? srcInfo.slug : slugifyHeading(cleanText);

                const item = document.createElement('button');
                item.type = 'button';
                item.className = 'md-toc-item md-toc-h' + level;
                item.textContent = cleanText;
                item.title = cleanText;
                item.dataset.tocIdx = String(idx);
                if (srcInfo) {
                    item.dataset.sourceLine = String(srcInfo.line);
                }
                tocEl.appendChild(item);
            });
            syncTocVisibility(true);
            updateActiveTocItem();
        } else {
            if (tocEl) tocEl.textContent = '';
            syncTocVisibility(false);
        }

        preview.scrollTop = prevScrollTop;
    } else {
        syncTocVisibility(false);
    }
}

let statusTimeout;
function showStatus(msg) {
    statusMsgEl.textContent = msg;
    clearTimeout(statusTimeout);
    statusTimeout = setTimeout(() => {
        const readyMsg = (i18nDict[appData.uiLang] && i18nDict[appData.uiLang]['status-ready']) || 'Ready';
        statusMsgEl.textContent = readyMsg;
    }, 2000);
}

// Native File System API Operations
const fileOptions = {
    types: [
        {
            description: 'Text Files',
            accept: {
                'text/plain': ['.txt', '.md', '.json', '.js', '.html', '.css', '.py', '.c', '.cpp', '.rs', '.cs', '.java', '.sql']
            },
        },
    ],
};

async function handleOpenFile() {
    try {
        if (window.showOpenFilePicker) {
            const handles = await window.showOpenFilePicker({ ...fileOptions, multiple: true });
            const entries = [];
            for (const handle of handles) {
                const file = await handle.getFile();
                const content = await file.text();
                entries.push({ name: file.name, content, handle });
            }
            if (entries.length > 0) {
                await addTabsBatch(entries);
                showStatus(t('msg-file-opened'));
            }
        } else {
            const input = document.createElement('input');
            input.type = 'file';
            input.multiple = true;
            input.accept = '.txt,.md,.json,.js,.html,.css,.py,.c,.cpp,.rs,.cs,.java,.sql';
            input.onchange = async (e) => {
                const files = Array.from(e.target.files || []);
                if (files.length === 0) return;
                const entries = await Promise.all(files.map(async (file) => ({
                    name: file.name,
                    content: await file.text(),
                    handle: null
                })));
                await addTabsBatch(entries);
                showStatus(t('msg-file-opened'));
            };
            input.click();
        }
    } catch (err) {
        if (err.name !== 'AbortError') {
            console.error('File open error:', err);
            showStatus(t('status-error'));
        }
    }
}

async function handleSaveFile(saveAs = false) {
    const activeTab = getActiveTab();
    if (!activeTab) return false;
    if (activeTab.readonly) {
        showStatus(t('msg-readonly-locked'));
        return false;
    }

    clearTimeout(window.saveTimer);
    window.saveTimer = null;

    try {
        let suggestedName = activeTab.title;
        if (isDefaultTabTitle(suggestedName)) {
            const newName = prompt(t('prompt-save-name', 'Enter file name (syntax coloring will apply):'), "untitled.txt");
            if (newName && newName.trim() !== '') {
                suggestedName = newName.trim().replace(/[\\/:*?"<>|]/g, '_');
                activeTab.title = suggestedName;
                renderTabs();
                autoDetectSyntax(suggestedName, { skipSave: true });
            } else {
                return false; // Cancelled
            }
        }

        if (window.showSaveFilePicker) {
            let handle = activeTab.handle;
            if (handle && typeof handle.queryPermission !== 'function') {
                handle = null;
                activeTab.handle = null;
            }

            if (handle && !saveAs) {
                const opts = { mode: 'readwrite' };
                if ((await handle.queryPermission(opts)) !== 'granted') {
                    if ((await handle.requestPermission(opts)) !== 'granted') {
                        throw new Error('Permission denied by user');
                    }
                }
            }

            if (!handle || saveAs) {
                const pickerName = isDefaultTabTitle(activeTab.title) ? "untitled.txt" : activeTab.title;
                handle = await window.showSaveFilePicker({
                    ...fileOptions,
                    suggestedName: pickerName
                });
                activeTab.handle = handle;
                activeTab.title = handle.name;
            }

            const writable = await handle.createWritable();
            await writable.write(activeTab.content);
            await writable.close();

            activeTab.isModified = false;
            syncDirtyVisual(activeTab.id, false);
            await autoDetectSyntax(handle.name, { skipSave: true });

            renderTabs();
            await saveToStorage();
            showStatus(t('msg-file-saved'));
            return true;
        } else {
            const downloadName = isDefaultTabTitle(activeTab.title) ? "untitled.txt" : activeTab.title;
            runtimeAdapters.downloadAdapter.downloadBlob(activeTab.content, downloadName, 'text/plain');

            activeTab.isModified = false;
            syncDirtyVisual(activeTab.id, false);

            await saveToStorage();
            showStatus(t('msg-file-downloaded'));
            return true;
        }
    } catch (err) {
        if (err.name !== 'AbortError') {
            console.error('File save error:', err);
            showStatus(t('msg-file-save-failed'));
        }
        return false;
    }
}

// Workspace JSON Downloader
function downloadFile(content, extension, mimeType, suggestedTitle) {
    runtimeAdapters.downloadAdapter.downloadBlob(content, `${suggestedTitle}.${extension}`, mimeType);
}

function backupWorkspace() {
    const dateStr = new Date().toISOString().slice(0, 10);
    const dataToBackup = buildPersistableState(true);
    downloadFile(JSON.stringify(dataToBackup, null, 2), 'json', 'application/json', `webmemo_ws_${dateStr}`);
    showStatus(t('msg-backup-done'));
}

// Setup Event Listeners
function setupEventListeners() {
    if (!lifecycleListenersBound) {
        lifecycleListenersBound = true;
        document.addEventListener('visibilitychange', () => {
            if (runtimeAdapters.lifecycleAdapter.getVisibilityState() === 'hidden') {
                flushPendingSave();
            } else {
                Promise.resolve(runtimeAdapters.storageAdapter.ready()).catch(() => runtimeAdapters.storageAdapter.reset());
                if (pendingEmergencyOffer) {
                    showRecoveryBanner();
                }
            }
        });
        window.addEventListener('pagehide', () => {
            flushPendingSave();
        });
        document.addEventListener('freeze', () => {
            flushPendingSave();
        });
        document.addEventListener('resume', () => {
            Promise.resolve(runtimeAdapters.storageAdapter.ready()).catch(() => runtimeAdapters.storageAdapter.reset());
            if (pendingEmergencyOffer && runtimeAdapters.lifecycleAdapter.getVisibilityState() === 'visible') {
                showRecoveryBanner();
            }
        });
    }

    if (eventListenersBound) return;
    eventListenersBound = true;

    btnAddTab.addEventListener('click', () => addTab());
    btnUndoTab.addEventListener('click', undoCloseTab);

    if (tabContainer) {
        tabContainer.addEventListener('scroll', () => updateTabScrollButtons());
        tabContainer.addEventListener('wheel', (e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                tabContainer.scrollLeft += e.deltaY;
                e.preventDefault();
                updateTabScrollButtons();
            }
        }, { passive: false });
    }
    if (btnTabScrollLeft) {
        btnTabScrollLeft.addEventListener('click', () => {
            tabContainer.scrollBy({ left: -180, behavior: 'smooth' });
        });
    }
    if (btnTabScrollRight) {
        btnTabScrollRight.addEventListener('click', () => {
            tabContainer.scrollBy({ left: 180, behavior: 'smooth' });
        });
    }

    // Recovery banner buttons
    const btnRecoveryRetry = document.getElementById('btn-recovery-retry');
    const btnRecoveryDownload = document.getElementById('btn-recovery-download');
    const btnRecoveryDismiss = document.getElementById('btn-recovery-dismiss');
    if (btnRecoveryRetry) {
        btnRecoveryRetry.addEventListener('click', () => enqueueSave());
    }
    if (btnRecoveryDownload) {
        btnRecoveryDownload.addEventListener('click', () => downloadEmergencyBackupManual());
    }
    if (btnRecoveryDismiss) {
        btnRecoveryDismiss.addEventListener('click', () => {
            pendingEmergencyOffer = false;
            hideRecoveryBanner();
        });
    }

    // Zoom
    document.getElementById('btn-zoom-in').addEventListener('click', () => setFontSize(appData.fontSize + 2));
    document.getElementById('btn-zoom-out').addEventListener('click', () => setFontSize(appData.fontSize - 2));

    // Zen Mode (Fullscreen API + CSS fallback)
    document.getElementById('btn-zen').addEventListener('click', () => {
        const entering = !document.body.classList.contains('zen-mode');
        if (entering) {
            document.body.classList.add('zen-mode');
            if (document.documentElement.requestFullscreen) {
                Promise.resolve(document.documentElement.requestFullscreen()).catch(() => { });
            }
            showStatus(t('msg-zen-toggle'));
        } else {
            document.body.classList.remove('zen-mode');
            if (document.fullscreenElement && document.exitFullscreen) {
                Promise.resolve(document.exitFullscreen()).catch(() => { });
            }
            showStatus(t('msg-zen-exit'));
        }
    });

    // Theme Selector
    themeSelect.addEventListener('change', (e) => setTheme(e.target.value));

    // Language Selector (ReadOnly guard + per-tab markdownMode synced)
    langSelect.addEventListener('change', async (e) => {
        const activeTab = getActiveTab();
        if (activeTab) {
            if (activeTab.readonly) {
                langSelect.value = activeTab.lang || 'Plain Text';
                showStatus(t('msg-readonly-locked'));
                return;
            }
            activeTab.lang = e.target.value;
            activeTab.markdownMode = activeTab.lang === 'Markdown';
            await reconfigureEditorLanguage(activeTab.lang, activeTab.id);
            syncMarkdownModeUI(activeTab);
            updateMarkdownPreview();
            saveToStorage();
            showStatus(tf('msg-lang-changed', { lang: e.target.options[e.target.selectedIndex].text }));
        }
    });

    // UI Language Selector (i18n)
    const uiLangSelect = document.getElementById('ui-lang-select');
    if (uiLangSelect) {
        uiLangSelect.addEventListener('change', (e) => {
            applyLanguage(e.target.value);
            saveToStorage();
            showStatus(t('status-ready'));
        });
    }

    // Markdown Toggle (per-tab markdownMode)
    btnMarkdown.addEventListener('click', () => {
        const activeTab = getActiveTab();
        const nextMode = !(activeTab ? activeTab.markdownMode : appData.markdownMode);
        if (activeTab) {
            activeTab.markdownMode = nextMode;
        }
        syncMarkdownModeUI(activeTab || { markdownMode: nextMode });
        updateMarkdownPreview();
        saveToStorage();
    });

    // TOC Toggle & Desktop Panel Resizer (MD-F002)
    if (btnTocToggle) {
        btnTocToggle.addEventListener('click', () => {
            userTocOpen = !userTocOpen;
            const hasHeadings = !!(tocEl && tocEl.querySelectorAll('.md-toc-item').length > 0);
            syncTocVisibility(hasHeadings);
        });
    }

    if (panelResizer) {
        let isResizing = false;
        panelResizer.addEventListener('mousedown', (e) => {
            if (!appData.markdownMode || window.innerWidth <= 768) return;
            e.preventDefault();
            isResizing = true;
            document.body.style.cursor = 'col-resize';
        });
        document.addEventListener('mousemove', (e) => {
            if (!isResizing) return;
            const contentAreaEl = document.getElementById('content-area');
            if (!contentAreaEl) return;
            const rect = contentAreaEl.getBoundingClientRect();
            const tocWidth = (tocEl && !tocEl.classList.contains('hidden')) ? tocEl.offsetWidth : 0;
            const availableWidth = Math.max(200, rect.width - tocWidth);
            const rawPct = ((e.clientX - rect.left) / availableWidth) * 100;
            editorSplitPercent = Math.min(80, Math.max(20, Math.round(rawPct * 10) / 10));
            applySplitLayout();
        });
        document.addEventListener('mouseup', () => {
            if (isResizing) {
                isResizing = false;
                document.body.style.cursor = '';
            }
        });
        panelResizer.addEventListener('keydown', (e) => {
            if (!appData.markdownMode || window.innerWidth <= 768) return;
            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                editorSplitPercent = Math.max(20, editorSplitPercent - 2);
                applySplitLayout();
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                editorSplitPercent = Math.min(80, editorSplitPercent + 2);
                applySplitLayout();
            }
        });
    }

    if (preview) {
        preview.addEventListener('click', (e) => {
            const link = e.target.closest('a');
            if (!link) return;
            const href = (link.getAttribute('href') || '').trim();
            if (href.startsWith('#')) {
                e.preventDefault();
                let targetSlug = '';
                try {
                    targetSlug = decodeURIComponent(href.slice(1)).toLowerCase();
                } catch (ignored) {
                    targetSlug = href.slice(1).toLowerCase();
                }
                if (!targetSlug) return;
                const heading = Array.from(preview.querySelectorAll('h1, h2, h3, h4, h5, h6'))
                    .find((h) => (h.dataset.headingSlug || '').toLowerCase() === targetSlug);
                if (heading) {
                    let top = 0;
                    let el = heading;
                    while (el && el !== preview) {
                        top += el.offsetTop;
                        el = el.offsetParent;
                    }
                    preview.scrollTo({ top: Math.max(0, top - 16), behavior: 'smooth' });
                }
            }
        });

        let tocScrollRaf = 0;
        preview.addEventListener('scroll', () => {
            if (tocScrollRaf) return;
            tocScrollRaf = requestAnimationFrame(() => {
                tocScrollRaf = 0;
                updateActiveTocItem();
            });
        });
    }

    // [v2.4.0] Word Wrap 슬라이딩 토글 스위치 이벤트 핸들러
    const toggleWordwrap = document.getElementById('toggle-wordwrap');
    if (toggleWordwrap) {
        toggleWordwrap.addEventListener('change', (e) => {
            appData.wordWrap = e.target.checked;
            cm.dispatch({
                effects: wrapConf.reconfigure(
                    appData.wordWrap ? EditorView.lineWrapping : []
                )
            });
            saveToStorage();
            const statusMsg = appData.wordWrap
                ? t('label-wordwrap', 'Wrap') + ' ON'
                : t('label-wordwrap', 'Wrap') + ' OFF';
            showStatus(statusMsg);
        });
    }

    // [v2.8.0] Vim 모드 슬라이딩 토글 스위치 이벤트 핸들러
    const toggleVim = document.getElementById('toggle-vim');
    if (toggleVim) {
        toggleVim.checked = !!appData.vimMode;
        toggleVim.addEventListener('change', (e) => {
            appData.vimMode = e.target.checked;
            cm.dispatch({
                effects: vimConf.reconfigure(
                    appData.vimMode ? vim() : []
                )
            });
            saveToStorage();
            showStatus(appData.vimMode ? t('msg-vim-on') : t('msg-vim-off'));
        });
    }

    // [v2.7.0 패치 + MD-F007] TOC 이벤트 위임 (sourceLine 기반 정확 이동)
    if (tocEl) {
        tocEl.addEventListener('click', (e) => {
            const item = e.target.closest('.md-toc-item');
            if (!item) return;
            const idx = parseInt(item.dataset.tocIdx, 10);
            const headings = preview.querySelectorAll('h1, h2, h3, h4, h5, h6');
            if (headings[idx]) {
                let top = 0;
                let el = headings[idx];
                while (el && el !== preview) {
                    top += el.offsetTop;
                    el = el.offsetParent;
                }
                preview.scrollTo({ top: Math.max(0, top - 16), behavior: 'smooth' });

                const sourceLine = parseInt(item.dataset.sourceLine || '0', 10);
                if (cm && sourceLine > 0 && sourceLine <= cm.state.doc.lines) {
                    const pos = cm.state.doc.line(sourceLine).from;
                    cm.dispatch({ selection: { anchor: pos }, scrollIntoView: true });
                }
            }
            if (window.innerWidth <= 768) {
                userTocOpen = false;
                syncTocVisibility(true);
            }
        });
    }

    // Toolbar Basic Action
    document.getElementById('btn-new').addEventListener('click', () => addTab());
    document.getElementById('btn-save').addEventListener('click', () => handleSaveFile(false));
    document.getElementById('btn-save-as').addEventListener('click', () => handleSaveFile(true));
    document.getElementById('btn-open').addEventListener('click', handleOpenFile);

    // Backup & Restore (Schema-validated + size bound SEC-F011 + async initApp)
    document.getElementById('btn-backup').addEventListener('click', backupWorkspace);
    document.getElementById('btn-restore').addEventListener('click', () => restoreInput.click());
    restoreInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (file.size > MAX_RESTORE_FILE_BYTES) {
            alert(t('msg-restore-too-large'));
            e.target.value = '';
            return;
        }
        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const parsed = JSON.parse(event.target.result);
                const sanitized = sanitizeWorkspaceData(parsed, { preserveHandles: false, requireTabs: true });

                const hasProtectedTabs = appData.tabs.some((tab) => tab.readonly || tab.isModified);
                if (hasProtectedTabs) {
                    const confirmed = runtimeAdapters.confirmAdapter.confirm(t('confirm-restore'));
                    if (!confirmed) return;
                }

                appData = sanitized;
                tabEditorStates.clear();
                forcedPreviewTabIds.clear();
                await saveToStorage();

                if (cm) cm.destroy();
                editorTextarea.value = '';
                closedTabs = [];
                await initApp({ skipStorageLoad: true });

                showStatus(t('msg-backup-restored'));
            } catch (err) {
                alert(t('msg-backup-invalid'));
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    });

    // Print
    document.getElementById('btn-print').addEventListener('click', () => window.print());

    // Editor Commands (Cut, Copy, Paste, Undo, Redo, Search)
    document.getElementById('btn-undo').addEventListener('click', () => {
        const activeTab = appData.tabs.find(t => t.id === appData.activeTabId);
        if (activeTab && activeTab.readonly) { showStatus(t('msg-readonly-locked')); return; }
        undo(cm);
    });
    document.getElementById('btn-redo').addEventListener('click', () => {
        const activeTab = appData.tabs.find(t => t.id === appData.activeTabId);
        if (activeTab && activeTab.readonly) { showStatus(t('msg-readonly-locked')); return; }
        redo(cm);
    });

    document.getElementById('btn-search').addEventListener('click', () => {
        const searchModal = document.getElementById('search-modal');
        const searchInput = document.getElementById('search-input');
        searchModal.classList.remove('hidden');
        searchInput.focus();
        searchInput.select();
    });

    document.getElementById('btn-cut').addEventListener('click', () => {
        const activeTab = appData.tabs.find(t => t.id === appData.activeTabId);
        if (activeTab && activeTab.readonly) { showStatus(t('msg-readonly-locked')); return; }
        const selection = cm.state.sliceDoc(cm.state.selection.main.from, cm.state.selection.main.to);
        if (selection) {
            navigator.clipboard.writeText(selection).then(() => {
                cm.dispatch(cm.state.replaceSelection(''));
                showStatus(t('msg-cut-done'));
            }).catch(() => showStatus(t('msg-clipboard-denied')));
        }
    });

    document.getElementById('btn-copy').addEventListener('click', () => {
        const selection = cm.state.sliceDoc(cm.state.selection.main.from, cm.state.selection.main.to);
        if (selection) {
            navigator.clipboard.writeText(selection).then(() => showStatus(t('msg-copy-done')))
                .catch(() => showStatus(t('msg-clipboard-denied')));
        }
    });

    document.getElementById('btn-paste').addEventListener('click', () => {
        const activeTab = appData.tabs.find(t => t.id === appData.activeTabId);
        if (activeTab && activeTab.readonly) { showStatus(t('msg-readonly-locked')); return; }
        navigator.clipboard.readText().then(text => {
            if (text) {
                cm.dispatch(cm.state.replaceSelection(text));
                showStatus(t('msg-paste-done'));
            }
        }).catch(() => showStatus(t('msg-clipboard-denied')));
    });

    document.getElementById('btn-copy-all').addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(cm.state.doc.toString());
            showStatus(t('msg-clipboard-copied'));
        } catch (e) {
            showStatus(t('msg-clipboard-denied'));
        }
    });

    // Readonly Lock
    btnReadonly.addEventListener('click', () => {
        const activeTab = appData.tabs.find(t => t.id === appData.activeTabId);
        if (activeTab) {
            activeTab.readonly = !activeTab.readonly;
            cm.dispatch({ effects: readOnlyConf.reconfigure(EditorState.readOnly.of(!!activeTab.readonly)) });
            btnReadonly.classList.toggle('active', !!activeTab.readonly);
            renderTabs();
            saveToStorage();
            showStatus(activeTab.readonly ? t('msg-readonly-locked') : t('status-ready'));
        }
    });

    // Keyboard Shortcuts Override
    document.addEventListener('keydown', (e) => {
        const modKey = e.ctrlKey || e.metaKey;
        const confirmOpen = confirmModal && !confirmModal.classList.contains('hidden');
        if (confirmOpen) {
            if (e.key === 'Escape') {
                e.preventDefault();
                pendingCloseTabId = null;
                closeConfirmModal(true);
                return;
            }
            if (e.key === 'Tab') {
                const buttons = Array.from(confirmModal.querySelectorAll('button:not(:disabled)'));
                if (buttons.length > 0) {
                    const first = buttons[0];
                    const last = buttons[buttons.length - 1];
                    if (e.shiftKey && document.activeElement === first) {
                        e.preventDefault();
                        last.focus();
                    } else if (!e.shiftKey && document.activeElement === last) {
                        e.preventDefault();
                        first.focus();
                    }
                }
                return;
            }
        }

        if (e.key === 'Escape' && document.body.classList.contains('zen-mode')) {
            const searchModal = document.getElementById('search-modal');
            if ((searchModal && !searchModal.classList.contains('hidden')) || confirmOpen) {
                return;
            }
            document.body.classList.remove('zen-mode');
            if (document.fullscreenElement && document.exitFullscreen) {
                Promise.resolve(document.exitFullscreen()).catch(() => { });
            }
            showStatus(t('msg-zen-exit'));
            return;
        }
        if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'w') {
            e.preventDefault();
            requestCloseTab(appData.activeTabId);
            return;
        }
        const isStandalonePwa = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
        if (modKey && isStandalonePwa && !e.shiftKey && e.key.toLowerCase() === 'w') {
            e.preventDefault();
            requestCloseTab(appData.activeTabId);
            return;
        }
        if (modKey && e.shiftKey && e.key.toLowerCase() === 't') {
            e.preventDefault();
            undoCloseTab();
        } else if (modKey && e.shiftKey && e.key.toLowerCase() === 's') {
            e.preventDefault();
            handleSaveFile(true);
        } else if (e.key === 'F11') {
            e.preventDefault();
            document.getElementById('btn-zen').click();
        } else if (modKey && (e.key === 'PageDown' || e.key === 'PageUp')) {
            e.preventDefault();
            const currentIdx = appData.tabs.findIndex(t => t.id === appData.activeTabId);
            if (appData.tabs.length > 1) {
                const nextIdx = e.key === 'PageUp'
                    ? (currentIdx - 1 + appData.tabs.length) % appData.tabs.length
                    : (currentIdx + 1) % appData.tabs.length;
                switchTab(appData.tabs[nextIdx].id);
            }
        } else if (modKey) {
            switch (e.key.toLowerCase()) {
                case 's': e.preventDefault(); handleSaveFile(false); break;
                case 'n': e.preventDefault(); addTab(); break;
                case 'o': e.preventDefault(); handleOpenFile(); break;
                case 'm': e.preventDefault(); btnMarkdown.click(); break;
                case 'p': e.preventDefault(); window.print(); break;
                case '=':
                case '+': e.preventDefault(); setFontSize(appData.fontSize + 2); break;
                case '-':
                case '_': e.preventDefault(); setFontSize(appData.fontSize - 2); break;
            }
        }
    });

    window.addEventListener('resize', () => {
        updateTabScrollButtons();
    });

    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement && document.body.classList.contains('zen-mode')) {
            document.body.classList.remove('zen-mode');
            showStatus(t('msg-zen-exit'));
        }
    });

    let printTemporaryPlainFallback = false;
    window.addEventListener('beforeprint', () => {
        const activeTab = getActiveTab();
        const docText = cm ? cm.state.doc.toString() : '';
        const isLargeUnforced = appData.markdownMode && docText.length > MAX_PREVIEW_CHARS && !(activeTab && forcedPreviewTabIds.has(activeTab.id));
        if (!appData.markdownMode || isLargeUnforced) {
            printTemporaryPlainFallback = true;
            preview.classList.remove('hidden');
            const pre = document.createElement('pre');
            pre.className = 'print-plain-fallback';
            pre.textContent = docText;
            preview.textContent = '';
            preview.appendChild(pre);
            return;
        }
        printTemporaryPlainFallback = false;
        if (['dark', 'monokai', 'solarized-dark'].includes(appData.theme)) {
            preview.querySelectorAll('.mermaid-rendered[data-mermaid-cache-key]').forEach((el) => {
                const key = el.dataset.mermaidCacheKey;
                const lightSvg = key ? mermaidSvgCache.get(`default:${key}`) : null;
                if (lightSvg) {
                    el.innerHTML = lightSvg;
                    el.dataset.printSwapped = '1';
                }
            });
        }
    });
    window.addEventListener('afterprint', () => {
        if (printTemporaryPlainFallback) {
            printTemporaryPlainFallback = false;
            if (!appData.markdownMode) {
                preview.classList.add('hidden');
                preview.textContent = '';
            } else {
                updateMarkdownPreview();
            }
            return;
        }
        preview.querySelectorAll('.mermaid-rendered[data-print-swapped="1"]').forEach((el) => {
            const key = el.dataset.mermaidCacheKey;
            const darkSvg = key ? mermaidSvgCache.get(`dark:${key}`) : null;
            if (darkSvg) {
                el.innerHTML = darkSvg;
            }
            delete el.dataset.printSwapped;
        });
    });

    // [v2.7.0 + TAB-F001 + TAB-F012] 파일 드래그&드롭 오픈 (탭 DnD와 충돌 방지)
    const contentArea = document.getElementById('content-area');
    let dragCounter = 0;
    document.addEventListener('dragenter', (e) => {
        const types = e.dataTransfer && e.dataTransfer.types ? Array.from(e.dataTransfer.types) : [];
        if (draggingTabId !== null || !types.includes('Files')) return;
        e.preventDefault();
        dragCounter++;
        contentArea.classList.add('file-drop-active');
    });
    document.addEventListener('dragleave', (e) => {
        if (dragCounter === 0) return;
        dragCounter = Math.max(0, dragCounter - 1);
        if (dragCounter === 0 || (e.clientX <= 0 && e.clientY <= 0)) {
            dragCounter = 0;
            contentArea.classList.remove('file-drop-active');
        }
    });
    document.addEventListener('dragover', (e) => {
        const types = e.dataTransfer && e.dataTransfer.types ? Array.from(e.dataTransfer.types) : [];
        if (draggingTabId !== null || !types.includes('Files')) return;
        e.preventDefault();
    });
    document.addEventListener('drop', async (e) => {
        const types = e.dataTransfer && e.dataTransfer.types ? Array.from(e.dataTransfer.types) : [];
        const hasFiles = types.includes('Files') || (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0);
        if (draggingTabId !== null || !hasFiles) {
            return;
        }

        e.preventDefault();
        e.stopPropagation();
        dragCounter = 0;
        contentArea.classList.remove('file-drop-active');
        clearTabDragIndicators();

        const rawItems = e.dataTransfer && e.dataTransfer.items ? Array.from(e.dataTransfer.items) : [];
        const rawFilesFallback = (!rawItems.length && e.dataTransfer && e.dataTransfer.files)
            ? Array.from(e.dataTransfer.files)
            : [];
        const snapshot = rawItems.length > 0
            ? rawItems.filter((item) => item.kind === 'file').map((item) => ({
                fallbackFile: item.getAsFile ? item.getAsFile() : null,
                handlePromise: item.getAsFileSystemHandle ? item.getAsFileSystemHandle().catch(() => null) : Promise.resolve(null)
            }))
            : rawFilesFallback.map((file) => ({
                fallbackFile: file,
                handlePromise: Promise.resolve(null)
            }));

        if (snapshot.length === 0) return;

        const loadedEntries = (await Promise.all(snapshot.map(async (entry) => {
            let handle = await entry.handlePromise;
            if (handle && handle.kind !== 'file') {
                return null;
            }
            const file = handle ? await handle.getFile().catch(() => entry.fallbackFile) : entry.fallbackFile;
            if (!file) return null;

            const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
            const isDotFile = file.name.startsWith('.');
            const isNoExt = !file.name.includes('.');
            const isText = (file.type && file.type.startsWith('text/')) || TEXT_EXTENSIONS.has(ext) || isDotFile || isNoExt;
            if (!isText) {
                showStatus(`⚠️ ${file.name}: ${t('msg-text-only')}`);
                return null;
            }

            const content = await file.text();
            return { name: file.name, content, handle: handle || null };
        }))).filter(Boolean);

        if (loadedEntries.length > 0) {
            await addTabsBatch(loadedEntries);
            const last = loadedEntries[loadedEntries.length - 1];
            showStatus(tf('msg-file-opened-name', { name: last.name }));
        }
    }, true);

    // Confirm Modal Events (DBG-F006 + DBG-F010 + TAB-F008)
    if (confirmBackdrop) {
        confirmBackdrop.addEventListener('click', (e) => {
            if (e.target === confirmBackdrop) {
                pendingCloseTabId = null;
                closeConfirmModal(true);
            }
        });
    }

    document.getElementById('btn-confirm-save').addEventListener('click', async () => {
        if (pendingCloseTabId) {
            const targetId = pendingCloseTabId;
            pendingCloseTabId = null;
            closeConfirmModal(false);
            if (appData.activeTabId !== targetId) {
                switchTab(targetId);
            }
            const saved = await handleSaveFile(false);
            if (saved) {
                closeTab(targetId);
            }
        }
    });

    document.getElementById('btn-confirm-discard').addEventListener('click', () => {
        const targetId = pendingCloseTabId;
        pendingCloseTabId = null;
        closeConfirmModal(false);
        if (targetId) {
            closeTab(targetId);
        }
    });

    document.getElementById('btn-confirm-cancel').addEventListener('click', () => {
        pendingCloseTabId = null;
        closeConfirmModal(true);
    });
}

// ==========================================
// Custom Floating Search Controller
// ==========================================
function setupSearchController() {
    if (searchControllerBound) return;
    searchControllerBound = true;

    const searchModal = document.getElementById('search-modal');
    const searchInput = document.getElementById('search-input');
    const replaceInput = document.getElementById('replace-input');
    const searchStatus = document.getElementById('search-status');

    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
            e.preventDefault();
            searchModal.classList.remove('hidden');
            searchInput.focus();
            searchInput.select();
        }
    });

    document.getElementById('btn-search-close').addEventListener('click', () => {
        searchModal.classList.add('hidden');
        if (cm) cm.focus();
    });

    window.searchLastQuery = null;
    window.searchMatchIndex = -1;
    window.searchAllMatches = [];

    function doSearch(reverse = false) {
        const query = searchInput.value;
        if (!query) return;

        if (query !== window.searchLastQuery || window.searchAllMatches.length === 0) {
            window.searchAllMatches = [];
            let cur = new SearchCursor(cm.state.doc, query);
            while (!cur.next().done) {
                window.searchAllMatches.push({ from: cur.value.from, to: cur.value.to });
            }
            window.searchLastQuery = query;

            if (window.searchAllMatches.length === 0) {
                searchStatus.textContent = t('msg-search-no-results');
                return;
            }
        }

        let pos = cm.state.selection.main.head;
        let idx = window.searchAllMatches.findIndex(m => m.from >= pos);

        if (reverse) {
            idx = window.searchAllMatches.findIndex(m => m.from >= pos) - 1;
            if (idx < 0) idx = window.searchAllMatches.length - 1;
        } else {
            idx = window.searchAllMatches.findIndex(m => m.from > pos);
            if (idx === -1) idx = 0;
        }

        if (idx !== -1 && idx < window.searchAllMatches.length) {
            let found = window.searchAllMatches[idx];
            cm.dispatch({
                selection: { anchor: found.from, head: found.to },
                effects: EditorView.scrollIntoView(found.from, { y: "center" })
            });
            window.searchMatchIndex = idx;
            searchStatus.textContent = `${idx + 1} / ${window.searchAllMatches.length}`;
        }
    }

    document.getElementById('btn-search-next').addEventListener('click', () => doSearch(false));
    document.getElementById('btn-search-prev').addEventListener('click', () => doSearch(true));
    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') doSearch(e.shiftKey);
        if (e.key === 'Escape') document.getElementById('btn-search-close').click();
    });

    document.getElementById('btn-replace').addEventListener('click', () => {
        const activeTab = appData.tabs.find(t => t.id === appData.activeTabId);
        if (activeTab && activeTab.readonly) { showStatus(t('msg-readonly-locked')); return; }
        const query = searchInput.value;
        const replacement = replaceInput.value;
        if (!query) return;

        const mainSel = cm.state.selection.main;
        const selectedText = cm.state.sliceDoc(mainSel.from, mainSel.to);

        if (selectedText === query) {
            cm.dispatch({
                changes: { from: mainSel.from, to: mainSel.to, insert: replacement },
                selection: { anchor: mainSel.from, head: mainSel.from + replacement.length },
                scrollIntoView: true
            });
            searchStatus.textContent = t('msg-replaced-one');
            window.searchLastQuery = null;
        } else {
            doSearch(false);
        }
    });

    document.getElementById('btn-replace-all').addEventListener('click', () => {
        const activeTab = appData.tabs.find(t => t.id === appData.activeTabId);
        if (activeTab && activeTab.readonly) { showStatus(t('msg-readonly-locked')); return; }
        const query = searchInput.value;
        const replacement = replaceInput.value;
        if (!query) return;

        window.searchAllMatches = [];
        let cur = new SearchCursor(cm.state.doc, query);
        while (!cur.next().done) {
            window.searchAllMatches.push({ from: cur.value.from, to: cur.value.to });
        }

        if (window.searchAllMatches.length > 0) {
            let changes = window.searchAllMatches.map(m => ({ from: m.from, to: m.to, insert: replacement }));

            let diff = replacement.length - query.length;
            let ranges = window.searchAllMatches.map((m, i) => {
                let newFrom = m.from + i * diff;
                let newTo = newFrom + replacement.length;
                return EditorSelection.range(newFrom, newTo);
            });

            cm.dispatch({
                changes: changes,
                selection: EditorSelection.create(ranges),
                scrollIntoView: true
            });
            searchStatus.textContent = tf('msg-replaced-count', { count: window.searchAllMatches.length });
            window.searchLastQuery = null;
        } else {
            searchStatus.textContent = t('msg-search-no-results');
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !searchModal.classList.contains('hidden')) {
            searchModal.classList.add('hidden');
            searchStatus.textContent = '';
            if (cm) cm.focus();
        }
    });
}

// [v2.2.0] 앱 초기화 함수
async function initApp(options = {}) {
    const { skipStorageLoad = false } = options;

    runtimeAdapters.storageAdapter.ensureInstance();

    if (typeof marked !== 'undefined') {
        marked.setOptions({
            breaks: true,
            gfm: true
        });
    }

    configureMermaidForTheme(appData.theme);

    // [5차 감사 3 / GAP-10 / SEC-F010] DOMPurify 보안 훅 생명주기 1회만 등록 (SVG xlink:href 포함)
    if (typeof DOMPurify !== 'undefined' && !purifyHookRegistered) {
        DOMPurify.addHook('afterSanitizeAttributes', (node) => {
            if (node.tagName && node.tagName.toUpperCase() === 'A') {
                const href = (node.getAttribute('href') || node.getAttribute('xlink:href') || '').trim();
                if ((href && !href.startsWith('#')) || node.getAttribute('target') === '_blank') {
                    node.setAttribute('target', '_blank');
                    node.setAttribute('rel', 'noopener noreferrer');
                }
            }
        });
        purifyHookRegistered = true;
        purifyHookCount++;
    }

    if (!skipStorageLoad) {
        await loadFromStorage();
    }
    initCodeMirror();

    // 순수 시각 헬퍼 적용 (초기화 중 불필요한 saveToStorage 방지)
    applyThemeVisual(appData.theme, { rerenderMarkdown: false });
    themeSelect.value = appData.theme;
    applyFontSizeVisual(appData.fontSize);

    // UI 언어 적용
    applyLanguage(appData.uiLang);

    // 양방향 토글 UI 동기화 (IMP-F012 / DBG-F003 / TAB-F005)
    syncMarkdownModeUI(getActiveTab());

    const toggleWordwrap = document.getElementById('toggle-wordwrap');
    if (toggleWordwrap) {
        toggleWordwrap.checked = !!appData.wordWrap;
    }
    const toggleVim = document.getElementById('toggle-vim');
    if (toggleVim) {
        toggleVim.checked = !!appData.vimMode;
    }

    renderTabs();
    scrollActiveTabIntoView();
    loadActiveTabContent();
}

function registerServiceWorker() {
    if (
        'serviceWorker' in navigator &&
        (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
    ) {
        navigator.serviceWorker.register('./sw.js')
            .then(() => console.log('[PWA] Service Worker 등록 완료'))
            .catch((err) => console.warn('[PWA] SW 등록 실패:', err));
    }
}

function showBootError(err) {
    lastBootError = err ? String(err.message || err) : 'Unknown error';
    const banner = document.getElementById('boot-error');
    const msgEl = document.getElementById('boot-error-msg');
    const retryBtn = document.getElementById('btn-boot-retry');
    if (msgEl) msgEl.textContent = t('msg-boot-failed');
    if (retryBtn) retryBtn.textContent = t('btn-boot-retry');
    if (banner) banner.classList.remove('hidden');
    if (statusMsgEl) statusMsgEl.textContent = t('status-error');
    if (retryBtn && !bootRetryBound) {
        bootRetryBound = true;
        retryBtn.addEventListener('click', () => bootstrap());
    }
}

function hideBootError() {
    lastBootError = null;
    const banner = document.getElementById('boot-error');
    if (banner) banner.classList.add('hidden');
}

// Start Application Lifecycle
async function bootstrap() {
    try {
        hideBootError();
        await loadCM6();
        await initApp();
        setupEventListeners();
        setupSearchController();
        registerServiceWorker();
    } catch (err) {
        console.error('Bootstrap failed:', err);
        showBootError(err);
    }
}

// Thin Diagnostics & Test Seam (DBG-F009 / XPF-F004)
window.WebMemo = {
    getDiagnostics() {
        return {
            saveInFlight: !!saveInFlight,
            saveQueued: !!saveQueued,
            saveCycleCount,
            pendingEmergencyOffer,
            lastStorageError,
            lastBootError,
            purifyHookRegistered,
            purifyHookCount,
            activeDriver: runtimeAdapters.storageAdapter.driver ? runtimeAdapters.storageAdapter.driver() : null,
            visibilityState: runtimeAdapters.lifecycleAdapter.getVisibilityState(),
            tabCount: appData.tabs.length,
            activeTabId: appData.activeTabId,
            uiLang: appData.uiLang,
            fontSize: appData.fontSize,
            theme: appData.theme,
            markdownMode: !!appData.markdownMode,
            wordWrap: !!appData.wordWrap,
            vimMode: !!appData.vimMode,
            renderToken,
            hasPendingSaveTimer: !!window.saveTimer
        };
    },
    getStateSnapshot() {
        return buildPersistableState(true);
    },
    getAppData() {
        return appData;
    },
    getEditor() {
        return cm;
    },
    flushPendingSave,
    enqueueSave,
    setAdaptersForTest(overrides = {}) {
        const base = createDefaultAdapters();
        runtimeAdapters = {
            storageAdapter: overrides.storageAdapter ? { ...base.storageAdapter, ...overrides.storageAdapter } : runtimeAdapters.storageAdapter,
            lifecycleAdapter: overrides.lifecycleAdapter ? { ...base.lifecycleAdapter, ...overrides.lifecycleAdapter } : runtimeAdapters.lifecycleAdapter,
            downloadAdapter: overrides.downloadAdapter ? { ...base.downloadAdapter, ...overrides.downloadAdapter } : runtimeAdapters.downloadAdapter,
            confirmAdapter: overrides.confirmAdapter ? { ...base.confirmAdapter, ...overrides.confirmAdapter } : runtimeAdapters.confirmAdapter
        };
    },
    resetAdaptersForTest() {
        runtimeAdapters = createDefaultAdapters();
        saveCycleCount = 0;
        pendingEmergencyOffer = false;
        lastStorageError = null;
        hideRecoveryBanner();
    },
    helpers: {
        sanitizeWorkspaceData,
        classifyStorageError,
        isDefaultTabTitle,
        isUntouchedEmptyDefaultTab,
        createTabId,
        preprocessMermaidCJK,
        sanitizeMermaidDirectives,
        extractSourceHeadings,
        extractMathAndCodeForPreview
    },
    actions: {
        initApp,
        applyLanguage,
        setFontSize,
        setTheme,
        addTab,
        addTabsBatch,
        switchTab,
        requestCloseTab,
        closeTab,
        undoCloseTab,
        openConfirmModal,
        closeConfirmModal,
        handleSaveFile,
        updateMarkdownPreview
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
} else {
    bootstrap();
}
