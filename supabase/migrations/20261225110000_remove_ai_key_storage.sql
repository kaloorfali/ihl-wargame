-- The app has no built-in AI since version 1.0. This removes what was left in the database:
-- the columns for users' AI keys, the functions that encrypted them and gave them out, the
-- lists of providers and models, and the log and limits of AI calls.
--
-- Can be run again without harm.

DO $$
DECLARE
    v_function REGPROCEDURE;
BEGIN
    FOR v_function IN
        SELECT p.oid::REGPROCEDURE
        FROM pg_proc p
        WHERE p.pronamespace = 'public'::REGNAMESPACE
          AND p.proname IN (
              'encrypt_api_key',
              'decrypt_api_key',
              'get_user_api_key',
              'save_user_api_key',
              'migrate_plaintext_keys',
              'get_provider_config',
              'validate_model',
              'get_default_model',
              'get_provider_models',
              'get_active_providers',
              'check_rate_limit',
              'atomic_rate_limit_check',
              'cleanup_rate_limit_counters'
          )
    LOOP
        EXECUTE format('DROP FUNCTION %s', v_function);
    END LOOP;
END;
$$;

DROP TABLE IF EXISTS public.ai_models;
DROP TABLE IF EXISTS public.ai_providers;
DROP TABLE IF EXISTS public.api_usage_log;
DROP TABLE IF EXISTS public.rate_limit_config;
DROP TABLE IF EXISTS public.rate_limit_counter;
DROP FUNCTION IF EXISTS public.update_rate_limit_config_updated_at();

ALTER TABLE public.user_preferences
    DROP COLUMN IF EXISTS gemini_api_key,
    DROP COLUMN IF EXISTS openai_api_key,
    DROP COLUMN IF EXISTS anthropic_api_key,
    DROP COLUMN IF EXISTS gemini_api_key_encrypted,
    DROP COLUMN IF EXISTS openai_api_key_encrypted,
    DROP COLUMN IF EXISTS anthropic_api_key_encrypted,
    DROP COLUMN IF EXISTS api_keys,
    DROP COLUMN IF EXISTS api_keys_encrypted,
    DROP COLUMN IF EXISTS advisor_provider,
    DROP COLUMN IF EXISTS searcher_provider,
    DROP COLUMN IF EXISTS advisor_model,
    DROP COLUMN IF EXISTS searcher_model;

NOTIFY pgrst, 'reload schema';
