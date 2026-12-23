import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCorsHeaders, isOriginAllowed } from './cors';

afterEach(() => {
    vi.unstubAllEnvs();
});

const requestTo = (url: string, headers: Record<string, string> = {}) => new NextRequest(url, { headers });

describe('isOriginAllowed', () => {
    it("allows the app's own origin in production without configuration", () => {
        vi.stubEnv('NODE_ENV', 'production');

        expect(isOriginAllowed('http://localhost:6002', requestTo('http://localhost:6002/api/x'))).toBe(true);
        expect(isOriginAllowed('https://wargame.example.org', requestTo('http://0.0.0.0:3000/api/x', {
            host: '0.0.0.0:3000',
            'x-forwarded-host': 'wargame.example.org',
        }))).toBe(true);
    });

    it('allows configured origins and rejects unknown ones in production', () => {
        vi.stubEnv('NODE_ENV', 'production');
        vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://wargame.example.org/');
        vi.stubEnv('ALLOWED_ORIGINS', 'https://lms.example.org, not a url');
        const request = requestTo('http://internal:3000/api/x', { host: 'internal:3000' });

        expect(isOriginAllowed('https://wargame.example.org', request)).toBe(true);
        expect(isOriginAllowed('https://lms.example.org', request)).toBe(true);
        expect(isOriginAllowed('https://evil.example', request)).toBe(false);
        expect(isOriginAllowed('null', request)).toBe(false);
        expect(isOriginAllowed('http://localhost:5173', request)).toBe(false);
        expect(getCorsHeaders('https://evil.example', request)['Access-Control-Allow-Origin']).toBeUndefined();
    });

    it('allows loopback origins on any port in development', () => {
        vi.stubEnv('NODE_ENV', 'development');
        expect(isOriginAllowed('http://127.0.0.1:4321')).toBe(true);
    });
});
