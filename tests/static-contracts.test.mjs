import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('index.html enforces CSP, 0 inline scripts/styles, 8 pinned SRIs, and --btn-hover fix', () => {
    const html = read('index.html');

    // Zero inline <script>
    const inlineScripts = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>/gi)];
    assert.equal(inlineScripts.length, 0, 'index.html must not contain inline <script> tags');

    // Zero inline style="..."
    const inlineStyles = [...html.matchAll(/\sstyle="/gi)];
    assert.equal(inlineStyles.length, 0, 'index.html must not contain static inline style attributes');

    // CSP meta present, tightened self-hosted rules, and no unsafe-inline in script-src
    assert.match(html, /<meta\s+http-equiv="Content-Security-Policy"/i);
    assert.match(html, /script-src\s+'self'\s+https:\/\/cdn\.jsdelivr\.net\s+https:\/\/cdnjs\.cloudflare\.com;/);
    assert.match(html, /object-src\s+'none'/);
    assert.match(html, /base-uri\s+'self'/);
    assert.match(html, /form-action\s+'none'/);
    assert.equal(html.includes('esm.sh'), false, 'index.html CSP must not reference esm.sh after self-hosting CM6');
    assert.equal(html.includes('fonts.googleapis.com'), false, 'index.html must not reference Google Fonts after self-hosting fonts');
    assert.equal(html.includes('fonts.gstatic.com'), false, 'index.html must not reference fonts.gstatic.com after self-hosting fonts');
    assert.ok(html.includes('fonts/fonts.css'), 'index.html must load self-hosted fonts/fonts.css');

    // No unpkg <script>
    assert.equal(/<script[^>]*unpkg\.com/i.test(html), false, 'unpkg.com must not be loaded as <script>');

    // 7 active pinned SRI resources (auto-render removed; marked/dompurify/mermaid/katex css+js/localforage/phosphor)
    const expectedSRIs = [
        ['marked@15.0.6', 'sha384-b5hg04N6F0rvyz1a/GVoPPY0JcqGTARCmEuFCqwQKX3zq7LsxhV+n+6Ykh2pQOCH'],
        ['dompurify@3.5.1', 'sha384-0wW2WsM7JTc/TTsxe+kNSzU+dvZH64ADzDeTAofsegjyZ0zHFqR13c2PNlRYidAV'],
        ['mermaid@11.12.3', 'sha384-jFhLSLFn4m565eRAS0CDMWubMqOtfZWWbE8kqgGdU+VHbJ3B2G/4X8u+0BM8MtdU'],
        ['katex@0.19.1/dist/katex.min.css', 'sha384-WwGtaC6ywCHxA5cstpj/3+xIZvTez8dq2IcBQaXRkenHZ7FVVq1ZROtURwfbtTlG'],
        ['katex@0.19.1/dist/katex.min.js', 'sha384-a1WQdjRj162i159OYq041X6I4K8NenkrI09LlPmiHg0YOb7CR+wJOraXwK9abpnE'],
        ['localforage/1.10.0', 'sha384-MTDrIlFOzEqpmOxY6UIA/1Zkh0a64UlmJ6R0UrZXqXCPx99siPGi8EmtQjIeCcTH'],
        ['@phosphor-icons/web@2.1.1/src/regular/style.css', 'sha384-6p9AefaqUhEVheRlj1mpAkbngHXy9mbYMrIdcIt4Jlc9lOLIablJq3bBsLOjGwZ7']
    ];
    for (const [pkg, sri] of expectedSRIs) {
        assert.ok(html.includes(pkg), `Missing ${pkg} in index.html`);
        assert.ok(html.includes(sri), `Missing SRI ${sri} for ${pkg} in index.html`);
    }

    // --bg-hover typo eliminated
    assert.equal(html.includes('--bg-hover'), false, '--bg-hover must be replaced with --btn-hover');
});

test('app.js uses self-hosted CM6 bundle, strict Mermaid/DOMPurify style hardening, and zero esm.sh dependency', () => {
    const app = read('app.js');

    // Self-hosted CM6 bundle & 0 esm.sh imports
    assert.equal(app.includes('esm.sh'), false, 'app.js must not import from esm.sh after self-hosting vendor/cm6-bundle.js');
    assert.ok(app.includes('./vendor/cm6-bundle.js'), 'app.js must load ./vendor/cm6-bundle.js');
    assert.ok(fs.existsSync(path.join(ROOT, 'vendor/cm6-bundle.js')), 'vendor/cm6-bundle.js must exist');
    assert.ok(fs.existsSync(path.join(ROOT, 'fonts/fonts.css')), 'fonts/fonts.css must exist');
    assert.ok(fs.existsSync(path.join(ROOT, '.nojekyll')), '.nojekyll must exist for GitHub Pages');
    for (const fontFile of [
        'fonts/inter-latin-400-normal.woff2',
        'fonts/inter-latin-500-normal.woff2',
        'fonts/inter-latin-600-normal.woff2',
        'fonts/jetbrains-mono-latin-400-normal.woff2',
        'fonts/jetbrains-mono-latin-500-normal.woff2'
    ]) {
        assert.ok(fs.existsSync(path.join(ROOT, fontFile)), `Missing self-hosted font ${fontFile}`);
    }

    // Mermaid strict mode & no loose mode
    assert.match(app, /securityLevel:\s*'strict'/);
    assert.equal(/securityLevel:\s*'loose'/.test(app), false, 'Mermaid securityLevel loose must not be present');
    assert.match(app, /trust:\s*false/);
    assert.match(app, /FORBID_TAGS:\s*\['style'\]/);
    assert.match(app, /FORBID_ATTR:\s*\['style'\]/);
    assert.ok(app.includes("getAttribute('xlink:href')"), 'DOMPurify hook must check xlink:href for Mermaid SVG external links');

    // No dropInstance call and no emergencyTriggered auto-download loop
    assert.equal(/\.dropInstance\s*\(/.test(app), false, 'dropInstance() must never be called');
    assert.equal(app.includes('emergencyTriggered'), false, 'Legacy emergencyTriggered auto-download must be removed');

    // Dead code & unsafe template HTML removed
    assert.equal(app.includes('updateActiveTabContent'), false, 'Orphan updateActiveTabContent must be removed');
    assert.equal(app.includes("getElementById('file-input')"), false, 'Dead fileInput reference must be removed');
    assert.equal(/tabEl\.innerHTML\s*=/.test(app), false, 'renderTabs must not assign tabEl.innerHTML');
    assert.equal(/tocEl\.innerHTML\s*=/.test(app), false, 'tocEl must not assign innerHTML');
    assert.equal(/placeholder\.outerHTML\s*=/.test(app), false, 'placeholder.outerHTML must not be used');
    assert.equal(/lang:\s*'text\/plain'/.test(app), false, 'Default tab lang should use Plain Text');
    assert.equal(/addTab\([^)]*'text\/plain'/.test(app), false, 'addTab default lang should use Plain Text');

    // Functional replace for codeblock $$ preservation
    assert.match(app, /\.replace\(codePhs\[i\]\.token,\s*\(\)\s*=>\s*codePhs\[i\]\.content\)/);
    assert.match(app, /\.replace\(inlinePhs\[i\]\.token,\s*\(\)\s*=>\s*inlinePhs\[i\]\.content\)/);

    // Turn 2 contracts: TAB-F001 DnD guard, SEC-F009..F011, MD-F005..F009
    assert.match(app, /if\s*\(draggingTabId\s*!==\s*null\s*\|\|\s*!hasFiles\)/);
    assert.match(app, /SANITIZE_NAMED_PROPS:\s*true/);
    assert.equal(/ADD_ATTR:\s*\[\s*'id'/.test(app), false, 'marked 1st-pass sanitize must not allow raw id attributes (SEC-F009)');
    assert.match(app, /ADD_TAGS:\s*\['annotation'\]/);
    assert.match(app, /ADD_ATTR:\s*\['encoding'\]/);
    assert.match(app, /MAX_RESTORE_FILE_BYTES\s*=\s*50\s*\*\s*1024\s*\*\s*1024/);
    assert.match(app, /MAX_RESTORE_TABS\s*=\s*200/);
    assert.match(app, /Object\.prototype\.hasOwnProperty\.call\(existing,\s*tabId\)/);
    assert.match(app, /createElement\('button'\)[\s\S]{0,160}md-toc-item/);
});

test('app.js i18nDict has identical 101-key coverage across all 5 languages', () => {
    const app = read('app.js');
    const match = app.match(/const i18nDict = (\{[\s\S]*?\n\});/);
    assert.ok(match, 'i18nDict object not found');
    const dict = vm.runInNewContext(`(${match[1]})`);
    const langs = Object.keys(dict);
    assert.deepEqual(langs, ['ko', 'en', 'ja', 'zh-TW', 'zh-CN']);

    const baseKeys = Object.keys(dict.ko).sort();
    assert.equal(baseKeys.length, 101);
    for (const lang of langs) {
        assert.deepEqual(Object.keys(dict[lang]).sort(), baseKeys, `Key mismatch in i18nDict.${lang}`);
    }
});

test('index.html and styles.css satisfy Turn 2 accessibility, resizer, modal, print, and mobile contracts', () => {
    const html = read('index.html');
    const css = read('styles.css');

    for (const marker of ['btn-toc-toggle', 'btn-tab-scroll-left', 'btn-tab-scroll-right', 'panel-resizer', 'confirm-backdrop', 'role="tablist"', 'role="dialog"', 'aria-modal="true"']) {
        assert.ok(html.includes(marker), `Missing Turn 2 markup marker: ${marker}`);
    }

    assert.match(css, /content:\s*attr\(data-drop-label\);/);
    assert.equal(css.includes('파일을 여기에 놓으세요'), false);
    assert.match(css, /\.confirm-btn-cancel[\s\S]*?var\(--btn-hover\)/);
    assert.match(css, /--link-color:/);
    assert.match(css, /:focus-visible/);
    assert.match(css, /\.tab\.drag-over-left/);
    assert.match(css, /\.tab\.drag-over-right/);
    assert.match(css, /\.tab-dirty-indicator/);
    assert.match(css, /\.tab-rename-input/);
    assert.match(css, /@media print[\s\S]*?\.md-toc[\s\S]*?\.panel-resizer[\s\S]*?\.modal-backdrop/);
    assert.match(css, /@media \(max-width: 768px\)[\s\S]*?flex-direction:\s*column/);
});

test('Docs contain zero stale IMP-F014 / IMP-F015 security/contract references', () => {
    const docFiles = ['spec.md', 'DESIGN_DECISIONS.md', 'designs.md', 'IMPLEMENTATION_SUMMARY.md', 'BUILD_GUIDE.md', 'README.md'];
    const stalePattern = /65키|65 translation|各65キー|各 65 鍵|各 65 键|58 DOM|emergencyTriggered|index\.html:257|localforage\.config|\(인라인 오버라이드\)/;
    for (const file of docFiles) {
        const content = read(file);
        assert.equal(stalePattern.test(content), false, `Stale IMP-F014 string found in ${file}`);
    }
    const spec = read('spec.md');
    assert.equal(spec.includes("ADD_ATTR: ['id'"), false, 'spec.md §17 must not list deprecated ADD_ATTR: [id]');
    assert.equal(spec.includes('Math.random'), false, 'spec.md §17 must not list deprecated Math.random placeholders');
});

test('privacy.html, README.md, and manifest.json disclose CDN requests, self-hosted assets, and Time Machine UI scope honestly', () => {
    const privacy = read('privacy.html');
    const readme = read('README.md');
    const manifest = JSON.parse(read('manifest.json'));

    for (const host of ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'unpkg.com']) {
        assert.ok(privacy.includes(host), `privacy.html must disclose ${host}`);
        assert.ok(readme.includes(host), `README.md must disclose ${host}`);
    }
    for (const removedHost of ['esm.sh', 'fonts.googleapis.com', 'fonts.gstatic.com']) {
        assert.equal(privacy.includes(removedHost), false, `privacy.html must not claim runtime requests to ${removedHost}`);
        assert.equal(readme.includes(removedHost), false, `README.md must not claim runtime requests to ${removedHost}`);
    }
    assert.equal(privacy.includes('100% 오프라인으로 동작'), false, 'privacy.html must not claim 100% offline with zero network requests');
    assert.equal(privacy.includes('100% offline, local-native'), false, 'privacy.html English section must not overclaim');

    // Time Machine Phase 6 disclosure in all 5 README language sections
    assert.equal((readme.match(/Phase 6/g) || []).length >= 5, true, 'README.md must note Time Machine UI is Phase 6 in all 5 languages');
    assert.equal(manifest.description.includes('works completely offline'), false);
});
