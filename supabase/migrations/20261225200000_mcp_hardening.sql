-- The hosted MCP server: limits, token families and clean-up.
-- Safe to run more than once. Run it before the new version of the server starts.

-- The tables may be missing on a database where the hosted MCP server was never set up.
DO $$
BEGIN
    IF to_regclass('public.mcp_oauth_tokens') IS NULL
        OR to_regclass('public.mcp_oauth_auth_codes') IS NULL
        OR to_regclass('public.mcp_rate_limits') IS NULL THEN
        RAISE EXCEPTION 'Run 20260508120000_hosted_mcp_oauth.sql first.';
    END IF;
END $$;

-- All tokens from one sign-in form a family. When a used refresh token turns up
-- again, the whole family is revoked. family_started_at limits how long it lives.
ALTER TABLE public.mcp_oauth_tokens
    ADD COLUMN IF NOT EXISTS family_id UUID NOT NULL DEFAULT gen_random_uuid(),
    ADD COLUMN IF NOT EXISTS family_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.mcp_oauth_auth_codes
    ADD COLUMN IF NOT EXISTS family_id UUID NOT NULL DEFAULT gen_random_uuid();

CREATE INDEX IF NOT EXISTS idx_mcp_oauth_tokens_family
    ON public.mcp_oauth_tokens(family_id);

-- Nothing ever read the log of tool calls.
DROP TABLE IF EXISTS public.mcp_tool_audit;

-- Counts a request in the current minute and returns how many there have been.
CREATE OR REPLACE FUNCTION public.mcp_count_request(p_key TEXT)
RETURNS INTEGER
LANGUAGE sql
SET search_path = ''
AS $$
    INSERT INTO public.mcp_rate_limits AS counter (bucket_key, window_start, request_count)
    VALUES (p_key || ':' || extract(epoch FROM date_trunc('minute', now()))::bigint, date_trunc('minute', now()), 1)
    ON CONFLICT (bucket_key) DO UPDATE
        SET request_count = counter.request_count + 1, updated_at = now()
    RETURNING request_count;
$$;

-- The server calls this when it starts and then every hour.
CREATE OR REPLACE FUNCTION public.mcp_prune()
RETURNS VOID
LANGUAGE sql
SET search_path = ''
AS $$
    DELETE FROM public.mcp_rate_limits WHERE window_start < now() - INTERVAL '1 hour';

    DELETE FROM public.mcp_oauth_auth_codes WHERE expires_at < now() - INTERVAL '1 day';

    -- Used tokens stay until they would have expired, so that reuse is noticed.
    DELETE FROM public.mcp_oauth_tokens
    WHERE expires_at < now() AND COALESCE(refresh_expires_at, expires_at) < now();

    -- Clients that registered but that no user has approved within a week.
    DELETE FROM public.mcp_oauth_clients client
    WHERE client.created_at < now() - INTERVAL '7 days'
        AND NOT EXISTS (SELECT 1 FROM public.mcp_oauth_grants g WHERE g.client_id = client.client_id)
        AND NOT EXISTS (SELECT 1 FROM public.mcp_oauth_tokens t WHERE t.client_id = client.client_id);
$$;

REVOKE ALL ON FUNCTION public.mcp_count_request(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mcp_prune() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_count_request(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.mcp_prune() TO service_role;
