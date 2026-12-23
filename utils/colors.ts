import { ColorMode, MapTheme, FactionDefinition, Faction } from '../types';
import { COLOR_PALETTES } from '../constants';
import { transformColor } from './accessibleColors';

// Standard faction IDs that should use colorMode-based palettes
const STANDARD_FACTIONS: Set<string> = new Set([Faction.BLUE, Faction.RED, Faction.CIV]);

/**
 * Escape HTML to prevent XSS in map marker HTML
 */
export const escapeHtml = (unsafe: string | undefined | null): string => {
    if (!unsafe) return "";
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
};

/**
 * Get faction color based on theme and color mode
 * Standard factions (BLUE, RED, CIV) use curated colorMode-aware palettes.
 * Custom factions keep their chosen base color, but are transformed for
 * non-standard accessibility profiles so the entire unit palette stays in sync.
 */
export const getFactionColor = (
    factionId: string,
    factions: FactionDefinition[],
    colorMode: ColorMode,
    mapTheme: MapTheme
): string => {
    // Map expanded themes to standard palettes for color lookup
    // Imagery and dark maps need high contrast; most drawn/vector styles use the light palette.
    let paletteKey = 'DARK';
    if (mapTheme !== 'DARK' && mapTheme !== 'SATELLITE') {
        paletteKey = 'LIGHT';
    }

    // For standard factions, always use the colorMode-based palette for accessibility
    if (STANDARD_FACTIONS.has(factionId)) {
        const palette = COLOR_PALETTES[colorMode][paletteKey];
        if (palette && palette[factionId]) {
            return palette[factionId].color;
        }
    }

    // For custom (user-created) factions, preserve their chosen base color in
    // standard mode and transform it for accessibility profiles.
    const customFaction = factions.find(f => f.id === factionId);
    if (customFaction && customFaction.color) {
        return transformColor(customFaction.color, colorMode);
    }

    return transformColor('#888888', colorMode);
};

/**
 * Convert hex to RGB
 */
export const hexToRgb = (hex: string): { r: number; g: number; b: number } | null => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : null;
};
