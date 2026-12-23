import http, { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { URL } from 'node:url';
import { CloudSaveRepository } from './cloud';
import { getConfig } from './config';
import { handleMcpJsonRpc } from './mcp';
import {
    completeAuthorization,
    getAuthorizationServerMetadata,
    getProtectedResourceMetadata,
    OAuthHttpError,
    parseAuthorizationRequest,
    registerClient,
    renderAuthorizationPage,
    issueToken,
    revokeToken,
    validateBearerToken,
} from './oauth';
import { createSupabaseAdmin, createSupabaseAnon } from './supabase';

const config = getConfig();
const supabaseAdmin = createSupabaseAdmin(config);
const cloudRepository = new CloudSaveRepository(supabaseAdmin);

const server = http.createServer((request, response) => {
    void handleRequest(request, response);
});

server.listen(config.port, () => {
    console.log(JSON.stringify({
        level: 'info',
        message: 'IHL MCP server listening',
        port: config.port,
        publicOrigin: config.publicOrigin,
    }));
});

async function handleRequest(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const requestId = getRequestId(request);
    const startedAt = Date.now();
    response.setHeader('X-Request-Id', requestId);
    setCorsHeaders(response);

    let status = 500;
    try {
        if (request.method === 'OPTIONS') {
            status = 204;
            response.writeHead(status);
            response.end();
            return;
        }

        const url = new URL(request.url ?? '/', config.publicOrigin);
        status = await routeRequest(request, response, url, requestId);
    } catch (error) {
        status = error instanceof OAuthHttpError ? error.status : 500;
        sendJson(response, status, oauthErrorBody(error));
    } finally {
        console.log(JSON.stringify({
            level: status >= 500 ? 'error' : 'info',
            requestId,
            method: request.method,
            path: request.url,
            status,
            latencyMs: Date.now() - startedAt,
            userAgent: request.headers['user-agent'],
        }));
    }
}

async function routeRequest(
    request: IncomingMessage,
    response: ServerResponse,
    url: URL,
    requestId: string,
): Promise<number> {
    if (request.method === 'GET' && url.pathname === '/health') {
        sendJson(response, 200, {
            ok: true,
            service: 'ihl-wargame-mcp',
            time: new Date().toISOString(),
        });
        return 200;
    }

    if (request.method === 'GET' && (
        url.pathname === '/.well-known/oauth-authorization-server'
        || url.pathname === '/.well-known/oauth-authorization-server/mcp'
    )) {
        sendJson(response, 200, getAuthorizationServerMetadata(config));
        return 200;
    }

    if (request.method === 'GET' && (
        url.pathname === '/.well-known/oauth-protected-resource'
        || url.pathname === '/.well-known/oauth-protected-resource/mcp'
    )) {
        sendJson(response, 200, getProtectedResourceMetadata(config));
        return 200;
    }

    if (url.pathname === '/oauth/register' && request.method === 'POST') {
        const body = await readJsonBody(request);
        const result = await registerClient(supabaseAdmin, asRecord(body));
        sendJson(response, 201, result);
        return 201;
    }

    if (url.pathname === '/oauth/authorize' && request.method === 'GET') {
        return handleAuthorizeGet(response, url.searchParams);
    }

    if (url.pathname === '/oauth/authorize' && request.method === 'POST') {
        const params = await readFormBody(request);
        return handleAuthorizePost(response, params);
    }

    if (url.pathname === '/oauth/token' && request.method === 'POST') {
        const params = await readFormBody(request);
        const result = await issueToken({ supabase: supabaseAdmin, config, params });
        sendJson(response, 200, result, {
            'Cache-Control': 'no-store',
            Pragma: 'no-cache',
        });
        return 200;
    }

    if (url.pathname === '/oauth/revoke' && request.method === 'POST') {
        const params = await readFormBody(request);
        await revokeToken(supabaseAdmin, params);
        response.writeHead(200, { 'Cache-Control': 'no-store' });
        response.end();
        return 200;
    }

    if (url.pathname === '/mcp' && request.method === 'GET') {
        sendJson(response, 405, {
            error: 'method_not_allowed',
            error_description: 'Use Streamable HTTP JSON-RPC POST for MCP requests.',
        }, { Allow: 'POST, DELETE, OPTIONS' });
        return 405;
    }

    if (url.pathname === '/mcp' && request.method === 'DELETE') {
        response.writeHead(204);
        response.end();
        return 204;
    }

    if (url.pathname === '/mcp' && request.method === 'POST') {
        const session = await validateBearerToken({
            supabase: supabaseAdmin,
            config,
            authorizationHeader: request.headers.authorization,
        }).catch((error) => {
            if (error instanceof OAuthHttpError) {
                response.setHeader('WWW-Authenticate', buildWwwAuthenticate(error));
            }
            throw error;
        });
        const body = await readJsonBody(request);
        const result = await handleMcpJsonRpc({
            config,
            supabase: supabaseAdmin,
            repository: cloudRepository,
            session,
            requestId,
        }, body);
        if (result.body === undefined) {
            response.writeHead(result.status);
            response.end();
        } else {
            sendJson(response, result.status, result.body);
        }
        return result.status;
    }

    sendJson(response, 404, {
        error: 'not_found',
        error_description: 'Route not found.',
    });
    return 404;
}

async function handleAuthorizeGet(response: ServerResponse, params: URLSearchParams): Promise<number> {
    try {
        const { client, request } = await parseAuthorizationRequest(supabaseAdmin, config, params);
        sendHtml(response, 200, renderAuthorizationPage({ clientName: client.client_name, request }));
        return 200;
    } catch (error) {
        sendHtml(response, error instanceof OAuthHttpError ? error.status : 400, renderAuthorizationPage({
            error: error instanceof Error ? error.message : String(error),
        }));
        return error instanceof OAuthHttpError ? error.status : 400;
    }
}

async function handleAuthorizePost(response: ServerResponse, params: URLSearchParams): Promise<number> {
    try {
        const redirectUri = await completeAuthorization({
            adminSupabase: supabaseAdmin,
            anonSupabase: createSupabaseAnon(config),
            config,
            params,
        });
        response.writeHead(302, { Location: redirectUri, 'Cache-Control': 'no-store' });
        response.end();
        return 302;
    } catch (error) {
        let html = renderAuthorizationPage({ error: error instanceof Error ? error.message : String(error) });
        try {
            const { client, request } = await parseAuthorizationRequest(supabaseAdmin, config, params);
            html = renderAuthorizationPage({
                clientName: client.client_name,
                request,
                error: error instanceof Error ? error.message : String(error),
            });
        } catch {
            // Keep original error page when the submitted authorization request itself is invalid.
        }
        const status = error instanceof OAuthHttpError ? error.status : 400;
        sendHtml(response, status, html);
        return status;
    }
}

function getRequestId(request: IncomingMessage): string {
    const header = request.headers['x-request-id'];
    return typeof header === 'string' && header.trim()
        ? header.trim().slice(0, 120)
        : randomUUID();
}

function setCorsHeaders(response: ServerResponse): void {
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, MCP-Protocol-Version, X-Request-Id');
    response.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate, X-Request-Id');
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
    const text = await readTextBody(request);
    if (!text.trim()) return {};
    try {
        return JSON.parse(text);
    } catch {
        throw new OAuthHttpError(400, 'invalid_request', 'Request body must be valid JSON.');
    }
}

async function readFormBody(request: IncomingMessage): Promise<URLSearchParams> {
    const text = await readTextBody(request);
    return new URLSearchParams(text);
}

async function readTextBody(request: IncomingMessage): Promise<string> {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of request) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        total += buffer.length;
        if (total > config.maxRequestBodyBytes) {
            throw new OAuthHttpError(413, 'request_entity_too_large', 'Request body exceeds MCP service limit.');
        }
        chunks.push(buffer);
    }
    return Buffer.concat(chunks).toString('utf8');
}

function sendJson(
    response: ServerResponse,
    status: number,
    body: unknown,
    headers: Record<string, string> = {},
): void {
    response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        ...headers,
    });
    response.end(JSON.stringify(body));
}

function sendHtml(response: ServerResponse, status: number, html: string): void {
    response.writeHead(status, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
    });
    response.end(html);
}

function oauthErrorBody(error: unknown): Record<string, unknown> {
    if (error instanceof OAuthHttpError) {
        return {
            error: error.code,
            error_description: error.message,
        };
    }
    return {
        error: 'server_error',
        error_description: error instanceof Error ? error.message : String(error),
    };
}

function buildWwwAuthenticate(error: OAuthHttpError): string {
    const metadata = `${config.publicOrigin.replace(/\/+$/, '')}/.well-known/oauth-protected-resource`;
    const escapedDescription = error.message.replace(/"/g, "'");
    return `Bearer resource_metadata="${metadata}", error="${error.code}", error_description="${escapedDescription}"`;
}

function asRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? value as Record<string, unknown>
        : {};
}
