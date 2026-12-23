-- Migration: Add Xiaomi MiMo model to OpenRouter
-- Created: 2026-01-16

-- Add the xiaomi/mimo-v2-flash:free model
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
    'xiaomi/mimo-v2-flash:free',
    'Xiaomi MiMo V2 Flash (Free)',
    'Free, fast model for IHL analysis',
    true,
    false,
    true,
    'free',
    4096
FROM public.ai_providers
WHERE name = 'openrouter'
ON CONFLICT (provider_id, model_id) DO NOTHING;

-- Set the old model as non-default
UPDATE public.ai_models
SET is_default = false
WHERE model_id = 'openai/gpt-4o-mini';
