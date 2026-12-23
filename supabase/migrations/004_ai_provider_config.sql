-- Migration: AI Provider Configuration
-- Enables database-driven AI provider and model management
-- Created: 2025-01-10

-- ============================================================================
-- PART 1: AI PROVIDERS TABLE
-- ============================================================================
-- Stores provider configurations including OpenAI-compatible endpoints

CREATE TABLE IF NOT EXISTS public.ai_providers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL UNIQUE,                    -- e.g., 'openai', 'anthropic', 'gemini', 'mistral'
    display_name TEXT NOT NULL,                   -- e.g., 'OpenAI', 'Anthropic Claude'
    adapter_type TEXT NOT NULL CHECK (adapter_type IN ('openai_compatible', 'anthropic', 'gemini')),
    base_url TEXT NOT NULL,                       -- e.g., 'https://api.openai.com/v1'
    api_key_header TEXT NOT NULL DEFAULT 'Authorization',
    api_key_prefix TEXT DEFAULT 'Bearer ',        -- Prefix for key (e.g., 'Bearer ', '' for x-api-key)
    extra_headers JSONB DEFAULT '{}',             -- Additional headers
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_builtin BOOLEAN NOT NULL DEFAULT false,    -- True for system providers
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- PART 2: AI MODELS TABLE
-- ============================================================================
-- Stores allowed models per provider

CREATE TABLE IF NOT EXISTS public.ai_models (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider_id UUID NOT NULL REFERENCES public.ai_providers(id) ON DELETE CASCADE,
    model_id TEXT NOT NULL,                       -- API model ID (e.g., 'gpt-4o')
    display_name TEXT NOT NULL,                   -- UI display name
    description TEXT,                             -- Optional description
    is_default BOOLEAN NOT NULL DEFAULT false,    -- Default model for this provider
    is_active BOOLEAN NOT NULL DEFAULT true,
    max_tokens INTEGER,                           -- Model's max output tokens
    supports_tools BOOLEAN DEFAULT true,          -- Function calling support
    supports_vision BOOLEAN DEFAULT false,        -- Image input support
    cost_tier TEXT CHECK (cost_tier IN ('free', 'low', 'medium', 'high', 'premium')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(provider_id, model_id)
);

-- Indexes for efficient lookups
CREATE INDEX IF NOT EXISTS idx_ai_models_provider ON public.ai_models(provider_id);
CREATE INDEX IF NOT EXISTS idx_ai_models_active ON public.ai_models(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_ai_providers_name ON public.ai_providers(name);
CREATE INDEX IF NOT EXISTS idx_ai_providers_active ON public.ai_providers(is_active) WHERE is_active = true;

-- ============================================================================
-- PART 3: SEED BUILT-IN PROVIDERS
-- ============================================================================

INSERT INTO public.ai_providers (name, display_name, adapter_type, base_url, api_key_header, api_key_prefix, extra_headers, is_builtin)
VALUES
    ('openai', 'OpenAI', 'openai_compatible', 'https://api.openai.com/v1', 'Authorization', 'Bearer ', '{}', true),
    ('anthropic', 'Anthropic', 'anthropic', 'https://api.anthropic.com/v1', 'x-api-key', '', '{"anthropic-version": "2023-06-01"}', true),
    ('gemini', 'Google Gemini', 'gemini', 'https://generativelanguage.googleapis.com/v1beta', 'x-goog-api-key', '', '{}', true),
    ('mistral', 'Mistral AI', 'openai_compatible', 'https://api.mistral.ai/v1', 'Authorization', 'Bearer ', '{}', true),
    ('groq', 'Groq', 'openai_compatible', 'https://api.groq.com/openai/v1', 'Authorization', 'Bearer ', '{}', true),
    ('together', 'Together.ai', 'openai_compatible', 'https://api.together.xyz/v1', 'Authorization', 'Bearer ', '{}', true),
    ('ollama', 'Ollama (Local)', 'openai_compatible', 'http://localhost:11434/v1', 'Authorization', 'Bearer ', '{}', true)
ON CONFLICT (name) DO NOTHING;

-- ============================================================================
-- PART 4: SEED BUILT-IN MODELS
-- ============================================================================

-- OpenAI Models
INSERT INTO public.ai_models (provider_id, model_id, display_name, is_default, supports_vision, supports_tools, cost_tier, max_tokens)
SELECT id, 'gpt-4o', 'GPT-4o', true, true, true, 'high', 4096 FROM public.ai_providers WHERE name = 'openai'
UNION ALL
SELECT id, 'gpt-4o-mini', 'GPT-4o Mini', false, true, true, 'low', 4096 FROM public.ai_providers WHERE name = 'openai'
UNION ALL
SELECT id, 'gpt-4-turbo', 'GPT-4 Turbo', false, true, true, 'high', 4096 FROM public.ai_providers WHERE name = 'openai'
UNION ALL
SELECT id, 'gpt-4', 'GPT-4', false, false, true, 'high', 4096 FROM public.ai_providers WHERE name = 'openai'
UNION ALL
SELECT id, 'gpt-3.5-turbo', 'GPT-3.5 Turbo', false, false, true, 'low', 4096 FROM public.ai_providers WHERE name = 'openai'
UNION ALL
SELECT id, 'o1-preview', 'o1 Preview', false, false, false, 'premium', 32768 FROM public.ai_providers WHERE name = 'openai'
UNION ALL
SELECT id, 'o1-mini', 'o1 Mini', false, false, false, 'high', 32768 FROM public.ai_providers WHERE name = 'openai'
ON CONFLICT (provider_id, model_id) DO NOTHING;

-- Anthropic Models
INSERT INTO public.ai_models (provider_id, model_id, display_name, is_default, supports_vision, supports_tools, cost_tier, max_tokens)
SELECT id, 'claude-sonnet-4-20250514', 'Claude Sonnet 4', true, true, true, 'high', 8192 FROM public.ai_providers WHERE name = 'anthropic'
UNION ALL
SELECT id, 'claude-3-5-sonnet-20241022', 'Claude 3.5 Sonnet', false, true, true, 'medium', 8192 FROM public.ai_providers WHERE name = 'anthropic'
UNION ALL
SELECT id, 'claude-3-5-haiku-20241022', 'Claude 3.5 Haiku', false, true, true, 'low', 8192 FROM public.ai_providers WHERE name = 'anthropic'
UNION ALL
SELECT id, 'claude-3-opus-20240229', 'Claude 3 Opus', false, true, true, 'premium', 4096 FROM public.ai_providers WHERE name = 'anthropic'
UNION ALL
SELECT id, 'claude-3-sonnet-20240229', 'Claude 3 Sonnet', false, true, true, 'medium', 4096 FROM public.ai_providers WHERE name = 'anthropic'
UNION ALL
SELECT id, 'claude-3-haiku-20240307', 'Claude 3 Haiku', false, true, true, 'low', 4096 FROM public.ai_providers WHERE name = 'anthropic'
ON CONFLICT (provider_id, model_id) DO NOTHING;

-- Gemini Models
INSERT INTO public.ai_models (provider_id, model_id, display_name, is_default, supports_vision, supports_tools, cost_tier, max_tokens)
SELECT id, 'gemini-2.5-pro-preview-06-05', 'Gemini 2.5 Pro', true, true, true, 'high', 8192 FROM public.ai_providers WHERE name = 'gemini'
UNION ALL
SELECT id, 'gemini-2.0-flash', 'Gemini 2.0 Flash', false, true, true, 'low', 8192 FROM public.ai_providers WHERE name = 'gemini'
UNION ALL
SELECT id, 'gemini-2.0-flash-lite', 'Gemini 2.0 Flash Lite', false, true, true, 'free', 8192 FROM public.ai_providers WHERE name = 'gemini'
UNION ALL
SELECT id, 'gemini-2.5-flash-preview-05-20', 'Gemini 2.5 Flash', false, true, true, 'medium', 8192 FROM public.ai_providers WHERE name = 'gemini'
UNION ALL
SELECT id, 'gemini-1.5-pro', 'Gemini 1.5 Pro', false, true, true, 'medium', 8192 FROM public.ai_providers WHERE name = 'gemini'
UNION ALL
SELECT id, 'gemini-1.5-flash', 'Gemini 1.5 Flash', false, true, true, 'low', 8192 FROM public.ai_providers WHERE name = 'gemini'
ON CONFLICT (provider_id, model_id) DO NOTHING;

-- Mistral Models
INSERT INTO public.ai_models (provider_id, model_id, display_name, is_default, supports_tools, cost_tier, max_tokens)
SELECT id, 'mistral-large-latest', 'Mistral Large', true, true, 'high', 4096 FROM public.ai_providers WHERE name = 'mistral'
UNION ALL
SELECT id, 'mistral-small-latest', 'Mistral Small', false, true, 'low', 4096 FROM public.ai_providers WHERE name = 'mistral'
UNION ALL
SELECT id, 'codestral-latest', 'Codestral', false, true, 'medium', 4096 FROM public.ai_providers WHERE name = 'mistral'
ON CONFLICT (provider_id, model_id) DO NOTHING;

-- Groq Models
INSERT INTO public.ai_models (provider_id, model_id, display_name, is_default, supports_tools, cost_tier, max_tokens)
SELECT id, 'llama-3.3-70b-versatile', 'Llama 3.3 70B', true, true, 'low', 4096 FROM public.ai_providers WHERE name = 'groq'
UNION ALL
SELECT id, 'llama-3.1-8b-instant', 'Llama 3.1 8B Instant', false, true, 'free', 4096 FROM public.ai_providers WHERE name = 'groq'
UNION ALL
SELECT id, 'mixtral-8x7b-32768', 'Mixtral 8x7B', false, true, 'low', 4096 FROM public.ai_providers WHERE name = 'groq'
ON CONFLICT (provider_id, model_id) DO NOTHING;

-- Together.ai Models
INSERT INTO public.ai_models (provider_id, model_id, display_name, is_default, supports_tools, cost_tier, max_tokens)
SELECT id, 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo', 'Llama 3.1 70B Turbo', true, true, 'medium', 4096 FROM public.ai_providers WHERE name = 'together'
UNION ALL
SELECT id, 'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo', 'Llama 3.1 8B Turbo', false, true, 'low', 4096 FROM public.ai_providers WHERE name = 'together'
UNION ALL
SELECT id, 'mistralai/Mixtral-8x7B-Instruct-v0.1', 'Mixtral 8x7B', false, true, 'low', 4096 FROM public.ai_providers WHERE name = 'together'
ON CONFLICT (provider_id, model_id) DO NOTHING;

-- Ollama Models (local)
INSERT INTO public.ai_models (provider_id, model_id, display_name, is_default, supports_tools, cost_tier, max_tokens)
SELECT id, 'llama3.2', 'Llama 3.2', true, true, 'free', 4096 FROM public.ai_providers WHERE name = 'ollama'
UNION ALL
SELECT id, 'mistral', 'Mistral', false, true, 'free', 4096 FROM public.ai_providers WHERE name = 'ollama'
UNION ALL
SELECT id, 'codellama', 'Code Llama', false, true, 'free', 4096 FROM public.ai_providers WHERE name = 'ollama'
ON CONFLICT (provider_id, model_id) DO NOTHING;

-- ============================================================================
-- PART 5: RLS POLICIES
-- ============================================================================

ALTER TABLE public.ai_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_models ENABLE ROW LEVEL SECURITY;

-- Everyone can read active providers and models
CREATE POLICY "Anyone can view active providers" ON public.ai_providers
    FOR SELECT USING (is_active = true);

CREATE POLICY "Anyone can view active models" ON public.ai_models
    FOR SELECT USING (is_active = true);

-- ============================================================================
-- PART 6: HELPER FUNCTIONS
-- ============================================================================

-- Get provider configuration by name
CREATE OR REPLACE FUNCTION public.get_provider_config(p_provider_name TEXT)
RETURNS TABLE(
    provider_id UUID,
    name TEXT,
    adapter_type TEXT,
    base_url TEXT,
    api_key_header TEXT,
    api_key_prefix TEXT,
    extra_headers JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT
        p.id,
        p.name,
        p.adapter_type,
        p.base_url,
        p.api_key_header,
        p.api_key_prefix,
        p.extra_headers
    FROM public.ai_providers p
    WHERE p.name = lower(p_provider_name) AND p.is_active = true;
END;
$$;

-- Validate model for provider
CREATE OR REPLACE FUNCTION public.validate_model(p_provider_name TEXT, p_model_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM public.ai_models m
        JOIN public.ai_providers p ON p.id = m.provider_id
        WHERE p.name = lower(p_provider_name)
          AND m.model_id = p_model_id
          AND m.is_active = true
          AND p.is_active = true
    );
END;
$$;

-- Get default model for provider
CREATE OR REPLACE FUNCTION public.get_default_model(p_provider_name TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_model TEXT;
BEGIN
    SELECT m.model_id INTO v_model
    FROM public.ai_models m
    JOIN public.ai_providers p ON p.id = m.provider_id
    WHERE p.name = lower(p_provider_name)
      AND m.is_default = true
      AND m.is_active = true
      AND p.is_active = true
    LIMIT 1;

    -- If no default found, return first active model
    IF v_model IS NULL THEN
        SELECT m.model_id INTO v_model
        FROM public.ai_models m
        JOIN public.ai_providers p ON p.id = m.provider_id
        WHERE p.name = lower(p_provider_name)
          AND m.is_active = true
          AND p.is_active = true
        ORDER BY m.created_at ASC
        LIMIT 1;
    END IF;

    RETURN v_model;
END;
$$;

-- Get all models for provider
CREATE OR REPLACE FUNCTION public.get_provider_models(p_provider_name TEXT)
RETURNS TABLE(
    model_id TEXT,
    display_name TEXT,
    description TEXT,
    is_default BOOLEAN,
    max_tokens INTEGER,
    supports_tools BOOLEAN,
    supports_vision BOOLEAN,
    cost_tier TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT
        m.model_id,
        m.display_name,
        m.description,
        m.is_default,
        m.max_tokens,
        m.supports_tools,
        m.supports_vision,
        m.cost_tier
    FROM public.ai_models m
    JOIN public.ai_providers p ON p.id = m.provider_id
    WHERE p.name = lower(p_provider_name)
      AND m.is_active = true
      AND p.is_active = true
    ORDER BY m.is_default DESC, m.display_name ASC;
END;
$$;

-- Get all active providers
CREATE OR REPLACE FUNCTION public.get_active_providers()
RETURNS TABLE(
    name TEXT,
    display_name TEXT,
    adapter_type TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT
        p.name,
        p.display_name,
        p.adapter_type
    FROM public.ai_providers p
    WHERE p.is_active = true
    ORDER BY p.is_builtin DESC, p.display_name ASC;
END;
$$;

-- ============================================================================
-- PART 7: UPDATE RATE LIMIT SUPPORT FOR DYNAMIC PROVIDERS
-- ============================================================================

-- Remove the hardcoded provider constraint from rate_limit_counter
-- Allow any provider name (will be validated against ai_providers table)
ALTER TABLE public.rate_limit_counter
    DROP CONSTRAINT IF EXISTS rate_limit_counter_provider_check;

-- Update atomic_rate_limit_check to accept any provider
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

    -- Atomic upsert with increment (now accepts any provider)
    INSERT INTO public.rate_limit_counter (user_id, provider, window_epoch_minutes, request_count)
    VALUES (p_user_id, upper(p_provider), v_window, 1)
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

-- ============================================================================
-- PART 8: UPDATE API KEY RETRIEVAL FOR DYNAMIC PROVIDERS
-- ============================================================================

-- Extended get_user_api_key that supports additional providers
-- For providers without dedicated columns, uses a generic approach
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
    v_provider_lower TEXT;
BEGIN
    v_provider_lower := lower(p_provider);

    -- Handle built-in providers with dedicated columns
    CASE v_provider_lower
        WHEN 'gemini' THEN
            SELECT gemini_api_key_encrypted INTO v_encrypted
            FROM public.user_preferences
            WHERE user_id = p_user_id;

            IF v_encrypted IS NULL THEN
                SELECT gemini_api_key INTO v_plaintext
                FROM public.user_preferences
                WHERE user_id = p_user_id;
                RETURN v_plaintext;
            END IF;

        WHEN 'openai' THEN
            SELECT openai_api_key_encrypted INTO v_encrypted
            FROM public.user_preferences
            WHERE user_id = p_user_id;

            IF v_encrypted IS NULL THEN
                SELECT openai_api_key INTO v_plaintext
                FROM public.user_preferences
                WHERE user_id = p_user_id;
                RETURN v_plaintext;
            END IF;

        WHEN 'anthropic' THEN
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
            -- For other providers (mistral, groq, together, ollama, etc.)
            -- Check the generic api_keys JSONB column if it exists
            -- Fall back to NULL if not configured
            BEGIN
                SELECT (api_keys->>v_provider_lower) INTO v_plaintext
                FROM public.user_preferences
                WHERE user_id = p_user_id;

                IF v_plaintext IS NOT NULL AND v_plaintext != '' THEN
                    RETURN v_plaintext;
                END IF;
            EXCEPTION WHEN undefined_column THEN
                -- api_keys column doesn't exist yet
                NULL;
            END;
            RETURN NULL;
    END CASE;

    -- Decrypt and return
    RETURN public.decrypt_api_key(v_encrypted, p_encryption_key);
END;
$$;

-- ============================================================================
-- PART 9: ADD GENERIC API KEYS COLUMN
-- ============================================================================

-- Add a JSONB column to store API keys for additional providers
ALTER TABLE public.user_preferences
ADD COLUMN IF NOT EXISTS api_keys JSONB DEFAULT '{}';

-- Add a JSONB column to store encrypted API keys for additional providers
ALTER TABLE public.user_preferences
ADD COLUMN IF NOT EXISTS api_keys_encrypted JSONB DEFAULT '{}';

-- ============================================================================
-- PART 10: TIMESTAMPS TRIGGERS
-- ============================================================================

-- Create updated_at trigger function if not exists
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- Add triggers for updated_at
DROP TRIGGER IF EXISTS update_ai_providers_updated_at ON public.ai_providers;
CREATE TRIGGER update_ai_providers_updated_at
    BEFORE UPDATE ON public.ai_providers
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_ai_models_updated_at ON public.ai_models;
CREATE TRIGGER update_ai_models_updated_at
    BEFORE UPDATE ON public.ai_models
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE public.ai_providers IS
    'AI provider configurations including OpenAI-compatible endpoints. Add new providers via INSERT without code deployment.';

COMMENT ON TABLE public.ai_models IS
    'Allowed AI models per provider. Add new models via INSERT without code deployment.';

COMMENT ON FUNCTION public.get_provider_config IS
    'Returns provider configuration for use by edge functions.';

COMMENT ON FUNCTION public.validate_model IS
    'Validates that a model is allowed for a given provider.';

COMMENT ON FUNCTION public.get_default_model IS
    'Returns the default model for a provider.';

COMMENT ON FUNCTION public.get_provider_models IS
    'Returns all active models for a provider.';

COMMENT ON FUNCTION public.get_active_providers IS
    'Returns all active providers for UI display.';
