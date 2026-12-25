import http, { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { URL } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CloudSaveRepository, type SaveRepository } from './cloud';
import type { McpServerConfig } from './config';
import { createPageToken, disconnect, listConnections, readPageToken } from './connections';
import { getClientIp, RateLimiter, TaskQueue, toRateLimitKey } from './limits';
import { handleMcpJsonRpc } from './mcp';
import {
    completeAuthorization,
    getAuthorizationServerMetadata,
    getProtectedResourceMetadata,
    OAuthHttpError,
    parseAuthorizationRequest,
    registerClient,
    issueToken,
    revokeToken,
    signIn,
    validateBearerToken,
} from './oauth';
import { HTML_HEADERS, renderAuthorizationPage, renderConnections, renderConnectionsSignIn } from './pages';

const MINUTE = 60_000;
const MAX_OAUTH_BODY_BYTES = 64 * 1024;
/** People sign in here, so other sites have no business calling these. */
const PAGE_PATHS = new Set(['/oauth/authorize', '/connections']);

export interface McpServerDependencies {
    config: McpServerConfig;
    supabaseAdmin: SupabaseClient;
    createSupabaseAnon: (clientIp: string) => SupabaseClient;
    repository?: SaveRepository;
}

export function createMcpServer({
    config,
    supabaseAdmin,
    createSupabaseAnon,
    repository = new CloudSaveRepository(supabaseAdmin),
}: McpServerDependencies): http.Server {
    // A class behind one address signs in at the same time, and a hosted AI client
    // registers and refreshes for many people, so the limits per address are generous.
    const oauthRequests = new RateLimiter(300, MINUTE);
    const registrations = new RateLimiter(60, 60 * MINUTE);
    const signInsPerAddress = new RateLimiter(100, 15 * MINUTE);
    const failedSignInsPerEmail = new RateLimiter(10, 15 * MINUTE);
    const userQueue = new TaskQueue(30);

    return http.createServer((request, response) => {
        handleRequest(request, response).catch((error) => {
            logError(request, 'request failed', error);
            response.destroy();
        });
    });

    async function handleRequest(request: IncomingMessage, response: ServerResponse): Promise<void> {
        const requestId = getRequestId(request);
        response.setHeader('X-Request-Id', requestId);

        let url: URL;
        try {
            url = new URL(request.url ?? '/', config.publicOrigin);
        } catch {
            sendJson(response, 400, { error: 'invalid_request', error_description: 'Invalid address.' });
            return;
        }
        if (!PAGE_PATHS.has(url.pathname)) setCorsHeaders(response);

        try {
            await routeRequest(request, response, url, requestId);
        } catch (error) {
            const { status, code, message } = describeError(request, error);
            if (error instanceof BodyTooLargeError) response.setHeader('Connection', 'close');
            sendJson(response, status, { error: code, error_description: message });
        }
    }

    async function routeRequest(
        request: IncomingMessage,
        response: ServerResponse,
        url: URL,
        requestId: string,
    ): Promise<void> {
        const route = `${request.method} ${url.pathname}`;
        if (request.method === 'OPTIONS') {
            response.writeHead(204).end();
            return;
        }

        const clientIp = getClientIp(request, config.trustedProxyHops);
        const addressKey = toRateLimitKey(clientIp);
        if (url.pathname.startsWith('/oauth/') || url.pathname === '/connections') oauthRequests.take(addressKey);

        /** Returns the id of the user, or throws. Successful sign-ins do not count against the email. */
        const signInWithForm = async (params: URLSearchParams): Promise<string> => {
            const email = (params.get('email') ?? '').trim();
            const password = params.get('password') ?? '';
            if (!email || !password) throw new OAuthHttpError(400, 'invalid_request', 'Enter your email and password.');
            const emailKey = email.toLowerCase();
            signInsPerAddress.take(addressKey);
            failedSignInsPerEmail.take(emailKey);
            const userId = await signIn(createSupabaseAnon(clientIp), email, password);
            failedSignInsPerEmail.forget(emailKey);
            return userId;
        };

        switch (route) {
            case 'GET /health':
                return sendJson(response, 200, { ok: true, service: 'ihl-wargame-mcp', time: new Date().toISOString() });

            case 'GET /.well-known/oauth-authorization-server':
            case 'GET /.well-known/oauth-authorization-server/mcp':
                return sendJson(response, 200, getAuthorizationServerMetadata(config));

            case 'GET /.well-known/oauth-protected-resource':
            case 'GET /.well-known/oauth-protected-resource/mcp':
                return sendJson(response, 200, getProtectedResourceMetadata(config));

            case 'POST /oauth/register':
                registrations.take(addressKey);
                return sendJson(response, 201, await registerClient(
                    supabaseAdmin,
                    asRecord(await readJsonBody(request, MAX_OAUTH_BODY_BYTES)),
                ));

            case 'GET /oauth/authorize':
                return handleAuthorize(request, response, url.searchParams);

            case 'POST /oauth/authorize':
                return handleAuthorize(request, response, await readFormBody(request), signInWithForm);

            case 'GET /connections':
                return sendHtml(response, 200, renderConnectionsSignIn());

            case 'POST /connections':
                return handleConnections(request, response, await readFormBody(request), signInWithForm);

            case 'POST /oauth/token':
                return sendJson(response, 200, await issueToken({
                    supabase: supabaseAdmin,
                    config,
                    params: await readFormBody(request),
                }), { 'Cache-Control': 'no-store', Pragma: 'no-cache' });

            case 'POST /oauth/revoke':
                await revokeToken(supabaseAdmin, await readFormBody(request));
                response.writeHead(200, { 'Cache-Control': 'no-store' }).end();
                return;

            case 'GET /mcp':
                return sendJson(response, 405, {
                    error: 'method_not_allowed',
                    error_description: 'Use Streamable HTTP JSON-RPC POST for MCP requests.',
                }, { Allow: 'POST, DELETE, OPTIONS' });

            case 'DELETE /mcp':
                response.writeHead(204).end();
                return;

            case 'POST /mcp':
                return handleMcp(request, response, requestId);

            default:
                return sendJson(response, 404, { error: 'not_found', error_description: 'Route not found.' });
        }
    }

    async function handleMcp(request: IncomingMessage, response: ServerResponse, requestId: string): Promise<void> {
        const session = await validateBearerToken({
            supabase: supabaseAdmin,
            config,
            authorizationHeader: request.headers.authorization,
        }).catch((error) => {
            if (error instanceof OAuthHttpError && error.status < 500) {
                response.setHeader('WWW-Authenticate', buildWwwAuthenticate(error));
            }
            throw error;
        });
        await userQueue.run(session.userId, async () => {
            const result = await handleMcpJsonRpc({
                config,
                supabase: supabaseAdmin,
                repository,
                session,
                requestId,
            }, await readJsonBody(request, config.maxRequestBodyBytes));
            if (result.body === undefined) {
                response.writeHead(result.status).end();
            } else {
                sendJson(response, result.status, result.body);
            }
        });
    }

    /** Shows the consent page, or completes it when the user has sent the form. */
    async function handleAuthorize(
        request: IncomingMessage,
        response: ServerResponse,
        params: URLSearchParams,
        signInWithForm?: (params: URLSearchParams) => Promise<string>,
    ): Promise<void> {
        let page: Parameters<typeof renderAuthorizationPage>[0] = {};
        try {
            const authorization = await parseAuthorizationRequest(supabaseAdmin, config, params);
            page = { clientName: authorization.client.client_name, request: authorization.request };
            if (signInWithForm) {
                const userId = await signInWithForm(params);
                const location = await completeAuthorization(supabaseAdmin, authorization.request, userId);
                response.writeHead(303, { Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }).end();
                return;
            }
            sendHtml(response, 200, renderAuthorizationPage(page));
        } catch (error) {
            const { status, message } = describeError(request, error);
            sendHtml(response, status, renderAuthorizationPage({ ...page, error: message }));
        }
    }

    /** Signs in first. After that the page carries a token that says whose connections to end. */
    async function handleConnections(
        request: IncomingMessage,
        response: ServerResponse,
        params: URLSearchParams,
        signInWithForm: (params: URLSearchParams) => Promise<string>,
    ): Promise<void> {
        try {
            const pageToken = params.get('page_token');
            const userId = pageToken ? readPageToken(pageToken) : await signInWithForm(params);
            if (pageToken) await disconnect(supabaseAdmin, userId, params.get('client_id') || undefined);
            sendHtml(response, 200, renderConnections(await listConnections(supabaseAdmin, userId), createPageToken(userId)));
        } catch (error) {
            const { status, message } = describeError(request, error);
            sendHtml(response, status, renderConnectionsSignIn(message));
        }
    }

    function buildWwwAuthenticate(error: OAuthHttpError): string {
        const metadata = `${config.publicOrigin.replace(/\/+$/, '')}/.well-known/oauth-protected-resource`;
        return `Bearer resource_metadata="${metadata}", error="${error.code}", error_description="${error.message.replace(/"/g, "'")}"`;
    }
}

class BodyTooLargeError extends OAuthHttpError {
    constructor() {
        super(413, 'request_entity_too_large', 'The request is too large.');
    }
}

/** What the caller may know. Faults of our own are logged and not described to the outside. */
function describeError(request: IncomingMessage, error: unknown): { status: number; code: string; message: string } {
    if (error instanceof OAuthHttpError && error.status < 500) {
        return { status: error.status, code: error.code, message: error.message };
    }
    logError(request, 'server error', error);
    return {
        status: error instanceof OAuthHttpError ? error.status : 500,
        code: 'server_error',
        message: 'Something went wrong on the server. Try again shortly.',
    };
}

function logError(request: IncomingMessage, message: string, error: unknown): void {
    console.error(JSON.stringify({
        level: 'error',
        requestId: getRequestId(request),
        message,
        method: request.method,
        path: request.url?.split('?')[0],
        error: error instanceof Error ? error.message : String(error),
    }));
}

/** One id per request, also when the client sends none. */
const requestIds = new WeakMap<IncomingMessage, string>();

function getRequestId(request: IncomingMessage): string {
    const known = requestIds.get(request);
    if (known) return known;
    const header = request.headers['x-request-id'];
    const id = typeof header === 'string' && header.trim() ? header.trim().slice(0, 120) : randomUUID();
    requestIds.set(request, id);
    return id;
}

function setCorsHeaders(response: ServerResponse): void {
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, MCP-Protocol-Version, X-Request-Id');
    response.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate, X-Request-Id');
}

async function readJsonBody(request: IncomingMessage, maxBytes: number): Promise<unknown> {
    const text = await readTextBody(request, maxBytes);
    if (!text.trim()) return {};
    try {
        return JSON.parse(text);
    } catch {
        throw new OAuthHttpError(400, 'invalid_request', 'Request body must be valid JSON.');
    }
}

async function readFormBody(request: IncomingMessage): Promise<URLSearchParams> {
    return new URLSearchParams(await readTextBody(request, MAX_OAUTH_BODY_BYTES));
}

async function readTextBody(request: IncomingMessage, maxBytes: number): Promise<string> {
    if (Number(request.headers['content-length']) > maxBytes) throw new BodyTooLargeError();
    const chunks: Buffer[] = [];
    let total = 0;
    try {
        // The connection must stay open for the answer when the body turns out to be too large.
        for await (const chunk of request.iterator({ destroyOnReturn: false })) {
            const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            total += buffer.length;
            if (total > maxBytes) throw new BodyTooLargeError();
            chunks.push(buffer);
        }
    } catch (error) {
        if (error instanceof OAuthHttpError) throw error;
        throw new OAuthHttpError(400, 'invalid_request', 'The request was interrupted.');
    }
    return Buffer.concat(chunks).toString('utf8');
}

function sendJson(
    response: ServerResponse,
    status: number,
    body: unknown,
    headers: Record<string, string> = {},
): void {
    // Written out first: if this fails, an error can still be sent.
    const text = JSON.stringify(body);
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
    response.end(text);
}

function sendHtml(response: ServerResponse, status: number, html: string): void {
    response.writeHead(status, HTML_HEADERS);
    response.end(html);
}

function asRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? value as Record<string, unknown>
        : {};
}
