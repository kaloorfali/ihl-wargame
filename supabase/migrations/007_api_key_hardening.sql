-- Migration: API Key Hardening
-- Description: Remove plaintext key usage, enforce encryption-only access
-- Date: 2026-01-14

-- ============================================================================
-- SECTION 1: CLEAR ANY PLAINTEXT KEYS
-- ============================================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'user_preferences'
          AND column_name = 'gemini_api_key'
    ) THEN
        EXECUTE 'UPDATE public.user_preferences SET gemini_api_key = NULL WHERE gemini_api_key IS NOT NULL';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'user_preferences'
          AND column_name = 'openai_api_key'
    ) THEN
        EXECUTE 'UPDATE public.user_preferences SET openai_api_key = NULL WHERE openai_api_key IS NOT NULL';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'user_preferences'
          AND column_name = 'anthropic_api_key'
    ) THEN
        EXECUTE 'UPDATE public.user_preferences SET anthropic_api_key = NULL WHERE anthropic_api_key IS NOT NULL';
    END IF;
END;
$$;

DO $$
BEGIN
    UPDATE public.user_preferences
    SET api_keys = '{}'::jsonb
    WHERE api_keys IS NOT NULL;
EXCEPTION
    WHEN undefined_column THEN
        NULL;
END;
$$;

-- ============================================================================
-- SECTION 2: ENSURE ENCRYPTED COLUMNS
-- ============================================================================

ALTER TABLE public.user_preferences
ADD COLUMN IF NOT EXISTS gemini_api_key_encrypted bytea,
ADD COLUMN IF NOT EXISTS openai_api_key_encrypted bytea,
ADD COLUMN IF NOT EXISTS anthropic_api_key_encrypted bytea,
ADD COLUMN IF NOT EXISTS api_keys_encrypted jsonb DEFAULT '{}'::jsonb;

-- ============================================================================
-- SECTION 3: ENCRYPTION-ONLY KEY RETRIEVAL
-- ============================================================================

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
    v_encrypted_base64 TEXT;
    v_provider_lower TEXT;
BEGIN
    v_provider_lower := lower(p_provider);

    IF p_encryption_key IS NULL OR length(p_encryption_key) < 16 THEN
        RAISE EXCEPTION 'Encryption key not set or too short.';
    END IF;

    CASE v_provider_lower
        WHEN 'gemini' THEN
            SELECT gemini_api_key_encrypted INTO v_encrypted
            FROM public.user_preferences
            WHERE user_id = p_user_id;

        WHEN 'openai' THEN
            SELECT openai_api_key_encrypted INTO v_encrypted
            FROM public.user_preferences
            WHERE user_id = p_user_id;

        WHEN 'anthropic' THEN
            SELECT anthropic_api_key_encrypted INTO v_encrypted
            FROM public.user_preferences
            WHERE user_id = p_user_id;

        ELSE
            -- For other providers, read encrypted JSONB if present
            BEGIN
                SELECT api_keys_encrypted->>v_provider_lower INTO v_encrypted_base64
                FROM public.user_preferences
                WHERE user_id = p_user_id;
            EXCEPTION WHEN undefined_column THEN
                RETURN NULL;
            END;

            IF v_encrypted_base64 IS NULL OR v_encrypted_base64 = '' THEN
                RETURN NULL;
            END IF;

            v_encrypted := decode(v_encrypted_base64, 'base64');
    END CASE;

    IF v_encrypted IS NULL THEN
        RETURN NULL;
    END IF;

    RETURN public.decrypt_api_key(v_encrypted, p_encryption_key);
END;
$$;

-- ============================================================================
-- SECTION 4: ENCRYPTION-ONLY KEY STORAGE
-- ============================================================================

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
    v_provider_lower TEXT;
BEGIN
    v_provider_lower := lower(p_provider);

    IF p_encryption_key IS NULL OR length(p_encryption_key) < 16 THEN
        RAISE EXCEPTION 'Encryption key not set or too short.';
    END IF;

    -- Encrypt the key (NULL/empty clears the encrypted value)
    v_encrypted := public.encrypt_api_key(p_api_key, p_encryption_key);

    CASE v_provider_lower
        WHEN 'gemini' THEN
            UPDATE public.user_preferences
            SET gemini_api_key_encrypted = v_encrypted,
                gemini_api_key = NULL,
                updated_at = NOW()
            WHERE user_id = p_user_id;

        WHEN 'openai' THEN
            UPDATE public.user_preferences
            SET openai_api_key_encrypted = v_encrypted,
                openai_api_key = NULL,
                updated_at = NOW()
            WHERE user_id = p_user_id;

        WHEN 'anthropic' THEN
            UPDATE public.user_preferences
            SET anthropic_api_key_encrypted = v_encrypted,
                anthropic_api_key = NULL,
                updated_at = NOW()
            WHERE user_id = p_user_id;

        ELSE
            -- Store encrypted key in JSONB for other providers
            BEGIN
                UPDATE public.user_preferences
                SET api_keys_encrypted = CASE
                        WHEN v_encrypted IS NULL THEN COALESCE(api_keys_encrypted, '{}'::jsonb) - v_provider_lower
                        ELSE jsonb_set(
                            COALESCE(api_keys_encrypted, '{}'::jsonb),
                            ARRAY[v_provider_lower],
                            to_jsonb(encode(v_encrypted, 'base64')),
                            true
                        )
                    END,
                    api_keys = COALESCE(api_keys, '{}'::jsonb) - v_provider_lower,
                    updated_at = NOW()
                WHERE user_id = p_user_id;
            EXCEPTION WHEN undefined_column THEN
                RETURN FALSE;
            END;
    END CASE;

    RETURN TRUE;
END;
$$;

COMMENT ON FUNCTION public.get_user_api_key IS
    'Securely retrieves and decrypts a user API key. Requires encryption key; plaintext fallback removed.';

COMMENT ON FUNCTION public.save_user_api_key IS
    'Encrypts and saves a user API key, clearing any plaintext fields. Requires encryption key.';
