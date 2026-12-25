import { describe, expect, it } from 'vitest';
import {
    getAuthorizationServerMetadata,
    getMcpAudience,
    getProtectedResourceMetadata,
    OAuthHttpError,
    parseScopes,
    registerClient,
} from './oauth';
import { McpServerConfig } from './config';

const config: McpServerConfig = {
    port: 7001,
    publicOrigin: 'https://mcp.example.org',
    appOrigin: 'https://wargame.example.org',
    supabaseUrl: 'https://example.supabase.co',
    supabaseAnonKey: 'anon',
    supabaseServiceRoleKey: 'service',
    accessTokenTtlSeconds: 3600,
    refreshTokenTtlSeconds: 86400,
    sessionTtlSeconds: 7 * 86400,
    trustedProxyHops: 0,
    maxRequestBodyBytes: 1024 * 1024,
};

describe('MCP OAuth metadata', () => {
    it('publishes authorization-server and protected-resource metadata for the hosted MCP endpoint', () => {
        expect(getMcpAudience(config)).toBe('https://mcp.example.org/mcp');

        expect(getAuthorizationServerMetadata(config)).toMatchObject({
            issuer: 'https://mcp.example.org',
            authorization_endpoint: 'https://mcp.example.org/oauth/authorize',
            token_endpoint: 'https://mcp.example.org/oauth/token',
            registration_endpoint: 'https://mcp.example.org/oauth/register',
            code_challenge_methods_supported: ['S256'],
        });

        expect(getProtectedResourceMetadata(config)).toMatchObject({
            resource: 'https://mcp.example.org/mcp',
            authorization_servers: ['https://mcp.example.org'],
            scopes_supported: ['scenario:read', 'scenario:write', 'cloud:create', 'cloud:rename', 'cloud:delete'],
        });
    });

    it('deduplicates valid scopes and rejects unknown scopes', () => {
        expect(parseScopes('scenario:read scenario:write scenario:read')).toEqual(['scenario:read', 'scenario:write']);
        expect(() => parseScopes('scenario:delete')).toThrow(OAuthHttpError);
    });

    it('registers public PKCE clients with HTTPS redirect URIs', async () => {
        let inserted: Record<string, unknown> | null = null;
        const fakeSupabase = {
            from: () => ({
                insert: async (row: Record<string, unknown>) => {
                    inserted = row;
                    return { error: null };
                },
            }),
        };

        const result = await registerClient(fakeSupabase as never, {
            client_name: 'ChatGPT Developer Mode',
            redirect_uris: ['https://chat.openai.com/aip/callback'],
            scope: 'scenario:read scenario:write',
        });

        expect(result).toMatchObject({
            client_name: 'ChatGPT Developer Mode',
            redirect_uris: ['https://chat.openai.com/aip/callback'],
            grant_types: ['authorization_code', 'refresh_token'],
            response_types: ['code'],
            token_endpoint_auth_method: 'none',
            scope: 'scenario:read scenario:write',
        });
        expect(String(result.client_id)).toMatch(/^ihl_mcp_/);
        expect(inserted).toMatchObject({
            client_name: 'ChatGPT Developer Mode',
            token_endpoint_auth_method: 'none',
            scope: 'scenario:read scenario:write',
        });
    });
});
