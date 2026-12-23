import { describe, expect, it } from 'vitest';
import { getThemeColors } from './themeColors';

describe('getThemeColors', () => {
    it('returns accessibility-aware accent tokens for color modes', () => {
        const standard = getThemeColors('DARK', 'STANDARD');
        const tritanopia = getThemeColors('DARK', 'TRITANOPIA');
        const highContrast = getThemeColors('DARK', 'HIGH_CONTRAST');

        expect(standard.primarySoft).toContain('bg-blue-500/20');
        expect(tritanopia.primarySoft).toContain('bg-cyan-500/20');
        expect(highContrast.primarySoft).toContain('bg-yellow-400/20');
        expect(highContrast.primaryStrong).toContain('text-black');
    });
});
