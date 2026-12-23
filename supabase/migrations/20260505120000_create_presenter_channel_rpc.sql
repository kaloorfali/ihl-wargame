-- Create presenter channels through a guarded RPC instead of direct client inserts.
-- This keeps RLS strict while deriving ownership from the authenticated JWT.

CREATE OR REPLACE FUNCTION public.create_presenter_channel(
    p_scenario_id UUID DEFAULT NULL
)
RETURNS TABLE (
    channel_code TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
    END IF;

    IF p_scenario_id IS NOT NULL AND NOT EXISTS (
        SELECT 1
        FROM public.scenarios s
        WHERE s.id = p_scenario_id
          AND s.owner_id = v_user_id
    ) THEN
        RAISE EXCEPTION 'Scenario not found or not owned by current user' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    INSERT INTO public.presenter_channels (
        scenario_id,
        host_user_id,
        is_active
    )
    VALUES (
        p_scenario_id,
        v_user_id,
        TRUE
    )
    RETURNING presenter_channels.channel_code;
END;
$$;

REVOKE ALL ON FUNCTION public.create_presenter_channel(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_presenter_channel(UUID) TO authenticated;

DROP POLICY IF EXISTS "Hosts can insert own channels" ON public.presenter_channels;

CREATE POLICY "Hosts can insert own channels" ON public.presenter_channels
    FOR INSERT
    WITH CHECK (
        (SELECT auth.uid()) IS NOT NULL
        AND host_user_id = (SELECT auth.uid())
    );
