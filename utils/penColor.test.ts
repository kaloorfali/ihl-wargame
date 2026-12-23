import { describe, expect, it } from 'vitest';
import { DEFAULT_PEN_COLOR, resolvePenColor } from './penColor';

describe('resolvePenColor', () => {
    it('returns the selected pen color immediately when present', () => {
        expect(resolvePenColor('#14b8a6')).toBe('#14b8a6');
    });

    it('falls back to the default pen color for blank values', () => {
        expect(resolvePenColor('')).toBe(DEFAULT_PEN_COLOR);
        expect(resolvePenColor('   ')).toBe(DEFAULT_PEN_COLOR);
        expect(resolvePenColor(undefined)).toBe(DEFAULT_PEN_COLOR);
    });
});
