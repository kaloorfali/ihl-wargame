-- Hosted MCP OAuth, rate-limit, and audit tables.
-- The MCP service validates MCP-audience tokens itself, then uses service-role
-- Supabase access with owner/scope checks in application code.

CREATE TABLE IF NOT EXISTS public.mcp_oauth_clients (
    client_id TEXT PRIMARY KEY,
    client_secret_hash TEXT,
    client_name TEXT NOT NULL,
    redirect_uris JSONB NOT NULL DEFAULT '[]'::jsonb,
    grant_types JSONB NOT NULL DEFAULT '["authorization_code","refresh_token"]'::jsonb,
    response_types JSONB NOT NULL DEFAULT '["code"]'::jsonb,
    scope TEXT NOT NULL DEFAULT 'scenario:read',
    token_endpoint_auth_method TEXT NOT NULL DEFAULT 'none',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mcp_oauth_grants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id TEXT NOT NULL REFERENCES public.mcp_oauth_clients(client_id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    scopes TEXT[] NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMPTZ,
    UNIQUE (client_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.mcp_oauth_auth_codes (
    code_hash TEXT PRIMARY KEY,
    client_id TEXT NOT NULL REFERENCES public.mcp_oauth_clients(client_id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    redirect_uri TEXT NOT NULL,
    scopes TEXT[] NOT NULL,
    code_challenge TEXT NOT NULL,
    code_challenge_method TEXT NOT NULL,
    resource TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mcp_oauth_tokens (
    token_hash TEXT PRIMARY KEY,
    refresh_token_hash TEXT UNIQUE,
    client_id TEXT NOT NULL REFERENCES public.mcp_oauth_clients(client_id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    scopes TEXT[] NOT NULL,
    audience TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    refresh_expires_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_used_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_mcp_oauth_tokens_refresh_hash
    ON public.mcp_oauth_tokens(refresh_token_hash)
    WHERE refresh_token_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_mcp_oauth_tokens_user_client
    ON public.mcp_oauth_tokens(user_id, client_id);

CREATE TABLE IF NOT EXISTS public.mcp_tool_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id TEXT NOT NULL,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    client_id TEXT NOT NULL,
    tool_name TEXT NOT NULL,
    slot_id UUID,
    phase_id TEXT,
    status TEXT NOT NULL,
    latency_ms INTEGER NOT NULL DEFAULT 0,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mcp_tool_audit_user_created
    ON public.mcp_tool_audit(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mcp_tool_audit_client_created
    ON public.mcp_tool_audit(client_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.mcp_rate_limits (
    bucket_key TEXT PRIMARY KEY,
    window_start TIMESTAMPTZ NOT NULL,
    request_count INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.mcp_oauth_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mcp_oauth_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mcp_oauth_auth_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mcp_oauth_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mcp_tool_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mcp_rate_limits ENABLE ROW LEVEL SECURITY;

-- These tables are service-managed. Do not grant browser roles direct access.
REVOKE ALL ON public.mcp_oauth_clients FROM anon, authenticated;
REVOKE ALL ON public.mcp_oauth_grants FROM anon, authenticated;
REVOKE ALL ON public.mcp_oauth_auth_codes FROM anon, authenticated;
REVOKE ALL ON public.mcp_oauth_tokens FROM anon, authenticated;
REVOKE ALL ON public.mcp_tool_audit FROM anon, authenticated;
REVOKE ALL ON public.mcp_rate_limits FROM anon, authenticated;
