-- Backward-compatible wrapper for deployed clients that call the presenter
-- channel creation RPC without an argument body.
--
-- The primary RPC accepts p_scenario_id UUID DEFAULT NULL, but PostgREST resolves
-- a request with no JSON body as a zero-argument function call. Keeping this
-- wrapper lets older bundles work while newer clients pass p_scenario_id
-- explicitly.

CREATE OR REPLACE FUNCTION public.create_presenter_channel()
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

REVOKE ALL ON FUNCTION public.create_presenter_channel() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_presenter_channel() TO authenticated;

NOTIFY pgrst, 'reload schema';
