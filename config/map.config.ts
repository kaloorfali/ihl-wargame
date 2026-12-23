/**
 * Map Configuration
 * Centralized configuration for map-related settings
 */

// Initial Map View
export const INITIAL_MAP_VIEW = {
    position: [50.5, 10.0] as [number, number], // Europe-centered overview
    zoom: 3,
    minZoom: 2,
    maxZoom: 18,
} as const;

// Map Filter for Time of Day
export const TIME_OF_DAY_CONFIG = {
    nightStartHour: 19, // 7 PM
    nightEndHour: 6, // 6 AM
    nightFilter: 'brightness(0.6) contrast(1.2) hue-rotate(190deg) saturate(0.8)',
} as const;
