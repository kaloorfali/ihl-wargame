-- Keep presenter channel creation RPC overloads unambiguous for PostgREST.
--
-- PostgREST treats an empty argument body separately from an argument object.
-- The UUID overload must not have a default value when the zero-argument
-- compatibility wrapper also exists, otherwise empty-body calls are ambiguous.

DROP FUNCTION IF EXISTS public.create_presenter_channel();
DROP FUNCTION IF EXISTS public.create_presenter_channel(UUID);

CREATE FUNCTION public.create_presenter_channel(
    p_scenario_id UUID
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

CREATE FUNCTION public.create_presenter_channel()
RETURNS TABLE (
    channel_code TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT channel_code
    FROM public.create_presenter_channel(NULL::UUID);
$$;

REVOKE ALL ON FUNCTION public.create_presenter_channel(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_presenter_channel() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_presenter_channel(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_presenter_channel() TO authenticated;

NOTIFY pgrst, 'reload schema';
