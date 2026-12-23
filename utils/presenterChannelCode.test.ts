import { describe, expect, it } from 'vitest';
import { isPresenterChannelCode, normalizePresenterChannelCode } from './presenterChannelCode';

describe('presenterChannelCode', () => {
    it('normalizes current 24-character Supabase channel codes to lowercase', () => {
        expect(normalizePresenterChannelCode(' E4394462BA92548CE537D608 ')).toBe('e4394462ba92548ce537d608');
    });

    it('rejects old short codes and malformed values', () => {
        expect(normalizePresenterChannelCode('alpha1')).toBeNull();
        expect(normalizePresenterChannelCode('e4394462ba92548ce537d60z')).toBeNull();
        expect(normalizePresenterChannelCode('')).toBeNull();
        expect(isPresenterChannelCode('e4394462ba92548ce537d608')).toBe(true);
    });
});
