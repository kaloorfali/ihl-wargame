import { createHash } from 'node:crypto';
import type { Connection } from './connections';
import { isLoopbackHost, type AuthorizationRequest, type McpScope } from './oauth';

const STYLE = `
:root { color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; padding: 16px; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; background: #0f172a; color: #e2e8f0; }
main { max-width: 460px; margin: 5vh auto; padding: 24px; background: #111827; border: 1px solid #334155; border-radius: 8px; overflow-wrap: anywhere; }
h1 { margin: 0 0 12px; font-size: 24px; line-height: 1.25; }
h2 { margin: 0 0 4px; font-size: 18px; }
p, ul { margin: 0 0 14px; color: #cbd5e1; }
ul { padding-left: 20px; }
a { color: #93c5fd; }
label { display: block; margin: 14px 0 6px; }
input { width: 100%; min-height: 44px; padding: 10px 12px; font: inherit; color: #e2e8f0; background: #020617; border: 1px solid #64748b; border-radius: 6px; }
button { width: 100%; min-height: 44px; margin-top: 18px; padding: 10px 14px; font: inherit; font-weight: 700; color: #fff; background: #2563eb; border: 0; border-radius: 6px; cursor: pointer; }
input:focus-visible, button:focus-visible, a:focus-visible { outline: 3px solid #93c5fd; outline-offset: 2px; }
section { padding: 16px 0; border-top: 1px solid #334155; }
section button { margin-top: 0; }
.danger { background: #b91c1c; }
.target { padding: 12px; background: #020617; border: 1px solid #64748b; border-radius: 6px; }
.target strong { display: block; font-size: 20px; color: #fff; }
.error { padding: 10px; color: #fecaca; background: #7f1d1d; border: 1px solid #ef4444; border-radius: 6px; }
.small { font-size: 14px; }
.note { margin-top: 18px; }
`;

/**
 * No scripts, no other content, and no other site may show the page in a frame.
 * form-action is left out on purpose: browsers such as Chrome also apply it to the
 * redirect after the form, which would stop the user on the way back to the client.
 */
export const HTML_HEADERS: Record<string, string> = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': [
        "default-src 'none'",
        `style-src 'sha256-${createHash('sha256').update(STYLE).digest('base64')}'`,
        "base-uri 'none'",
        "frame-ancestors 'none'",
    ].join('; '),
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
};

const SCOPE_TEXT: Record<McpScope, string> = {
    'scenario:read': 'read all your saved scenarios',
    'scenario:write': 'change your saved scenarios',
    'cloud:create': 'create new saved scenarios',
    'cloud:rename': 'rename your saved scenarios',
    'cloud:delete': 'delete your saved scenarios for good',
};

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

const scopeList = (scopes: readonly string[]): string => (
    `<ul>${scopes.map((scope) => `<li>${escapeHtml(SCOPE_TEXT[scope as McpScope] ?? scope)}</li>`).join('')}</ul>`
);

/** Where the access ends up, which unlike the name cannot be made up. */
function describeTarget(redirectUri: string): string {
    const { host, hostname } = new URL(redirectUri);
    return isLoopbackHost(hostname) ? `a program on this device (${host})` : host;
}

const page = (title: string, body: string): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} - IHL Wargame</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<h1>${title}</h1>
${body}
</main>
</body>
</html>`;

const errorText = (error?: string): string => (error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : '');

const hiddenInputs = (values: Record<string, string>): string => Object.entries(values)
    .map(([name, value]) => `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(value)}">`)
    .join('\n');

const signInFields = (button: string): string => `<label for="email">Email</label>
<input id="email" name="email" type="email" autocomplete="username" required>
<label for="password">Password</label>
<input id="password" name="password" type="password" autocomplete="current-password" required>
<button type="submit">${button}</button>`;

export function renderAuthorizationPage(input: {
    clientName?: string;
    request?: AuthorizationRequest;
    error?: string;
}): string {
    const { request } = input;
    if (!request) return page('Connect an AI client', errorText(input.error));

    return page('Give access to your scenarios?', `${errorText(input.error)}
<p>If you sign in here, access to your account goes to:</p>
<p class="target"><strong>${escapeHtml(describeTarget(request.redirectUri))}</strong>
It calls itself "${escapeHtml(input.clientName ?? 'MCP client')}". Nobody has checked that name.</p>
<p>It will be able to:</p>
${scopeList(request.scope)}
<p>Continue only if you just started this yourself and recognize the address above. Otherwise, close this page.</p>
<form method="post" action="/oauth/authorize">
${hiddenInputs({
        response_type: request.responseType,
        client_id: request.clientId,
        redirect_uri: request.redirectUri,
        code_challenge: request.codeChallenge,
        code_challenge_method: request.codeChallengeMethod,
        scope: request.scope.join(' '),
        state: request.state ?? '',
        resource: request.resource,
    })}
${signInFields('Sign in and give access')}
</form>
<p class="small note">You need an account with a password. You can withdraw access at any time under <a href="/connections">connected clients</a>.</p>`);
}

export function renderConnectionsSignIn(error?: string): string {
    return page('Connected AI clients', `${errorText(error)}
<p>Sign in with your IHL Wargame account to see which AI clients have access to your saved scenarios, and to withdraw it.</p>
<form method="post" action="/connections">
${signInFields('Sign in')}
</form>`);
}

export function renderConnections(connections: Connection[], pageToken: string): string {
    const form = (clientId: string, button: string) => `<form method="post" action="/connections">
${hiddenInputs({ page_token: pageToken, client_id: clientId })}
<button type="submit" class="danger">${button}</button>
</form>`;
    if (!connections.length) {
        return page('Connected AI clients', '<p>No AI client has access to your account.</p>');
    }
    return page('Connected AI clients', `<p>These have access to your saved scenarios. Disconnecting takes effect at once.</p>
${connections.map((connection) => `<section>
<h2>${escapeHtml(connection.clientName)}</h2>
<p>Goes to ${escapeHtml([...new Set(connection.redirectUris.map(describeTarget))].join(', ') || 'an unknown address')}. First connected ${escapeHtml(connection.connectedAt.slice(0, 10))}. It can:</p>
${scopeList(connection.scopes)}
${form(connection.clientId, 'Disconnect')}
</section>`).join('\n')}
${connections.length > 1 ? `<section>${form('', 'Disconnect all')}</section>` : ''}`);
}
