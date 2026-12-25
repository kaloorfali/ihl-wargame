import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { McpServerConfig } from './config';

const auth = { autoRefreshToken: false, persistSession: false };

export function createSupabaseAdmin(config: McpServerConfig): SupabaseClient {
    return createClient(config.supabaseUrl, config.supabaseServiceRoleKey, { auth });
}

/**
 * For signing in. Passes on the visitor's address, so that a Supabase that is set up
 * to read it counts attempts per visitor and not for this server as a whole.
 */
export function createSupabaseAnon(config: McpServerConfig, clientIp: string): SupabaseClient {
    return createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth,
        global: { headers: { 'X-Forwarded-For': clientIp } },
    });
}
