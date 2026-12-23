import { ColorMode } from '../types';

/**
 * Semantic color definitions for each ColorMode
 * Ensures all color-coded information is distinguishable for colorblind users
 */

type SemanticColorEntry = {
    color: string;
    border: string;
};

// Risk level colors per ColorMode
const RISK_COLORS: Record<ColorMode, Record<string, SemanticColorEntry>> = {
    STANDARD: {
        HIGH: { color: '#ef4444', border: '#b91c1c' },
        MEDIUM: { color: '#eab308', border: '#a16207' },
        LOW: { color: '#22c55e', border: '#15803d' },
        INFO: { color: '#9ca3af', border: '#4b5563' },
    },
    PROTANOPIA: {
        HIGH: { color: '#eab308', border: '#a16207' },      // Yellow (red-blind can't see red)
        MEDIUM: { color: '#a855f7', border: '#7c3aed' },    // Purple (distinguishable from yellow/blue)
        LOW: { color: '#3b82f6', border: '#1d4ed8' },       // Blue (green-alternative)
        INFO: { color: '#9ca3af', border: '#4b5563' },
    },
    DEUTERANOPIA: {
        HIGH: { color: '#f97316', border: '#c2410c' },      // Orange (red-alternative)
        MEDIUM: { color: '#a855f7', border: '#7c3aed' },    // Purple
        LOW: { color: '#3b82f6', border: '#1d4ed8' },       // Blue (green-alternative)
        INFO: { color: '#9ca3af', border: '#4b5563' },
    },
    TRITANOPIA: {
        HIGH: { color: '#ec4899', border: '#be185d' },      // Pink (distinguishable)
        MEDIUM: { color: '#f97316', border: '#c2410c' },    // Orange (yellow-alternative)
        LOW: { color: '#22c55e', border: '#15803d' },       // Green (visible for tritanopia)
        INFO: { color: '#9ca3af', border: '#4b5563' },
    },
    HIGH_CONTRAST: {
        HIGH: { color: '#f97316', border: '#c2410c' },
        MEDIUM: { color: '#22d3ee', border: '#0891b2' },
        LOW: { color: '#84cc16', border: '#4d7c0f' },
        INFO: { color: '#f8fafc', border: '#cbd5e1' },
    },
};

// Protected site category colors per ColorMode
const SITE_COLORS: Record<ColorMode, Record<string, SemanticColorEntry>> = {
    STANDARD: {
        SCHOOL: { color: '#3b82f6', border: '#1d4ed8' },
        HOSPITAL: { color: '#ef4444', border: '#b91c1c' },
        RELIGIOUS: { color: '#a855f7', border: '#7c3aed' },
    },
    PROTANOPIA: {
        SCHOOL: { color: '#3b82f6', border: '#1d4ed8' },
        HOSPITAL: { color: '#eab308', border: '#a16207' },  // Yellow (red-alternative)
        RELIGIOUS: { color: '#a855f7', border: '#7c3aed' },
    },
    DEUTERANOPIA: {
        SCHOOL: { color: '#0ea5e9', border: '#0369a1' },    // Sky (distinguishable)
        HOSPITAL: { color: '#f97316', border: '#c2410c' },  // Orange (red-alternative)
        RELIGIOUS: { color: '#8b5cf6', border: '#6d28d9' }, // Violet
    },
    TRITANOPIA: {
        SCHOOL: { color: '#0891b2', border: '#0e7490' },    // Cyan (blue-alternative)
        HOSPITAL: { color: '#ec4899', border: '#be185d' },  // Pink
        RELIGIOUS: { color: '#f59e0b', border: '#d97706' }, // Amber (purple-alternative)
    },
    HIGH_CONTRAST: {
        SCHOOL: { color: '#22d3ee', border: '#0891b2' },
        HOSPITAL: { color: '#f97316', border: '#c2410c' },
        RELIGIOUS: { color: '#facc15', border: '#ca8a04' },
    },
};

// Tool indicator colors per ColorMode
const TOOL_COLORS: Record<ColorMode, Record<string, SemanticColorEntry>> = {
    STANDARD: {
        BOX_SELECT: { color: '#3b82f6', border: '#1d4ed8' },
        PEN: { color: '#22d3ee', border: '#06b6d4' },
        MEASURE: { color: '#facc15', border: '#eab308' },
    },
    PROTANOPIA: {
        BOX_SELECT: { color: '#3b82f6', border: '#1d4ed8' },
        PEN: { color: '#22d3ee', border: '#06b6d4' },
        MEASURE: { color: '#a855f7', border: '#7c3aed' },   // Purple (yellow may conflict)
    },
    DEUTERANOPIA: {
        BOX_SELECT: { color: '#0ea5e9', border: '#0369a1' }, // Sky
        PEN: { color: '#22d3ee', border: '#06b6d4' },
        MEASURE: { color: '#a855f7', border: '#7c3aed' },
    },
    TRITANOPIA: {
        BOX_SELECT: { color: '#0891b2', border: '#0e7490' },  // Cyan
        PEN: { color: '#ec4899', border: '#be185d' },         // Pink (cyan-alternative)
        MEASURE: { color: '#f97316', border: '#c2410c' },     // Orange
    },
    HIGH_CONTRAST: {
        BOX_SELECT: { color: '#22d3ee', border: '#0891b2' },
        PEN: { color: '#84cc16', border: '#4d7c0f' },
        MEASURE: { color: '#f97316', border: '#c2410c' },
    },
};

/**
 * Get a semantic color by category and ColorMode
 * @param category - The semantic category (e.g., 'RISK_HIGH', 'SITE_HOSPITAL', 'TOOL_PEN')
 * @param colorMode - The current ColorMode
 * @returns Color and border color for the category
 */
export function getSemanticColor(
    category: string,
    colorMode: ColorMode
): SemanticColorEntry {
    const defaultColor: SemanticColorEntry = { color: '#888888', border: '#666666' };

    if (category.startsWith('RISK_')) {
        const level = category.replace('RISK_', '');
        return RISK_COLORS[colorMode]?.[level] ?? defaultColor;
    }

    if (category.startsWith('SITE_')) {
        const site = category.replace('SITE_', '');
        return SITE_COLORS[colorMode]?.[site] ?? defaultColor;
    }

    if (category.startsWith('TOOL_')) {
        const tool = category.replace('TOOL_', '');
        return TOOL_COLORS[colorMode]?.[tool] ?? defaultColor;
    }

    return defaultColor;
}

/**
 * Convert hex color to RGB values
 */
function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result
        ? {
              r: parseInt(result[1], 16),
              g: parseInt(result[2], 16),
              b: parseInt(result[3], 16),
          }
        : null;
}

/**
 * Convert RGB values to hex color
 */
function rgbToHex(r: number, g: number, b: number): string {
    const toHex = (c: number) => {
        const clamped = Math.max(0, Math.min(255, Math.round(c)));
        const hex = clamped.toString(16);
        return hex.length === 1 ? '0' + hex : hex;
    };
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Color transformation matrices for colorblind simulation/correction
 * These matrices shift colors to be more distinguishable for each type
 */
const COLOR_MATRICES: Record<Exclude<ColorMode, 'STANDARD' | 'HIGH_CONTRAST'>, number[][]> = {
    // Shift reds toward yellow/orange
    PROTANOPIA: [
        [0.567, 0.433, 0.0],
        [0.558, 0.442, 0.0],
        [0.0, 0.242, 0.758],
    ],
    // Shift greens toward blue, reds toward orange
    DEUTERANOPIA: [
        [0.625, 0.375, 0.0],
        [0.7, 0.3, 0.0],
        [0.0, 0.3, 0.7],
    ],
    // Shift blues toward cyan, yellows toward orange
    TRITANOPIA: [
        [0.95, 0.05, 0.0],
        [0.0, 0.433, 0.567],
        [0.0, 0.475, 0.525],
    ],
};

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    const delta = max - min;

    if (delta === 0) {
        return { h: 0, s: 0, l };
    }

    const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    let h = 0;

    switch (max) {
        case rn:
            h = (gn - bn) / delta + (gn < bn ? 6 : 0);
            break;
        case gn:
            h = (bn - rn) / delta + 2;
            break;
        default:
            h = (rn - gn) / delta + 4;
            break;
    }

    return { h: h * 60, s, l };
}

function transformHighContrastColor(hexColor: string): string {
    const rgb = hexToRgb(hexColor);
    if (!rgb) return hexColor;

    const { h, s, l } = rgbToHsl(rgb.r, rgb.g, rgb.b);

    if (s < 0.12) {
        return l > 0.55 ? '#111827' : '#f8fafc';
    }

    if (h < 20 || h >= 340) return '#f97316';
    if (h < 70) return '#facc15';
    if (h < 160) return '#84cc16';
    if (h < 220) return '#22d3ee';
    if (h < 280) return '#60a5fa';
    return '#f472b6';
}

/**
 * Transform an arbitrary hex color for colorblind accessibility
 * Uses daltonization-inspired matrix transformation
 * @param hexColor - The hex color to transform
 * @param colorMode - The current ColorMode
 * @returns Transformed hex color
 */
export function transformColor(hexColor: string, colorMode: ColorMode): string {
    if (colorMode === 'STANDARD') return hexColor;
    if (colorMode === 'HIGH_CONTRAST') return transformHighContrastColor(hexColor);

    const rgb = hexToRgb(hexColor);
    if (!rgb) return hexColor;

    const matrix = COLOR_MATRICES[colorMode];
    if (!matrix) return hexColor;

    // Apply transformation matrix
    const newR = rgb.r * matrix[0][0] + rgb.g * matrix[0][1] + rgb.b * matrix[0][2];
    const newG = rgb.r * matrix[1][0] + rgb.g * matrix[1][1] + rgb.b * matrix[1][2];
    const newB = rgb.r * matrix[2][0] + rgb.g * matrix[2][1] + rgb.b * matrix[2][2];

    return rgbToHex(newR, newG, newB);
}
