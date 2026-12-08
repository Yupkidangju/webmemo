import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

function loadServiceWorkerHarness(fetchImpl) {
    const listeners = {};
    const store = new Map();

    const makeCache = () => ({
        async addAll(urls) {
            for (const u of urls) store.set(u, { url: u, ok: true });
        },
        async add(u) {
            store.set(u, { url: u, ok: true });
        },
        async put(req, res) {
            const key = typeof req === 'string' ? req : req.url;
            store.set(key, res);
        },
        async match(req) {
            const key = typeof req === 'string' ? req : req.url;
            return store.get(key);
        }
    });

    const deletedKeys = [];
    const caches = {
        async open() { return makeCache(); },
        async keys() { return ['webmemo-v3.0.0', 'webmemo-v3.0.2', 'webmemo-v3.0.3']; },
        async delete(key) {
            if (key !== 'webmemo-v3.0.3') {
                deletedKeys.push(key);
                return true;
            }
            return false;
        },
        async match(req) {
            const key = typeof req === 'string' ? req : req.url;
            return store.get(key);
        }
    };

    class MockResponse {
        constructor(body, init = {}) {
            this.body = body;
            this.status = init.status ?? 200;
            this.statusText = init.statusText ?? 'OK';
            this.ok = this.status >= 200 && this.status < 300;
            this.type = init.type ?? 'basic';
            const hdrs = new Map();
            if (init.headers) {
                for (const [k, v] of Object.entries(init.headers)) {
                    hdrs.set(k.toLowerCase(), v);
                }
            }
            this.headers = { get: (k) => hdrs.get(k.toLowerCase()) || null };
        }
        clone() {
            return new MockResponse(this.body, {
                status: this.status,
                statusText: this.statusText,
                type: this.type,
                headers: { 'content-type': this.headers.get('content-type') || '' }
            });
        }
    }

    const context = {
        URL,
        Set,
        Promise,
        Response: MockResponse,
        caches,
        fetch: fetchImpl,
        self: {
            location: { origin: 'https://webmemo.example' },
            skipWaiting: () => Promise.resolve(),
            clients: { claim: () => Promise.resolve() },
            addEventListener: (type, fn) => { listeners[type] = fn; }
        }
    };

    vm.runInNewContext(swSource, context, { filename: 'sw.js' });
    return { listeners, store, context, MockResponse, deletedKeys };
}

test('sw.js uses CACHE_NAME webmemo-v3.0.3, includes self-hosted bundle/fonts & privacy.html, and drops esm.sh/Google Fonts', () => {
    assert.match(swSource, /const CACHE_NAME = 'webmemo-v3\.0\.3';/);
    assert.match(swSource, /'\.\/privacy\.html'/);
    assert.match(swSource, /'\.\/vendor\/cm6-bundle\.js'/);
    assert.match(swSource, /'\.\/fonts\/fonts\.css'/);
    assert.match(swSource, /unpkg\.com\/@phosphor-icons\/web@2\.1\.1\/src\/regular\/style\.css/);
    assert.match(swSource, /dompurify@3\.5\.1/);
    assert.match(swSource, /katex@0\.19\.1/);
    assert.equal(swSource.includes('esm.sh'), false, 'sw.js must not allowlist esm.sh after self-hosting CM6');
    assert.equal(swSource.includes('fonts.googleapis.com'), false, 'sw.js must not allowlist fonts.googleapis.com');
    assert.equal(swSource.includes('fonts.gstatic.com'), false, 'sw.js must not allowlist fonts.gstatic.com');
    assert.equal(/request\.url\.includes\(/.test(swSource), false, 'sw.js must not use request.url.includes()');
});

test('sw.js rejects spoofed CDN/origin URLs and intercepts valid origin/CDN URLs', async () => {
    let fetchCount = 0;
    const { listeners, store, MockResponse } = loadServiceWorkerHarness(async (req) => {
        fetchCount++;
        return new MockResponse('console.log(1);', {
            status: 200,
            type: 'cors',
            headers: { 'content-type': 'application/javascript; charset=utf-8' }
        });
    });

    const spoofedUrls = [
        'https://evil.example/esm.sh',
        'https://esm.sh/@codemirror/state@6.7.6',
        'https://fonts.googleapis.com/css2?family=Inter',
        'https://cdn.jsdelivr.net.evil.com/payload.js',
        'https://evil.example/?next=https://webmemo.example',
        'http://cdn.jsdelivr.net/npm/marked@15.0.6/marked.min.js' // non-HTTPS external CDN
    ];

    for (const url of spoofedUrls) {
        let responded = false;
        listeners.fetch({
            request: { method: 'GET', url, destination: 'script' },
            respondWith: () => { responded = true; },
            waitUntil: () => { }
        });
        assert.equal(responded, false, `Spoofed URL must NOT be intercepted: ${url}`);
    }
    assert.equal(fetchCount, 0);

    // Valid CDN request is intercepted & cached via waitUntil
    const waitPromises = [];
    let responsePromise;
    listeners.fetch({
        request: { method: 'GET', url: 'https://unpkg.com/@phosphor-icons/web@2.1.1/src/regular/style.css', destination: 'style' },
        respondWith: (p) => { responsePromise = p; },
        waitUntil: (p) => { waitPromises.push(p); }
    });
    assert.ok(responsePromise, 'Valid CDN URL must be intercepted');
    const res = await responsePromise;
    await Promise.all(waitPromises);
    assert.equal(res.status, 200);
    assert.ok(store.has('https://unpkg.com/@phosphor-icons/web@2.1.1/src/regular/style.css'));
});

test('sw.js refuses to cache captive-portal text/html for JS/CSS/font and refuses opaque responses', async () => {
    const { listeners, store, MockResponse } = loadServiceWorkerHarness(async (req) => {
        if (req.url.includes('dompurify')) {
            return new MockResponse('<html>Captive Portal</html>', {
                status: 200,
                type: 'cors',
                headers: { 'content-type': 'text/html; charset=utf-8' }
            });
        }
        return new MockResponse('', {
            status: 200,
            type: 'opaque',
            headers: { 'content-type': 'application/javascript' }
        });
    });

    const p1Wait = [];
    let p1;
    listeners.fetch({
        request: { method: 'GET', url: 'https://cdn.jsdelivr.net/npm/dompurify@3.5.1/dist/purify.min.js', destination: 'script' },
        respondWith: (p) => { p1 = p; },
        waitUntil: (p) => p1Wait.push(p)
    });
    await p1;
    await Promise.all(p1Wait);
    assert.equal(store.has('https://cdn.jsdelivr.net/npm/dompurify@3.5.1/dist/purify.min.js'), false, 'HTML response for JS CDN must not be cached');

    const p2Wait = [];
    let p2;
    listeners.fetch({
        request: { method: 'GET', url: 'https://cdn.jsdelivr.net/npm/marked@15.0.6/marked.min.js', destination: 'script' },
        respondWith: (p) => { p2 = p; },
        waitUntil: (p) => p2Wait.push(p)
    });
    await p2;
    await Promise.all(p2Wait);
    assert.equal(store.has('https://cdn.jsdelivr.net/npm/marked@15.0.6/marked.min.js'), false, 'Opaque response must not be cached');
});

test('sw.js returns neutral 503 Offline response on cache miss', async () => {
    const { listeners } = loadServiceWorkerHarness(async () => {
        throw new Error('Network down');
    });

    let p;
    listeners.fetch({
        request: { method: 'GET', url: 'https://webmemo.example/missing.js', destination: 'script' },
        respondWith: (resPromise) => { p = resPromise; },
        waitUntil: () => { }
    });
    const res = await p;
    assert.equal(res.status, 503);
    assert.equal(res.body, 'Offline - Resource not found');
});

test('sw.js precaches and caches all 20 KaTeX 0.19.1 woff2 font URLs (MD-F001)', async () => {
    const fontMatches = swSource.match(/https:\/\/cdn\.jsdelivr\.net\/npm\/katex@0\.19\.1\/dist\/fonts\/KaTeX_[^'"]+\.woff2/g) || [];
    assert.equal(fontMatches.length, 20, 'Expected 20 KaTeX woff2 font URLs in sw.js CDN_RESOURCES');
    assert.equal(new Set(fontMatches).size, 20, 'KaTeX woff2 font URLs must be distinct');

    const { listeners, store, MockResponse } = loadServiceWorkerHarness(async (req) => {
        return new MockResponse('woff2-binary', {
            status: 200,
            type: 'cors',
            headers: { 'content-type': 'font/woff2' }
        });
    });

    const installWait = [];
    listeners.install({
        waitUntil: (p) => installWait.push(p)
    });
    await Promise.all(installWait);
    for (const fontUrl of fontMatches) {
        assert.ok(store.has(fontUrl), `install must precache ${fontUrl}`);
    }
    assert.ok(store.has('./vendor/cm6-bundle.js'), 'install must precache self-hosted CM6 bundle');
    assert.ok(store.has('./fonts/fonts.css'), 'install must precache self-hosted fonts.css');
    assert.ok(store.has('./fonts/inter-latin-400-normal.woff2'), 'install must precache self-hosted Inter font');

    // Also verify fetch intercepts and caches font/woff2 response
    store.delete(fontMatches[0]);
    const fetchWait = [];
    let fetchPromise;
    listeners.fetch({
        request: { method: 'GET', url: fontMatches[0], destination: 'font' },
        respondWith: (p) => { fetchPromise = p; },
        waitUntil: (p) => fetchWait.push(p)
    });
    const fontRes = await fetchPromise;
    await Promise.all(fetchWait);
    assert.equal(fontRes.status, 200);
    assert.ok(store.has(fontMatches[0]), 'font/woff2 response must be stored in cache');
});

test('sw.js activate event deletes obsolete caches while keeping webmemo-v3.0.3 (DBG-F010)', async () => {
    const { listeners, deletedKeys } = loadServiceWorkerHarness(async () => null);
    const activateWait = [];
    listeners.activate({
        waitUntil: (p) => activateWait.push(p)
    });
    await Promise.all(activateWait);
    assert.deepEqual(deletedKeys.sort(), ['webmemo-v3.0.0', 'webmemo-v3.0.2']);
});
