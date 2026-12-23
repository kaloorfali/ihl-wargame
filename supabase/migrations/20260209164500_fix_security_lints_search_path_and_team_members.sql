-- Migration: Fix security lints from Supabase report (1)
-- Date: 2026-02-09
--
-- Fixes:
-- 1) function_search_path_mutable (set stable search_path on flagged functions)
-- 2) rls_policy_always_true on public.team_members DELETE policy
--
-- Note:
-- auth_leaked_password_protection is a Supabase Auth setting and is not fixed via SQL migration.

-- =============================================================================
-- 1) FIX FUNCTION SEARCH PATH MUTABLE
-- =============================================================================

ALTER FUNCTION public.validate_mission_binder_file()
    SET search_path = public, extensions;

ALTER FUNCTION public.check_slide_access(uuid, uuid, boolean)
    SET search_path = public, extensions;

ALTER FUNCTION public.handle_new_user()
    SET search_path = public, extensions;

ALTER FUNCTION public.update_updated_at_column()
    SET search_path = public, extensions;

ALTER FUNCTION public.check_rate_limit(uuid, text)
    SET search_path = public, extensions;

ALTER FUNCTION public.update_rate_limit_config_updated_at()
    SET search_path = public, extensions;

ALTER FUNCTION public.save_user_api_key(uuid, text, text, text)
    SET search_path = public, extensions;

ALTER FUNCTION public.cleanup_rate_limit_counters()
    SET search_path = public, extensions;

ALTER FUNCTION public.encrypt_api_key(text, text)
    SET search_path = public, extensions;

ALTER FUNCTION public.decrypt_api_key(bytea, text)
    SET search_path = public, extensions;

ALTER FUNCTION public.migrate_plaintext_keys()
    SET search_path = public, extensions;

ALTER FUNCTION public.get_provider_config(text)
    SET search_path = public, extensions;

ALTER FUNCTION public.validate_model(text, text)
    SET search_path = public, extensions;

ALTER FUNCTION public.get_default_model(text)
    SET search_path = public, extensions;

ALTER FUNCTION public.get_provider_models(text)
    SET search_path = public, extensions;

ALTER FUNCTION public.get_active_providers()
    SET search_path = public, extensions;

ALTER FUNCTION public.atomic_rate_limit_check(uuid, text, integer)
    SET search_path = public, extensions;

ALTER FUNCTION public.get_user_api_key(uuid, text, text)
    SET search_path = public, extensions;

-- =============================================================================
-- 2) FIX ALWAYS-TRUE TEAM MEMBER DELETE POLICY
-- =============================================================================

DROP POLICY IF EXISTS "Members can leave teams" ON public.team_members;

CREATE POLICY "Members can leave teams"
    ON public.team_members
    FOR DELETE
    USING (
        EXISTS (
            SELECT 1
            FROM public.presenter_teams pt
            JOIN public.presenter_channels pc ON pc.id = pt.channel_id
            WHERE pt.id = team_members.team_id
              AND pc.is_active = TRUE
              AND pc.is_closed = FALSE
        )
    );
