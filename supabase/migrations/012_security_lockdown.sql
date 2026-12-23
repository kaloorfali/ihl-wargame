-- Migration: Security Lockdown for AI + Presenter
-- - Allow OPENROUTER in rate limit counter
-- - Strengthen presenter channel codes (longer, rotate active)

-- Extend provider allowlist to include OPENROUTER
ALTER TABLE public.rate_limit_counter
    DROP CONSTRAINT IF EXISTS rate_limit_counter_provider_check;

ALTER TABLE public.rate_limit_counter
    ADD CONSTRAINT rate_limit_counter_provider_check
    CHECK (provider IN ('GEMINI', 'OPENAI', 'ANTHROPIC', 'OPENROUTER'));

-- Lengthen presenter channel codes (24 hex chars) going forward
-- Note: In Supabase, pgcrypto functions are in the extensions schema
ALTER TABLE public.presenter_channels
    ALTER COLUMN channel_code SET DEFAULT encode(extensions.gen_random_bytes(12), 'hex');

-- Rotate active channel codes to new length and extend expiry to give hosts time to share
UPDATE public.presenter_channels
SET channel_code = encode(extensions.gen_random_bytes(12), 'hex'),
    expires_at = NOW() + INTERVAL '24 hours'
WHERE is_active = TRUE;
