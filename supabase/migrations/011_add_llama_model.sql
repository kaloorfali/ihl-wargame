-- Migration: Add Llama 3.2 free model
-- Created: 2026-01-16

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
    'meta-llama/llama-3.2-3b-instruct:free',
    'Llama 3.2 3B (Free)',
    'Free Llama model for IHL analysis',
    true,
    false,
    true,
    'free',
    4096
FROM public.ai_providers
WHERE name = 'openrouter'
ON CONFLICT (provider_id, model_id) DO NOTHING;

-- Set other models as non-default
UPDATE public.ai_models
SET is_default = false
WHERE model_id != 'meta-llama/llama-3.2-3b-instruct:free';
