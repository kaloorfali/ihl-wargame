/**
 * Service Worker for IHL Presenter Offline Support
 *
 * Only static files are kept: manifest, icons, scripts and styles. Pages are always
 * fetched, so that a new version of the app shows up at once.
 */

// Cache version - increment to invalidate old caches
const CACHE_VERSION = 'v5';
const CACHE_NAME = `ihl-presenter-${CACHE_VERSION}`;

const STATIC_ASSETS = [
    '/manifest.json',
    '/favicon.ico',
];

// Patterns for static assets that can be cached dynamically
const CACHEABLE_PATTERNS = [
    /^\/icons\/.+\.(png|ico|svg)$/,
    /^\/images\/.+\.(png|jpg|jpeg|gif|webp|svg)$/,
    /^\/fonts\/.+\.(woff|woff2|ttf|eot)$/,
    /^\/_next\/static\/.+\.(js|css)$/,
];

/**
 * Check if a URL path matches a cacheable pattern
 */
function isCacheableStaticAsset(pathname) {
    return CACHEABLE_PATTERNS.some(pattern => pattern.test(pathname));
}

// Install event - cache static assets only
self.addEventListener('install', (event) => {
    console.log('[SW] Installing service worker...');

    event.waitUntil(
        caches.open(CACHE_NAME).then(async (cache) => {
            console.log('[SW] Caching static assets');
            // Cache assets individually to handle failures gracefully
            // (e.g., ad blockers blocking certain scripts)
            for (const asset of STATIC_ASSETS) {
                try {
                    await cache.add(asset);
                } catch (err) {
                    console.warn(`[SW] Failed to cache ${asset}:`, err.message);
                }
            }
        })
    );

    // Activate immediately
    self.skipWaiting();
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
    console.log('[SW] Activating service worker...');

    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames
                    .filter((name) => name.startsWith('ihl-presenter-') && name !== CACHE_NAME)
                    .map((name) => {
                        console.log('[SW] Deleting old cache:', name);
                        return caches.delete(name);
                    })
            );
        })
    );

    // Take control of all pages immediately
    self.clients.claim();
});

// Fetch event - only cache static assets, never navigation requests
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // Skip non-GET requests
    if (request.method !== 'GET') {
        return;
    }

    // Pages are never cached
    if (request.mode === 'navigate') {
        return;
    }

    // The API, map tiles and other sites are left alone
    if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
        return;
    }

    // Only cache explicitly allowed static assets
    const isStaticAsset = STATIC_ASSETS.includes(url.pathname) ||
                          isCacheableStaticAsset(url.pathname);

    if (!isStaticAsset) {
        return;
    }

    event.respondWith(
        caches.match(request).then((cachedResponse) => {
            // Return cached response if available
            if (cachedResponse) {
                // Fetch in background to update cache (stale-while-revalidate)
                event.waitUntil(
                    fetch(request).then((networkResponse) => {
                        if (networkResponse.ok) {
                            caches.open(CACHE_NAME).then((cache) => {
                                cache.put(request, networkResponse);
                            });
                        }
                    }).catch(() => {
                        // Network failed, but we have cache - that's fine
                    })
                );

                return cachedResponse;
            }

            // No cache - try network
            return fetch(request)
                .then((networkResponse) => {
                    // Cache successful responses for static assets
                    if (networkResponse.ok) {
                        const responseToCache = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => {
                            cache.put(request, responseToCache);
                        });
                    }
                    return networkResponse;
                })
                .catch(() => {
                    // Network failed and no cache for static asset
                    return new Response('Asset not available offline', { status: 503 });
                });
        })
    );
});

// Handle messages from the main app
self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});
