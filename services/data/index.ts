/**
 * Data Provider Module
 *
 * Unified data provider system for IHL analysis.
 * Supports pluggable providers with capability-based design.
 *
 * Current Providers:
 * - OSM (OpenStreetMap via Overpass API) - IHL Search + Protected Sites + Map
 * - NOMINATIM (OSM Geocoding) - Protected Sites (coordinate refinement)
 */

// Core types
export * from './types';

// Capability interfaces
export * from './capabilities';

// Utilities
export * from './utils';

// Registry
export { dataProviderRegistry } from './registry';

// ─────────────────────────────────────────────────────────────────────────────
// Initialize and register default providers
// ─────────────────────────────────────────────────────────────────────────────

import { dataProviderRegistry } from './registry';
import { OSMDataProvider } from './providers/osm';
import { NominatimProvider } from './providers/nominatim';
import { protectedSitesCache } from './cache';

let providersInitialized = false;

export function ensureProvidersInitialized(): void {
    if (providersInitialized) return;

    dataProviderRegistry.register(new OSMDataProvider());
    dataProviderRegistry.register(new NominatimProvider());

    dataProviderRegistry.setDefault('IHL_SEARCH', 'OSM');
    dataProviderRegistry.setDefault('PROTECTED_SITES', 'OSM');
    dataProviderRegistry.setDefault('MAP', 'OSM');

    if (typeof window !== 'undefined') {
        protectedSitesCache.initialize().catch(console.warn);
    }

    providersInitialized = true;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper functions for backward compatibility
// ─────────────────────────────────────────────────────────────────────────────

import { MapArrow, MapUnit, IHLSearchResult } from '../../types';
import { isIHLSearchProvider } from './capabilities/ihl-search';
import { DataRequestOptions } from './types';
import { analyzeUnitRangeRisks } from './utils/unit-range-risk';

/**
 * Result of IHL search including provider metadata
 */
export interface IHLSearchResponse {
    results: IHLSearchResult[];
    /** The provider that was actually used */
    actualProviderId: string;
    /** Whether a fallback to a different provider occurred */
    didFallback: boolean;
}

/**
 * Run IHL search using the specified provider
 * This is the main entry point for IHL analysis (backward compatible)
 * Returns metadata about which provider was actually used
 */
export async function runIHLSearch(
    arrows: MapArrow[],
    providerId: string = 'OSM',
    options?: DataRequestOptions,
    units: MapUnit[] = []
): Promise<IHLSearchResponse> {
    ensureProvidersInitialized();
    const unitRangeResults = analyzeUnitRangeRisks(arrows, units);
    const provider = dataProviderRegistry.getWithFallback('IHL_SEARCH', providerId);

    if (!provider || !isIHLSearchProvider(provider)) {
        console.warn('No IHL search provider available');
        return {
            results: unitRangeResults,
            actualProviderId: '',
            didFallback: false
        };
    }

    const actualProviderId = provider.info.id;
    const didFallback = actualProviderId !== providerId;

    const results = await provider.analyzeArrows(arrows, options);

    return {
        results: [...results, ...unitRangeResults],
        actualProviderId,
        didFallback
    };
}
