-- Closes ways into the database that the app does not use.
--
-- Can be run again without harm.

-- ---------------------------------------------------------------------------
-- Cloud saves: only through the functions, which keep to 10 saves of 5 MB each. The MCP
-- server uses the service role, which these grants do not concern.
-- ---------------------------------------------------------------------------

REVOKE ALL ON public.cloud_save_slots FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS "Users can insert own cloud save slots" ON public.cloud_save_slots;
DROP POLICY IF EXISTS "Users can update own cloud save slots" ON public.cloud_save_slots;

-- The app no longer makes snapshots. Those that exist are kept, but nobody can add to them.
DO $$
DECLARE
    v_function REGPROCEDURE;
BEGIN
    IF to_regclass('public.scenario_snapshots') IS NOT NULL THEN
        REVOKE ALL ON public.scenario_snapshots FROM PUBLIC, anon, authenticated;
    END IF;

    FOR v_function IN
        SELECT p.oid::REGPROCEDURE
        FROM pg_proc p
        WHERE p.pronamespace = 'public'::REGNAMESPACE
          AND p.proname = 'create_snapshot_if_changed'
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_function);
    END LOOP;
END;
$$;

-- ---------------------------------------------------------------------------
-- Guests are no longer counted
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.record_guest_visit(TEXT);
DROP TABLE IF EXISTS public.guest_usage;

-- ---------------------------------------------------------------------------
-- Functions that run with the owner's rights: someone who has not signed in may only call
-- those that a viewer of a presentation needs.
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    v_function RECORD;
BEGIN
    FOR v_function IN
        SELECT
            p.oid::REGPROCEDURE AS signature,
            has_function_privilege('authenticated', p.oid, 'EXECUTE') AS for_signed_in
        FROM pg_proc p
        WHERE p.pronamespace = 'public'::REGNAMESPACE
          AND p.prosecdef
          AND pg_has_role(current_user, p.proowner, 'USAGE')
          AND p.proname NOT IN (
              'channel_requires_password',
              'join_presenter_channel',
              'get_latest_presenter_checkpoint',
              'mark_presenter_host_absent',
              'expire_presenter_host_timeout',
              -- Part of the policies on slides, which are also evaluated for guests.
              'check_slide_access'
          )
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_function.signature);
        IF v_function.for_signed_in THEN
            EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_function.signature);
        END IF;
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_function.signature);
    END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
