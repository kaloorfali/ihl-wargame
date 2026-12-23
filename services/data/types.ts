/**
 * Data Provider Types
 * Core interfaces for the unified data provider system
 */

import { Position } from '../../types';
import type { DataRequestOptions } from './utils/request';

export type { DataRequestOptions };

/**
 * Capability types supported by data providers
 */
export type DataCapability =
    | 'IHL_SEARCH'        // Search for IHL concerns near targets
    | 'PROTECTED_SITES'   // Query protected site locations
    | 'MAP'               // Geographic data sources
    | 'WEATHER'           // Future: Weather/METOC data
    | 'NEWS'              // Future: News feeds
    | 'INTEL'             // Future: Real-time intelligence
    | 'TERRAIN';          // Future: Terrain analysis

/**
 * Provider metadata
 */
export interface DataProviderInfo {
    /** Unique identifier (e.g., 'OSM') */
    id: string;
    /** Human-readable name */
    name: string;
    /** Brief description */
    description: string;
    /** What this provider can do */
    capabilities: DataCapability[];
    /** Whether API key is required */
    requiresApiKey: boolean;
}

/**
 * Base data provider interface
 * All providers must implement this
 */
export interface DataProvider {
    readonly info: DataProviderInfo;

    /** Optional lifecycle methods */
    initialize?(): Promise<void>;
    dispose?(): void;
}

/**
 * Facility types that can be detected by search providers
 */
export type FacilityType = 'SCHOOL' | 'HOSPITAL' | 'RELIGIOUS' | 'RESIDENTIAL' | 'UNKNOWN';

/**
 * A facility found by a search provider
 */
export interface SearchFacility {
    name: string;
    type: FacilityType;
    location: Position;
    distance: number; // meters from target
    tags?: Record<string, string>; // raw tags from data source
}

/**
 * Coordinate precision level for protected sites
 */
export type CoordinatePrecision = 'CENTROID' | 'BUILDING' | 'ENTRANCE' | 'EXACT';

/**
 * Extended protected site result with precision metadata
 */
export interface ProtectedSiteResult {
    id: string;
    name: string;
    category: import('../../types').ProtectedSiteCategory;
    location: Position;
    /** Coordinate precision level */
    precision: CoordinatePrecision;
    /** Source provider that returned this result */
    sourceProvider: string;
    /** Confidence score (0-1) */
    confidence?: number;
    /** Raw tags from data source for debugging */
    rawTags?: Record<string, string>;
    /** Distance from query center in meters */
    distance?: number;
}

/**
 * Protected sites settings stored in preferences
 */
export interface ProtectedSitesSettings {
    /** Cache TTL in milliseconds (default: 24 hours) */
    cacheTtlMs: number;
    /** Enable Nominatim refinement for OSM results */
    enableNominatimRefinement: boolean;
    /** Provider priority order (first = highest priority) */
    providerPriority: string[];
    /** Maximum concurrent requests */
    maxConcurrentRequests: number;
}

/**
 * Default protected sites settings
 */
export const DEFAULT_PROTECTED_SITES_SETTINGS: ProtectedSitesSettings = {
    cacheTtlMs: 24 * 60 * 60 * 1000, // 24 hours
    enableNominatimRefinement: false,
    providerPriority: ['OSM'],
    maxConcurrentRequests: 3,
};
