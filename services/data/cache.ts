/**
 * Protected Sites Cache
 *
 * Geohash-based spatial caching with IndexedDB persistence.
 * Optimized for high-volume protected sites lookups (500+/session).
 */

import { Position, BoundingBox, ProtectedSiteCategory } from '../../types';
import { ProtectedSiteResult } from './types';

// Constants
const DB_NAME = 'ihl-protected-sites-cache';
const DB_VERSION = 1;
const STORE_NAME = 'sites';
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days - protected sites rarely change
const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 24 hours - data older than this is "stale" but valid
const MAX_CACHE_ENTRIES = 10000;
const GEOHASH_PRECISION = 6; // ~1.2km x 0.6km cells
const INDEXEDDB_INIT_TIMEOUT_MS = 5000; // 5 second timeout for IndexedDB initialization

// Base32 characters for geohash encoding
const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

interface CacheEntry {
    key: string;
    data: ProtectedSiteResult[];
    timestamp: number;
    ttl: number;
    geohash: string;
    category: string;
    provider: string;
    lastAccessed: number; // For LRU eviction
}

interface CacheStats {
    memoryEntries: number;
    dbEntries: number;
    hits: number;
    misses: number;
    hitRate: number;
}

/**
 * Encode latitude/longitude to geohash string
 */
function encodeGeohash(lat: number, lng: number, precision: number = GEOHASH_PRECISION): string {
    let latRange = [-90.0, 90.0];
    let lngRange = [-180.0, 180.0];
    let hash = '';
    let bit = 0;
    let ch = 0;
    let isEven = true;

    while (hash.length < precision) {
        if (isEven) {
            const mid = (lngRange[0] + lngRange[1]) / 2;
            if (lng >= mid) {
                ch |= 1 << (4 - bit);
                lngRange[0] = mid;
            } else {
                lngRange[1] = mid;
            }
        } else {
            const mid = (latRange[0] + latRange[1]) / 2;
            if (lat >= mid) {
                ch |= 1 << (4 - bit);
                latRange[0] = mid;
            } else {
                latRange[1] = mid;
            }
        }

        isEven = !isEven;
        bit++;

        if (bit === 5) {
            hash += BASE32[ch];
            bit = 0;
            ch = 0;
        }
    }

    return hash;
}

/**
 * Get geohashes covering a bounding box
 */
function getGeohashesForBounds(bounds: BoundingBox, precision: number = GEOHASH_PRECISION): string[] {
    const hashes = new Set<string>();

    // Sample points within the bounding box
    const latStep = (bounds.north - bounds.south) / 3;
    const lngStep = (bounds.east - bounds.west) / 3;

    for (let lat = bounds.south; lat <= bounds.north; lat += latStep) {
        for (let lng = bounds.west; lng <= bounds.east; lng += lngStep) {
            hashes.add(encodeGeohash(lat, lng, precision));
        }
    }

    // Always include corners and center
    hashes.add(encodeGeohash(bounds.south, bounds.west, precision));
    hashes.add(encodeGeohash(bounds.south, bounds.east, precision));
    hashes.add(encodeGeohash(bounds.north, bounds.west, precision));
    hashes.add(encodeGeohash(bounds.north, bounds.east, precision));
    hashes.add(encodeGeohash(
        (bounds.north + bounds.south) / 2,
        (bounds.east + bounds.west) / 2,
        precision
    ));

    return Array.from(hashes);
}

export class ProtectedSitesCache {
    private db: IDBDatabase | null = null;
    private memoryCache: Map<string, CacheEntry> = new Map();
    private initPromise: Promise<void> | null = null;
    private hits = 0;
    private misses = 0;

    /**
     * Initialize IndexedDB connection with timeout to prevent hanging
     */
    async initialize(): Promise<void> {
        // Return existing promise if initialization is in progress
        if (this.initPromise) return this.initPromise;

        this.initPromise = new Promise((resolve) => {
            // Check if IndexedDB is available
            if (typeof indexedDB === 'undefined') {
                console.warn('IndexedDB not available, using memory cache only');
                resolve();
                return;
            }

            // Set up timeout to prevent hanging if IndexedDB.open never completes
            let timeoutId: ReturnType<typeof setTimeout> | null = setTimeout(() => {
                timeoutId = null;
                console.warn('IndexedDB initialization timed out, using memory cache only');
                resolve();
            }, INDEXEDDB_INIT_TIMEOUT_MS);

            const clearTimeoutAndResolve = () => {
                if (timeoutId) {
                    clearTimeout(timeoutId);
                    timeoutId = null;
                }
            };

            try {
                const request = indexedDB.open(DB_NAME, DB_VERSION);

                request.onerror = () => {
                    clearTimeoutAndResolve();
                    console.warn('Failed to open IndexedDB, using memory cache only');
                    resolve(); // Don't reject, just use memory cache
                };

                request.onsuccess = () => {
                    clearTimeoutAndResolve();
                    this.db = request.result;

                    // Handle database close events (e.g., version change from another tab)
                    this.db.onversionchange = () => {
                        this.db?.close();
                        this.db = null;
                        this.initPromise = null; // Allow re-initialization
                    };

                    this.cleanupExpired().catch(console.warn);
                    resolve();
                };

                request.onupgradeneeded = (event) => {
                    const db = (event.target as IDBOpenDBRequest).result;

                    if (!db.objectStoreNames.contains(STORE_NAME)) {
                        const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
                        store.createIndex('geohash', 'geohash', { unique: false });
                        store.createIndex('timestamp', 'timestamp', { unique: false });
                    }
                };

                request.onblocked = () => {
                    clearTimeoutAndResolve();
                    console.warn('IndexedDB blocked by another connection, using memory cache only');
                    resolve();
                };
            } catch (error) {
                clearTimeoutAndResolve();
                console.warn('IndexedDB initialization failed:', error);
                resolve();
            }
        });

        return this.initPromise;
    }

    /**
     * Generate cache key
     */
    private getCacheKey(geohash: string, category: string, provider: string): string {
        return `${geohash}:${category}:${provider}`;
    }

    /**
     * Get cached results for a position
     */
    async get(
        center: Position,
        category: ProtectedSiteCategory,
        provider: string
    ): Promise<ProtectedSiteResult[] | null> {
        await this.initialize();

        const geohash = encodeGeohash(center.lat, center.lng);
        const key = this.getCacheKey(geohash, category, provider);

        // Check memory cache first
        const memEntry = this.memoryCache.get(key);
        if (memEntry && !this.isExpired(memEntry)) {
            // Update lastAccessed for LRU tracking
            memEntry.lastAccessed = Date.now();
            this.hits++;
            return memEntry.data;
        }

        // Check IndexedDB
        if (this.db) {
            try {
                const entry = await this.getFromDb(key);
                if (entry && !this.isExpired(entry)) {
                    // Update lastAccessed and promote to memory cache
                    entry.lastAccessed = Date.now();
                    this.memoryCache.set(key, entry);
                    this.enforceMemoryLimit();
                    this.hits++;
                    return entry.data;
                }
            } catch (error) {
                console.warn('Cache DB read failed:', error);
            }
        }

        this.misses++;
        return null;
    }

    /**
     * Get cached results for bounds (returns combined results from all covered geohashes)
     */
    async getForBounds(
        bounds: BoundingBox,
        categories: ProtectedSiteCategory[],
        provider: string
    ): Promise<{ results: ProtectedSiteResult[]; complete: boolean }> {
        await this.initialize();

        const geohashes = getGeohashesForBounds(bounds);
        const allResults: ProtectedSiteResult[] = [];
        const seenIds = new Set<string>();
        let complete = true;

        for (const geohash of geohashes) {
            for (const category of categories) {
                const key = this.getCacheKey(geohash, category, provider);

                // Check memory cache
                const memEntry = this.memoryCache.get(key);
                if (memEntry && !this.isExpired(memEntry)) {
                    // Update lastAccessed for LRU tracking
                    memEntry.lastAccessed = Date.now();
                    for (const site of memEntry.data) {
                        if (!seenIds.has(site.id)) {
                            seenIds.add(site.id);
                            allResults.push(site);
                        }
                    }
                    continue;
                }

                // Check IndexedDB
                if (this.db) {
                    try {
                        const entry = await this.getFromDb(key);
                        if (entry && !this.isExpired(entry)) {
                            // Update lastAccessed and promote to memory cache
                            entry.lastAccessed = Date.now();
                            this.memoryCache.set(key, entry);
                            for (const site of entry.data) {
                                if (!seenIds.has(site.id)) {
                                    seenIds.add(site.id);
                                    allResults.push(site);
                                }
                            }
                            continue;
                        }
                    } catch {
                        // Ignore DB errors
                    }
                }

                // Missing data for this geohash/category
                complete = false;
            }
        }

        if (complete) this.hits++;
        else this.misses++;

        return { results: allResults, complete };
    }

    /**
     * Store results in cache
     */
    async set(
        center: Position,
        category: ProtectedSiteCategory,
        provider: string,
        results: ProtectedSiteResult[],
        ttl: number = DEFAULT_TTL_MS
    ): Promise<void> {
        await this.initialize();

        const geohash = encodeGeohash(center.lat, center.lng);
        const key = this.getCacheKey(geohash, category, provider);

        const now = Date.now();
        const entry: CacheEntry = {
            key,
            data: results,
            timestamp: now,
            ttl,
            geohash,
            category,
            provider,
            lastAccessed: now,
        };

        // Store in memory cache
        this.memoryCache.set(key, entry);
        this.enforceMemoryLimit();

        // Store in IndexedDB
        if (this.db) {
            try {
                await this.putToDb(entry);
            } catch (error) {
                console.warn('Cache DB write failed:', error);
            }
        }
    }

    /**
     * Store results across all geohashes covered by a bounding box
     */
    async setForBounds(
        bounds: BoundingBox,
        category: ProtectedSiteCategory,
        provider: string,
        results: ProtectedSiteResult[],
        ttl: number = DEFAULT_TTL_MS
    ): Promise<void> {
        await this.initialize();

        const now = Date.now();
        const geohashes = getGeohashesForBounds(bounds);
        const entries = geohashes.map((geohash): CacheEntry => ({
            key: this.getCacheKey(geohash, category, provider),
            data: results,
            timestamp: now,
            ttl,
            geohash,
            category,
            provider,
            lastAccessed: now,
        }));

        for (const entry of entries) {
            this.memoryCache.set(entry.key, entry);
        }
        this.enforceMemoryLimit();

        if (this.db) {
            for (const entry of entries) {
                try {
                    await this.putToDb(entry);
                } catch (error) {
                    console.warn('Cache DB write failed:', error);
                    break;
                }
            }
        }
    }

    /**
     * Invalidate cache entries
     */
    async invalidate(bounds?: BoundingBox): Promise<void> {
        await this.initialize();

        if (bounds) {
            const geohashes = getGeohashesForBounds(bounds);
            for (const geohash of geohashes) {
                // Remove all entries with this geohash prefix
                for (const [key] of this.memoryCache) {
                    if (key.startsWith(geohash)) {
                        this.memoryCache.delete(key);
                    }
                }
            }
            // Also remove from IndexedDB
            if (this.db) {
                try {
                    await this.removeFromDbByGeohashes(geohashes);
                } catch (error) {
                    console.warn('Cache DB invalidate failed:', error);
                }
            }
        } else {
            // Clear all
            this.memoryCache.clear();
            if (this.db) {
                try {
                    await this.clearDb();
                } catch (error) {
                    console.warn('Cache DB clear failed:', error);
                }
            }
        }
    }

    /**
     * Get cache statistics
     */
    getStats(): CacheStats {
        const total = this.hits + this.misses;
        return {
            memoryEntries: this.memoryCache.size,
            dbEntries: 0, // Would need async call to count
            hits: this.hits,
            misses: this.misses,
            hitRate: total > 0 ? Math.round((this.hits / total) * 100) : 0,
        };
    }

    /**
     * Reset statistics
     */
    resetStats(): void {
        this.hits = 0;
        this.misses = 0;
    }

    /**
     * Clean up expired entries
     */
    async cleanupExpired(): Promise<number> {
        let removed = 0;
        const now = Date.now();

        // Clean memory cache
        for (const [key, entry] of this.memoryCache) {
            if (this.isExpired(entry)) {
                this.memoryCache.delete(key);
                removed++;
            }
        }

        // Clean IndexedDB
        if (this.db) {
            try {
                removed += await this.cleanupDbExpired(now);
            } catch (error) {
                console.warn('Cache DB cleanup failed:', error);
            }
        }

        return removed;
    }

    /**
     * Check if entry is stale (older than threshold but not expired)
     * Stale entries can still be displayed but should trigger background refresh
     */
    isStaleEntry(entry: CacheEntry): boolean {
        const age = Date.now() - entry.timestamp;
        return age > STALE_THRESHOLD_MS && !this.isExpired(entry);
    }

    /**
     * Get cached data immediately without network fallback
     * Returns results even if stale, along with staleness info
     */
    async getCachedImmediate(
        center: Position,
        category: ProtectedSiteCategory,
        provider: string
    ): Promise<{ results: ProtectedSiteResult[] | null; isStale: boolean }> {
        await this.initialize();

        const geohash = encodeGeohash(center.lat, center.lng);
        const key = this.getCacheKey(geohash, category, provider);

        // Check memory cache first
        const memEntry = this.memoryCache.get(key);
        if (memEntry && !this.isExpired(memEntry)) {
            // Update lastAccessed for LRU tracking
            memEntry.lastAccessed = Date.now();
            return { results: memEntry.data, isStale: this.isStaleEntry(memEntry) };
        }

        // Check IndexedDB
        if (this.db) {
            try {
                const entry = await this.getFromDb(key);
                if (entry && !this.isExpired(entry)) {
                    // Update lastAccessed and promote to memory cache
                    entry.lastAccessed = Date.now();
                    this.memoryCache.set(key, entry);
                    this.enforceMemoryLimit();
                    return { results: entry.data, isStale: this.isStaleEntry(entry) };
                }
            } catch (error) {
                console.warn('Cache DB read failed:', error);
            }
        }

        return { results: null, isStale: false };
    }

    /**
     * Get cached data for bounds immediately without network fallback
     */
    async getCachedImmediateForBounds(
        bounds: BoundingBox,
        categories: ProtectedSiteCategory[],
        provider: string
    ): Promise<{ results: ProtectedSiteResult[]; isStale: boolean; hasCachedData: boolean }> {
        await this.initialize();

        const geohashes = getGeohashesForBounds(bounds);
        const allResults: ProtectedSiteResult[] = [];
        const seenIds = new Set<string>();
        let hasAnyStale = false;
        let hasCachedData = false;

        for (const geohash of geohashes) {
            for (const category of categories) {
                const key = this.getCacheKey(geohash, category, provider);

                // Check memory cache
                const memEntry = this.memoryCache.get(key);
                if (memEntry && !this.isExpired(memEntry)) {
                    // Update lastAccessed for LRU tracking
                    memEntry.lastAccessed = Date.now();
                    hasCachedData = true;
                    if (this.isStaleEntry(memEntry)) hasAnyStale = true;
                    for (const site of memEntry.data) {
                        if (!seenIds.has(site.id)) {
                            seenIds.add(site.id);
                            allResults.push(site);
                        }
                    }
                    continue;
                }

                // Check IndexedDB
                if (this.db) {
                    try {
                        const entry = await this.getFromDb(key);
                        if (entry && !this.isExpired(entry)) {
                            // Update lastAccessed and promote to memory cache
                            entry.lastAccessed = Date.now();
                            hasCachedData = true;
                            if (this.isStaleEntry(entry)) hasAnyStale = true;
                            this.memoryCache.set(key, entry);
                            for (const site of entry.data) {
                                if (!seenIds.has(site.id)) {
                                    seenIds.add(site.id);
                                    allResults.push(site);
                                }
                            }
                        }
                    } catch {
                        // Ignore DB errors
                    }
                }
            }
        }

        return { results: allResults, isStale: hasAnyStale, hasCachedData };
    }

    // Private helpers

    private isExpired(entry: CacheEntry): boolean {
        return Date.now() > entry.timestamp + entry.ttl;
    }

    private enforceMemoryLimit(): void {
        if (this.memoryCache.size <= MAX_CACHE_ENTRIES) return;

        // Proper LRU eviction: sort entries by lastAccessed and remove oldest
        const entries = Array.from(this.memoryCache.entries());
        entries.sort((a, b) => a[1].lastAccessed - b[1].lastAccessed);

        const toRemove = this.memoryCache.size - MAX_CACHE_ENTRIES + 100;
        for (let i = 0; i < toRemove && i < entries.length; i++) {
            this.memoryCache.delete(entries[i][0]);
        }
    }

    private getFromDb(key: string): Promise<CacheEntry | null> {
        return new Promise((resolve, reject) => {
            if (!this.db) {
                resolve(null);
                return;
            }

            const tx = this.db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const request = store.get(key);

            request.onsuccess = () => resolve(request.result || null);
            request.onerror = () => reject(request.error);
        });
    }

    private putToDb(entry: CacheEntry): Promise<void> {
        return new Promise((resolve, reject) => {
            if (!this.db) {
                resolve();
                return;
            }

            const tx = this.db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            const request = store.put(entry);

            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    private clearDb(): Promise<void> {
        return new Promise((resolve, reject) => {
            if (!this.db) {
                resolve();
                return;
            }

            const tx = this.db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            const request = store.clear();

            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    private cleanupDbExpired(now: number): Promise<number> {
        return new Promise((resolve, reject) => {
            if (!this.db) {
                resolve(0);
                return;
            }

            let removed = 0;
            const tx = this.db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            const request = store.openCursor();

            request.onsuccess = () => {
                const cursor = request.result;
                if (cursor) {
                    const entry = cursor.value as CacheEntry;
                    if (now > entry.timestamp + entry.ttl) {
                        cursor.delete();
                        removed++;
                    }
                    cursor.continue();
                }
            };

            tx.oncomplete = () => resolve(removed);
            tx.onerror = () => reject(tx.error);
        });
    }

    private removeFromDbByGeohashes(geohashes: string[]): Promise<number> {
        return new Promise((resolve, reject) => {
            if (!this.db) {
                resolve(0);
                return;
            }

            let removed = 0;
            const tx = this.db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            const index = store.index('geohash');

            // Remove entries matching any of the geohashes
            for (const geohash of geohashes) {
                const request = index.openCursor(IDBKeyRange.only(geohash));
                request.onsuccess = () => {
                    const cursor = request.result;
                    if (cursor) {
                        cursor.delete();
                        removed++;
                        cursor.continue();
                    }
                };
            }

            tx.oncomplete = () => resolve(removed);
            tx.onerror = () => reject(tx.error);
        });
    }
}

// Singleton instance
export const protectedSitesCache = new ProtectedSitesCache();
