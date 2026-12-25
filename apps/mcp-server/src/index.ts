import { getConfig } from './config';
import { createMcpServer } from './server';
import { createSupabaseAdmin, createSupabaseAnon } from './supabase';

const HOUR = 60 * 60 * 1000;

const config = getConfig();
const supabaseAdmin = createSupabaseAdmin(config);

const warn = (message: string) => console.warn(JSON.stringify({ level: 'warn', message }));

if (config.publicOrigin.startsWith('https:') && config.trustedProxyHops === 0) {
    warn('MCP_TRUSTED_PROXY_HOPS is not set. Behind a proxy, all visitors then share the same sign-in limit.');
}

/** Removes expired codes and tokens, old counters, and clients that nobody ever approved. */
const prune = async (): Promise<void> => {
    try {
        const { error } = await supabaseAdmin.rpc('mcp_prune');
        if (error) warn(`Old rows could not be removed: ${error.message}`);
    } catch (error) {
        warn(`Old rows could not be removed: ${error instanceof Error ? error.message : String(error)}`);
    }
};
void prune();
setInterval(() => void prune(), HOUR).unref();

createMcpServer({
    config,
    supabaseAdmin,
    createSupabaseAnon: (clientIp) => createSupabaseAnon(config, clientIp),
}).listen(config.port, () => {
    console.log(`IHL Wargame MCP server listening on port ${config.port}`);
});
