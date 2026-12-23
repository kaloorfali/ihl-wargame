-- Migration: API Security Improvements
-- Adds audit logging and rate limiting support
-- Created: 2025-01-10

-- ============================================================================
-- AUDIT LOGGING TABLE
-- ============================================================================
-- Tracks all API usage for forensics, compliance, and rate limiting

CREATE TABLE IF NOT EXISTS public.api_usage_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    provider TEXT NOT NULL CHECK (provider IN ('GEMINI', 'OPENAI', 'ANTHROPIC')),
    model TEXT,
    request_type TEXT DEFAULT 'generate', -- 'generate', 'test', etc.
    tokens_input INTEGER,
    tokens_output INTEGER,
    success BOOLEAN NOT NULL DEFAULT true,
    error_type TEXT, -- 'rate_limit', 'quota', 'auth', 'validation', 'api_error'
    latency_ms INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for rate limiting queries (user + recent time window)
CREATE INDEX IF NOT EXISTS idx_api_usage_rate_limit
    ON public.api_usage_log (user_id, created_at DESC);

-- Index for analytics queries (provider stats)
CREATE INDEX IF NOT EXISTS idx_api_usage_provider
    ON public.api_usage_log (provider, created_at DESC);

-- Enable RLS
ALTER TABLE public.api_usage_log ENABLE ROW LEVEL SECURITY;

-- Users can only view their own usage logs
CREATE POLICY "Users can view own usage logs" ON public.api_usage_log
    FOR SELECT USING (auth.uid() = user_id);

-- Only service role can insert (edge functions use service role implicitly via anon key with RLS bypass)
-- Edge functions insert via the authenticated user's context
CREATE POLICY "Users can insert own usage logs" ON public.api_usage_log
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- RATE LIMIT CONFIGURATION TABLE
-- ============================================================================
-- Allows per-user and per-provider rate limit overrides

CREATE TABLE IF NOT EXISTS public.rate_limit_config (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    provider TEXT CHECK (provider IN ('GEMINI', 'OPENAI', 'ANTHROPIC', 'ALL')),
    requests_per_minute INTEGER NOT NULL DEFAULT 30,
    requests_per_hour INTEGER NOT NULL DEFAULT 500,
    requests_per_day INTEGER NOT NULL DEFAULT 5000,
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Either user-specific or default (null user_id with is_default=true)
    CONSTRAINT rate_limit_config_check CHECK (
        (user_id IS NOT NULL AND is_default = false) OR
        (user_id IS NULL AND is_default = true)
    )
);

-- Unique constraint: one config per user per provider, or one default per provider
CREATE UNIQUE INDEX IF NOT EXISTS idx_rate_limit_user_provider
    ON public.rate_limit_config (user_id, provider)
    WHERE user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_rate_limit_default_provider
    ON public.rate_limit_config (provider)
    WHERE is_default = true;

-- Enable RLS
ALTER TABLE public.rate_limit_config ENABLE ROW LEVEL SECURITY;

-- Users can view their own rate limits and defaults
CREATE POLICY "Users can view own rate limits" ON public.rate_limit_config
    FOR SELECT USING (auth.uid() = user_id OR is_default = true);

-- Insert default rate limit configurations
INSERT INTO public.rate_limit_config (provider, requests_per_minute, requests_per_hour, requests_per_day, is_default)
VALUES
    ('ALL', 30, 500, 5000, true)
ON CONFLICT DO NOTHING;

-- ============================================================================
-- HELPER FUNCTION: Check Rate Limit
-- ============================================================================
-- Returns true if request should be allowed, false if rate limited

CREATE OR REPLACE FUNCTION public.check_rate_limit(
    p_user_id UUID,
    p_provider TEXT DEFAULT 'ALL'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_limit_per_minute INTEGER;
    v_limit_per_hour INTEGER;
    v_count_minute INTEGER;
    v_count_hour INTEGER;
BEGIN
    -- Get rate limit config (user-specific or default)
    SELECT
        COALESCE(user_config.requests_per_minute, default_config.requests_per_minute, 30),
        COALESCE(user_config.requests_per_hour, default_config.requests_per_hour, 500)
    INTO v_limit_per_minute, v_limit_per_hour
    FROM (
        SELECT requests_per_minute, requests_per_hour
        FROM public.rate_limit_config
        WHERE user_id = p_user_id AND (provider = p_provider OR provider = 'ALL')
        ORDER BY CASE WHEN provider = p_provider THEN 0 ELSE 1 END
        LIMIT 1
    ) user_config
    FULL OUTER JOIN (
        SELECT requests_per_minute, requests_per_hour
        FROM public.rate_limit_config
        WHERE is_default = true AND (provider = p_provider OR provider = 'ALL')
        ORDER BY CASE WHEN provider = p_provider THEN 0 ELSE 1 END
        LIMIT 1
    ) default_config ON true;

    -- Count requests in last minute
    SELECT COUNT(*)
    INTO v_count_minute
    FROM public.api_usage_log
    WHERE user_id = p_user_id
      AND (p_provider = 'ALL' OR provider = p_provider)
      AND created_at > NOW() - INTERVAL '1 minute';

    -- Count requests in last hour
    SELECT COUNT(*)
    INTO v_count_hour
    FROM public.api_usage_log
    WHERE user_id = p_user_id
      AND (p_provider = 'ALL' OR provider = p_provider)
      AND created_at > NOW() - INTERVAL '1 hour';

    -- Return true if within limits
    RETURN v_count_minute < v_limit_per_minute AND v_count_hour < v_limit_per_hour;
END;
$$;

-- ============================================================================
-- UPDATED_AT TRIGGER
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_rate_limit_config_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_rate_limit_config_updated_at
    BEFORE UPDATE ON public.rate_limit_config
    FOR EACH ROW
    EXECUTE FUNCTION public.update_rate_limit_config_updated_at();

-- ============================================================================
-- CLEANUP POLICY (Optional - for production)
-- ============================================================================
-- Consider adding a cron job to delete old logs after 90 days
-- This can be done via pg_cron extension or external scheduler:
-- DELETE FROM public.api_usage_log WHERE created_at < NOW() - INTERVAL '90 days';
