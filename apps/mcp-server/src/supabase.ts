import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { McpServerConfig } from './config';

export function createSupabaseAdmin(config: McpServerConfig): SupabaseClient {
    return createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
        auth: {
            autoRefreshToken: false,
            persistSession: false,
        },
    });
}

export function createSupabaseAnon(config: McpServerConfig): SupabaseClient {
    return createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth: {
            autoRefreshToken: false,
            persistSession: false,
        },
    });
}
