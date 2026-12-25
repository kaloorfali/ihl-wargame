/**
 * OSM Data Provider
 * OpenStreetMap data provider using Overpass API
 * Implements both IHL Search and Protected Sites capabilities
 */

import { Position, MapArrow, IHLSearchResult, ProtectedSite, ProtectedSiteCategory } from '@/types';
import { DataProvider, DataProviderInfo, DataRequestOptions, SearchFacility, ProtectedSiteResult } from '../../types';
import { IHLSearchCapability, analyzeArrowsSequentially } from '../../capabilities/ihl-search';
import { ProtectedSitesCapability } from '../../capabilities/protected-sites';
import { createSearchResult } from '../../utils/risk-assessment';
import { OverpassClient } from './overpass-client';

/**
 * OSM Data Provider
 * Uses free Overpass API to query OpenStreetMap data
 */
export class OSMDataProvider implements DataProvider, IHLSearchCapability, ProtectedSitesCapability {
    readonly info: DataProviderInfo = {
        id: 'OSM',
        name: 'OpenStreetMap',
        description: 'Free, community-maintained geographic data via Overpass API',
        capabilities: ['IHL_SEARCH', 'PROTECTED_SITES', 'MAP'],
        requiresApiKey: false
    };

    private client: OverpassClient;

    constructor() {
        this.client = new OverpassClient();
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // IHL Search Capability
    // ─────────────────────────────────────────────────────────────────────────────

    async searchNearTarget(
        target: Position,
        radiusMeters: number,
        options?: DataRequestOptions
    ): Promise<SearchFacility[]> {
        return this.client.searchFacilities(target.lat, target.lng, radiusMeters, options);
    }

    async analyzeArrow(arrow: MapArrow, options?: DataRequestOptions): Promise<IHLSearchResult> {
        if (arrow.arrowType !== 'ATTACK') {
            return {
                id: arrow.id,
                riskLevel: 'INFO',
                warning: 'Movement arrow - no IHL analysis required.',
                citation: 'N/A',
                location: arrow.to
            };
        }

        const burstRadius = arrow.burstRadius || 50;
        const checkRadius = Math.max(200, burstRadius + 50);

        try {
            const facilities = await this.searchNearTarget(arrow.to, checkRadius, options);
            return createSearchResult(arrow.id, arrow.to, facilities, burstRadius);

        } catch (error) {
            console.error('OSM Search Error:', error);
            return {
                id: arrow.id,
                riskLevel: 'INFO',
                warning: 'The map data could not be reached, so nothing was checked. Try again.',
                citation: 'Not checked',
                location: arrow.to
            };
        }
    }

    async analyzeArrows(
        arrows: MapArrow[],
        options?: DataRequestOptions
    ): Promise<IHLSearchResult[]> {
        return analyzeArrowsSequentially(arrows, (arrow) => this.analyzeArrow(arrow, options), options);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Protected Sites Capability
    // ─────────────────────────────────────────────────────────────────────────────

    /**
     * Search for protected sites (returns basic ProtectedSite)
     */
    async searchProtectedSites(
        center: Position,
        category: ProtectedSiteCategory,
        radiusMeters?: number,
        options?: DataRequestOptions
    ): Promise<ProtectedSite[]> {
        // Use enhanced method and convert to basic format
        const sites = await this.searchProtectedSitesEnhanced(center, category, radiusMeters, options);
        return sites.map(site => ({
            id: site.id,
            name: site.name,
            category: site.category,
            location: site.location,
        }));
    }

    /**
     * Enhanced search returning full precision metadata
     * Uses improved Overpass queries with polygon centroid calculation
     */
    async searchProtectedSitesEnhanced(
        center: Position,
        category: ProtectedSiteCategory,
        radiusMeters?: number,
        options?: DataRequestOptions
    ): Promise<ProtectedSiteResult[]> {
        return this.client.searchProtectedSitesEnhanced(center, category, radiusMeters, options);
    }
}
