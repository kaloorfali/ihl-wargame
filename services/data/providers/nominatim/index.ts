/**
 * Nominatim Data Provider
 * OpenStreetMap Nominatim geocoding service for coordinate refinement
 * Free API with 1 request/second rate limit
 */

import { Position, ProtectedSite, ProtectedSiteCategory } from '@/types';
import { DataProvider, DataProviderInfo, DataRequestOptions, ProtectedSiteResult, CoordinatePrecision } from '../../types';
import { ProtectedSitesCapability } from '../../capabilities/protected-sites';
import { rateLimiters } from '../../utils/rate-limiter';
import { metersToLatitudeDegrees, metersToLongitudeDegrees } from '@/utils/spatial';
import { calculateDistance } from '../../utils/distance';
import {
    clampSearchRadiusMeters,
    fetchWithTimeout,
    isAbortError,
    normalizeSearchCenter,
} from '../../utils/request';

const NOMINATIM_API_URL = 'https://nominatim.openstreetmap.org';

// Nominatim place class mappings to protected site categories
const CATEGORY_QUERIES: Record<ProtectedSiteCategory, string[]> = {
    SCHOOL: ['school', 'kindergarten', 'university', 'college'],
    HOSPITAL: ['hospital', 'clinic', 'doctors'],
    RELIGIOUS: ['place_of_worship', 'church', 'mosque', 'synagogue', 'temple'],
};

interface NominatimResult {
    place_id: number;
    osm_type: string;
    osm_id: number;
    lat: string;
    lon: string;
    display_name: string;
    class: string;
    type: string;
    importance: number;
    address?: Record<string, string>;
    boundingbox?: [string, string, string, string];
}

interface NominatimDetailsResult {
    place_id: number;
    osm_type: string;
    osm_id: number;
    centroid: { type: string; coordinates: [number, number] };
    geometry?: { type: string; coordinates: unknown };
    names?: Record<string, string>;
    addresstags?: Record<string, string>;
    extratags?: Record<string, string>;
}

/**
 * Nominatim Data Provider
 * Uses OpenStreetMap's free Nominatim geocoding service
 */
export class NominatimProvider implements DataProvider, ProtectedSitesCapability {
    readonly info: DataProviderInfo = {
        id: 'NOMINATIM',
        name: 'Nominatim (OSM Geocoding)',
        description: 'Free OSM geocoding for coordinate refinement (1 req/sec limit)',
        capabilities: ['PROTECTED_SITES'],
        requiresApiKey: false,
    };

    /**
     * Search for protected sites by category
     * Rate-limited to 1 request per second
     */
    async searchProtectedSites(
        center: Position,
        category: ProtectedSiteCategory,
        radiusMeters: number = 2000,
        options?: DataRequestOptions
    ): Promise<ProtectedSite[]> {
        const results = await this.searchProtectedSitesEnhanced(center, category, radiusMeters, options);
        return results.map(r => ({
            id: r.id,
            name: r.name,
            category: r.category,
            location: r.location,
        }));
    }

    /**
     * Enhanced search returning full precision metadata
     */
    async searchProtectedSitesEnhanced(
        center: Position,
        category: ProtectedSiteCategory,
        radiusMeters: number = 2000,
        options?: DataRequestOptions
    ): Promise<ProtectedSiteResult[]> {
        const queries = CATEGORY_QUERIES[category];
        if (!queries || queries.length === 0) {
            return [];
        }
        const safeCenter = normalizeSearchCenter(center);
        if (!safeCenter || options?.signal?.aborted) return [];
        const safeRadius = clampSearchRadiusMeters(radiusMeters);

        // Nominatim doesn't support radius search directly,
        // so we use a bounding box derived from the radius
        const latDelta = metersToLatitudeDegrees(safeRadius);
        const lngDelta = metersToLongitudeDegrees(safeRadius, safeCenter.lat);

        const viewbox = [
            safeCenter.lng - lngDelta,
            safeCenter.lat - latDelta,
            safeCenter.lng + lngDelta,
            safeCenter.lat + latDelta,
        ].join(',');

        const allResults: ProtectedSiteResult[] = [];

        // Search for each query term (rate-limited)
        for (const query of queries) {
            try {
                const results = await rateLimiters.nominatim.execute(
                    () => this.search(query, viewbox, options),
                    5 // Lower priority for category searches
                );

                for (const result of results) {
                    const site = this.parseResult(result, category, safeCenter);
                    if (site && site.distance !== undefined && site.distance <= safeRadius) {
                        allResults.push(site);
                    }
                }
            } catch (error) {
                if (isAbortError(error)) return [];
                console.warn(`Nominatim search failed for "${query}":`, error);
            }
        }

        // Deduplicate by OSM ID
        const seen = new Set<string>();
        return allResults.filter(site => {
            if (seen.has(site.id)) return false;
            seen.add(site.id);
            return true;
        });
    }

    /**
     * Refine coordinates for an existing protected site
     * Uses Nominatim's details endpoint for more precise location
     */
    async refineCoordinates(site: ProtectedSite): Promise<ProtectedSiteResult> {
        // Extract OSM type and ID from site ID if available
        const match = site.id.match(/osm-(\w+)-(\d+)/);

        if (match) {
            const [, osmType, osmId] = match;
            const osmTypeLetter = osmType === 'node' ? 'N' : osmType === 'way' ? 'W' : 'R';

            try {
                const details = await rateLimiters.nominatim.execute(
                    () => this.getDetails(osmTypeLetter, parseInt(osmId, 10)),
                    1 // High priority for refinement
                );

                if (details && details.centroid) {
                    const [lng, lat] = details.centroid.coordinates;
                    return {
                        id: site.id,
                        name: details.names?.name || site.name,
                        category: site.category,
                        location: { lat, lng },
                        precision: 'BUILDING',
                        sourceProvider: 'NOMINATIM',
                        confidence: 0.9,
                        rawTags: details.extratags,
                    };
                }
            } catch (error) {
                console.warn('Nominatim refinement failed:', error);
            }
        }

        // Fall back to reverse geocoding at the existing location
        try {
            const refined = await rateLimiters.nominatim.execute(
                () => this.reverse(site.location.lat, site.location.lng),
                1
            );

            if (refined) {
                return {
                    id: site.id,
                    name: refined.display_name.split(',')[0] || site.name,
                    category: site.category,
                    location: {
                        lat: parseFloat(refined.lat),
                        lng: parseFloat(refined.lon),
                    },
                    precision: 'BUILDING',
                    sourceProvider: 'NOMINATIM',
                    confidence: 0.85,
                };
            }
        } catch (error) {
            console.warn('Nominatim reverse geocoding failed:', error);
        }

        // Return original with minimal enhancement
        return {
            id: site.id,
            name: site.name,
            category: site.category,
            location: site.location,
            precision: 'CENTROID',
            sourceProvider: 'NOMINATIM',
            confidence: 0.6,
        };
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // Private API Methods
    // ─────────────────────────────────────────────────────────────────────────────

    /**
     * Search Nominatim for places
     */
    private async search(
        query: string,
        viewbox: string,
        options?: DataRequestOptions
    ): Promise<NominatimResult[]> {
        const params = new URLSearchParams({
            q: query,
            format: 'json',
            viewbox,
            bounded: '1',
            limit: '10',
            addressdetails: '1',
        });

        const response = await fetchWithTimeout(`${NOMINATIM_API_URL}/search?${params}`, {
            headers: {
                'User-Agent': 'IHL-Training-App/1.0',
                'Accept': 'application/json',
            },
        }, {
            signal: options?.signal,
            timeoutMs: 12000,
        });

        if (!response.ok) {
            throw new Error(`Nominatim search failed: ${response.status}`);
        }

        return response.json();
    }

    /**
     * Reverse geocode a position
     */
    private async reverse(
        lat: number,
        lng: number,
        options?: DataRequestOptions
    ): Promise<NominatimResult | null> {
        const params = new URLSearchParams({
            lat: lat.toString(),
            lon: lng.toString(),
            format: 'json',
            zoom: '18',
            addressdetails: '1',
        });

        const response = await fetchWithTimeout(`${NOMINATIM_API_URL}/reverse?${params}`, {
            headers: {
                'User-Agent': 'IHL-Training-App/1.0',
                'Accept': 'application/json',
            },
        }, {
            signal: options?.signal,
            timeoutMs: 12000,
        });

        if (!response.ok) {
            return null;
        }

        const result = await response.json();
        return result.error ? null : result;
    }

    /**
     * Get detailed information about a specific OSM object
     */
    private async getDetails(
        osmType: string,
        osmId: number,
        options?: DataRequestOptions
    ): Promise<NominatimDetailsResult | null> {
        const params = new URLSearchParams({
            osmtype: osmType,
            osmid: osmId.toString(),
            format: 'json',
            addressdetails: '1',
            extratags: '1',
            namedetails: '1',
            polygon_geojson: '0',
        });

        const response = await fetchWithTimeout(`${NOMINATIM_API_URL}/details?${params}`, {
            headers: {
                'User-Agent': 'IHL-Training-App/1.0',
                'Accept': 'application/json',
            },
        }, {
            signal: options?.signal,
            timeoutMs: 12000,
        });

        if (!response.ok) {
            return null;
        }

        return response.json();
    }

    /**
     * Parse a Nominatim result to ProtectedSiteResult
     */
    private parseResult(
        result: NominatimResult,
        category: ProtectedSiteCategory,
        queryCenter: Position
    ): ProtectedSiteResult | null {
        const lat = parseFloat(result.lat);
        const lng = parseFloat(result.lon);

        if (isNaN(lat) || isNaN(lng)) {
            return null;
        }

        // Determine precision based on OSM type
        let precision: CoordinatePrecision = 'CENTROID';
        if (result.osm_type === 'node') {
            precision = 'EXACT';
        } else if (result.osm_type === 'way') {
            precision = 'BUILDING';
        }

        const distance = calculateDistance(queryCenter.lat, queryCenter.lng, lat, lng);

        // Extract clean name from display_name
        const name = result.display_name.split(',')[0] || `${category} (Unlabeled)`;

        return {
            id: `nominatim-${result.osm_type}-${result.osm_id}`,
            name,
            category,
            location: { lat, lng },
            precision,
            sourceProvider: 'NOMINATIM',
            confidence: Math.min(result.importance + 0.3, 1.0),
            distance,
        };
    }
}
