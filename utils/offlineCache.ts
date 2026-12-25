/**
 * Offline Cache Utility
 *
 * Provides IndexedDB-based caching for presenter state
 * to support offline viewing (Feature 5).
 */

import type { ScenarioState, PresenterSettings } from '../types';

const DB_NAME = 'ihl-presenter-cache';
const DB_VERSION = 1;
const STORE_NAME = 'presenter-states';
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours
const DB_OPEN_TIMEOUT_MS = 5000;
const MAX_CACHED_STATE_BYTES = 3 * 1024 * 1024;
const MAX_CHANNEL_CODE_LENGTH = 64;

interface CachedState {
    channelCode: string;
    state: ScenarioState;
    settings?: PresenterSettings;
    slideIndex: number;
    version: number;
    cachedAt: number;
    expiresAt: number;
}

let dbInstance: IDBDatabase | null = null;

function getUtf8ByteLength(value: string): number {
    return new TextEncoder().encode(value).length;
}

function normalizeChannelCode(channelCode: string): string | null {
    if (typeof channelCode !== 'string') return null;
    const normalized = channelCode.trim();
    if (!normalized || normalized.length > MAX_CHANNEL_CODE_LENGTH) return null;
    return normalized;
}

function getSerializedSizeBytes(value: unknown): number {
    try {
        return getUtf8ByteLength(JSON.stringify(value));
    } catch {
        return Number.POSITIVE_INFINITY;
    }
}

function closeDbInstance(): void {
    if (dbInstance) {
        dbInstance.close();
        dbInstance = null;
    }
}

/**
 * Open the IndexedDB database
 */
async function openDB(): Promise<IDBDatabase> {
    if (dbInstance) return dbInstance;
    if (typeof indexedDB === 'undefined') {
        throw new Error('IndexedDB is not available');
    }

    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        let settled = false;
        let timeoutId: ReturnType<typeof setTimeout>;
        const fail = (error: unknown) => {
            if (settled) return;
            settled = true;
            globalThis.clearTimeout(timeoutId);
            reject(error);
        };
        const succeed = (db: IDBDatabase) => {
            if (settled) {
                db.close();
                return;
            }
            settled = true;
            globalThis.clearTimeout(timeoutId);
            dbInstance = db;
            dbInstance.onversionchange = () => {
                closeDbInstance();
            };
            // The browser can close it, for example when site data is removed.
            dbInstance.onclose = () => {
                dbInstance = null;
            };
            resolve(dbInstance);
        };
        timeoutId = globalThis.setTimeout(() => {
            fail(new Error('Timed out opening IndexedDB'));
        }, DB_OPEN_TIMEOUT_MS);

        request.onerror = () => {
            console.error('Failed to open IndexedDB:', request.error);
            fail(request.error);
        };

        request.onblocked = () => {
            closeDbInstance();
            fail(new Error('IndexedDB upgrade blocked by another tab'));
        };

        request.onsuccess = () => {
            succeed(request.result);
        };

        request.onupgradeneeded = (event) => {
            const db = (event.target as IDBOpenDBRequest).result;

            // Create object store if it doesn't exist
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                const store = db.createObjectStore(STORE_NAME, { keyPath: 'channelCode' });
                store.createIndex('expiresAt', 'expiresAt', { unique: false });
            }
        };
    });
}

/**
 * Cache a presenter state for offline access
 */
export async function cachePresenterState(
    channelCode: string,
    state: ScenarioState,
    slideIndex: number,
    version: number,
    settings?: PresenterSettings
): Promise<void> {
    try {
        const normalizedChannelCode = normalizeChannelCode(channelCode);
        if (!normalizedChannelCode) return;

        const db = await openDB();
        const now = Date.now();

        const cachedState: CachedState = {
            channelCode: normalizedChannelCode,
            state,
            settings,
            slideIndex: Number.isFinite(slideIndex) ? Math.max(0, Math.floor(slideIndex)) : 0,
            version: Number.isFinite(version) ? Math.max(0, Math.floor(version)) : 0,
            cachedAt: now,
            expiresAt: now + CACHE_TTL,
        };

        if (getSerializedSizeBytes(cachedState) > MAX_CACHED_STATE_BYTES) {
            console.warn('Presenter state cache skipped: payload exceeds offline cache size limit');
            return;
        }

        return await new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE_NAME, 'readwrite');
            const store = transaction.objectStore(STORE_NAME);
            const request = store.put(cachedState);

            transaction.oncomplete = () => resolve();
            transaction.onabort = () => reject(transaction.error);
            transaction.onerror = () => reject(transaction.error);
            request.onerror = () => {
                console.error('Failed to cache state:', request.error);
                reject(request.error);
            };
        });
    } catch (error) {
        console.error('Cache error:', error);
    }
}

/**
 * Retrieve cached state for a channel
 */
export async function getCachedState(channelCode: string): Promise<CachedState | null> {
    try {
        const normalizedChannelCode = normalizeChannelCode(channelCode);
        if (!normalizedChannelCode) return null;

        const db = await openDB();

        return await new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE_NAME, 'readonly');
            const store = transaction.objectStore(STORE_NAME);
            const request = store.get(normalizedChannelCode);

            request.onerror = () => {
                console.error('Failed to get cached state:', request.error);
                reject(request.error);
            };

            request.onsuccess = () => {
                const result = request.result as CachedState | undefined;

                // Check if expired
                if (result && result.expiresAt < Date.now()) {
                    // Delete expired entry
                    deleteCachedState(normalizedChannelCode);
                    resolve(null);
                } else {
                    resolve(result || null);
                }
            };
        });
    } catch (error) {
        console.error('Cache retrieval error:', error);
        return null;
    }
}

/**
 * Delete cached state for a channel
 */
export async function deleteCachedState(channelCode: string): Promise<void> {
    try {
        const normalizedChannelCode = normalizeChannelCode(channelCode);
        if (!normalizedChannelCode) return;

        const db = await openDB();

        return await new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE_NAME, 'readwrite');
            const store = transaction.objectStore(STORE_NAME);
            const request = store.delete(normalizedChannelCode);

            transaction.oncomplete = () => resolve();
            transaction.onabort = () => reject(transaction.error);
            transaction.onerror = () => reject(transaction.error);
            request.onerror = () => {
                console.error('Failed to delete cached state:', request.error);
                reject(request.error);
            };
        });
    } catch (error) {
        console.error('Cache deletion error:', error);
    }
}

/**
 * Clear all expired cache entries
 */
export async function clearExpiredCache(): Promise<number> {
    try {
        const db = await openDB();
        const now = Date.now();
        let deletedCount = 0;

        return await new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE_NAME, 'readwrite');
            const store = transaction.objectStore(STORE_NAME);
            const index = store.index('expiresAt');
            const range = IDBKeyRange.upperBound(now);
            const request = index.openCursor(range);

            request.onerror = () => {
                console.error('Failed to clear expired cache:', request.error);
                reject(request.error);
            };

            request.onsuccess = (event) => {
                const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
                if (cursor) {
                    cursor.delete();
                    deletedCount++;
                    cursor.continue();
                } else {
                    resolve(deletedCount);
                }
            };
        });
    } catch (error) {
        console.error('Cache cleanup error:', error);
        return 0;
    }
}

/**
 * Check if IndexedDB is available
 */
export function isOfflineCacheAvailable(): boolean {
    return typeof indexedDB !== 'undefined';
}

/**
 * Initialize offline cache (call on app startup)
 */
export async function initOfflineCache(): Promise<void> {
    if (!isOfflineCacheAvailable()) {
        console.warn('IndexedDB not available - offline caching disabled');
        return;
    }

    try {
        await openDB();
        // Clean up expired entries on startup
        const deleted = await clearExpiredCache();
        if (deleted > 0) {
            console.log(`Cleared ${deleted} expired cache entries`);
        }
    } catch (error) {
        console.error('Failed to initialize offline cache:', error);
    }
}
