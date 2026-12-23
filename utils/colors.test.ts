import { describe, expect, it } from 'vitest';
import { getFactionColor } from './colors';
import { transformColor } from './accessibleColors';

describe('getFactionColor', () => {
    it('uses the curated accessibility palette for default factions', () => {
        expect(getFactionColor('RED', [], 'PROTANOPIA', 'DARK')).toBe('#eab308');
        expect(getFactionColor('RED', [], 'PROTANOPIA', 'LIGHT')).toBe('#a16207');
        expect(getFactionColor('CIV', [], 'TRITANOPIA', 'LIGHT')).toBe('#374151');
        expect(getFactionColor('RED', [], 'HIGH_CONTRAST', 'DARK')).toBe('#f59e0b');
        expect(getFactionColor('CIV', [], 'HIGH_CONTRAST', 'LIGHT')).toBe('#111827');
    });

    it('transforms custom faction colors for non-standard accessibility profiles', () => {
        const customFactions = [
            {
                id: 'CUSTOM',
                label: 'Custom',
                color: '#ff0000',
                unitLibrary: {
                    units: [],
                    categories: [],
                },
            },
        ];

        expect(getFactionColor('CUSTOM', customFactions, 'STANDARD', 'DARK')).toBe('#ff0000');
        expect(getFactionColor('CUSTOM', customFactions, 'DEUTERANOPIA', 'DARK')).toBe(
            transformColor('#ff0000', 'DEUTERANOPIA')
        );
        expect(getFactionColor('CUSTOM', customFactions, 'HIGH_CONTRAST', 'DARK')).toBe(
            transformColor('#ff0000', 'HIGH_CONTRAST')
        );
    });
});
