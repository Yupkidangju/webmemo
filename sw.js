// WebMemo Pro Service Worker
// PWA 오프라인 캐싱 전략: Network First + Cache Fallback (정확 호스트 allowlist + 응답 검증)

const CACHE_NAME = 'webmemo-v3.0.3';

// 핵심 앱 파일 (앱 쉘 + 셀프호스팅 CM6 번들 및 폰트)
const APP_SHELL = [
    './',
    './index.html',
    './app.js',
    './styles.css',
    './manifest.json',
    './privacy.html',
    './icons/icon-512.png',
    './vendor/cm6-bundle.js',
    './fonts/fonts.css',
    './fonts/inter-latin-400-normal.woff2',
    './fonts/inter-latin-500-normal.woff2',
    './fonts/inter-latin-600-normal.woff2',
    './fonts/jetbrains-mono-latin-400-normal.woff2',
    './fonts/jetbrains-mono-latin-500-normal.woff2'
];

// CDN 리소스 (초기 캐싱 대상)
const CDN_RESOURCES = [
    'https://cdn.jsdelivr.net/npm/marked@15.0.6/marked.min.js',
    'https://cdn.jsdelivr.net/npm/dompurify@3.5.1/dist/purify.min.js',
    'https://cdn.jsdelivr.net/npm/mermaid@11.12.3/dist/mermaid.min.js',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.js',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css',
    'https://cdnjs.cloudflare.com/ajax/libs/localforage/1.10.0/localforage.min.js',
    'https://unpkg.com/@phosphor-icons/web@2.1.1/src/regular/style.css',
    'https://unpkg.com/@phosphor-icons/web@2.1.1/src/regular/Phosphor.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_AMS-Regular.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Caligraphic-Bold.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Caligraphic-Regular.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Fraktur-Bold.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Fraktur-Regular.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Main-Bold.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Main-BoldItalic.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Main-Italic.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Main-Regular.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Math-BoldItalic.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Math-Italic.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_SansSerif-Bold.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_SansSerif-Italic.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_SansSerif-Regular.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Script-Regular.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Size1-Regular.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Size2-Regular.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Size3-Regular.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Size4-Regular.woff2',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/KaTeX_Typewriter-Regular.woff2'
];

const ALLOWED_CDN_HOSTS = new Set([
    'cdn.jsdelivr.net',
    'cdnjs.cloudflare.com',
    'unpkg.com'
]);

function isAllowedRequestUrl(url) {
    if (url.origin === self.location.origin) return true;
    return url.protocol === 'https:' && ALLOWED_CDN_HOSTS.has(url.hostname);
}

function isCacheableResponse(request, url, response) {
    if (!response || !response.ok) return false;
    if (response.type !== 'basic' && response.type !== 'cors') return false;
    const contentType = (response.headers && response.headers.get('content-type') || '').toLowerCase();
    const isAssetRequest = request.destination === 'script' ||
        request.destination === 'style' ||
        request.destination === 'font' ||
        /\.(?:m?js|css|woff2?|ttf|otf)$/i.test(url.pathname);
    if (isAssetRequest && contentType.includes('text/html')) {
        return false;
    }
    return true;
}

// 설치 이벤트: 앱 쉘 캐싱
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(APP_SHELL).then(() => {
                return Promise.allSettled(
                    CDN_RESOURCES.map((url) => cache.add(url).catch(() => { }))
                );
            });
        })
    );
    self.skipWaiting();
});

// 활성화 이벤트: 이전 버전 캐시 정리
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.filter((key) => key !== CACHE_NAME)
                    .map((key) => caches.delete(key))
            );
        })
    );
    self.clients.claim();
});

// Fetch 이벤트: Network First 전략 + 정확 호스트 allowlist
self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    let url;
    try {
        url = new URL(request.url);
    } catch (e) {
        return;
    }

    if (!isAllowedRequestUrl(url)) return;

    event.respondWith(
        fetch(request).then((response) => {
            if (isCacheableResponse(request, url, response)) {
                const clone = response.clone();
                const cacheWrite = caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
                if (typeof event.waitUntil === 'function') {
                    event.waitUntil(cacheWrite);
                }
            }
            return response;
        }).catch(() => {
            return caches.match(request).then((cached) => {
                return cached || new Response('Offline - Resource not found', {
                    status: 503,
                    statusText: 'Service Unavailable'
                });
            });
        })
    );
});
