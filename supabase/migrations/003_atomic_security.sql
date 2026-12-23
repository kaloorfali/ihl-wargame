-- Migration: Atomic Security Improvements
-- Fixes: Race condition in rate limiting + API key encryption
-- Created: 2025-01-10

-- ============================================================================
-- PART 1: ATOMIC RATE LIMITING
-- ============================================================================
-- Replaces the TOCTOU-vulnerable check-then-log pattern with atomic increment

-- Counter table for atomic rate limiting
CREATE TABLE IF NOT EXISTS public.rate_limit_counter (
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    provider TEXT NOT NULL CHECK (provider IN ('GEMINI', 'OPENAI', 'ANTHROPIC')),
    window_epoch_minutes BIGINT NOT NULL,  -- floor(epoch/60) for minute windows
    request_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, provider, window_epoch_minutes)
);

-- Index for cleanup queries (old windows)
CREATE INDEX IF NOT EXISTS idx_rate_limit_counter_created
    ON public.rate_limit_counter (created_at);

-- Enable RLS
ALTER TABLE public.rate_limit_counter ENABLE ROW LEVEL SECURITY;

-- Users can only see their own counters
CREATE POLICY "Users can view own rate limit counters" ON public.rate_limit_counter
    FOR SELECT USING (auth.uid() = user_id);

-- Atomic rate limit check-and-increment function
-- Returns: allowed (boolean), remaining_requests (integer)
CREATE OR REPLACE FUNCTION public.atomic_rate_limit_check(
    p_user_id UUID,
    p_provider TEXT,
    p_limit INTEGER DEFAULT 30
)
RETURNS TABLE(allowed BOOLEAN, remaining_requests INTEGER, current_count INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_window BIGINT;
    v_count INTEGER;
BEGIN
    -- Calculate current minute window
    v_window := floor(extract(epoch FROM NOW()) / 60)::BIGINT;

    -- Atomic upsert with increment
    -- If row exists: increment count
    -- If row doesn't exist: insert with count=1
    INSERT INTO public.rate_limit_counter (user_id, provider, window_epoch_minutes, request_count)
    VALUES (p_user_id, p_provider, v_window, 1)
    ON CONFLICT (user_id, provider, window_epoch_minutes)
    DO UPDATE SET request_count = rate_limit_counter.request_count + 1
    RETURNING request_count INTO v_count;

    -- Return result
    RETURN QUERY SELECT
        v_count <= p_limit AS allowed,
        GREATEST(0, p_limit - v_count) AS remaining_requests,
        v_count AS current_count;
END;
$$;

-- Cleanup function for old rate limit windows (run periodically)
CREATE OR REPLACE FUNCTION public.cleanup_rate_limit_counters()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_deleted INTEGER;
BEGIN
    -- Delete counters older than 1 hour
    DELETE FROM public.rate_limit_counter
    WHERE created_at < NOW() - INTERVAL '1 hour';

    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$$;

-- ============================================================================
-- PART 2: API KEY ENCRYPTION
-- ============================================================================
-- Uses pgcrypto (already enabled) for symmetric encryption

-- Add encrypted columns to user_preferences
ALTER TABLE public.user_preferences
ADD COLUMN IF NOT EXISTS gemini_api_key_encrypted bytea,
ADD COLUMN IF NOT EXISTS openai_api_key_encrypted bytea,
ADD COLUMN IF NOT EXISTS anthropic_api_key_encrypted bytea;

-- Function to encrypt an API key
CREATE OR REPLACE FUNCTION public.encrypt_api_key(
    p_plaintext TEXT,
    p_encryption_key TEXT
)
RETURNS bytea
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    IF p_plaintext IS NULL OR p_plaintext = '' THEN
        RETURN NULL;
    END IF;

    RETURN pgp_sym_encrypt(p_plaintext, p_encryption_key);
END;
$$;

-- Function to decrypt an API key
CREATE OR REPLACE FUNCTION public.decrypt_api_key(
    p_encrypted bytea,
    p_encryption_key TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    IF p_encrypted IS NULL THEN
        RETURN NULL;
    END IF;

    RETURN pgp_sym_decrypt(p_encrypted, p_encryption_key);
EXCEPTION
    WHEN OTHERS THEN
        -- Return NULL if decryption fails (wrong key, corrupted data)
        RETURN NULL;
END;
$$;

-- Function to get decrypted API key for a user (used by edge functions)
-- The encryption key is passed from the edge function environment
CREATE OR REPLACE FUNCTION public.get_user_api_key(
    p_user_id UUID,
    p_provider TEXT,
    p_encryption_key TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_encrypted bytea;
    v_plaintext TEXT;
BEGIN
    -- Get encrypted key based on provider
    CASE p_provider
        WHEN 'GEMINI', 'gemini' THEN
            SELECT gemini_api_key_encrypted INTO v_encrypted
            FROM public.user_preferences
            WHERE user_id = p_user_id;

            -- Fallback to plaintext if encrypted not available
            IF v_encrypted IS NULL THEN
                SELECT gemini_api_key INTO v_plaintext
                FROM public.user_preferences
                WHERE user_id = p_user_id;
                RETURN v_plaintext;
            END IF;

        WHEN 'OPENAI', 'openai' THEN
            SELECT openai_api_key_encrypted INTO v_encrypted
            FROM public.user_preferences
            WHERE user_id = p_user_id;

            IF v_encrypted IS NULL THEN
                SELECT openai_api_key INTO v_plaintext
                FROM public.user_preferences
                WHERE user_id = p_user_id;
                RETURN v_plaintext;
            END IF;

        WHEN 'ANTHROPIC', 'anthropic' THEN
            SELECT anthropic_api_key_encrypted INTO v_encrypted
            FROM public.user_preferences
            WHERE user_id = p_user_id;

            IF v_encrypted IS NULL THEN
                SELECT anthropic_api_key INTO v_plaintext
                FROM public.user_preferences
                WHERE user_id = p_user_id;
                RETURN v_plaintext;
            END IF;

        ELSE
            RETURN NULL;
    END CASE;

    -- Decrypt and return
    RETURN public.decrypt_api_key(v_encrypted, p_encryption_key);
END;
$$;

-- Function to save encrypted API key (used by edge functions)
CREATE OR REPLACE FUNCTION public.save_user_api_key(
    p_user_id UUID,
    p_provider TEXT,
    p_api_key TEXT,
    p_encryption_key TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_encrypted bytea;
BEGIN
    -- Encrypt the key
    v_encrypted := public.encrypt_api_key(p_api_key, p_encryption_key);

    -- Update based on provider
    CASE p_provider
        WHEN 'GEMINI', 'gemini' THEN
            UPDATE public.user_preferences
            SET gemini_api_key_encrypted = v_encrypted,
                gemini_api_key = NULL,  -- Clear plaintext
                updated_at = NOW()
            WHERE user_id = p_user_id;

        WHEN 'OPENAI', 'openai' THEN
            UPDATE public.user_preferences
            SET openai_api_key_encrypted = v_encrypted,
                openai_api_key = NULL,
                updated_at = NOW()
            WHERE user_id = p_user_id;

        WHEN 'ANTHROPIC', 'anthropic' THEN
            UPDATE public.user_preferences
            SET anthropic_api_key_encrypted = v_encrypted,
                anthropic_api_key = NULL,
                updated_at = NOW()
            WHERE user_id = p_user_id;

        ELSE
            RETURN FALSE;
    END CASE;

    RETURN TRUE;
END;
$$;

-- ============================================================================
-- PART 3: MIGRATE EXISTING PLAINTEXT KEYS
-- ============================================================================
-- This is a one-time migration that requires ENCRYPTION_KEY to be set
-- Run manually after setting the encryption key in Supabase settings:
--
-- SELECT set_config('app.encryption_key', 'your-32-char-encryption-key', false);
--
-- Then run:
-- SELECT public.migrate_plaintext_keys();

CREATE OR REPLACE FUNCTION public.migrate_plaintext_keys()
RETURNS TABLE(migrated_count INTEGER, provider TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_key TEXT;
    v_count_gemini INTEGER := 0;
    v_count_openai INTEGER := 0;
    v_count_anthropic INTEGER := 0;
BEGIN
    -- Get encryption key from config
    v_key := current_setting('app.encryption_key', true);

    IF v_key IS NULL OR length(v_key) < 16 THEN
        RAISE EXCEPTION 'Encryption key not set or too short. Run: SELECT set_config(''app.encryption_key'', ''your-key'', false);';
    END IF;

    -- Migrate Gemini keys
    UPDATE public.user_preferences
    SET gemini_api_key_encrypted = pgp_sym_encrypt(gemini_api_key, v_key),
        gemini_api_key = NULL
    WHERE gemini_api_key IS NOT NULL
      AND gemini_api_key_encrypted IS NULL;
    GET DIAGNOSTICS v_count_gemini = ROW_COUNT;

    -- Migrate OpenAI keys
    UPDATE public.user_preferences
    SET openai_api_key_encrypted = pgp_sym_encrypt(openai_api_key, v_key),
        openai_api_key = NULL
    WHERE openai_api_key IS NOT NULL
      AND openai_api_key_encrypted IS NULL;
    GET DIAGNOSTICS v_count_openai = ROW_COUNT;

    -- Migrate Anthropic keys
    UPDATE public.user_preferences
    SET anthropic_api_key_encrypted = pgp_sym_encrypt(anthropic_api_key, v_key),
        anthropic_api_key = NULL
    WHERE anthropic_api_key IS NOT NULL
      AND anthropic_api_key_encrypted IS NULL;
    GET DIAGNOSTICS v_count_anthropic = ROW_COUNT;

    -- Return results
    RETURN QUERY
    SELECT v_count_gemini, 'GEMINI'::TEXT
    UNION ALL
    SELECT v_count_openai, 'OPENAI'::TEXT
    UNION ALL
    SELECT v_count_anthropic, 'ANTHROPIC'::TEXT;
END;
$$;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON FUNCTION public.atomic_rate_limit_check IS
    'Atomic rate limit check that prevents race conditions. Returns allowed status and remaining requests.';

COMMENT ON FUNCTION public.get_user_api_key IS
    'Securely retrieves and decrypts a user API key. Falls back to plaintext if encrypted version not available.';

COMMENT ON FUNCTION public.save_user_api_key IS
    'Encrypts and saves a user API key, clearing the plaintext version.';

COMMENT ON FUNCTION public.migrate_plaintext_keys IS
    'One-time migration to encrypt existing plaintext API keys. Requires app.encryption_key to be set first.';
