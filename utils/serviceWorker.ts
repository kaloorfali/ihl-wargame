/**
 * Service Worker Registration Utility
 *
 * Handles registering and managing the service worker for offline support.
 */

export interface ServiceWorkerConfig {
    onSuccess?: () => void;
    onUpdate?: (registration: ServiceWorkerRegistration) => void;
    onOffline?: () => void;
    onOnline?: () => void;
}

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1']);
const APP_CACHE_PREFIX = 'ihl-presenter-';

function shouldDisableServiceWorkerForCurrentHost(): boolean {
    if (typeof window === 'undefined') return false;
    if (process.env.NEXT_PUBLIC_ENABLE_LOCAL_SERVICE_WORKER === 'true') return false;
    return LOCAL_HOSTNAMES.has(window.location.hostname);
}

async function clearAppServiceWorkerCaches(): Promise<void> {
    if (typeof window === 'undefined' || !('caches' in window)) return;

    const cacheNames = await caches.keys();
    await Promise.all(
        cacheNames
            .filter((name) => name.startsWith(APP_CACHE_PREFIX))
            .map((name) => caches.delete(name))
    );
}

/**
 * Register the service worker
 */
export async function registerServiceWorker(config: ServiceWorkerConfig = {}): Promise<ServiceWorkerRegistration | null> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
        console.log('[SW] Service workers not supported');
        return null;
    }

    if (shouldDisableServiceWorkerForCurrentHost()) {
        await unregisterServiceWorker();
        await clearAppServiceWorkerCaches();
        console.log('[SW] Skipping service worker on localhost');
        return null;
    }

    // Only register in production
    if (process.env.NODE_ENV !== 'production') {
        console.log('[SW] Skipping service worker in development');
        return null;
    }

    try {
        const registration = await navigator.serviceWorker.register('/sw.js', {
            scope: '/',
        });

        console.log('[SW] Service worker registered:', registration.scope);

        // Check for updates
        registration.onupdatefound = () => {
            const installingWorker = registration.installing;
            if (!installingWorker) return;

            installingWorker.onstatechange = () => {
                if (installingWorker.state === 'installed') {
                    if (navigator.serviceWorker.controller) {
                        // New update available
                        console.log('[SW] New content available; please refresh.');
                        config.onUpdate?.(registration);
                    } else {
                        // Content cached for offline use
                        console.log('[SW] Content cached for offline use.');
                        config.onSuccess?.();
                    }
                }
            };
        };

        // Listen for network status changes
        if (config.onOnline || config.onOffline) {
            window.addEventListener('online', () => config.onOnline?.());
            window.addEventListener('offline', () => config.onOffline?.());
        }

        return registration;
    } catch (error) {
        console.error('[SW] Service worker registration failed:', error);
        return null;
    }
}

/**
 * Unregister all service workers
 */
export async function unregisterServiceWorker(): Promise<boolean> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
        return false;
    }

    try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const registration of registrations) {
            await registration.unregister();
        }
        console.log('[SW] Service workers unregistered');
        return true;
    } catch (error) {
        console.error('[SW] Failed to unregister service workers:', error);
        return false;
    }
}

/**
 * Send a message to the service worker
 */
export function sendMessageToServiceWorker(message: Record<string, unknown>): void {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
        return;
    }

    navigator.serviceWorker.controller?.postMessage(message);
}

/**
 * Notify service worker of auth state change
 */
export function notifyAuthStateChange(isAuthenticated: boolean): void {
    sendMessageToServiceWorker({
        type: 'AUTH_STATE_CHANGED',
        isAuthenticated,
    });
}
