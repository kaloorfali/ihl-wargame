import { describe, expect, it } from 'vitest';
import { createQrCodeDataUrl } from './localQrCode';

describe('localQrCode', () => {
    it('creates a local SVG data URL without leaking the share URL to a third party', () => {
        const dataUrl = createQrCodeDataUrl('https://wargame.example.org/view?channel=ABC123');

        expect(dataUrl).toMatch(/^data:image\/svg\+xml;charset=UTF-8,/);
        expect(dataUrl).not.toContain('api.qrserver.com');
        expect(decodeURIComponent(dataUrl ?? '')).toContain('<svg');
    });

    it('returns null for empty or oversized inputs', () => {
        expect(createQrCodeDataUrl('')).toBeNull();
        expect(createQrCodeDataUrl('x'.repeat(107))).toBeNull();
    });
});
