// @vitest-environment node

import { describe, expect, it, vi } from 'vitest';

const getContentSecurityPolicy = async (): Promise<string> => {
    vi.stubEnv('NEXT_PUBLIC_MCP_URL', 'https://mcp.example.org/mcp');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://supabase.example.org');
    vi.resetModules();
    const { default: nextConfig } = await import('../next.config.js');
    const headerGroups = await nextConfig.headers?.();
    const rootHeaders = headerGroups?.find((group) => group.source === '/:path*')?.headers ?? [];
    const cspHeader = rootHeaders.find((header) => header.key === 'Content-Security-Policy');

    if (!cspHeader) {
        throw new Error('Content-Security-Policy header is missing');
    }

    return cspHeader.value;
};

describe('next security headers', () => {
    it('allows browser fetch hosts used by MapLibre and the MCP connection flow', async () => {
        const csp = await getContentSecurityPolicy();
        const connectSrc = csp
            .split('; ')
            .find((directive) => directive.startsWith('connect-src '));
        const imgSrc = csp
            .split('; ')
            .find((directive) => directive.startsWith('img-src '));

        expect(connectSrc).toContain('https://tiles.openfreemap.org');
        expect(connectSrc).toContain('https://tiles.mapterhorn.com');
        expect(connectSrc).toContain('https://elevation-tiles-prod.s3.amazonaws.com');
        expect(connectSrc).toContain('https://mcp.example.org');
        expect(connectSrc).toContain('https://supabase.example.org wss://supabase.example.org');
        expect(imgSrc).toContain('https://tiles.openfreemap.org');
        expect(imgSrc).toContain('https://tiles.mapterhorn.com');
        expect(imgSrc).toContain('https://elevation-tiles-prod.s3.amazonaws.com');
    });
});
