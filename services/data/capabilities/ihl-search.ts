/**
 * IHL Search Capability
 * Interface for providers that can search for IHL concerns
 */

import { Position, MapArrow, IHLSearchResult } from '@/types';
import { DataProvider, DataRequestOptions, SearchFacility } from '../types';

/**
 * IHL search capability interface
 */
export interface IHLSearchCapability {
    /**
     * Search for protected facilities near a target location
     */
    searchNearTarget(
        target: Position,
        radiusMeters: number,
        options?: DataRequestOptions
    ): Promise<SearchFacility[]>;

    /**
     * Analyze an attack arrow for IHL concerns
     */
    analyzeArrow(arrow: MapArrow, options?: DataRequestOptions): Promise<IHLSearchResult>;

    /**
     * Analyze multiple attack arrows
     */
    analyzeArrows(arrows: MapArrow[], options?: DataRequestOptions): Promise<IHLSearchResult[]>;
}

/**
 * Type guard to check if a provider has IHL search capability
 */
export function isIHLSearchProvider(
    provider: DataProvider
): provider is DataProvider & IHLSearchCapability {
    return provider.info.capabilities.includes('IHL_SEARCH');
}

/**
 * Analyze multiple arrows using the provided single-arrow analyzer
 * Shared implementation to avoid duplication across providers
 */
export async function analyzeArrowsSequentially(
    arrows: MapArrow[],
    analyzeArrow: (arrow: MapArrow, options?: DataRequestOptions) => Promise<IHLSearchResult>,
    options?: DataRequestOptions
): Promise<IHLSearchResult[]> {
    const attackArrows = arrows.filter(a => a.arrowType === 'ATTACK');
    if (attackArrows.length === 0) {
        return [];
    }

    const results: IHLSearchResult[] = [];
    for (const arrow of attackArrows) {
        if (options?.signal?.aborted) break;
        const result = await analyzeArrow(arrow, options);
        results.push(result);
    }
    return results;
}
