/**
 * Protected Sites Capability
 * Interface for providers that can search for protected sites
 */

import { Position, ProtectedSite, ProtectedSiteCategory, BoundingBox } from '@/types';
import { DataProvider, DataRequestOptions, ProtectedSiteResult } from '../types';

/**
 * Protected sites search capability interface
 */
export interface ProtectedSitesCapability {
    /**
     * Search for protected sites near a location
     */
    searchProtectedSites(
        center: Position,
        category: ProtectedSiteCategory,
        radiusMeters?: number,
        options?: DataRequestOptions
    ): Promise<ProtectedSite[]>;

    /**
     * Search for protected sites with source precision metadata (optional)
     */
    searchProtectedSitesEnhanced?(
        center: Position,
        category: ProtectedSiteCategory,
        radiusMeters?: number,
        options?: DataRequestOptions
    ): Promise<ProtectedSiteResult[]>;

    /**
     * Search for protected sites within bounds (optional)
     */
    searchProtectedSitesInBounds?(
        bounds: BoundingBox,
        categories: ProtectedSiteCategory[],
        options?: DataRequestOptions
    ): Promise<ProtectedSite[]>;
}

/**
 * Type guard to check if a provider has protected sites capability
 */
export function isProtectedSitesProvider(
    provider: DataProvider
): provider is DataProvider & ProtectedSitesCapability {
    return provider.info.capabilities.includes('PROTECTED_SITES');
}
