import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');

function findChromeExecutable() {
    const candidates = [
        process.env.CHROME_PATH,
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Google\\Chrome\\Application\\chrome.exe') : '',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
    ].filter(Boolean);
    return candidates.find((p) => fs.existsSync(p));
}

function getMimeType(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const map = {
        '.html': 'text/html; charset=utf-8',
        '.js': 'application/javascript; charset=utf-8',
        '.mjs': 'application/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.json': 'application/json; charset=utf-8',
        '.png': 'image/png',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon'
    };
    return map[ext] || 'application/octet-stream';
}

function startStaticServer() {
    return new Promise((resolve, reject) => {
        const server = http.createServer((req, res) => {
            const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
            const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
            const fullPath = path.resolve(ROOT, rel);
            if (!fullPath.startsWith(ROOT)) {
                res.writeHead(403);
                res.end('Forbidden');
                return;
            }
            fs.readFile(fullPath, (err, data) => {
                if (err) {
                    res.writeHead(404);
                    res.end('Not found');
                    return;
                }
                res.writeHead(200, { 'Content-Type': getMimeType(fullPath) });
                res.end(data);
            });
        });
        server.on('error', reject);
        server.listen(0, '127.0.0.1', () => {
            const addr = server.address();
            resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
        });
    });
}

class CDPClient {
    constructor(wsUrl) {
        this.ws = new WebSocket(wsUrl);
        this.nextId = 1;
        this.pending = new Map();
        this.listeners = new Map();
        this.ready = new Promise((resolve, reject) => {
            this.ws.addEventListener('open', resolve, { once: true });
            this.ws.addEventListener('error', (e) => reject(new Error(`CDP WebSocket error: ${e.message || e}`)), { once: true });
        });
        this.ws.addEventListener('message', (evt) => {
            const msg = JSON.parse(String(evt.data));
            if (msg.id) {
                const entry = this.pending.get(msg.id);
                if (entry) {
                    this.pending.delete(msg.id);
                    if (msg.error) {
                        entry.reject(new Error(`CDP ${entry.method} failed: ${msg.error.message}`));
                    } else {
                        entry.resolve(msg.result);
                    }
                }
            } else if (msg.method) {
                const handlers = this.listeners.get(msg.method);
                if (handlers) {
                    for (const fn of handlers) fn(msg.params);
                }
            }
        });
    }

    async send(method, params = {}, sessionId = undefined) {
        await this.ready;
        const id = this.nextId++;
        return new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject, method });
            const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
            this.ws.send(JSON.stringify(payload));
        });
    }

    on(method, fn) {
        if (!this.listeners.has(method)) this.listeners.set(method, new Set());
        this.listeners.get(method).add(fn);
        return () => this.listeners.get(method)?.delete(fn);
    }

    close() {
        this.ws.close();
    }
}

async function launchChrome() {
    const exe = findChromeExecutable();
    if (!exe) throw new Error('Chrome/Edge executable not found on host');
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webmemo-cdp-'));
    const proc = spawn(exe, [
        '--headless=new',
        '--remote-debugging-port=0',
        `--user-data-dir=${userDataDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-gpu',
        'about:blank'
    ], { stdio: ['ignore', 'pipe', 'pipe'] });

    const wsUrl = await new Promise((resolve, reject) => {
        let buf = '';
        const timer = setTimeout(() => reject(new Error(`Chrome CDP startup timed out. Output: ${buf}`)), 15000);
        const onData = (chunk) => {
            buf += chunk.toString('utf8');
            const m = buf.match(/DevTools listening on (ws:\/\/[^\r\n]+)/);
            if (m) {
                clearTimeout(timer);
                resolve(m[1].trim());
            }
        };
        proc.stderr.on('data', onData);
        proc.stdout.on('data', onData);
        proc.on('exit', (code) => {
            clearTimeout(timer);
            reject(new Error(`Chrome exited prematurely (${code}): ${buf}`));
        });
    });

    const browserCdp = new CDPClient(wsUrl);
    await browserCdp.ready;

    return {
        browserCdp,
        async newPage() {
            const { targetId } = await browserCdp.send('Target.createTarget', { url: 'about:blank' });
            const { sessionId } = await browserCdp.send('Target.attachToTarget', { targetId, flatten: true });
            const page = {
                targetId,
                sessionId,
                send: (method, params = {}) => browserCdp.send(method, params, sessionId),
                async eval(expression) {
                    const res = await browserCdp.send('Runtime.evaluate', {
                        expression: `(async () => { ${expression} })()`,
                        awaitPromise: true,
                        returnByValue: true
                    }, sessionId);
                    if (res.exceptionDetails) {
                        throw new Error(`Page eval exception: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`);
                    }
                    return res.result ? res.result.value : undefined;
                },
                async waitFor(fnExpr, timeoutMs = 20000) {
                    const deadline = Date.now() + timeoutMs;
                    while (Date.now() < deadline) {
                        const ok = await page.eval(`return Boolean(${fnExpr});`);
                        if (ok) return;
                        await new Promise((r) => setTimeout(r, 100));
                    }
                    throw new Error(`Timed out waiting for: ${fnExpr}`);
                }
            };
            await page.send('Page.enable');
            await page.send('Runtime.enable');
            await page.send('Log.enable');
            return page;
        },
        async close() {
            browserCdp.close();
            proc.kill('SIGTERM');
            await new Promise((r) => setTimeout(r, 300));
            try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch { }
        }
    };
}

test('Headless Chrome E2E verification across P0, P1, and P2 audit fixes', { timeout: 120000 }, async (t) => {
    const { server, baseUrl } = await startStaticServer();
    const chrome = await launchChrome();

    try {
        const page = await chrome.newPage();
        const runtimeErrors = [];
        const cspViolations = [];
        chrome.browserCdp.on('Runtime.exceptionThrown', (p) => {
            runtimeErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'RuntimeException');
        });
        chrome.browserCdp.on('Security.securityStateChanged', () => { });

        await page.send('Page.addScriptToEvaluateOnNewDocument', {
            source: `
                window.__cspViolations = [];
                document.addEventListener('securitypolicyviolation', (e) => {
                    window.__cspViolations.push({ directive: e.violatedDirective, blocked: e.blockedURI });
                });
            `
        });

        await page.send('Page.navigate', { url: `${baseUrl}/index.html` });
        await page.waitFor('window.WebMemo && window.WebMemo.getEditor() && document.querySelector(".cm-editor")', 25000);

        await t.test('1. Clean boot: Plain Text default, 0 init saves, SW registered on 127.0.0.1, 0 CSP/runtime errors', async () => {
            const state = await page.eval(`
                const swRegs = await navigator.serviceWorker.getRegistrations();
                return {
                    langValue: document.getElementById('lang-select').value,
                    diag: window.WebMemo.getDiagnostics(),
                    swCount: swRegs.length,
                    csp: window.__cspViolations
                };
            `);
            assert.equal(state.langValue, 'Plain Text');
            assert.equal(state.diag.saveCycleCount, 0, 'initApp should not trigger redundant saves');
            assert.equal(state.diag.purifyHookCount, 1);
            assert.ok(state.swCount >= 1, 'Service Worker should register on 127.0.0.1');
            assert.equal(state.csp.length, 0);
            assert.equal(runtimeErrors.length, 0);
        });

        await t.test('2. DBG-F001: coalesced save queue, InvalidStateError reset recovery, DataCloneError fallback, QuotaExceededError trim, and hidden tab download suppression', async () => {
            const res = await page.eval(`
                const downloads = [];
                let resetCalls = 0;
                let memMain = null;
                let memSnaps = {
                    [window.WebMemo.getDiagnostics().activeTabId]: [
                        { content: 'a', title: '1', timestamp: '2026-01-01T00:00:00Z' },
                        { content: 'b', title: '1', timestamp: '2026-01-01T00:01:00Z' },
                        { content: 'c', title: '1', timestamp: '2026-01-01T00:02:00Z' },
                        { content: 'd', title: '1', timestamp: '2026-01-01T00:03:00Z' }
                    ]
                };
                let visibility = 'visible';
                let nextMainErrors = [];

                window.WebMemo.resetAdaptersForTest();
                window.WebMemo.setAdaptersForTest({
                    storageAdapter: {
                        ensureInstance() { return this; },
                        reset() { resetCalls++; return this; },
                        driver() { return 'mockIDB'; },
                        async ready() { return true; },
                        async getItem(k) { return k === 'webmemo_snapshots' ? memSnaps : memMain; },
                        async setItem(k, v) {
                            if (k === 'webmemo_data' && nextMainErrors.length > 0) {
                                throw nextMainErrors.shift();
                            }
                            if (k === 'webmemo_data') memMain = v;
                            if (k === 'webmemo_snapshots') memSnaps = v;
                        }
                    },
                    lifecycleAdapter: {
                        getVisibilityState() { return visibility; },
                        async delay() { return; }
                    },
                    downloadAdapter: {
                        downloadBlob(content, filename, mimeType) {
                            downloads.push({ filename, bytes: content.length, mimeType });
                        }
                    }
                });

                // (a) Single coalesced save cycle on addTab / switchTab / closeTab
                const beforeCount = window.WebMemo.getDiagnostics().saveCycleCount;
                const t2 = window.WebMemo.actions.addTab('note.md', '# Hello');
                await window.WebMemo.flushPendingSave();
                const afterAdd = window.WebMemo.getDiagnostics().saveCycleCount;
                window.WebMemo.actions.switchTab(window.WebMemo.getAppData().tabs[0].id);
                await window.WebMemo.flushPendingSave();
                const afterSwitch = window.WebMemo.getDiagnostics().saveCycleCount;
                window.WebMemo.actions.closeTab(t2);
                await window.WebMemo.flushPendingSave();
                const afterClose = window.WebMemo.getDiagnostics().saveCycleCount;

                // (b) InvalidStateError once -> resetStorage() + auto recovery, 0 downloads
                nextMainErrors = [Object.assign(new Error('The database connection is closing'), { name: 'InvalidStateError' })];
                await window.WebMemo.enqueueSave();
                const afterTransient = {
                    resetCalls,
                    downloads: downloads.length,
                    diag: window.WebMemo.getDiagnostics(),
                    bannerHidden: document.getElementById('recovery-banner').classList.contains('hidden')
                };

                // (c) DataCloneError -> handle: null saved copy while preserving in-memory handle
                const fakeHandle = { name: 'mock.txt', queryPermission: async () => 'granted' };
                window.WebMemo.getAppData().tabs[0].handle = fakeHandle;
                nextMainErrors = [Object.assign(new Error('FileSystemFileHandle could not be cloned'), { name: 'DataCloneError' })];
                await window.WebMemo.enqueueSave();
                const afterClone = {
                    savedHandle: memMain.tabs[0].handle,
                    inMemoryHandlePreserved: window.WebMemo.getAppData().tabs[0].handle === fakeHandle,
                    downloads: downloads.length
                };
                window.WebMemo.getAppData().tabs[0].handle = null;

                // (d) QuotaExceededError -> trims snapshots & succeeds
                const activeId = window.WebMemo.getDiagnostics().activeTabId;
                memSnaps[activeId] = [1, 2, 3, 4, 5].map(i => ({ content: String(i), title: 't', timestamp: '2026-01-01T00:00:00Z' }));
                nextMainErrors = [Object.assign(new Error('Quota exceeded'), { name: 'QuotaExceededError' })];
                await window.WebMemo.enqueueSave();
                const afterQuota = {
                    snapLenAfterQuota: (memSnaps[activeId] || []).length,
                    downloads: downloads.length
                };

                // (e) Persistent failure while hidden -> 0 downloads & banner suppressed; visible -> banner shown; click -> download 1
                visibility = 'hidden';
                nextMainErrors = [
                    Object.assign(new Error('closing'), { name: 'InvalidStateError' }),
                    Object.assign(new Error('closing'), { name: 'InvalidStateError' }),
                    Object.assign(new Error('closing'), { name: 'InvalidStateError' })
                ];
                await window.WebMemo.enqueueSave();
                const whileHidden = {
                    downloads: downloads.length,
                    pendingOffer: window.WebMemo.getDiagnostics().pendingEmergencyOffer,
                    bannerHidden: document.getElementById('recovery-banner').classList.contains('hidden')
                };

                visibility = 'visible';
                document.dispatchEvent(new Event('visibilitychange'));
                const afterVisible = {
                    downloads: downloads.length,
                    bannerHidden: document.getElementById('recovery-banner').classList.contains('hidden')
                };

                document.getElementById('btn-recovery-download').click();
                const afterManualClick = {
                    downloads: downloads.slice(),
                    bannerHidden: document.getElementById('recovery-banner').classList.contains('hidden'),
                    pendingOffer: window.WebMemo.getDiagnostics().pendingEmergencyOffer
                };

                // (f) Real pending saveTimer flush on visibilitychange(hidden) & pagehide + Abort/TransactionInactive classification (DBG-F010)
                const beforeFlushCount = window.WebMemo.getDiagnostics().saveCycleCount;
                const ed = window.WebMemo.getEditor();
                ed.dispatch({ changes: { from: 0, to: ed.state.doc.length, insert: 'Flush on hidden' } });
                const hadTimerBeforeHidden = window.WebMemo.getDiagnostics().hasPendingSaveTimer;
                visibility = 'hidden';
                document.dispatchEvent(new Event('visibilitychange'));
                await window.WebMemo.flushPendingSave();
                const afterHiddenFlushCount = window.WebMemo.getDiagnostics().saveCycleCount;

                ed.dispatch({ changes: { from: 0, to: ed.state.doc.length, insert: 'Flush on pagehide' } });
                const hadTimerBeforePagehide = window.WebMemo.getDiagnostics().hasPendingSaveTimer;
                window.dispatchEvent(new Event('pagehide'));
                await window.WebMemo.flushPendingSave();
                const afterPagehideFlushCount = window.WebMemo.getDiagnostics().saveCycleCount;
                visibility = 'visible';

                const abortClass = window.WebMemo.helpers.classifyStorageError(Object.assign(new Error('abort'), { name: 'AbortError' }));
                const txClass = window.WebMemo.helpers.classifyStorageError(Object.assign(new Error('tx'), { name: 'TransactionInactiveError' }));

                window.WebMemo.resetAdaptersForTest();
                return {
                    cycles: [afterAdd - beforeCount, afterSwitch - afterAdd, afterClose - afterSwitch],
                    afterTransient,
                    afterClone,
                    afterQuota,
                    whileHidden,
                    afterVisible,
                    afterManualClick,
                    hadTimerBeforeHidden,
                    hiddenFlushDelta: afterHiddenFlushCount - beforeFlushCount,
                    hadTimerBeforePagehide,
                    pagehideFlushDelta: afterPagehideFlushCount - afterHiddenFlushCount,
                    abortClass,
                    txClass
                };
            `);

            assert.deepEqual(res.cycles, [1, 1, 1], 'Each tab operation must execute 1 coalesced save cycle');
            assert.equal(res.afterTransient.resetCalls, 1);
            assert.equal(res.afterTransient.downloads, 0);
            assert.equal(res.afterTransient.diag.pendingEmergencyOffer, false);
            assert.equal(res.afterTransient.bannerHidden, true);

            assert.equal(res.afterClone.savedHandle, null);
            assert.equal(res.afterClone.inMemoryHandlePreserved, true);
            assert.equal(res.afterClone.downloads, 0);

            assert.ok(res.afterQuota.snapLenAfterQuota <= 3);
            assert.equal(res.afterQuota.downloads, 0);

            assert.equal(res.whileHidden.downloads, 0, 'Hidden tab must NEVER auto-download');
            assert.equal(res.whileHidden.pendingOffer, true);
            assert.equal(res.whileHidden.bannerHidden, true, 'Banner must stay hidden while tab is backgrounded');

            assert.equal(res.afterVisible.downloads, 0, 'Returning to foreground must NOT auto-download');
            assert.equal(res.afterVisible.bannerHidden, false, 'Foreground recovery banner must become visible');

            assert.equal(res.afterManualClick.downloads.length, 1);
            assert.match(res.afterManualClick.downloads[0].filename, /^webmemo_emergency_.*\.json$/);
            assert.equal(res.afterManualClick.bannerHidden, true);
            assert.equal(res.afterManualClick.pendingOffer, false);
            assert.equal(res.hadTimerBeforeHidden, true);
            assert.equal(res.hiddenFlushDelta, 1, 'visibilitychange(hidden) must flush pending saveTimer');
            assert.equal(res.hadTimerBeforePagehide, true);
            assert.equal(res.pagehideFlushDelta, 1, 'pagehide must flush pending saveTimer');
            assert.equal(res.abortClass, 'transient');
            assert.equal(res.txClass, 'transient');
        });

        await t.test('3. IMP-F004 / DBG-F002 / DR-03: .modified preserved & History isolated across tab switches', async () => {
            const res = await page.eval(`
                const cm = window.WebMemo.getEditor();
                const tabA = window.WebMemo.getAppData().tabs[0].id;
                cm.dispatch({ changes: { from: 0, to: cm.state.doc.length, insert: 'Tab A modified content' } });
                const modifiedBeforeSwitch = document.querySelector('.tab[data-id="' + CSS.escape(tabA) + '"] .tab-title').classList.contains('modified');

                const tabB = window.WebMemo.actions.addTab('second.txt', 'Tab B initial');
                const docInB = window.WebMemo.getEditor().state.doc.toString();

                window.WebMemo.actions.switchTab(tabA);
                const modifiedAfterReturn = document.querySelector('.tab[data-id="' + CSS.escape(tabA) + '"] .tab-title').classList.contains('modified');
                window.WebMemo.actions.closeTab(tabB);

                return { modifiedBeforeSwitch, docInB, modifiedAfterReturn };
            `);
            assert.equal(res.modifiedBeforeSwitch, true);
            assert.equal(res.docInB, 'Tab B initial');
            assert.equal(res.modifiedAfterReturn, true, '.modified must be preserved when switching back');
        });

        await t.test('4. SEC-F001 / DBG-F003 / IMP-F012: malicious restore JSON sanitized, DOM-XSS blocked, 3x initApp keeps 1 DOMPurify hook, toggles sync', async () => {
            const res = await page.eval(`
                window.__XSS = undefined;
                const malicious = {
                    tabs: [
                        { id: 'x"><img src=x onerror="window.__XSS=1">', title: '<img src=x onerror="window.__XSS=2">', content: 'Safe body', lang: 'text/plain', readonly: false },
                        { id: '__proto__', title: 'proto', content: 'Body 2', lang: 'Markdown', readonly: true }
                    ],
                    activeTabId: 'x"><img src=x onerror="window.__XSS=1">',
                    theme: 'dark',
                    markdownMode: false,
                    wordWrap: false,
                    vimMode: false,
                    fontSize: 16,
                    uiLang: 'en'
                };
                const sanitized = window.WebMemo.helpers.sanitizeWorkspaceData(malicious, { preserveHandles: false, requireTabs: true });
                window.WebMemo.getAppData().tabs = sanitized.tabs;
                window.WebMemo.getAppData().activeTabId = sanitized.activeTabId;
                window.WebMemo.getAppData().theme = sanitized.theme;
                window.WebMemo.getAppData().markdownMode = false;
                window.WebMemo.getAppData().wordWrap = false;
                window.WebMemo.getAppData().vimMode = false;

                // Simulate 3 consecutive restores where toggles go true -> false -> true -> false
                for (const flag of [true, false, false]) {
                    window.WebMemo.getAppData().markdownMode = flag;
                    window.WebMemo.getAppData().wordWrap = flag;
                    window.WebMemo.getAppData().vimMode = flag;
                    window.WebMemo.getEditor().destroy();
                    await window.WebMemo.actions.initApp({ skipStorageLoad: true });
                }

                // Real #restore-input change + confirmAdapter check (DBG-F010)
                let restoreConfirmCalls = 0;
                window.WebMemo.setAdaptersForTest({
                    confirmAdapter: {
                        confirm() { restoreConfirmCalls++; return true; }
                    }
                });
                const restorePayload = {
                    tabs: [{ id: 'tab_restore_1', title: 'restored.txt', content: 'from input', lang: 'Plain Text', markdownMode: false, readonly: false, isModified: false }],
                    activeTabId: 'tab_restore_1',
                    theme: 'white',
                    uiLang: 'en'
                };
                const rInput = document.getElementById('restore-input');
                const rDt = new DataTransfer();
                rDt.items.add(new File([JSON.stringify(restorePayload)], 'ws.json', { type: 'application/json' }));
                Object.defineProperty(rInput, 'files', { configurable: true, value: rDt.files });
                rInput.dispatchEvent(new Event('change'));
                await new Promise(r => setTimeout(r, 120));
                const restoredTitleViaInput = window.WebMemo.getAppData().tabs[0]?.title || '';
                window.WebMemo.resetAdaptersForTest();

                // Restore 2 tabs from sanitized scenario so Test 5/7 assertions have expected state
                window.WebMemo.getAppData().tabs = sanitized.tabs;
                window.WebMemo.getAppData().activeTabId = sanitized.activeTabId;
                window.WebMemo.getEditor().destroy();
                await window.WebMemo.actions.initApp({ skipStorageLoad: true });

                return {
                    xssTriggered: window.__XSS,
                    tabIds: window.WebMemo.getAppData().tabs.map(t => t.id),
                    migratedLang: window.WebMemo.getAppData().tabs[0].lang,
                    purifyHookCount: window.WebMemo.getDiagnostics().purifyHookCount,
                    mdActive: document.getElementById('btn-markdown').classList.contains('active'),
                    previewHidden: document.getElementById('preview').classList.contains('hidden'),
                    wrapChecked: document.getElementById('toggle-wordwrap').checked,
                    vimChecked: document.getElementById('toggle-vim').checked,
                    restoreConfirmCalls,
                    restoredTitleViaInput
                };
            `);

            assert.equal(res.xssTriggered, undefined);
            assert.ok(res.tabIds.every((id) => /^tab_[a-zA-Z0-9_-]+$/.test(id)));
            assert.equal(res.migratedLang, 'Plain Text');
            assert.equal(res.purifyHookCount, 1);
            assert.equal(res.mdActive, false);
            assert.equal(res.previewHidden, true);
            assert.equal(res.wrapChecked, false);
            assert.equal(res.vimChecked, false);
            assert.equal(res.restoreConfirmCalls, 1, '#restore-input must invoke confirmAdapter when readonly/dirty tabs exist');
            assert.equal(res.restoredTitleViaInput, 'restored.txt');
        });

        await t.test('5. SEC-F002 / DBG-F007 #6 / SEC-F008: Mermaid strict + directive strip, KaTeX trust:false + sanitize, codeblock $$ preserved', async () => {
            const res = await page.eval(`
                window.__MXSS = undefined;
                window.__KXSS = undefined;
                window.WebMemo.getAppData().markdownMode = true;
                document.getElementById('btn-markdown').classList.add('active');
                document.getElementById('preview').classList.remove('hidden');

                const mdDoc = [
                    '# Heading',
                    '',
                    '\`\`\`bash',
                    'echo $$',
                    '\`\`\`',
                    '',
                    'Inline math $E=mc^2$ and block:',
                    '',
                    '$$',
                    '\\\\frac{1}{2}',
                    '$$',
                    '',
                    '$$',
                    '\\\\href{javascript:window.__KXSS=1}{bad}',
                    '$$',
                    '',
                    '\`\`\`mermaid',
                    '%%{init: {"securityLevel": "loose"}}%%',
                    'flowchart TD',
                    '  A["<img src=x onerror=\\"window.__MXSS=1\\">안전"] --> B["끝"]',
                    '  click A "javascript:window.__MXSS=2"',
                    '\`\`\`'
                ].join('\\n');

                const cm = window.WebMemo.getEditor();
                cm.dispatch({ changes: { from: 0, to: cm.state.doc.length, insert: mdDoc } });
                await window.WebMemo.actions.updateMarkdownPreview();
                await new Promise(r => setTimeout(r, 400));

                const preview = document.getElementById('preview');
                const codeEls = [...preview.querySelectorAll('pre code')].map(el => el.textContent);
                const svgCount = preview.querySelectorAll('.mermaid-rendered svg').length;
                const katexCount = preview.querySelectorAll('.katex').length;
                const tocTitle = document.querySelector('#md-toc .md-toc-title')?.textContent || '';

                return {
                    mxss: window.__MXSS,
                    kxss: window.__KXSS,
                    codeEls,
                    svgCount,
                    katexCount,
                    tocTitle,
                    hasScriptOrImgOnerror: !!preview.querySelector('script, img[onerror]'),
                    strippedDirective: window.WebMemo.helpers.sanitizeMermaidDirectives('%%{init: {"securityLevel": "loose"}}%%\\nflowchart TD\\nA-->B')
                };
            `);

            assert.equal(res.mxss, undefined);
            assert.equal(res.kxss, undefined);
            assert.equal(res.hasScriptOrImgOnerror, false);
            assert.ok(res.tocTitle.length > 0, 'DBG-F010: TOC title must be populated');
            assert.ok(res.codeEls.some((txt) => txt.includes('echo $$')), 'Codeblock $$ must be preserved verbatim');
            assert.equal(res.svgCount, 1, 'Strict Mermaid must still render valid flowchart SVG');
            assert.ok(res.katexCount >= 2, 'Both inline and block KaTeX must render');
            assert.equal(res.strippedDirective.includes('securityLevel'), false);
        });

        await t.test('6. SEC-F006 / IMP-F008: CSP blocks inline script injection and --btn-hover works across all 5 themes', async () => {
            const res = await page.eval(`
                window.__CSP_BYPASS = undefined;
                const beforeCspCount = window.__cspViolations.length;
                const s = document.createElement('script');
                s.textContent = 'window.__CSP_BYPASS = 1;';
                document.head.appendChild(s);
                await new Promise(r => setTimeout(r, 50));

                const themeBackgrounds = {};
                const cancelBtn = document.getElementById('btn-confirm-cancel');
                for (const theme of ['white', 'dark', 'monokai', 'solarized-light', 'solarized-dark']) {
                    window.WebMemo.actions.setTheme(theme);
                    themeBackgrounds[theme] = getComputedStyle(cancelBtn).backgroundColor;
                }
                window.WebMemo.actions.setTheme('white');

                return {
                    cspBypassed: window.__CSP_BYPASS,
                    cspEvents: window.__cspViolations.length - beforeCspCount,
                    themeBackgrounds
                };
            `);
            assert.equal(res.cspBypassed, undefined, 'CSP must block injected inline script');
            assert.ok(res.cspEvents >= 1, 'CSP violation event must fire for inline script');
            assert.equal(res.themeBackgrounds.white, 'rgb(224, 224, 224)');
            assert.equal(res.themeBackgrounds.dark, 'rgb(77, 77, 77)');
            assert.equal(res.themeBackgrounds.monokai, 'rgb(73, 72, 62)');
            assert.equal(res.themeBackgrounds['solarized-light'], 'rgb(223, 216, 196)');
            assert.equal(res.themeBackgrounds['solarized-dark'], 'rgb(11, 69, 84)');
        });

        await t.test('7. DBG-F006 / IMP-F003 / SEC-F007 / IMP-F006 / IMP-F007 / IMP-F009', async () => {
            const res = await page.eval(`
                window.WebMemo.actions.applyLanguage('en');
                const enTabId = window.WebMemo.actions.addTab(null, 'Dirty content');
                const enTab = window.WebMemo.getAppData().tabs.find(t => t.id === enTabId);
                enTab.isModified = true;

                // Mock prompt & showSaveFilePicker cancel -> confirm-modal Save must keep tab open
                const origPrompt = window.prompt;
                const origShowSave = window.showSaveFilePicker;
                let promptCalled = false;
                window.prompt = () => { promptCalled = true; return null; };
                window.showSaveFilePicker = async () => { throw Object.assign(new Error('Aborted'), { name: 'AbortError' }); };

                window.WebMemo.actions.requestCloseTab(enTabId);
                document.getElementById('btn-confirm-save').click();
                await new Promise(r => setTimeout(r, 100));
                const tabKeptAfterCancel = window.WebMemo.getAppData().tabs.some(t => t.id === enTabId);

                window.prompt = origPrompt;
                window.showSaveFilePicker = origShowSave;

                // 5 rapid tabs -> 5 distinct IDs
                const rapidIds = [];
                for (let i = 0; i < 5; i++) rapidIds.push(window.WebMemo.actions.addTab('f' + i + '.txt', 'x'));
                const uniqueRapidIds = new Set(rapidIds).size;

                // ReadOnly full immutability check via real #btn-readonly click
                const roTab = window.WebMemo.getAppData().tabs.find(t => t.id === rapidIds[4]);
                document.getElementById('btn-readonly').click();
                const beforeRoContent = window.WebMemo.getEditor().state.doc.toString();
                window.WebMemo.getEditor().dispatch({ changes: { from: 0, to: 1, insert: 'Z' } });
                document.getElementById('btn-undo').click();
                document.getElementById('btn-redo').click();
                const afterRoDispatch = window.WebMemo.getEditor().state.doc.toString();
                document.getElementById('lang-select').value = 'Python';
                document.getElementById('lang-select').dispatchEvent(new Event('change'));
                const roLangAfterChange = roTab.lang;

                // Zoom shortcut Ctrl+= / Ctrl+-
                const sizeBefore = window.WebMemo.getAppData().fontSize;
                document.dispatchEvent(new KeyboardEvent('keydown', { key: '=', ctrlKey: true, bubbles: true }));
                const sizeAfterPlus = window.WebMemo.getAppData().fontSize;
                document.dispatchEvent(new KeyboardEvent('keydown', { key: '-', ctrlKey: true, bubbles: true }));
                const sizeAfterMinus = window.WebMemo.getAppData().fontSize;

                // Zen mode toggle
                document.getElementById('btn-zen').click();
                const zenOn = document.body.classList.contains('zen-mode');
                const zenOnMsg = document.getElementById('status-msg').textContent;
                document.getElementById('btn-zen').click();
                const zenOff = document.body.classList.contains('zen-mode');
                const zenOffMsg = document.getElementById('status-msg').textContent;

                // English i18n check (no Korean in drop label, TOC, 100KB warning)
                window.WebMemo.actions.addTab('toc_en.md', '# Hello');
                await window.WebMemo.actions.updateMarkdownPreview();
                const dropLabelEn = document.getElementById('content-area').getAttribute('data-drop-label');
                const tocEn = document.querySelector('#md-toc .md-toc-title')?.textContent || '';

                return {
                    promptCalled,
                    tabKeptAfterCancel,
                    uniqueRapidIds,
                    beforeRoContent,
                    afterRoDispatch,
                    roLangAfterChange,
                    sizeBefore,
                    sizeAfterPlus,
                    sizeAfterMinus,
                    zenOn,
                    zenOnMsg,
                    zenOff,
                    zenOffMsg,
                    dropLabelEn,
                    tocEn
                };
            `);

            assert.equal(res.promptCalled, true, 'English default tab title must trigger save prompt');
            assert.equal(res.tabKeptAfterCancel, true, 'Cancelling save inside confirm modal must NOT close the tab');
            assert.equal(res.uniqueRapidIds, 5, '5 rapid addTab calls must produce 5 unique IDs');
            assert.equal(res.afterRoDispatch, res.beforeRoContent, 'ReadOnly transactionFilter must block docChanged');
            assert.equal(res.roLangAfterChange, 'Plain Text', 'ReadOnly tab must reject #lang-select changes');
            assert.equal(res.sizeAfterPlus, res.sizeBefore + 2);
            assert.equal(res.sizeAfterMinus, res.sizeBefore);
            assert.equal(res.zenOn, true);
            assert.equal(res.zenOnMsg, 'Zen Mode (F11)');
            assert.equal(res.zenOff, false);
            assert.equal(res.zenOffMsg, 'Exited Zen Mode');
            assert.equal(/[가-힣]/.test(res.dropLabelEn), false);
            assert.ok(res.tocEn.includes('Contents'), 'English TOC title must contain Contents');
            assert.equal(/[가-힣]/.test(res.tocEn), false);
        });

        await t.test('8. DBG-F006: bootstrap() displays #boot-error banner when self-hosted CM6 bundle is blocked', async () => {
            const { browserContextId } = await chrome.browserCdp.send('Target.createBrowserContext');
            const { targetId } = await chrome.browserCdp.send('Target.createTarget', {
                url: 'about:blank',
                browserContextId
            });
            const { sessionId } = await chrome.browserCdp.send('Target.attachToTarget', { targetId, flatten: true });
            const failSend = (method, params = {}) => chrome.browserCdp.send(method, params, sessionId);
            await failSend('Page.enable');
            await failSend('Runtime.enable');
            await failSend('Network.enable');
            await failSend('Network.setBlockedURLs', { urls: ['*vendor/cm6-bundle.js*'] });
            await failSend('Page.navigate', { url: `${baseUrl}/index.html` });

            const deadline = Date.now() + 15000;
            let bootErrState = null;
            while (Date.now() < deadline) {
                const res = await failSend('Runtime.evaluate', {
                    expression: `(() => {
                        const b = document.getElementById('boot-error');
                        if (!b || b.classList.contains('hidden')) return null;
                        return {
                            bannerHidden: b.classList.contains('hidden'),
                            msg: document.getElementById('boot-error-msg').textContent,
                            retryText: document.getElementById('btn-boot-retry').textContent
                        };
                    })()`,
                    returnByValue: true
                });
                if (res.result && res.result.value) {
                    bootErrState = res.result.value;
                    break;
                }
                await new Promise((r) => setTimeout(r, 100));
            }
            await chrome.browserCdp.send('Target.disposeBrowserContext', { browserContextId });
            assert.ok(bootErrState, '#boot-error banner must become visible when esm.sh fails');
            assert.equal(bootErrState.bannerHidden, false);
            assert.ok(bootErrState.msg.length > 0);
            assert.ok(bootErrState.retryText.length > 0);
        });

        await t.test('9. file:// execution smoke check: boots cleanly and skips SW registration', async () => {
            const filePage = await chrome.newPage();
            const fileUrl = `file:///${ROOT.replace(/\\/g, '/')}/index.html`;
            await filePage.send('Page.navigate', { url: fileUrl });
            await filePage.waitFor('window.WebMemo && window.WebMemo.getEditor()', 25000);
            const fileState = await filePage.eval(`
                return {
                    protocol: location.protocol,
                    langValue: document.getElementById('lang-select').value,
                    tabCount: window.WebMemo.getDiagnostics().tabCount
                };
            `);
            assert.equal(fileState.protocol, 'file:');
            assert.equal(fileState.langValue, 'Plain Text');
            assert.ok(fileState.tabCount >= 1);
            await chrome.browserCdp.send('Target.closeTarget', { targetId: filePage.targetId });
        });

        await t.test('10. TAB-F001 / TAB-F002 / TAB-F012: Tab DnD reordering & synchronous DropZone multi-file replace', async () => {
            const { browserContextId } = await chrome.browserCdp.send('Target.createBrowserContext');
            const { targetId } = await chrome.browserCdp.send('Target.createTarget', {
                url: 'about:blank',
                browserContextId
            });
            const { sessionId } = await chrome.browserCdp.send('Target.attachToTarget', { targetId, flatten: true });
            const isoPage = {
                send: (method, params = {}) => chrome.browserCdp.send(method, params, sessionId),
                async eval(expression) {
                    const r = await chrome.browserCdp.send('Runtime.evaluate', {
                        expression: `(async () => { ${expression} })()`,
                        awaitPromise: true,
                        returnByValue: true
                    }, sessionId);
                    if (r.exceptionDetails) {
                        throw new Error(`Page eval exception: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
                    }
                    return r.result ? r.result.value : undefined;
                },
                async waitFor(fnExpr, timeoutMs = 25000) {
                    const deadline = Date.now() + timeoutMs;
                    while (Date.now() < deadline) {
                        if (await isoPage.eval(`return Boolean(${fnExpr});`)) return;
                        await new Promise((r) => setTimeout(r, 100));
                    }
                    throw new Error(`Timed out waiting for: ${fnExpr}`);
                }
            };
            await isoPage.send('Page.enable');
            await isoPage.send('Runtime.enable');
            await isoPage.send('Page.navigate', { url: `${baseUrl}/index.html` });
            await isoPage.waitFor('window.WebMemo && window.WebMemo.getEditor()', 25000);

            const res = await isoPage.eval(`
                window.WebMemo.actions.applyLanguage('en');

                // Drop 2 files onto sole untouched default empty tab -> replaces default tab cleanly
                const dtDrop = new DataTransfer();
                dtDrop.items.add(new File(['# Hello\\n'], 'readme.md', { type: 'text/markdown' }));
                dtDrop.items.add(new File(['console.log(1);'], 'main.js', { type: 'application/javascript' }));
                document.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dtDrop }));
                await new Promise((r) => setTimeout(r, 150));

                const afterDropTitles = window.WebMemo.getAppData().tabs.map(t => t.title);
                const mdFlagAfterDrop = window.WebMemo.getAppData().tabs[0].markdownMode;
                const jsFlagAfterDrop = window.WebMemo.getAppData().tabs[1].markdownMode;
                const dropOverlayActive = document.getElementById('content-area').classList.contains('file-drop-active');

                // Add a 3rd tab then drag tab 0 onto tab 2
                window.WebMemo.actions.addTab('third.txt', '3');
                const tabEls = Array.from(document.querySelectorAll('#tab-container .tab'));
                const beforeOrder = tabEls.map(el => el.querySelector('.tab-title').textContent);

                const dtTab = new DataTransfer();
                tabEls[0].dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dtTab }));
                tabEls[2].dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dtTab }));
                const hoverClassesCount = document.querySelectorAll('.tab.drag-over-left, .tab.drag-over-right').length;
                tabEls[2].dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dtTab }));
                tabEls[0].dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: dtTab }));

                const afterOrder = Array.from(document.querySelectorAll('#tab-container .tab')).map(el => el.querySelector('.tab-title').textContent);
                const strayClasses = document.querySelectorAll('.tab.drag-over, .tab.drag-over-left, .tab.drag-over-right, .tab.dragging').length;

                // TAB-F002: Touch PointerEvent hold-and-drag tab reorder (pointerType === 'touch')
                const tEls = Array.from(document.querySelectorAll('#tab-container .tab'));
                const rSrc = tEls[0].getBoundingClientRect();
                const rDst = tEls[1].getBoundingClientRect();
                tEls[0].dispatchEvent(new PointerEvent('pointerdown', {
                    pointerId: 7, pointerType: 'touch', clientX: rSrc.left + rSrc.width / 2, clientY: rSrc.top + rSrc.height / 2, bubbles: true
                }));
                await new Promise((r) => setTimeout(r, 260));
                tEls[0].dispatchEvent(new PointerEvent('pointermove', {
                    pointerId: 7, pointerType: 'touch', clientX: rDst.left + rDst.width * 0.8, clientY: rDst.top + rDst.height / 2, bubbles: true, cancelable: true
                }));
                tEls[0].dispatchEvent(new PointerEvent('pointerup', {
                    pointerId: 7, pointerType: 'touch', clientX: rDst.left + rDst.width * 0.8, clientY: rDst.top + rDst.height / 2, bubbles: true
                }));
                const afterTouchOrder = Array.from(document.querySelectorAll('#tab-container .tab')).map(el => el.querySelector('.tab-title').textContent);

                return {
                    afterDropTitles,
                    mdFlagAfterDrop,
                    jsFlagAfterDrop,
                    dropOverlayActive,
                    beforeOrder,
                    hoverClassesCount,
                    afterOrder,
                    strayClasses,
                    afterTouchOrder
                };
            `);

            await chrome.browserCdp.send('Target.disposeBrowserContext', { browserContextId });

            assert.deepEqual(res.afterDropTitles, ['readme.md', 'main.js'], 'Sole untouched default tab must be replaced on multi-file drop');
            assert.equal(res.mdFlagAfterDrop, true);
            assert.equal(res.jsFlagAfterDrop, false);
            assert.equal(res.dropOverlayActive, false);
            assert.deepEqual(res.beforeOrder, ['readme.md', 'main.js', 'third.txt']);
            assert.equal(res.hoverClassesCount, 1);
            assert.deepEqual(res.afterOrder, ['main.js', 'third.txt', 'readme.md'], 'TAB-F001: Tab DnD drop must reorder tabs despite document capture drop listener');
            assert.equal(res.strayClasses, 0, 'TAB-F002: Drag classes must be cleaned up after drop');
            assert.deepEqual(res.afterTouchOrder, ['third.txt', 'main.js', 'readme.md'], 'TAB-F002: Touch PointerEvent hold-drag must reorder tabs');
        });

        await t.test('11. TAB-F003..F014 & DBG-F010: Per-tab markdown/EditorState, in-place switch, inline rename, close gestures & confirm error', async () => {
            const tabPage = await chrome.newPage();
            await tabPage.send('Page.navigate', { url: `${baseUrl}/index.html` });
            await tabPage.waitFor('window.WebMemo && window.WebMemo.getEditor()', 25000);

            const res = await tabPage.eval(`
                window.WebMemo.actions.applyLanguage('en');

                // TAB-F009: disabled undo button initially
                const undoInitiallyDisabled = document.getElementById('btn-undo-tab').disabled;

                // TAB-F005 & TAB-F006: per-tab markdownMode + per-tab Undo history
                const mdTabId = window.WebMemo.actions.addTab('doc.md', '# One');
                const jsTabId = window.WebMemo.actions.addTab('code.js', 'const x = 1;');

                window.WebMemo.actions.switchTab(mdTabId);
                const previewHiddenOnMd = document.getElementById('preview').classList.contains('hidden');
                const cmA = window.WebMemo.getEditor();
                cmA.dispatch({ changes: { from: cmA.state.doc.length, insert: ' Edited' } });

                window.WebMemo.actions.switchTab(jsTabId);
                const previewHiddenOnJs = document.getElementById('preview').classList.contains('hidden');
                const cmB = window.WebMemo.getEditor();
                cmB.dispatch({ changes: { from: cmB.state.doc.length, insert: ' /*b*/' } });

                // TAB-F010: in-place switch preserves DOM node identity
                const nodeBeforeSwitch = document.querySelector('.tab[data-id="' + mdTabId + '"]');
                window.WebMemo.actions.switchTab(mdTabId);
                const nodeAfterSwitch = document.querySelector('.tab[data-id="' + mdTabId + '"]');
                const sameTabNodeOnSwitch = nodeBeforeSwitch === nodeAfterSwitch;

                document.getElementById('btn-undo').click();
                const mdDocAfterUndo = window.WebMemo.getEditor().state.doc.toString();

                // TAB-F011: dblclick .tab-close must NOT open rename input; dblclick .tab renames & detaches handle
                const mdTab = window.WebMemo.getAppData().tabs.find(t => t.id === mdTabId);
                mdTab.handle = { name: 'doc.md', queryPermission: async () => 'granted', isSameEntry: async () => false };
                nodeAfterSwitch.querySelector('.tab-close').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
                const renameOpenedOnCloseBtn = !!document.querySelector('.tab-rename-input');

                nodeAfterSwitch.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
                const renameInput = document.querySelector('.tab-rename-input');
                const renameOpenedOnTab = !!renameInput;
                if (renameInput) {
                    renameInput.value = 'plain.txt';
                    renameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
                }
                await new Promise((r) => setTimeout(r, 80));
                const renamedTitle = mdTab.title;
                const handleDetached = mdTab.handle === null;
                const markedDirtyOnDetach = mdTab.isModified === true;
                const langAfterRename = mdTab.lang;
                const mdAfterRename = mdTab.markdownMode;

                // TAB-F008 & DBG-F010: Confirm modal opens backdrop, Escape closes, save permission failure preserves error status
                const origShowSave = window.showSaveFilePicker;
                window.showSaveFilePicker = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
                window.WebMemo.actions.requestCloseTab(mdTabId);
                const backdropVisible = !document.getElementById('confirm-backdrop').classList.contains('hidden');
                document.getElementById('btn-confirm-save').click();
                await new Promise((r) => setTimeout(r, 80));
                const statusAfterSaveErr = document.getElementById('status-msg').textContent;
                const tabKeptOnSaveErr = window.WebMemo.getAppData().tabs.some(t => t.id === mdTabId);

                window.WebMemo.actions.requestCloseTab(mdTabId);
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
                const backdropClosedOnEsc = document.getElementById('confirm-backdrop').classList.contains('hidden');
                window.showSaveFilePicker = origShowSave;

                // TAB-F007: readonly handleSaveFile blocked before title/lang mutation
                const jsTab = window.WebMemo.getAppData().tabs.find(t => t.id === jsTabId);
                window.WebMemo.actions.switchTab(jsTabId);
                document.getElementById('btn-readonly').click();
                const roSaveResult = await window.WebMemo.actions.handleSaveFile(false);
                document.getElementById('btn-readonly').click();

                // TAB-F003/F004/F014: overflow tabs + scroll buttons + WAI-ARIA ArrowRight
                for (let i = 0; i < 14; i++) {
                    window.WebMemo.actions.addTab('overflow_' + i + '.txt', 'line ' + i);
                }
                await new Promise((r) => setTimeout(r, 80));
                const scrollBtnsVisible = !document.getElementById('btn-tab-scroll-right').classList.contains('hidden');
                const tablistRole = document.getElementById('tab-container').getAttribute('role');
                const tabRolesCount = document.querySelectorAll('#tab-container .tab[role="tab"]').length;

                // TAB-F013: middle-click auxclick & Alt+W close tab
                const beforeCloseCount = window.WebMemo.getAppData().tabs.length;
                const activeEl = document.querySelector('#tab-container .tab.active');
                activeEl.dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true }));
                const afterMiddleClickCount = window.WebMemo.getAppData().tabs.length;
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', altKey: true, bubbles: true, cancelable: true }));
                const afterAltWCount = window.WebMemo.getAppData().tabs.length;
                const undoEnabledAfterClose = !document.getElementById('btn-undo-tab').disabled;

                return {
                    undoInitiallyDisabled,
                    previewHiddenOnMd,
                    previewHiddenOnJs,
                    sameTabNodeOnSwitch,
                    mdDocAfterUndo,
                    renameOpenedOnCloseBtn,
                    renameOpenedOnTab,
                    renamedTitle,
                    handleDetached,
                    markedDirtyOnDetach,
                    langAfterRename,
                    mdAfterRename,
                    backdropVisible,
                    statusAfterSaveErr,
                    tabKeptOnSaveErr,
                    backdropClosedOnEsc,
                    roSaveResult,
                    scrollBtnsVisible,
                    tablistRole,
                    tabRolesCount,
                    beforeCloseCount,
                    afterMiddleClickCount,
                    afterAltWCount,
                    undoEnabledAfterClose
                };
            `);

            await chrome.browserCdp.send('Target.closeTarget', { targetId: tabPage.targetId });

            assert.equal(res.undoInitiallyDisabled, true);
            assert.equal(res.previewHiddenOnMd, false);
            assert.equal(res.previewHiddenOnJs, true);
            assert.equal(res.sameTabNodeOnSwitch, true, 'TAB-F010: switchTab must update active state in-place');
            assert.equal(res.mdDocAfterUndo, '# One', 'TAB-F006: per-tab Undo history must stay intact across tab switches');
            assert.equal(res.renameOpenedOnCloseBtn, false);
            assert.equal(res.renameOpenedOnTab, true);
            assert.equal(res.renamedTitle, 'plain.txt');
            assert.equal(res.handleDetached, true);
            assert.equal(res.markedDirtyOnDetach, true);
            assert.equal(res.langAfterRename, 'Plain Text');
            assert.equal(res.mdAfterRename, false);
            assert.equal(res.backdropVisible, true);
            assert.equal(res.statusAfterSaveErr, 'Save failed (permission required)', 'DBG-F010: error status must not be overwritten by Ready');
            assert.equal(res.tabKeptOnSaveErr, true);
            assert.equal(res.backdropClosedOnEsc, true);
            assert.equal(res.roSaveResult, false, 'TAB-F007: handleSaveFile must reject readonly tab');
            assert.equal(res.scrollBtnsVisible, true);
            assert.equal(res.tablistRole, 'tablist');
            assert.ok(res.tabRolesCount >= 16);
            assert.equal(res.afterMiddleClickCount, res.beforeCloseCount - 1);
            assert.equal(res.afterAltWCount, res.beforeCloseCount - 2);
            assert.equal(res.undoEnabledAfterClose, true);
        });

        await t.test('12. MD-F004..F009 & SEC-F009..F010: KaTeX currency/inline, Mermaid cleanup/CJK, TOC sourceLine, links, large warning & DOM clobbering', async () => {
            const mdPage = await chrome.newPage();
            await mdPage.send('Page.navigate', { url: `${baseUrl}/index.html` });
            await mdPage.waitFor('window.WebMemo && window.WebMemo.getEditor()', 25000);

            const res = await mdPage.eval(`
                window.WebMemo.actions.applyLanguage('en');

                const mdDoc = [
                    '# First $x^2$ Heading',
                    '',
                    'External [Site](https://example.com) and [Jump](#second-heading).',
                    '',
                    '<form id="md-toc"></form><div style="color:red"><style>body{display:none}</style></div>',
                    '',
                    'Inline $E=mc^2$, multiline $a\\n+ b$, currency $10 and $20, $10\\n$20, escaped \\\\$100, and code \`\`$not_math$\`\`.',
                    '',
                    '~~~',
                    '# FakeHeadingInsideTildeFence',
                    '$$not_katex_fence$$',
                    '~~~',
                    '',
                    '> $$\\\\sum_{i=1}^{n} i$$',
                    '',
                    '## Second Heading',
                    '',
                    '\`\`\`mermaid',
                    '%% 한국어 주석 유지 테스트',
                    'graph TD',
                    '    A[시작] --> B[끝]',
                    '    click A "https://example.com" _blank',
                    '\`\`\`',
                    '',
                    '\`\`\`mermaid',
                    'invalid $$$ syntax',
                    '\`\`\`'
                ].join('\\n');

                window.WebMemo.actions.addTab('complex.md', mdDoc);
                await window.WebMemo.actions.updateMarkdownPreview();

                const previewEl = document.getElementById('preview');
                const links = Array.from(previewEl.querySelectorAll('a'));
                const extLink = links.find(a => a.getAttribute('href') === 'https://example.com');
                const svgExtLink = previewEl.querySelector('svg a');
                const intLink = links.find(a => a.getAttribute('href') === '#second-heading');
                const clobberForm = previewEl.querySelector('form[id="md-toc"]');
                const userStyleTags = Array.from(previewEl.querySelectorAll('style')).filter(el => !el.closest('.mermaid-rendered')).length;
                const userInlineStyleCount = Array.from(previewEl.querySelectorAll('div[style]')).filter(el => !el.closest('.katex') && !el.closest('.mermaid-rendered')).length;
                const realTocSame = document.getElementById('md-toc') && document.getElementById('md-toc').tagName === 'NAV';

                const katexCount = previewEl.querySelectorAll('.katex').length;
                const katexAnnotations = previewEl.querySelectorAll('.katex annotation[encoding="application/x-tex"]').length;
                const previewText = previewEl.textContent;
                const mermaidSvgs = previewEl.querySelectorAll('.mermaid-rendered svg').length;
                const mermaidErrors = previewEl.querySelectorAll('.mermaid-error').length;
                const leakedBodyMermaid = document.querySelectorAll('body > [id^="dmermaid-"], body > [id^="mermaid-svg-"]').length;

                const cjkPreprocess = window.WebMemo.helpers.preprocessMermaidCJK('%% 한국어 주석\\nxychart-beta\\n  title 매출 현황');

                const tocButtons = Array.from(document.querySelectorAll('#md-toc button.md-toc-item'));
                const tocTexts = tocButtons.map(b => b.textContent);
                const secondSourceLine = Number(tocButtons[1]?.dataset.sourceLine || '0');
                tocButtons[1]?.click();
                const editorLineAfterTocClick = window.WebMemo.getEditor().state.doc.lineAt(window.WebMemo.getEditor().state.selection.main.head).number;

                // Internal anchor click should not navigate window.location
                const hrefBeforeAnchor = location.href;
                intLink?.click();
                const hrefAfterAnchor = location.href;

                // MD-F008: >100k warning + force preview button
                window.WebMemo.actions.addTab('big.md', '# Big\\n' + 'A'.repeat(100500));
                await window.WebMemo.actions.updateMarkdownPreview();
                const hasLargeWarning = !!document.querySelector('.preview-large-warning');
                const forceBtn = document.getElementById('btn-force-preview');
                const hasForceBtn = !!forceBtn;
                forceBtn?.click();
                await window.WebMemo.actions.updateMarkdownPreview();
                const renderedBigHeading = document.querySelector('#preview h1')?.textContent || '';

                return {
                    extTarget: extLink?.getAttribute('target'),
                    extRel: extLink?.getAttribute('rel'),
                    svgLinkTarget: svgExtLink?.getAttribute('target'),
                    svgLinkRel: svgExtLink?.getAttribute('rel'),
                    clobberedIdPresent: !!clobberForm,
                    userStyleTags,
                    userInlineStyleCount,
                    realTocSame,
                    katexCount,
                    katexAnnotations,
                    hasCurrencyPlain: previewText.includes('$10 and $20') && previewText.includes('$10') && previewText.includes('$20'),
                    hasEscapedDollar: previewText.includes('escaped $100'),
                    hasCodeSpanDollar: previewText.includes('$not_math$'),
                    mermaidSvgs,
                    mermaidErrors,
                    leakedBodyMermaid,
                    cjkPreprocess,
                    tocTagNames: tocButtons.map(b => b.tagName),
                    tocTexts,
                    secondSourceLine,
                    editorLineAfterTocClick,
                    anchorKeptUrl: hrefBeforeAnchor === hrefAfterAnchor,
                    hasLargeWarning,
                    hasForceBtn,
                    renderedBigHeading
                };
            `);

            await chrome.browserCdp.send('Target.closeTarget', { targetId: mdPage.targetId });

            assert.equal(res.extTarget, '_blank');
            assert.equal(res.extRel, 'noopener noreferrer');
            assert.equal(res.svgLinkTarget, '_blank', 'SEC-F010: Mermaid SVG xlink:href link must get target=_blank');
            assert.equal(res.svgLinkRel, 'noopener noreferrer', 'SEC-F010: Mermaid SVG xlink:href link must get rel=noopener noreferrer');
            assert.equal(res.clobberedIdPresent, false, 'SEC-F009: DOM clobbering id inside #preview must be stripped');
            assert.equal(res.userStyleTags, 0, 'User Markdown <style> tags must be forbidden by DOMPurify');
            assert.equal(res.userInlineStyleCount, 0, 'User Markdown inline style attributes must be forbidden by DOMPurify');
            assert.equal(res.realTocSame, true);
            assert.equal(res.katexCount, 4, 'Should render $x^2$, $E=mc^2$, multiline $a\\n+ b$, and blockquote $$...$$');
            assert.ok(res.katexAnnotations >= 4, 'MD-F005/F008: KaTeX MathML <annotation encoding> must be preserved');
            assert.equal(res.hasCurrencyPlain, true, 'MD-F005: currency $10 and $20 must stay literal text');
            assert.equal(res.hasEscapedDollar, true, 'MD-F005: \\\\$100 must render as $100');
            assert.equal(res.hasCodeSpanDollar, true);
            assert.equal(res.mermaidSvgs, 1);
            assert.equal(res.mermaidErrors, 1);
            assert.equal(res.leakedBodyMermaid, 0, 'MD-F006: no leaked mermaid SVG elements under <body>');
            assert.ok(res.cjkPreprocess.startsWith('%% 한국어 주석\n'), 'MD-F006: comment lines starting with %% must not be quoted');
            assert.ok(res.cjkPreprocess.includes('title "매출 현황"'));
            assert.deepEqual(res.tocTagNames, ['BUTTON', 'BUTTON']);
            assert.equal(res.tocTexts.some(txt => txt.includes('FakeHeadingInsideTildeFence')), false, 'MD-F007: tilde fence must not leak into TOC');
            assert.equal(res.tocTexts[0].includes('math'), false, 'MD-F009: TOC text must exclude hidden .katex-mathml text if plain');
            assert.equal(res.editorLineAfterTocClick, res.secondSourceLine, 'MD-F007: TOC click must jump cursor to exact source line');
            assert.equal(res.anchorKeptUrl, true);
            assert.equal(res.hasLargeWarning, true);
            assert.equal(res.hasForceBtn, true);
            assert.equal(res.renderedBigHeading, 'Big');
        });

        await t.test('13. MD-F002 / MD-F003 / SEC-F011: Mobile 375px layout, @media print & dark Mermaid print swap, restore bounds', async () => {
            // Mobile 375x812 cold boot check
            const mobPage = await chrome.newPage();
            await mobPage.send('Emulation.setDeviceMetricsOverride', {
                width: 375,
                height: 812,
                deviceScaleFactor: 2,
                mobile: true
            });
            await mobPage.send('Page.navigate', { url: `${baseUrl}/index.html` });
            await mobPage.waitFor('window.WebMemo && window.WebMemo.getEditor()', 25000);

            const mobRes = await mobPage.eval(`
                window.WebMemo.actions.addTab('mob.md', '# Heading 1\\n\\nBody text\\n\\n## Heading 2');
                await window.WebMemo.actions.updateMarkdownPreview();

                const contentDir = getComputedStyle(document.getElementById('content-area')).flexDirection;
                const tabRect = document.querySelector('#tab-container .tab').getBoundingClientRect();
                const closeRect = document.querySelector('#tab-container .tab-close').getBoundingClientRect();
                const tocHiddenInitially = document.getElementById('md-toc').classList.contains('hidden');

                document.getElementById('btn-toc-toggle').click();
                const tocVisibleAfterToggle = !document.getElementById('md-toc').classList.contains('hidden');
                const tocPos = getComputedStyle(document.getElementById('md-toc')).position;

                return {
                    contentDir,
                    tabWidth: tabRect.width,
                    closeWidth: closeRect.width,
                    closeHeight: closeRect.height,
                    tocHiddenInitially,
                    tocVisibleAfterToggle,
                    tocPos
                };
            `);
            await chrome.browserCdp.send('Target.closeTarget', { targetId: mobPage.targetId });

            assert.equal(mobRes.contentDir, 'column', 'MD-F002: mobile 375px must stack vertically');
            assert.ok(mobRes.tabWidth >= 111.5, 'Mobile tab min-width must be >= 112px');
            assert.ok(mobRes.closeWidth >= 27.5 && mobRes.closeHeight >= 27.5, 'Mobile tab close button must be >= 28x28');
            assert.equal(mobRes.tocHiddenInitially, true, 'Mobile TOC must start collapsed');
            assert.equal(mobRes.tocVisibleAfterToggle, true);
            assert.equal(mobRes.tocPos, 'absolute', 'Mobile TOC must open as overlay drawer');

            // Print media + SEC-F011 payload bounds check on desktop page
            const printAndSec = await page.eval(`
                window.WebMemo.actions.setTheme('dark');
                window.WebMemo.actions.addTab('print.md', '# Print Title\\n\\n\`\`\`mermaid\\ngraph LR\\n  A-->B\\n\`\`\`');
                await window.WebMemo.actions.updateMarkdownPreview();

                window.dispatchEvent(new Event('beforeprint'));
                const swappedAttr = document.querySelector('#preview .mermaid-rendered')?.dataset.printSwapped || '';
                return { swappedAttr };
            `);
            await page.send('Emulation.setEmulatedMedia', { media: 'print' });
            const printCss = await page.eval(`
                const res = {
                    toolbarDisplay: getComputedStyle(document.querySelector('.toolbar')).display,
                    tabBarDisplay: getComputedStyle(document.querySelector('.tab-bar')).display,
                    tocDisplay: getComputedStyle(document.getElementById('md-toc')).display,
                    resizerDisplay: getComputedStyle(document.getElementById('panel-resizer')).display,
                    previewBg: getComputedStyle(document.getElementById('preview')).backgroundColor
                };
                window.dispatchEvent(new Event('afterprint'));
                res.afterPrintSwapped = document.querySelector('#preview .mermaid-rendered')?.dataset.printSwapped || '';

                // SEC-F011 bounds check
                let tooManyTabsThrew = false;
                try {
                    window.WebMemo.helpers.sanitizeWorkspaceData({ tabs: Array.from({ length: 201 }, () => ({ title: 'a', content: '' })) }, { requireTabs: true });
                } catch (e) {
                    tooManyTabsThrew = true;
                }
                const clamped = window.WebMemo.helpers.sanitizeWorkspaceData({
                    tabs: [
                        [1, 2, 3],
                        { title: 'T'.repeat(400), lang: 'L'.repeat(120), content: 'ok' }
                    ]
                }, { requireTabs: true });

                window.WebMemo.actions.setTheme('white');
                res.tooManyTabsThrew = tooManyTabsThrew;
                res.arrayTabDefaulted = typeof clamped.tabs[0].title === 'string' && clamped.tabs[0].content === '';
                res.clampedTitleLen = clamped.tabs[1].title.length;
                res.clampedLangLen = clamped.tabs[1].lang.length;
                return res;
            `);
            await page.send('Emulation.setEmulatedMedia', { media: '' });

            assert.equal(printAndSec.swappedAttr, '1', 'MD-F003: dark Mermaid diagram must swap to light SVG on beforeprint');
            assert.equal(printCss.afterPrintSwapped, '', 'MD-F003: afterprint must restore dark SVG');
            assert.equal(printCss.toolbarDisplay, 'none');
            assert.equal(printCss.tabBarDisplay, 'none');
            assert.equal(printCss.tocDisplay, 'none');
            assert.equal(printCss.resizerDisplay, 'none');
            assert.equal(printCss.previewBg, 'rgb(255, 255, 255)');
            assert.equal(printCss.tooManyTabsThrew, true, 'SEC-F011: >200 tabs restore payload must throw');
            assert.equal(printCss.arrayTabDefaulted, true);
            assert.equal(printCss.clampedTitleLen, 255);
            assert.equal(printCss.clampedLangLen, 64);
        });
    } finally {
        await chrome.close();
        server.close();
    }
});
