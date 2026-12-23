import { SupabaseClient } from '@supabase/supabase-js';
import { McpServerConfig } from './config';
import { hashToken, randomToken, verifyPkce } from './crypto';

export const MCP_SCOPES = ['scenario:read', 'scenario:write', 'cloud:create', 'cloud:rename', 'cloud:delete'] as const;
export type McpScope = typeof MCP_SCOPES[number];

const DEFAULT_SCOPE: McpScope = 'scenario:read';
const AUTH_CODE_TTL_SECONDS = 10 * 60;

interface OAuthClientRow {
    client_id: string;
    client_name: string;
    redirect_uris: unknown;
    grant_types: unknown;
    response_types: unknown;
    scope: string;
    token_endpoint_auth_method: string;
    created_at: string;
}

interface OAuthCodeRow {
    code_hash: string;
    client_id: string;
    user_id: string;
    redirect_uri: string;
    scopes: string[];
    code_challenge: string;
    code_challenge_method: string;
    resource: string;
    expires_at: string;
    consumed_at: string | null;
}

interface OAuthTokenRow {
    token_hash: string;
    refresh_token_hash: string | null;
    client_id: string;
    user_id: string;
    scopes: string[];
    audience: string;
    expires_at: string;
    refresh_expires_at: string | null;
    revoked_at: string | null;
    created_at: string;
}

export interface McpAuthSession {
    tokenHash: string;
    clientId: string;
    clientName: string;
    userId: string;
    scopes: McpScope[];
    audience: string;
    expiresAt: string;
}

export class OAuthHttpError extends Error {
    constructor(
        public readonly status: number,
        public readonly code: string,
        message: string,
    ) {
        super(message);
        this.name = 'OAuthHttpError';
    }
}

function nowIso(): string {
    return new Date().toISOString();
}

function addSeconds(seconds: number): string {
    return new Date(Date.now() + seconds * 1000).toISOString();
}

function isExpired(iso: string): boolean {
    return Date.parse(iso) <= Date.now();
}

function asStringArray(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is string => typeof item === 'string');
}

function getOrigin(config: McpServerConfig): string {
    return config.publicOrigin.replace(/\/+$/, '');
}

export function getMcpAudience(config: McpServerConfig): string {
    return `${getOrigin(config)}/mcp`;
}

function normalizeResource(config: McpServerConfig, resource?: string | null): string {
    const audience = getMcpAudience(config);
    if (!resource) return audience;
    if (resource === audience || resource === getOrigin(config)) return audience;
    throw new OAuthHttpError(400, 'invalid_target', 'Unsupported MCP resource.');
}

export function parseScopes(scope: string | null | undefined): McpScope[] {
    const rawScopes = (scope ?? DEFAULT_SCOPE).split(/\s+/).map((item) => item.trim()).filter(Boolean);
    const uniqueScopes = Array.from(new Set(rawScopes.length > 0 ? rawScopes : [DEFAULT_SCOPE]));
    const unsupported = uniqueScopes.filter((item) => !(MCP_SCOPES as readonly string[]).includes(item));
    if (unsupported.length > 0) {
        throw new OAuthHttpError(400, 'invalid_scope', `Unsupported scope: ${unsupported.join(', ')}`);
    }
    return uniqueScopes as McpScope[];
}

function scopeString(scopes: readonly string[]): string {
    return Array.from(new Set(scopes)).join(' ');
}

function isLoopbackHost(hostname: string): boolean {
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

function assertRedirectUri(uri: string): void {
    let parsed: URL;
    try {
        parsed = new URL(uri);
    } catch {
        throw new OAuthHttpError(400, 'invalid_redirect_uri', 'Redirect URI must be an absolute URL.');
    }

    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp = parsed.protocol === 'http:' && isLoopbackHost(parsed.hostname);
    if (!isHttps && !isLocalHttp) {
        throw new OAuthHttpError(400, 'invalid_redirect_uri', 'Redirect URI must use HTTPS, except localhost development callbacks.');
    }
    if (parsed.hash) {
        throw new OAuthHttpError(400, 'invalid_redirect_uri', 'Redirect URI must not include a fragment.');
    }
}

function assertRegisteredRedirect(client: OAuthClientRow, redirectUri: string): void {
    const redirectUris = asStringArray(client.redirect_uris);
    if (!redirectUris.includes(redirectUri)) {
        throw new OAuthHttpError(400, 'invalid_request', 'Redirect URI is not registered for this MCP client.');
    }
}

async function getClient(supabase: SupabaseClient, clientId: string): Promise<OAuthClientRow> {
    const { data, error } = await supabase
        .from('mcp_oauth_clients')
        .select('client_id, client_name, redirect_uris, grant_types, response_types, scope, token_endpoint_auth_method, created_at')
        .eq('client_id', clientId)
        .maybeSingle();

    if (error) throw new OAuthHttpError(500, 'server_error', error.message || 'Failed to load MCP client.');
    if (!data) throw new OAuthHttpError(400, 'invalid_client', 'Unknown MCP client.');
    return data as OAuthClientRow;
}

export function getAuthorizationServerMetadata(config: McpServerConfig): Record<string, unknown> {
    const origin = getOrigin(config);
    return {
        issuer: origin,
        authorization_endpoint: `${origin}/oauth/authorize`,
        token_endpoint: `${origin}/oauth/token`,
        registration_endpoint: `${origin}/oauth/register`,
        revocation_endpoint: `${origin}/oauth/revoke`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none'],
        scopes_supported: MCP_SCOPES,
    };
}

export function getProtectedResourceMetadata(config: McpServerConfig): Record<string, unknown> {
    const origin = getOrigin(config);
    return {
        resource: getMcpAudience(config),
        authorization_servers: [origin],
        bearer_methods_supported: ['header'],
        scopes_supported: MCP_SCOPES,
        resource_documentation: `${config.appOrigin.replace(/\/+$/, '')}/about`,
    };
}

export async function registerClient(
    supabase: SupabaseClient,
    body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
    const redirectUris = asStringArray(body.redirect_uris);
    if (redirectUris.length === 0) {
        throw new OAuthHttpError(400, 'invalid_client_metadata', 'At least one redirect URI is required.');
    }
    redirectUris.forEach(assertRedirectUri);

    const requestedScope = typeof body.scope === 'string' ? body.scope : undefined;
    const scopes = parseScopes(requestedScope ?? MCP_SCOPES.join(' '));
    const clientId = `ihl_mcp_${randomToken(24)}`;
    const clientName = typeof body.client_name === 'string' && body.client_name.trim()
        ? body.client_name.trim().slice(0, 120)
        : 'IHL MCP Client';

    const row = {
        client_id: clientId,
        client_name: clientName,
        redirect_uris: redirectUris,
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        scope: scopeString(scopes),
        token_endpoint_auth_method: 'none',
    };

    const { error } = await supabase.from('mcp_oauth_clients').insert(row);
    if (error) throw new OAuthHttpError(500, 'server_error', error.message || 'Failed to register MCP client.');

    return {
        client_id: clientId,
        client_id_issued_at: Math.floor(Date.now() / 1000),
        client_name: clientName,
        redirect_uris: redirectUris,
        grant_types: row.grant_types,
        response_types: row.response_types,
        token_endpoint_auth_method: 'none',
        scope: scopeString(scopes),
    };
}

export interface AuthorizationRequest {
    responseType: string;
    clientId: string;
    redirectUri: string;
    codeChallenge: string;
    codeChallengeMethod: string;
    scope: McpScope[];
    state?: string;
    resource: string;
}

export async function parseAuthorizationRequest(
    supabase: SupabaseClient,
    config: McpServerConfig,
    params: URLSearchParams,
): Promise<{ client: OAuthClientRow; request: AuthorizationRequest }> {
    const responseType = params.get('response_type') ?? '';
    const clientId = params.get('client_id') ?? '';
    const redirectUri = params.get('redirect_uri') ?? '';
    const codeChallenge = params.get('code_challenge') ?? '';
    const codeChallengeMethod = params.get('code_challenge_method') ?? '';
    const state = params.get('state') ?? undefined;
    const resource = normalizeResource(config, params.get('resource'));
    const scope = parseScopes(params.get('scope'));

    if (responseType !== 'code') {
        throw new OAuthHttpError(400, 'unsupported_response_type', 'Only authorization code flow is supported.');
    }
    if (!clientId) throw new OAuthHttpError(400, 'invalid_request', 'client_id is required.');
    if (!redirectUri) throw new OAuthHttpError(400, 'invalid_request', 'redirect_uri is required.');
    if (!codeChallenge) throw new OAuthHttpError(400, 'invalid_request', 'PKCE code_challenge is required.');
    if (codeChallengeMethod !== 'S256') {
        throw new OAuthHttpError(400, 'invalid_request', 'Only PKCE S256 is supported.');
    }
    assertRedirectUri(redirectUri);

    const client = await getClient(supabase, clientId);
    assertRegisteredRedirect(client, redirectUri);

    const allowedScopes = parseScopes(client.scope);
    const disallowed = scope.filter((candidate) => !allowedScopes.includes(candidate));
    if (disallowed.length > 0) {
        throw new OAuthHttpError(400, 'invalid_scope', `Client is not registered for: ${disallowed.join(', ')}`);
    }

    return {
        client,
        request: {
            responseType,
            clientId,
            redirectUri,
            codeChallenge,
            codeChallengeMethod,
            scope,
            state,
            resource,
        },
    };
}

export function renderAuthorizationPage(input: {
    clientName?: string;
    request?: AuthorizationRequest;
    error?: string;
}): string {
    const hidden = input.request
        ? Object.entries({
            response_type: input.request.responseType,
            client_id: input.request.clientId,
            redirect_uri: input.request.redirectUri,
            code_challenge: input.request.codeChallenge,
            code_challenge_method: input.request.codeChallengeMethod,
            scope: scopeString(input.request.scope),
            state: input.request.state ?? '',
            resource: input.request.resource,
        }).map(([key, value]) => `<input type="hidden" name="${escapeHtml(key)}" value="${escapeHtml(value)}" />`).join('\n')
        : '';

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>IHL Wargame MCP Authorization</title>
  <style>
    body { margin: 0; font-family: Arial, sans-serif; background: #0f172a; color: #e2e8f0; }
    main { max-width: 440px; margin: 10vh auto; padding: 28px; background: #111827; border: 1px solid #334155; border-radius: 8px; }
    h1 { margin: 0 0 8px; font-size: 24px; }
    p { color: #cbd5e1; line-height: 1.5; }
    label { display: block; margin: 14px 0 6px; color: #cbd5e1; font-size: 14px; }
    input { box-sizing: border-box; width: 100%; border: 1px solid #475569; border-radius: 6px; padding: 10px 12px; color: #e2e8f0; background: #020617; }
    button { width: 100%; margin-top: 18px; padding: 11px 14px; border: 0; border-radius: 6px; background: #2563eb; color: white; font-weight: 700; cursor: pointer; }
    .error { color: #fecaca; background: #7f1d1d; border: 1px solid #ef4444; padding: 10px; border-radius: 6px; }
    .scopes { color: #93c5fd; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
  </style>
</head>
<body>
  <main>
    <h1>Authorize IHL MCP</h1>
    <p><strong>${escapeHtml(input.clientName ?? 'MCP client')}</strong> is requesting access to your IHL Wargame cloud saves.</p>
    ${input.request ? `<p>Scopes: <span class="scopes">${escapeHtml(scopeString(input.request.scope))}</span></p>` : ''}
    ${input.error ? `<p class="error">${escapeHtml(input.error)}</p>` : ''}
    ${input.request ? `<form method="post" action="/oauth/authorize">
      ${hidden}
      <label for="email">Email</label>
      <input id="email" name="email" type="email" autocomplete="username" required />
      <label for="password">Password</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required />
      <button type="submit">Authorize</button>
    </form>
    <p>Email/password sign-in is required for MCP authorization in this first hosted version.</p>` : ''}
  </main>
</body>
</html>`;
}

export async function completeAuthorization(input: {
    adminSupabase: SupabaseClient;
    anonSupabase: SupabaseClient;
    config: McpServerConfig;
    params: URLSearchParams;
}): Promise<string> {
    const { request } = await parseAuthorizationRequest(input.adminSupabase, input.config, input.params);
    const email = input.params.get('email') ?? '';
    const password = input.params.get('password') ?? '';
    if (!email || !password) {
        throw new OAuthHttpError(400, 'invalid_request', 'Email and password are required.');
    }

    const { data, error } = await input.anonSupabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
        throw new OAuthHttpError(401, 'access_denied', 'Sign-in failed.');
    }

    const user = data.user;
    if (!user.email_confirmed_at && !user.confirmed_at) {
        throw new OAuthHttpError(403, 'access_denied', 'Email verification is required before authorizing MCP access.');
    }

    await input.anonSupabase.auth.signOut();

    const code = randomToken(32);
    const codeHash = hashToken(code);
    const { error: codeError } = await input.adminSupabase.from('mcp_oauth_auth_codes').insert({
        code_hash: codeHash,
        client_id: request.clientId,
        user_id: user.id,
        redirect_uri: request.redirectUri,
        scopes: request.scope,
        code_challenge: request.codeChallenge,
        code_challenge_method: request.codeChallengeMethod,
        resource: request.resource,
        expires_at: addSeconds(AUTH_CODE_TTL_SECONDS),
    });
    if (codeError) throw new OAuthHttpError(500, 'server_error', codeError.message || 'Failed to issue authorization code.');

    const { error: grantError } = await input.adminSupabase.from('mcp_oauth_grants').upsert({
        client_id: request.clientId,
        user_id: user.id,
        scopes: request.scope,
        revoked_at: null,
    }, { onConflict: 'client_id,user_id' });
    if (grantError) throw new OAuthHttpError(500, 'server_error', grantError.message || 'Failed to save authorization grant.');

    const redirect = new URL(request.redirectUri);
    redirect.searchParams.set('code', code);
    if (request.state) redirect.searchParams.set('state', request.state);
    return redirect.toString();
}

export async function issueToken(input: {
    supabase: SupabaseClient;
    config: McpServerConfig;
    params: URLSearchParams;
}): Promise<Record<string, unknown>> {
    const grantType = input.params.get('grant_type') ?? '';
    if (grantType === 'authorization_code') return issueAuthorizationCodeToken(input);
    if (grantType === 'refresh_token') return issueRefreshToken(input);
    throw new OAuthHttpError(400, 'unsupported_grant_type', 'Unsupported grant type.');
}

async function issueAuthorizationCodeToken(input: {
    supabase: SupabaseClient;
    config: McpServerConfig;
    params: URLSearchParams;
}): Promise<Record<string, unknown>> {
    const clientId = input.params.get('client_id') ?? '';
    const code = input.params.get('code') ?? '';
    const redirectUri = input.params.get('redirect_uri') ?? '';
    const verifier = input.params.get('code_verifier') ?? '';
    if (!clientId || !code || !redirectUri || !verifier) {
        throw new OAuthHttpError(400, 'invalid_request', 'client_id, code, redirect_uri, and code_verifier are required.');
    }

    const client = await getClient(input.supabase, clientId);
    assertRegisteredRedirect(client, redirectUri);

    const codeHash = hashToken(code);
    const { data, error } = await input.supabase
        .from('mcp_oauth_auth_codes')
        .select('code_hash, client_id, user_id, redirect_uri, scopes, code_challenge, code_challenge_method, resource, expires_at, consumed_at')
        .eq('code_hash', codeHash)
        .maybeSingle();

    if (error) throw new OAuthHttpError(500, 'server_error', error.message || 'Failed to validate authorization code.');
    if (!data) throw new OAuthHttpError(400, 'invalid_grant', 'Invalid authorization code.');
    const row = data as OAuthCodeRow;
    if (row.client_id !== clientId || row.redirect_uri !== redirectUri || row.consumed_at || isExpired(row.expires_at)) {
        throw new OAuthHttpError(400, 'invalid_grant', 'Authorization code is invalid or expired.');
    }
    if (!verifyPkce({ verifier, challenge: row.code_challenge, method: row.code_challenge_method })) {
        throw new OAuthHttpError(400, 'invalid_grant', 'PKCE verifier did not match.');
    }

    const { error: consumeError } = await input.supabase
        .from('mcp_oauth_auth_codes')
        .update({ consumed_at: nowIso() })
        .eq('code_hash', codeHash)
        .is('consumed_at', null);
    if (consumeError) throw new OAuthHttpError(500, 'server_error', consumeError.message || 'Failed to consume authorization code.');

    return createTokenPair(input.supabase, input.config, {
        clientId,
        userId: row.user_id,
        scopes: row.scopes as McpScope[],
        audience: normalizeResource(input.config, row.resource),
    });
}

async function issueRefreshToken(input: {
    supabase: SupabaseClient;
    config: McpServerConfig;
    params: URLSearchParams;
}): Promise<Record<string, unknown>> {
    const clientId = input.params.get('client_id') ?? '';
    const refreshToken = input.params.get('refresh_token') ?? '';
    if (!clientId || !refreshToken) {
        throw new OAuthHttpError(400, 'invalid_request', 'client_id and refresh_token are required.');
    }

    await getClient(input.supabase, clientId);
    const refreshHash = hashToken(refreshToken);
    const { data, error } = await input.supabase
        .from('mcp_oauth_tokens')
        .select('token_hash, refresh_token_hash, client_id, user_id, scopes, audience, expires_at, refresh_expires_at, revoked_at, created_at')
        .eq('refresh_token_hash', refreshHash)
        .maybeSingle();

    if (error) throw new OAuthHttpError(500, 'server_error', error.message || 'Failed to validate refresh token.');
    if (!data) throw new OAuthHttpError(400, 'invalid_grant', 'Invalid refresh token.');
    const row = data as OAuthTokenRow;
    if (row.client_id !== clientId || row.revoked_at || !row.refresh_expires_at || isExpired(row.refresh_expires_at)) {
        throw new OAuthHttpError(400, 'invalid_grant', 'Refresh token is invalid or expired.');
    }

    const { error: revokeError } = await input.supabase
        .from('mcp_oauth_tokens')
        .update({ revoked_at: nowIso() })
        .eq('token_hash', row.token_hash);
    if (revokeError) throw new OAuthHttpError(500, 'server_error', revokeError.message || 'Failed to rotate refresh token.');

    return createTokenPair(input.supabase, input.config, {
        clientId,
        userId: row.user_id,
        scopes: row.scopes as McpScope[],
        audience: normalizeResource(input.config, row.audience),
    });
}

async function createTokenPair(
    supabase: SupabaseClient,
    config: McpServerConfig,
    input: {
        clientId: string;
        userId: string;
        scopes: McpScope[];
        audience: string;
    },
): Promise<Record<string, unknown>> {
    const accessToken = randomToken(32);
    const refreshToken = randomToken(32);
    const accessHash = hashToken(accessToken);
    const refreshHash = hashToken(refreshToken);
    const expiresAt = addSeconds(config.accessTokenTtlSeconds);
    const refreshExpiresAt = addSeconds(config.refreshTokenTtlSeconds);

    const { error } = await supabase.from('mcp_oauth_tokens').insert({
        token_hash: accessHash,
        refresh_token_hash: refreshHash,
        client_id: input.clientId,
        user_id: input.userId,
        scopes: input.scopes,
        audience: input.audience,
        expires_at: expiresAt,
        refresh_expires_at: refreshExpiresAt,
    });
    if (error) throw new OAuthHttpError(500, 'server_error', error.message || 'Failed to issue access token.');

    return {
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: config.accessTokenTtlSeconds,
        refresh_token: refreshToken,
        scope: scopeString(input.scopes),
        resource: input.audience,
    };
}

export async function revokeToken(supabase: SupabaseClient, params: URLSearchParams): Promise<void> {
    const token = params.get('token') ?? '';
    if (!token) return;
    const tokenHash = hashToken(token);
    const { error: accessError } = await supabase
        .from('mcp_oauth_tokens')
        .update({ revoked_at: nowIso() })
        .eq('token_hash', tokenHash);
    if (accessError) throw new OAuthHttpError(500, 'server_error', accessError.message || 'Failed to revoke token.');

    const { error: refreshError } = await supabase
        .from('mcp_oauth_tokens')
        .update({ revoked_at: nowIso() })
        .eq('refresh_token_hash', tokenHash);
    if (refreshError) throw new OAuthHttpError(500, 'server_error', refreshError.message || 'Failed to revoke refresh token.');
}

export async function validateBearerToken(input: {
    supabase: SupabaseClient;
    config: McpServerConfig;
    authorizationHeader?: string;
}): Promise<McpAuthSession> {
    const header = input.authorizationHeader ?? '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) throw new OAuthHttpError(401, 'invalid_token', 'Bearer token is required.');

    const tokenHash = hashToken(match[1]);
    const { data, error } = await input.supabase
        .from('mcp_oauth_tokens')
        .select('token_hash, refresh_token_hash, client_id, user_id, scopes, audience, expires_at, refresh_expires_at, revoked_at, created_at')
        .eq('token_hash', tokenHash)
        .maybeSingle();

    if (error) throw new OAuthHttpError(500, 'server_error', error.message || 'Failed to validate token.');
    if (!data) throw new OAuthHttpError(401, 'invalid_token', 'Invalid bearer token.');
    const token = data as OAuthTokenRow;
    if (token.revoked_at || isExpired(token.expires_at)) {
        throw new OAuthHttpError(401, 'invalid_token', 'Bearer token is expired or revoked.');
    }
    if (token.audience !== getMcpAudience(input.config)) {
        throw new OAuthHttpError(401, 'invalid_token', 'Bearer token audience does not match this MCP resource.');
    }

    const client = await getClient(input.supabase, token.client_id);
    const { data: userResult, error: userError } = await input.supabase.auth.admin.getUserById(token.user_id);
    if (userError || !userResult.user) {
        throw new OAuthHttpError(401, 'invalid_token', 'Token user no longer exists.');
    }
    if (!userResult.user.email_confirmed_at && !userResult.user.confirmed_at) {
        throw new OAuthHttpError(403, 'insufficient_user_verification', 'Verified email is required for MCP access.');
    }

    await input.supabase
        .from('mcp_oauth_tokens')
        .update({ last_used_at: nowIso() })
        .eq('token_hash', tokenHash);

    return {
        tokenHash,
        clientId: token.client_id,
        clientName: client.client_name,
        userId: token.user_id,
        scopes: parseScopes(scopeString(token.scopes)),
        audience: token.audience,
        expiresAt: token.expires_at,
    };
}

export function requireScopes(session: Pick<McpAuthSession, 'scopes'>, requiredScopes: readonly McpScope[]): void {
    const missing = requiredScopes.filter((scope) => !session.scopes.includes(scope));
    if (missing.length > 0) {
        throw new OAuthHttpError(403, 'insufficient_scope', `Missing required scope: ${missing.join(' ')}`);
    }
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
