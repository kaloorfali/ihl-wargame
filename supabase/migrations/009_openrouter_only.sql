-- Migration: OpenRouter-Only AI Configuration
-- Removes all existing AI providers and replaces with OpenRouter
-- Preserves Google Places functionality (no AI)
-- Created: 2026-01-16

-- ============================================================================
-- STEP 1: DELETE ALL EXISTING AI MODELS AND PROVIDERS
-- ============================================================================

-- Delete all existing AI models first (foreign key constraint)
DELETE FROM public.ai_models;

-- Delete all existing AI providers
DELETE FROM public.ai_providers;

-- ============================================================================
-- STEP 2: ADD OPENROUTER PROVIDER
-- ============================================================================

INSERT INTO public.ai_providers (
    name,
    display_name,
    adapter_type,
    base_url,
    api_key_header,
    api_key_prefix,
    extra_headers,
    is_active,
    is_builtin
)
VALUES (
    'openrouter',
    'OpenRouter',
    'openai_compatible',
    'https://openrouter.ai/api/v1',
    'Authorization',
    'Bearer ',
    '{"HTTP-Referer": "https://ihl-wargaming.app", "X-Title": "IHL Wargaming"}',
    true,
    true
);

-- ============================================================================
-- STEP 3: ADD SINGLE MODEL (openai/gpt-4o-mini)
-- ============================================================================

INSERT INTO public.ai_models (
    provider_id,
    model_id,
    display_name,
    description,
    is_default,
    supports_vision,
    supports_tools,
    cost_tier,
    max_tokens
)
SELECT
    id,
    'openai/gpt-4o-mini',
    'GPT-4o Mini (via OpenRouter)',
    'Cost-efficient, fast model for IHL analysis',
    true,
    true,
    true,
    'low',
    4096
FROM public.ai_providers
WHERE name = 'openrouter';

-- ============================================================================
-- STEP 4: ADD PROVIDER COLUMNS TO USER_PREFERENCES (if not exist)
-- ============================================================================

-- Add advisor_provider column if it doesn't exist
ALTER TABLE public.user_preferences
ADD COLUMN IF NOT EXISTS advisor_provider TEXT DEFAULT 'OPENROUTER';

-- Add searcher_provider column if it doesn't exist
ALTER TABLE public.user_preferences
ADD COLUMN IF NOT EXISTS searcher_provider TEXT DEFAULT 'OPENROUTER';

-- Drop old constraints if they exist
ALTER TABLE public.user_preferences
DROP CONSTRAINT IF EXISTS user_preferences_advisor_provider_check;

ALTER TABLE public.user_preferences
DROP CONSTRAINT IF EXISTS user_preferences_searcher_provider_check;

-- Update existing users to use openrouter
UPDATE public.user_preferences
SET advisor_provider = 'OPENROUTER',
    searcher_provider = 'OPENROUTER';

-- ============================================================================
-- STEP 5: REMOVE HARDCODED PROVIDER CONSTRAINTS
-- ============================================================================

-- Remove hardcoded provider constraint on api_usage_log if exists
ALTER TABLE public.api_usage_log
DROP CONSTRAINT IF EXISTS api_usage_log_provider_check;

-- ============================================================================
-- STEP 6: UPDATE RATE LIMIT CONFIG FOR OPENROUTER (if table exists)
-- ============================================================================

-- Update any existing rate_limit_config entries to reference OPENROUTER
UPDATE public.rate_limit_config
SET provider = 'OPENROUTER'
WHERE provider IN ('GEMINI', 'OPENAI', 'ANTHROPIC', 'MISTRAL', 'GROQ', 'TOGETHER', 'OLLAMA');

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE public.ai_providers IS
    'OpenRouter-only AI configuration. Single provider for cost efficiency and simplified management.';
