export interface McpServerConfig {
    port: number;
    publicOrigin: string;
    appOrigin: string;
    supabaseUrl: string;
    supabaseAnonKey: string;
    supabaseServiceRoleKey: string;
    accessTokenTtlSeconds: number;
    refreshTokenTtlSeconds: number;
    maxRequestBodyBytes: number;
}

function readEnv(name: string): string | undefined {
    const value = process.env[name]?.trim();
    return value ? value : undefined;
}

function requireEnv(...names: string[]): string {
    for (const name of names) {
        const value = readEnv(name);
        if (value) return value;
    }
    throw new Error(`Missing required environment variable: ${names.join(' or ')}`);
}

function readNumberEnv(name: string, fallback: number): number {
    const raw = readEnv(name);
    if (!raw) return fallback;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getConfig(): McpServerConfig {
    const port = readNumberEnv('PORT', 7001);
    return {
        port,
        publicOrigin: readEnv('MCP_PUBLIC_ORIGIN') ?? `http://localhost:${port}`,
        appOrigin: readEnv('IHL_APP_ORIGIN') ?? 'http://localhost:6001',
        supabaseUrl: requireEnv('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL'),
        supabaseAnonKey: requireEnv('SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'),
        supabaseServiceRoleKey: requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
        accessTokenTtlSeconds: readNumberEnv('MCP_ACCESS_TOKEN_TTL_SECONDS', 60 * 60),
        refreshTokenTtlSeconds: readNumberEnv('MCP_REFRESH_TOKEN_TTL_SECONDS', 30 * 24 * 60 * 60),
        maxRequestBodyBytes: readNumberEnv('MCP_MAX_REQUEST_BODY_BYTES', 6 * 1024 * 1024),
    };
}
