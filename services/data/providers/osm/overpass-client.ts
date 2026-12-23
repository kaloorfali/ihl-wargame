/**
 * Overpass API Client
 * Shared client for querying OpenStreetMap data via Overpass API
 */

import { z } from 'zod';
import { Position, ProtectedSiteCategory } from '@/types';
import { DataRequestOptions, FacilityType, SearchFacility, ProtectedSiteResult, CoordinatePrecision } from '../../types';
import { calculateDistance } from '../../utils/distance';
import { rateLimiters } from '../../utils/rate-limiter';
import {
    clampSearchRadiusMeters,
    fetchWithTimeout,
    isAbortError,
    normalizeSearchCenter,
} from '../../utils/request';
import { withRetry, isRetryableError } from '@utils/retry';
import logger from '@utils/logger';
import { OVERPASS_CONFIG } from '@config/ui.config';
import { getOverpassRemarkError, OVERPASS_SERVERS } from './overpassServers';

const OVERPASS_PROXY_URL = '/api/data/overpass';

function getOverpassRequestUrl(): string {
    return typeof window === 'undefined' ? OVERPASS_SERVERS[0] : OVERPASS_PROXY_URL;
}

/** Zod schema for validating Overpass API response */
const OverpassElementSchema = z.object({
    id: z.number(),
    type: z.enum(['node', 'way', 'relation']),
    lat: z.number().optional(),
    lon: z.number().optional(),
    center: z.object({
        lat: z.number(),
        lon: z.number(),
    }).optional(),
    tags: z.record(z.string(), z.string()).optional(),
    nodes: z.array(z.number()).optional(),
    geometry: z.array(z.object({
        lat: z.number(),
        lon: z.number(),
    })).optional(),
});

const OverpassResponseSchema = z.object({
    elements: z.array(OverpassElementSchema),
});

/** Raw element from Overpass API response */
type OverpassElement = z.infer<typeof OverpassElementSchema>;

/**
 * Overpass API Client
 * Handles all Overpass API queries for OSM data
 */
export class OverpassClient {
    /**
     * Search for IHL-relevant facilities (schools, hospitals, religious sites, residential)
     */
    async searchFacilities(
        lat: number,
        lng: number,
        radius: number,
        options?: DataRequestOptions
    ): Promise<SearchFacility[]> {
        const center = normalizeSearchCenter({ lat, lng });
        if (!center) return [];
        const safeRadius = clampSearchRadiusMeters(radius);

        const query = `
            [out:json][timeout:${OVERPASS_CONFIG.defaultTimeoutSec}];
            (
              node["amenity"~"school|kindergarten|university|hospital|clinic|place_of_worship"](around:${safeRadius},${center.lat},${center.lng});
              way["amenity"~"school|kindergarten|university|hospital|clinic|place_of_worship"](around:${safeRadius},${center.lat},${center.lng});
              relation["amenity"~"school|kindergarten|university|hospital|clinic|place_of_worship"](around:${safeRadius},${center.lat},${center.lng});

              way["landuse"="residential"](around:${safeRadius},${center.lat},${center.lng});
              relation["landuse"="residential"](around:${safeRadius},${center.lat},${center.lng});
            );
            out center;
        `;

        const elements = await this.executeQuery(query, options);
        return this.parseToFacilities(elements, center.lat, center.lng);
    }

    /**
     * Search for protected sites by category
     */
    async searchProtectedSites(
        center: Position,
        category: ProtectedSiteCategory,
        radiusMeters: number = 2000,
        options?: DataRequestOptions
    ): Promise<{ id: string; name: string; location: Position }[]> {
        const queryTags = this.getCategoryQueryTags(category);
        if (!queryTags) {
            return [];
        }
        const safeCenter = normalizeSearchCenter(center);
        if (!safeCenter) return [];
        const safeRadius = clampSearchRadiusMeters(radiusMeters);

        const query = `
            [out:json][timeout:${OVERPASS_CONFIG.defaultTimeoutSec}];
            (
              node[${queryTags}](around:${safeRadius},${safeCenter.lat},${safeCenter.lng});
              way[${queryTags}](around:${safeRadius},${safeCenter.lat},${safeCenter.lng});
              relation[${queryTags}](around:${safeRadius},${safeCenter.lat},${safeCenter.lng});
            );
            out center;
        `;

        const elements = await this.executeQuery(query, options);
        return elements
            .slice(0, OVERPASS_CONFIG.maxResults)
            .map(el => this.parseToProtectedSite(el, category))
            .filter((site): site is NonNullable<typeof site> => site !== null);
    }

    /**
     * Execute an Overpass query with retry logic. Throws when there is no answer:
     * an empty list would say that no protected site is there.
     */
    private async executeQuery(
        query: string,
        options?: DataRequestOptions,
        timeoutSec: number = OVERPASS_CONFIG.defaultTimeoutSec
    ): Promise<OverpassElement[]> {
        try {
            return await withRetry(
                async () => {
                    const response = await fetchWithTimeout(getOverpassRequestUrl(), {
                        method: 'POST',
                        body: query,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded',
                        },
                    }, {
                        signal: options?.signal,
                        timeoutMs: (timeoutSec + 5) * 1000,
                    });

                    if (!response.ok) {
                        // Create error with status for retry logic to evaluate
                        const error = new Error(`Overpass API error: ${response.status}`);
                        (error as unknown as { status: number }).status = response.status;
                        throw error;
                    }

                    const data = await response.json();
                    if (getOverpassRemarkError(data)) {
                        throw new Error('Overpass could not finish the search');
                    }

                    // Validate response with Zod schema
                    const parsed = OverpassResponseSchema.safeParse(data);
                    if (!parsed.success) {
                        logger.warn('DATA', 'Invalid Overpass API response', parsed.error.message);
                        throw new Error('Invalid Overpass API response');
                    }

                    return parsed.data.elements;
                },
                {
                    maxAttempts: 3,
                    initialDelayMs: 1000,
                    maxDelayMs: 5000,
                    signal: options?.signal,
                    isRetryable: (error) => !isAbortError(error) && isRetryableError(error),
                    onRetry: (attempt, error, delayMs) => {
                        logger.warn('DATA', `Overpass API retry ${attempt}`, { error, delayMs });
                    },
                }
            );
        } catch (error) {
            if (isAbortError(error)) {
                return [];
            }
            logger.warn('DATA', 'Overpass API failed after retries', error);
            throw error;
        }
    }

    /**
     * Parse Overpass elements to SearchFacility array
     */
    private parseToFacilities(
        elements: OverpassElement[],
        targetLat: number,
        targetLng: number
    ): SearchFacility[] {
        const facilities: SearchFacility[] = [];

        for (const el of elements) {
            const facility = this.parseElement(el, targetLat, targetLng);
            if (facility) {
                facilities.push(facility);
            }
        }

        return facilities;
    }

    /**
     * Parse a single Overpass element to SearchFacility
     */
    private parseElement(
        element: OverpassElement,
        targetLat: number,
        targetLng: number
    ): SearchFacility | null {
        const loc = {
            lat: element.lat ?? element.center?.lat,
            lng: element.lon ?? element.center?.lon
        };

        if (loc.lat === undefined || loc.lng === undefined) return null;

        const tags = element.tags || {};
        const name = tags.name || 'Unknown Object';
        const amenity = tags.amenity;
        const landuse = tags.landuse;

        let type: FacilityType = 'UNKNOWN';

        if (amenity === 'school' || amenity === 'kindergarten' || amenity === 'university') {
            type = 'SCHOOL';
        } else if (amenity === 'hospital' || amenity === 'clinic') {
            type = 'HOSPITAL';
        } else if (amenity === 'place_of_worship') {
            type = 'RELIGIOUS';
        } else if (landuse === 'residential') {
            type = 'RESIDENTIAL';
        }

        if (type === 'UNKNOWN') return null;

        const distance = calculateDistance(targetLat, targetLng, loc.lat, loc.lng);

        return {
            name,
            type,
            location: { lat: loc.lat, lng: loc.lng },
            distance,
            tags
        };
    }

    /**
     * Parse an Overpass element to protected site format
     */
    private parseToProtectedSite(
        el: OverpassElement,
        category: ProtectedSiteCategory
    ): { id: string; name: string; location: Position } | null {
        const lat = el.lat ?? el.center?.lat;
        const lon = el.lon ?? el.center?.lon;

        if (lat === undefined || lon === undefined) return null;

        const name = el.tags?.name || `${category} (Unlabeled)`;

        return {
            id: `${category}-${el.id}`,
            name,
            location: { lat, lng: lon }
        };
    }

    /**
     * Get Overpass query tags for a protected site category
     */
    private getCategoryQueryTags(category: ProtectedSiteCategory): string | null {
        switch (category) {
            case 'SCHOOL':
                return '"amenity"~"school|kindergarten|university"';
            case 'HOSPITAL':
                return '"amenity"~"hospital|clinic"';
            case 'RELIGIOUS':
                return '"amenity"~"place_of_worship"';
            default:
                return null;
        }
    }

    /**
     * Enhanced search for protected sites with better coordinate precision.
     * Uses geometry output to calculate true polygon centroids instead of bounding box centers.
     */
    async searchProtectedSitesEnhanced(
        center: Position,
        category: ProtectedSiteCategory,
        radiusMeters: number = 2000,
        options?: DataRequestOptions
    ): Promise<ProtectedSiteResult[]> {
        const queryTags = this.getCategoryQueryTags(category);
        if (!queryTags) {
            return [];
        }
        const safeCenter = normalizeSearchCenter(center);
        if (!safeCenter) return [];
        const safeRadius = clampSearchRadiusMeters(radiusMeters);

        // Enhanced query: use 'out geom' to get full geometry for ways
        // This allows us to calculate true polygon centroids
        const query = `
            [out:json][timeout:${OVERPASS_CONFIG.enhancedTimeoutSec}];
            (
              node[${queryTags}](around:${safeRadius},${safeCenter.lat},${safeCenter.lng});
              way[${queryTags}](around:${safeRadius},${safeCenter.lat},${safeCenter.lng});
              relation[${queryTags}](around:${safeRadius},${safeCenter.lat},${safeCenter.lng});
            );
            out body geom;
        `;

        // Use rate limiter
        const elements = await rateLimiters.overpass.execute(
            () => this.executeQuery(query, options, OVERPASS_CONFIG.enhancedTimeoutSec)
        );

        return elements
            .slice(0, OVERPASS_CONFIG.maxResultsEnhanced)
            .map(el => this.parseToEnhancedProtectedSite(el, category, safeCenter))
            .filter((site): site is NonNullable<typeof site> => site !== null);
    }

    /**
     * Parse an Overpass element to enhanced protected site format with precision metadata
     */
    private parseToEnhancedProtectedSite(
        el: OverpassElement,
        category: ProtectedSiteCategory,
        queryCenter: Position
    ): ProtectedSiteResult | null {
        let location: Position | null = null;
        let precision: CoordinatePrecision = 'CENTROID';

        if (el.type === 'node') {
            // Nodes have exact coordinates
            if (el.lat !== undefined && el.lon !== undefined) {
                location = { lat: el.lat, lng: el.lon };
                precision = 'EXACT';
            }
        } else if (el.type === 'way' && el.geometry && el.geometry.length > 0) {
            // For ways, check if it's a building and calculate centroid
            const isClosed = this.isClosedWay(el.geometry);

            if (isClosed && el.geometry.length >= 4) {
                // Closed polygon - calculate true centroid using Shoelace formula
                location = this.calculatePolygonCentroid(el.geometry);
                precision = 'BUILDING';
            } else {
                // Open way - use midpoint
                const midIndex = Math.floor(el.geometry.length / 2);
                location = {
                    lat: el.geometry[midIndex].lat,
                    lng: el.geometry[midIndex].lon,
                };
                precision = 'CENTROID';
            }
        } else if (el.center) {
            // Fall back to bounding box center
            location = { lat: el.center.lat, lng: el.center.lon };
            precision = 'CENTROID';
        }

        if (!location) return null;

        // Check for entrance tags that indicate precise location
        if (el.tags?.entrance || el.tags?.['building:entrance']) {
            precision = 'ENTRANCE';
        }

        const name = el.tags?.name || `${category} (Unlabeled)`;
        const distance = calculateDistance(queryCenter.lat, queryCenter.lng, location.lat, location.lng);

        return {
            id: `osm-${el.type}-${el.id}`,
            name,
            category,
            location,
            precision,
            sourceProvider: 'OSM',
            confidence: this.getPrecisionConfidence(precision),
            rawTags: el.tags,
            distance,
        };
    }

    /**
     * Check if a way forms a closed polygon
     */
    private isClosedWay(geometry: { lat: number; lon: number }[]): boolean {
        if (geometry.length < 3) return false;
        const first = geometry[0];
        const last = geometry[geometry.length - 1];
        return first.lat === last.lat && first.lon === last.lon;
    }

    /**
     * Calculate the centroid of a polygon using the Shoelace formula.
     * This gives a more accurate center point than bounding box center.
     */
    private calculatePolygonCentroid(geometry: { lat: number; lon: number }[]): Position {
        if (geometry.length < 3) {
            // Not enough points, return average
            const avgLat = geometry.reduce((sum, p) => sum + p.lat, 0) / geometry.length;
            const avgLon = geometry.reduce((sum, p) => sum + p.lon, 0) / geometry.length;
            return { lat: avgLat, lng: avgLon };
        }

        let signedArea = 0;
        let cx = 0;
        let cy = 0;

        for (let i = 0; i < geometry.length - 1; i++) {
            const x0 = geometry[i].lon;
            const y0 = geometry[i].lat;
            const x1 = geometry[i + 1].lon;
            const y1 = geometry[i + 1].lat;

            const a = x0 * y1 - x1 * y0;
            signedArea += a;
            cx += (x0 + x1) * a;
            cy += (y0 + y1) * a;
        }

        signedArea *= 0.5;

        // Prevent division by zero for degenerate polygons
        if (Math.abs(signedArea) < 1e-10) {
            const avgLat = geometry.reduce((sum, p) => sum + p.lat, 0) / geometry.length;
            const avgLon = geometry.reduce((sum, p) => sum + p.lon, 0) / geometry.length;
            return { lat: avgLat, lng: avgLon };
        }

        cx /= (6 * signedArea);
        cy /= (6 * signedArea);

        return { lat: cy, lng: cx };
    }

    /**
     * Get confidence score based on precision level
     */
    private getPrecisionConfidence(precision: CoordinatePrecision): number {
        switch (precision) {
            case 'EXACT':
                return 1.0;
            case 'ENTRANCE':
                return 0.95;
            case 'BUILDING':
                return 0.85;
            case 'CENTROID':
            default:
                return 0.6;
        }
    }
}
