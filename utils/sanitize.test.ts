import { describe, it, expect } from 'vitest';
import {
    createSafeDivIconHtml,
    escapeHtml,
    isSafeImageSourceUrl,
    sanitizeColor,
    sanitizeImageSourceUrl,
    sanitizeUrl,
} from './sanitize';

describe('Security: HTML Sanitization', () => {
    describe('escapeHtml', () => {
        it('escapes script tags', () => {
            expect(escapeHtml('<script>alert("xss")</script>'))
                .toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
        });

        it('escapes img tags with onerror', () => {
            expect(escapeHtml('<img src="x" onerror="alert(1)">'))
                .toBe('&lt;img src=&quot;x&quot; onerror=&quot;alert(1)&quot;&gt;');
        });

        it('escapes style injection attempts', () => {
            expect(escapeHtml('"><style>body{display:none}</style>'))
                .toBe('&quot;&gt;&lt;style&gt;body{display:none}&lt;/style&gt;');
        });

        it('escapes ampersands', () => {
            expect(escapeHtml('Tom & Jerry')).toBe('Tom &amp; Jerry');
        });

        it('escapes single quotes', () => {
            expect(escapeHtml("It's a test")).toBe('It&#039;s a test');
        });

        it('preserves safe text', () => {
            expect(escapeHtml('Hello World')).toBe('Hello World');
            expect(escapeHtml('Unit 1 Alpha')).toBe('Unit 1 Alpha');
        });

        it('handles empty strings', () => {
            expect(escapeHtml('')).toBe('');
        });

        it('handles non-string input', () => {
            expect(escapeHtml(null as unknown as string)).toBe('');
            expect(escapeHtml(undefined as unknown as string)).toBe('');
            expect(escapeHtml(123 as unknown as string)).toBe('');
        });
    });

    describe('sanitizeColor', () => {
        it('allows valid hex colors', () => {
            expect(sanitizeColor('#ff0000')).toBe('#ff0000');
            expect(sanitizeColor('#FFF')).toBe('#FFF');
            expect(sanitizeColor('#123abc')).toBe('#123abc');
            expect(sanitizeColor('#12345678')).toBe('#12345678'); // with alpha
        });

        it('allows valid named colors', () => {
            expect(sanitizeColor('red')).toBe('red');
            expect(sanitizeColor('blue')).toBe('blue');
            expect(sanitizeColor('transparent')).toBe('transparent');
        });

        it('allows rgb colors', () => {
            expect(sanitizeColor('rgb(255, 0, 0)')).toBe('rgb(255, 0, 0)');
        });

        it('allows rgba colors', () => {
            expect(sanitizeColor('rgba(255, 0, 0, 0.5)')).toBe('rgba(255, 0, 0, 0.5)');
        });

        it('rejects javascript protocol', () => {
            expect(sanitizeColor('javascript:alert(1)')).toBe('#000000');
        });

        it('rejects expression injection', () => {
            expect(sanitizeColor('expression(alert(1))')).toBe('#000000');
        });

        it('rejects url injection', () => {
            expect(sanitizeColor('url(javascript:alert(1))')).toBe('#000000');
        });

        it('rejects HTML injection in color', () => {
            expect(sanitizeColor('<script>alert(1)</script>')).toBe('#000000');
        });

        it('rejects CSS injection with semicolons', () => {
            expect(sanitizeColor('red; background: url(evil.js)')).toBe('#000000');
        });

        it('uses custom default color when provided', () => {
            // Use clearly invalid input (with injection attempt) to test default
            expect(sanitizeColor('javascript:alert(1)', '#ffffff')).toBe('#ffffff');
        });

        it('handles non-string input', () => {
            expect(sanitizeColor(null as unknown as string)).toBe('#000000');
            expect(sanitizeColor(undefined as unknown as string)).toBe('#000000');
        });
    });

    describe('sanitizeUrl', () => {
        it('allows https URLs', () => {
            expect(sanitizeUrl('https://example.com')).toBe('https://example.com');
        });

        it('allows http URLs', () => {
            expect(sanitizeUrl('http://example.com')).toBe('http://example.com');
        });

        it('allows relative URLs', () => {
            expect(sanitizeUrl('/path/to/resource')).toBe('/path/to/resource');
            expect(sanitizeUrl('./image.png')).toBe('./image.png');
            expect(sanitizeUrl('../image.png')).toBe('../image.png');
        });

        it('rejects javascript protocol', () => {
            expect(sanitizeUrl('javascript:alert(1)')).toBe('');
            expect(sanitizeUrl('JAVASCRIPT:alert(1)')).toBe('');
        });

        it('rejects vbscript protocol', () => {
            expect(sanitizeUrl('vbscript:alert(1)')).toBe('');
        });

        it('rejects data URIs by default', () => {
            expect(sanitizeUrl('data:text/html,<script>alert(1)</script>')).toBe('');
        });

        it('allows image data URIs when explicitly enabled', () => {
            const dataUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA';
            expect(sanitizeUrl(dataUri, true)).toBe(dataUri);
        });

        it('rejects SVG image data URIs even when data URIs are enabled', () => {
            const dataUri = 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIi8+';
            expect(sanitizeUrl(dataUri, true)).toBe('');
        });

        it('rejects non-image data URIs even when data URIs enabled', () => {
            expect(sanitizeUrl('data:text/html,<script>alert(1)</script>', true)).toBe('');
        });

        it('handles non-string input', () => {
            expect(sanitizeUrl(null as unknown as string)).toBe('');
            expect(sanitizeUrl(undefined as unknown as string)).toBe('');
        });
    });

    describe('sanitizeImageSourceUrl', () => {
        it('allows safe raster image sources', () => {
            const dataUri = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AA/vuUAAA=';
            expect(sanitizeImageSourceUrl(dataUri)).toBe(dataUri);
            expect(sanitizeImageSourceUrl('https://example.com/map.png')).toBe('https://example.com/map.png');
            expect(sanitizeImageSourceUrl('/images/map.png')).toBe('/images/map.png');
            expect(isSafeImageSourceUrl('./overlay.jpg')).toBe(true);
        });

        it('rejects scriptable or externally ambiguous image sources', () => {
            expect(sanitizeImageSourceUrl('javascript:alert(1)')).toBe('');
            expect(sanitizeImageSourceUrl('http://example.com/map.png')).toBe('');
            expect(sanitizeImageSourceUrl('//tracker.example/map.png')).toBe('');
            expect(sanitizeImageSourceUrl('data:image/svg+xml;base64,PHN2Zy8+')).toBe('');
            expect(sanitizeImageSourceUrl('/safe.png" onerror="alert(1)')).toBe('');
            expect(isSafeImageSourceUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
        });
    });

    describe('createSafeDivIconHtml', () => {
        it('creates safe HTML with escaped text and validated color', () => {
            const html = createSafeDivIconHtml('<script>xss</script>', '#ff0000');
            expect(html).toContain('&lt;script&gt;xss&lt;/script&gt;');
            expect(html).toContain('color:#ff0000');
            expect(html).not.toContain('<script>');
        });

        it('sanitizes malicious color values', () => {
            const html = createSafeDivIconHtml('Test', 'javascript:alert(1)');
            expect(html).toContain('color:#000000'); // Default safe color
            expect(html).not.toContain('javascript');
        });

        it('includes additional styles', () => {
            const html = createSafeDivIconHtml('Test', '#fff', 'font-size:12px');
            expect(html).toContain('font-size:12px');
        });
    });
});

describe('Security: No Exposed Secrets', () => {
    it('process.env.API_KEY should not be defined', () => {
        // This test verifies that API keys are not bundled into client code
        expect(process.env.API_KEY).toBeUndefined();
    });

    it('process.env.GEMINI_API_KEY should not be defined', () => {
        expect(process.env.GEMINI_API_KEY).toBeUndefined();
    });

    it('process.env.SUPABASE_ANON_KEY should not be defined', () => {
        expect(process.env.SUPABASE_ANON_KEY).toBeUndefined();
    });
});
