import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SaveRepository } from './cloud';
import type { McpServerConfig } from './config';
import { base64UrlSha256 } from './crypto';
import { createFakeSupabase, TEST_PASSWORD, TEST_USER } from './fakeSupabase';
import { createMcpServer } from './server';

const config: McpServerConfig = {
    port: 0,
    publicOrigin: 'https://mcp.example.org',
    appOrigin: 'https://wargame.example.org',
    supabaseUrl: 'https://supabase.example.org',
    supabaseAnonKey: 'anon',
    supabaseServiceRoleKey: 'service',
    accessTokenTtlSeconds: 3600,
    refreshTokenTtlSeconds: 30 * 86400,
    sessionTtlSeconds: 90 * 86400,
    maxRequestBodyBytes: 100_000,
    trustedProxyHops: 1,
};
const REDIRECT = 'https://client.example.com/callback';
const VERIFIER = 'a-long-enough-verifier-for-the-test';

let supabase: ReturnType<typeof createFakeSupabase>;
let server: Server;
let origin: string;
let clientIps: string[];
const repository = { listSlots: vi.fn(async (): Promise<unknown[]> => []) };

beforeEach(async () => {
    supabase = createFakeSupabase();
    clientIps = [];
    repository.listSlots.mockReset().mockResolvedValue([]);
    server = createMcpServer({
        config,
        supabaseAdmin: supabase.client,
        createSupabaseAnon: (ip) => { clientIps.push(ip); return supabase.client; },
        repository: repository as unknown as SaveRepository,
    });
    await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
    vi.restoreAllMocks();
    server.closeAllConnections();
    await new Promise((resolve) => { server.close(resolve); });
});

const post = (path: string, body: Record<string, string> | string, headers: Record<string, string> = {}) => fetch(`${origin}${path}`, {
    method: 'POST',
    redirect: 'manual',
    body: typeof body === 'string' ? body : new URLSearchParams(body),
    headers,
});

const register = async (metadata: Record<string, unknown> = {}, headers: Record<string, string> = {}) => post(
    '/oauth/register',
    JSON.stringify({ client_name: 'Claude', redirect_uris: [REDIRECT], ...metadata }),
    headers,
);

async function createAuthorization(metadata: Record<string, unknown> = {}): Promise<Record<string, string>> {
    const { client_id, redirect_uris } = await (await register(metadata)).json() as { client_id: string; redirect_uris: string[] };
    return {
        response_type: 'code',
        client_id,
        redirect_uri: redirect_uris[0],
        code_challenge: base64UrlSha256(VERIFIER),
        code_challenge_method: 'S256',
        scope: 'scenario:read cloud:delete',
        state: 'xyz',
    };
}

const signIn = (authorization: Record<string, string>, password = TEST_PASSWORD, headers = {}) => (
    post('/oauth/authorize', { ...authorization, email: 'User@example.org', password }, headers)
);

async function getCode(authorization: Record<string, string>): Promise<string> {
    const response = await signIn(authorization);
    expect(response.status).toBe(303);
    const location = new URL(response.headers.get('location')!);
    expect(location.origin + location.pathname).toBe(REDIRECT);
    expect(location.searchParams.get('state')).toBe('xyz');
    return location.searchParams.get('code')!;
}

const exchange = ({ client_id }: Record<string, string>, code: string) => post('/oauth/token', {
    grant_type: 'authorization_code', client_id, code, redirect_uri: REDIRECT, code_verifier: VERIFIER,
});

interface Tokens { access_token: string; refresh_token: string; expires_in: number }

async function connect(): Promise<{ authorization: Record<string, string>; tokens: Tokens }> {
    const authorization = await createAuthorization();
    const tokens = await (await exchange(authorization, await getCode(authorization))).json() as Tokens;
    return { authorization, tokens };
}

const refresh = ({ client_id }: Record<string, string>, refresh_token: string) => (
    post('/oauth/token', { grant_type: 'refresh_token', client_id, refresh_token })
);

const callMcp = (token: string, body: unknown = { jsonrpc: '2.0', id: 1, method: 'ping' }) => (
    post('/mcp', JSON.stringify(body), { Authorization: `Bearer ${token}` })
);

describe('client registration', () => {
    it('limits what one client can store', async () => {
        expect((await register({ redirect_uris: Array.from({ length: 11 }, (_, index) => `https://a.example/${index}`) })).status).toBe(400);
        expect((await register({ redirect_uris: [`https://a.example/${'x'.repeat(2100)}`] })).status).toBe(400);
        expect((await register({ padding: 'x'.repeat(70_000) })).status).toBe(413);
        expect(supabase.tables.mcp_oauth_clients ?? []).toHaveLength(0);
    });

    it('limits how many clients one address can register', async () => {
        const from = (ip: string) => register({}, { 'X-Forwarded-For': `6.6.6.6, ${ip}` });
        for (let index = 0; index < 60; index += 1) expect((await from('203.0.113.1')).status).toBe(201);
        expect((await from('203.0.113.1')).status).toBe(429);
        expect((await from('203.0.113.2')).status).toBe(201);
    });
});

describe('consent page', () => {
    const open = async (authorization: Record<string, string>) => fetch(`${origin}/oauth/authorize?${new URLSearchParams(authorization)}`);

    it('shows where the access goes, that the name is unchecked, and what it allows', async () => {
        const response = await open(await createAuthorization({ client_name: '<b>Claude</b>', redirect_uris: ['https://evil.example/cb'] }));
        const html = await response.text();
        expect(html).toContain('<strong>evil.example</strong>');
        expect(html).toContain('&lt;b&gt;Claude&lt;/b&gt;');
        expect(html).toContain('Nobody has checked that name');
        expect(html).toContain('delete your saved scenarios for good');
        expect(html).not.toContain('scenario:read<');
    });

    it('cannot be framed or run scripts, and leaves the redirect alone', async () => {
        const { headers } = await open(await createAuthorization());
        const policy = headers.get('content-security-policy')!;
        expect(policy).toContain("default-src 'none'");
        expect(policy).toContain("frame-ancestors 'none'");
        expect(policy).not.toContain('form-action');
        expect(headers.get('x-frame-options')).toBe('DENY');
        expect(headers.get('access-control-allow-origin')).toBeNull();
    });

    it('signs in without ending the sessions in the app, and passes on the address of the visitor', async () => {
        await signIn(await createAuthorization(), TEST_PASSWORD, { 'X-Forwarded-For': '6.6.6.6, 203.0.113.9' });
        expect(supabase.calls).toContainEqual({ name: 'signOut', input: { scope: 'local' } });
        expect(clientIps).toEqual(['203.0.113.9']);
    });

    it('stops password guessing against one email, whatever address it comes from', async () => {
        const authorization = await createAuthorization();
        for (let index = 0; index < 10; index += 1) {
            expect((await signIn(authorization, 'wrong', { 'X-Forwarded-For': `203.0.113.${index}` })).status).toBe(401);
        }
        const blocked = await signIn(authorization, TEST_PASSWORD, { 'X-Forwarded-For': '203.0.113.200' });
        expect(blocked.status).toBe(429);
        expect(await blocked.text()).toContain('Too many attempts');
    });
});

describe('tokens', () => {
    it('gives access that lasts as long as the settings say', async () => {
        const { tokens } = await connect();
        expect(tokens.expires_in).toBe(3600);
        expect(await (await callMcp(tokens.access_token)).json()).toEqual({ jsonrpc: '2.0', id: 1, result: {} });
    });

    it('revokes what came from a code that is used twice', async () => {
        const authorization = await createAuthorization();
        const code = await getCode(authorization);
        const { access_token } = await (await exchange(authorization, code)).json() as Tokens;
        expect((await exchange(authorization, code)).status).toBe(400);
        expect((await callMcp(access_token)).status).toBe(401);
    });

    it('revokes the whole family when an old refresh token is used again', async () => {
        const { authorization, tokens } = await connect();
        const next = await (await refresh(authorization, tokens.refresh_token)).json() as Tokens;

        // A repeat right away is a lost reply: refused, but the new token still works.
        expect((await refresh(authorization, tokens.refresh_token)).status).toBe(400);
        expect((await callMcp(next.access_token)).status).toBe(200);

        const used = supabase.tables.mcp_oauth_tokens.find((row) => row.revoked_at)!;
        used.revoked_at = new Date(Date.now() - 120_000).toISOString();
        expect((await refresh(authorization, tokens.refresh_token)).status).toBe(400);
        expect((await callMcp(next.access_token)).status).toBe(401);
        expect((await refresh(authorization, next.refresh_token)).status).toBe(400);
    });

    it('lets only one of two simultaneous refreshes through', async () => {
        const { authorization, tokens } = await connect();
        const results = await Promise.all([refresh(authorization, tokens.refresh_token), refresh(authorization, tokens.refresh_token)]);
        expect(results.map(({ status }) => status).sort()).toEqual([200, 400]);
    });

    it('requires a new sign-in after the longest session, however often it was refreshed', async () => {
        const { authorization, tokens } = await connect();
        const [row] = supabase.tables.mcp_oauth_tokens;
        const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

        row.family_started_at = daysAgo(89);
        const next = await (await refresh(authorization, tokens.refresh_token)).json() as Tokens;
        const latest = supabase.tables.mcp_oauth_tokens.at(-1)!;
        expect(Date.parse(latest.refresh_expires_at as string)).toBeLessThanOrEqual(Date.now() + 86_400_000);

        latest.family_started_at = daysAgo(91);
        expect((await refresh(authorization, next.refresh_token)).status).toBe(400);
    });

    it('refuses a suspended account', async () => {
        const { tokens } = await connect();
        supabase.state.user = { ...TEST_USER, banned_until: new Date(Date.now() + 60_000).toISOString() };
        expect((await callMcp(tokens.access_token)).status).toBe(401);
    });
});

describe('connected clients page', () => {
    it('lists clients after sign-in and ends their access at once', async () => {
        const { authorization, tokens } = await connect();
        expect((await post('/connections', { email: 'user@example.org', password: 'wrong' })).status).toBe(401);

        const html = await (await post('/connections', { email: 'user@example.org', password: TEST_PASSWORD })).text();
        expect(html).toContain('client.example.com');
        const pageToken = /name="page_token" value="([^"]+)"/.exec(html)![1];

        const after = await post('/connections', { page_token: pageToken, client_id: authorization.client_id });
        expect(await after.text()).toContain('No AI client has access');
        expect((await callMcp(tokens.access_token)).status).toBe(401);
        expect((await refresh(authorization, tokens.refresh_token)).status).toBe(400);
    });

    it('checks the grant even if a token was missed', async () => {
        const { tokens } = await connect();
        supabase.tables.mcp_oauth_grants[0].revoked_at = new Date().toISOString();
        expect((await callMcp(tokens.access_token)).status).toBe(401);
    });

    it('rejects a page token for somebody else', async () => {
        await connect();
        const html = await (await post('/connections', { email: 'user@example.org', password: TEST_PASSWORD })).text();
        const [, ...rest] = /name="page_token" value="([^"]+)"/.exec(html)![1].split('.');
        const forged = ['00000000-0000-4000-8000-000000000002', ...rest].join('.');
        expect((await post('/connections', { page_token: forged, client_id: '' })).status).toBe(401);
    });
});

describe('requests', () => {
    const list = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_cloud_saves', arguments: {} } };

    it('refuses batches without running them', async () => {
        const { tokens } = await connect();
        const response = await callMcp(tokens.access_token, [list, list]);
        expect(response.status).toBe(400);
        expect(repository.listSlots).not.toHaveBeenCalled();
    });

    it('runs one call at a time for each user', async () => {
        const { tokens } = await connect();
        let running = 0;
        let most = 0;
        repository.listSlots.mockImplementation(async () => {
            running += 1;
            most = Math.max(most, running);
            await new Promise((resolve) => { setTimeout(resolve, 5); });
            running -= 1;
            return [];
        });
        await Promise.all(Array.from({ length: 5 }, () => callMcp(tokens.access_token, list)));
        expect(repository.listSlots).toHaveBeenCalledTimes(5);
        expect(most).toBe(1);
    });

    it('survives an answer that cannot be written, and hides the reason', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const { tokens } = await connect();
        const stringify = JSON.stringify;
        const spy = vi.spyOn(JSON, 'stringify').mockImplementation((value, ...rest) => {
            if ((value as { result?: unknown } | null)?.result) throw new RangeError('Invalid string length');
            return stringify(value, ...rest as []);
        });
        const response = await callMcp(tokens.access_token);
        spy.mockRestore();
        expect(response.status).toBe(500);
        expect(await response.text()).not.toContain('Invalid string length');
        expect(log).toHaveBeenCalledOnce();
        expect((await callMcp(tokens.access_token)).status).toBe(200);
    });

    it('limits requests per user', async () => {
        const { tokens } = await connect();
        supabase.state.requestCount = 121;
        expect((await callMcp(tokens.access_token)).status).toBe(429);
        expect(supabase.calls).toContainEqual({ name: 'mcp_count_request', input: { p_key: TEST_USER.id } });
    });

    it('answers a body that is too large, and logs nothing for ordinary requests', async () => {
        const spies = (['log', 'info', 'warn', 'error'] as const).map((level) => vi.spyOn(console, level));
        const { tokens } = await connect();
        expect((await callMcp(tokens.access_token, { padding: 'x'.repeat(110_000) })).status).toBe(413);
        expect((await fetch(`${origin}/nothing-here`)).status).toBe(404);
        spies.forEach((spy) => expect(spy).not.toHaveBeenCalled());
    });
});
