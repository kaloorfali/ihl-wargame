import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { BoundingBox, ProtectedSiteCategory, DataProviderId } from '../types';
import { dataProviderRegistry, isProtectedSitesProvider, ensureProvidersInitialized } from '../services/data';
import { ProtectedSiteResult, ProtectedSitesSettings, DEFAULT_PROTECTED_SITES_SETTINGS } from '../services/data/types';
import { protectedSitesCache } from '../services/data/cache';
import { getBoundingBoxCenter, getBoundingBoxSearchRadiusMeters } from '../utils/spatial';

interface UseProtectedSitesOptions {
    viewportBounds: BoundingBox | undefined;
    providerId?: DataProviderId;
    debounceMs?: number;
    settings?: Partial<ProtectedSitesSettings>;
}

interface UseProtectedSitesReturn {
    /** Protected sites found in the current viewport */
    protectedSites: ProtectedSiteResult[];
    /** Currently active site categories to display */
    activeSiteCategories: ProtectedSiteCategory[];
    /** Toggle a category on/off */
    handleToggleSiteCategory: (cat: ProtectedSiteCategory) => void;
    /** Whether a search is currently in progress */
    isLoading: boolean;
    /** Error message if search failed */
    error: string | null;
    /** Cache statistics */
    cacheStats: { hitRate: number; memoryEntries: number };
    /** Clear the cache */
    clearCache: () => Promise<void>;
    /** Whether currently displaying cached (possibly stale) data */
    isCached: boolean;
}

export const getProtectedSiteSearchViewport = (bounds: BoundingBox) => ({
    center: getBoundingBoxCenter(bounds),
    radiusMeters: getBoundingBoxSearchRadiusMeters(bounds),
});

export const isProtectedSiteWithinBounds = (site: ProtectedSiteResult, bounds: BoundingBox): boolean =>
    site.location.lat >= bounds.south &&
    site.location.lat <= bounds.north &&
    site.location.lng >= bounds.west &&
    site.location.lng <= bounds.east;

export const useProtectedSites = ({
    viewportBounds,
    providerId = 'OSM',
    debounceMs = 1000,
    settings,
}: UseProtectedSitesOptions): UseProtectedSitesReturn => {
    const [protectedSites, setProtectedSites] = useState<ProtectedSiteResult[]>([]);
    const [activeSiteCategories, setActiveSiteCategories] = useState<ProtectedSiteCategory[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [cacheStats, setCacheStats] = useState({ hitRate: 0, memoryEntries: 0 });
    const [isCached, setIsCached] = useState(false);

    const siteSearchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);
    // Track current request ID to handle race conditions
    const requestIdRef = useRef(0);

    // Merge settings with defaults
    const mergedSettings = useMemo(
        () => ({ ...DEFAULT_PROTECTED_SITES_SETTINGS, ...settings }),
        [settings]
    );

    const handleToggleSiteCategory = useCallback((cat: ProtectedSiteCategory) => {
        setActiveSiteCategories(prev =>
            prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
        );
    }, []);

    const clearCache = useCallback(async () => {
        await protectedSitesCache.invalidate();
        setCacheStats(protectedSitesCache.getStats());
    }, []);

    useEffect(() => {
        // Initialize cache
        ensureProvidersInitialized();
        protectedSitesCache.initialize().catch(console.warn);
    }, []);

    useEffect(() => {
        // Clear existing timeout and abort controller
        if (siteSearchTimeoutRef.current) {
            clearTimeout(siteSearchTimeoutRef.current);
        }
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }

        if (activeSiteCategories.length === 0 || !viewportBounds) {
            setProtectedSites([]);
            setIsLoading(false);
            setError(null);
            setIsCached(false);
            return;
        }

        // Create new abort controller for this search
        abortControllerRef.current = new AbortController();
        // Increment request ID to track this specific request
        const currentRequestId = ++requestIdRef.current;
        const requestOptions = { signal: abortControllerRef.current.signal };

        // Helper to check if this request is still current
        const isStaleRequest = () => currentRequestId !== requestIdRef.current ||
                              abortControllerRef.current?.signal.aborted;

        const scheduleFetch = () => {
            if (isStaleRequest()) {
                return;
            }

            setIsLoading(true);
            setError(null);

            siteSearchTimeoutRef.current = setTimeout(async () => {
                try {
                    const { center, radiusMeters } = getProtectedSiteSearchViewport(viewportBounds);

                    const allResults: ProtectedSiteResult[] = [];
                    const seenIds = new Set<string>();

                    // Try each category
                    for (const category of activeSiteCategories) {
                        // Check if request is stale before each category
                        if (isStaleRequest()) {
                            return;
                        }

                        // Check cache first (for fresh data across the actual viewport)
                        const cached = await protectedSitesCache.getForBounds(
                            viewportBounds,
                            [category],
                            providerId
                        );

                        // Check again after async operation
                        if (isStaleRequest()) {
                            return;
                        }

                        if (cached.complete) {
                            // Cache hit - use cached results
                            for (const site of cached.results) {
                                if (!seenIds.has(site.id)) {
                                    seenIds.add(site.id);
                                    allResults.push(site);
                                }
                            }
                            continue;
                        }

                        // Cache miss - query provider
                        const provider = dataProviderRegistry.getWithFallback('PROTECTED_SITES', providerId);

                        if (!provider || !isProtectedSitesProvider(provider)) {
                            console.warn('No protected sites provider available');
                            continue;
                        }

                        // Check if provider has enhanced method
                        let results: ProtectedSiteResult[];
                        if (typeof provider.searchProtectedSitesEnhanced === 'function') {
                            results = await provider.searchProtectedSitesEnhanced(
                                center,
                                category,
                                radiusMeters,
                                requestOptions
                            );
                        } else {
                            // Fall back to basic method and convert
                            const basicResults = await provider.searchProtectedSites(
                                center,
                                category,
                                radiusMeters,
                                requestOptions
                            );
                            results = basicResults.map(site => ({
                                ...site,
                                precision: 'CENTROID' as const,
                                sourceProvider: providerId,
                            }));
                        }

                        results = results.filter(site => isProtectedSiteWithinBounds(site, viewportBounds));

                        // Check if stale after async API call
                        if (isStaleRequest()) {
                            return;
                        }

                        // Store in cache
                        await protectedSitesCache.setForBounds(
                            viewportBounds,
                            category,
                            providerId,
                            results,
                            mergedSettings.cacheTtlMs
                        );

                        // Add to results
                        for (const site of results) {
                            if (!seenIds.has(site.id)) {
                                seenIds.add(site.id);
                                allResults.push(site);
                            }
                        }
                    }

                    // Final check before updating state
                    if (isStaleRequest()) {
                        return;
                    }

                    setProtectedSites(allResults);
                    setIsCached(false); // Now showing fresh data
                    setError(null);
                    setCacheStats(protectedSitesCache.getStats());
                } catch (err) {
                    // Check if this request is still current before setting error state
                    if (isStaleRequest()) {
                        return;
                    }

                    console.error('Protected sites search failed:', err);
                    setError(err instanceof Error ? err.message : 'Search failed');
                    // Don't clear existing cached results on error
                } finally {
                    // Only update loading state if this is still the current request
                    if (!isStaleRequest()) {
                        setIsLoading(false);
                    }
                }
            }, debounceMs);
        };

        // STEP 1: Immediately show cached data (no debounce)
        // Use a separate flag to track if this request should still update state
        (async () => {
            try {
                const cachedResult = await protectedSitesCache.getCachedImmediateForBounds(
                    viewportBounds,
                    activeSiteCategories,
                    providerId
                );

                // Check staleness after async operation
                if (isStaleRequest()) return;

                if (cachedResult.hasCachedData) {
                    // Re-check staleness before state updates
                    if (isStaleRequest()) return;

                    // Show cached data immediately
                    setProtectedSites(cachedResult.results);
                    setIsCached(true);
                    setError(null);

                    // If data is fresh (not stale), we're done - no need to fetch
                    if (!cachedResult.isStale) {
                        // Re-check staleness before final state updates
                        if (isStaleRequest()) return;
                        setIsLoading(false);
                        setCacheStats(protectedSitesCache.getStats());
                        return;
                    }
                    // If stale, continue to background refresh below
                }
            } catch {
                // Ignore cache errors, proceed to fetch
            }
            if (!isStaleRequest()) {
                scheduleFetch();
            }
        })();

        return () => {
            if (siteSearchTimeoutRef.current) {
                clearTimeout(siteSearchTimeoutRef.current);
            }
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [activeSiteCategories, viewportBounds, providerId, debounceMs, mergedSettings.cacheTtlMs]);

    return {
        protectedSites,
        activeSiteCategories,
        handleToggleSiteCategory,
        isLoading,
        error,
        cacheStats,
        clearCache,
        isCached,
    };
};
