export interface PublicRuntimeConfig {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  /** Address agents use to connect, e.g. https://mcp.example.org/mcp */
  mcpUrl?: string;
}

declare global {
  interface Window {
    __IHL_PUBLIC_CONFIG__?: PublicRuntimeConfig;
  }
}

export function normalizeConfigValue(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;

  const quote = trimmed[0];
  if ((quote === '"' || quote === "'") && trimmed.endsWith(quote)) {
    const unquoted = trimmed.slice(1, -1).trim();
    return unquoted ? unquoted : undefined;
  }

  return trimmed;
}

export function firstNonEmptyConfigValue(...values: Array<string | undefined>): string | undefined {
  for (const value of values) {
    const normalized = normalizeConfigValue(value);
    if (normalized) return normalized;
  }
  return undefined;
}

export function isValidSupabaseUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolvePublicSupabaseConfig({
  buildConfig,
  runtimeConfig,
}: {
  buildConfig?: PublicRuntimeConfig;
  runtimeConfig?: PublicRuntimeConfig;
}): PublicRuntimeConfig {
  return {
    supabaseUrl: firstNonEmptyConfigValue(runtimeConfig?.supabaseUrl, buildConfig?.supabaseUrl),
    supabaseAnonKey: firstNonEmptyConfigValue(runtimeConfig?.supabaseAnonKey, buildConfig?.supabaseAnonKey),
  };
}

export function isPublicSupabaseConfigured(config: PublicRuntimeConfig): boolean {
  return isValidSupabaseUrl(config.supabaseUrl) && Boolean(normalizeConfigValue(config.supabaseAnonKey));
}

export function getBrowserPublicRuntimeConfig(): PublicRuntimeConfig {
  if (typeof window === 'undefined') return {};
  return window.__IHL_PUBLIC_CONFIG__ ?? {};
}

export function readServerEnv(name: string): string | undefined {
  if (typeof process === 'undefined') return undefined;
  return normalizeConfigValue((process.env as Record<string, string | undefined>)[name]);
}

export function getServerPublicRuntimeConfig(): PublicRuntimeConfig {
  return {
    supabaseUrl: firstNonEmptyConfigValue(
      readServerEnv('SUPABASE_URL'),
      readServerEnv('NEXT_PUBLIC_SUPABASE_URL')
    ),
    supabaseAnonKey: firstNonEmptyConfigValue(
      readServerEnv('SUPABASE_ANON_KEY'),
      readServerEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY')
    ),
    mcpUrl: readServerEnv('NEXT_PUBLIC_MCP_URL'),
  };
}

export function serializePublicRuntimeConfig(config: PublicRuntimeConfig): string {
  const serialized = JSON.stringify({
    supabaseUrl: normalizeConfigValue(config.supabaseUrl) ?? '',
    supabaseAnonKey: normalizeConfigValue(config.supabaseAnonKey) ?? '',
    mcpUrl: normalizeConfigValue(config.mcpUrl) ?? '',
  });

  return serialized
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
