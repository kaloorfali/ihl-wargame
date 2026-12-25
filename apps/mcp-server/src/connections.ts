import { createHmac, randomBytes } from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import { safeEqual } from './crypto';
import { asStringArray, OAuthHttpError } from './oauth';

export interface Connection {
    clientId: string;
    clientName: string;
    redirectUris: string[];
    scopes: string[];
    connectedAt: string;
}

const PAGE_TTL_MS = 10 * 60 * 1000;
/** Pages stop working when the server restarts; the user then signs in again. */
const PAGE_KEY = randomBytes(32);

const sign = (value: string): string => createHmac('sha256', PAGE_KEY).update(value).digest('base64url');

/** Lets the page the user has just signed in to disconnect clients, without a cookie. */
export function createPageToken(userId: string, now = Date.now()): string {
    const value = `${userId}.${now + PAGE_TTL_MS}`;
    return `${value}.${sign(value)}`;
}

export function readPageToken(token: string, now = Date.now()): string {
    const [userId = '', expiresAt = '', signature = ''] = token.split('.');
    if (!safeEqual(signature, sign(`${userId}.${expiresAt}`)) || Number(expiresAt) <= now) {
        throw new OAuthHttpError(401, 'access_denied', 'The page is too old. Sign in again.');
    }
    return userId;
}

function check(error: { message: string } | null): void {
    if (error) throw new OAuthHttpError(500, 'server_error', error.message);
}

export async function listConnections(supabase: SupabaseClient, userId: string): Promise<Connection[]> {
    const { data: grants, error } = await supabase
        .from('mcp_oauth_grants')
        .select('client_id, scopes, created_at')
        .eq('user_id', userId)
        .is('revoked_at', null);
    check(error);
    if (!grants?.length) return [];

    const { data: clients, error: clientError } = await supabase
        .from('mcp_oauth_clients')
        .select('client_id, client_name, redirect_uris')
        .in('client_id', grants.map((grant) => grant.client_id));
    check(clientError);
    return grants.map((grant) => {
        const client = clients?.find((candidate) => candidate.client_id === grant.client_id);
        return {
            clientId: grant.client_id,
            clientName: client?.client_name ?? 'Unknown client',
            redirectUris: asStringArray(client?.redirect_uris),
            scopes: grant.scopes,
            connectedAt: grant.created_at,
        };
    });
}

/** Withdraws the access of one client, or of all when no client is given. It takes effect at once. */
export async function disconnect(supabase: SupabaseClient, userId: string, clientId?: string): Promise<void> {
    const now = new Date().toISOString();
    for (const [table, column] of [
        ['mcp_oauth_grants', 'revoked_at'],
        ['mcp_oauth_tokens', 'revoked_at'],
        ['mcp_oauth_auth_codes', 'consumed_at'],
    ] as const) {
        let query = supabase.from(table).update({ [column]: now }).eq('user_id', userId).is(column, null);
        if (clientId) query = query.eq('client_id', clientId);
        check((await query).error);
    }
}
