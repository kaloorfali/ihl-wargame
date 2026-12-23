-- Migration: Guest usage tracking
-- Records one row per unique guest (browser without an account) that used the
-- sandbox, so admins can count guest usage directly in the database:
--
--   SELECT COUNT(*) AS unique_guests FROM public.guest_usage;
--   SELECT COUNT(*) FROM public.guest_usage WHERE last_seen_at > NOW() - INTERVAL '7 days';

CREATE TABLE IF NOT EXISTS public.guest_usage (
    guest_id TEXT PRIMARY KEY,
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    visit_count INTEGER NOT NULL DEFAULT 1
);

ALTER TABLE public.guest_usage ENABLE ROW LEVEL SECURITY;

-- No RLS policies on purpose: clients can only write through the SECURITY
-- DEFINER RPC below, and the table is only readable via the service role or a
-- direct admin connection.

CREATE OR REPLACE FUNCTION public.record_guest_visit(p_guest_id TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Guest ids are client generated ("viewer-<uuid>", with a legacy
    -- timestamp-random fallback); reject anything else.
    IF p_guest_id IS NULL OR p_guest_id !~ '^viewer-[a-zA-Z0-9-]{8,64}$' THEN
        RETURN;
    END IF;

    INSERT INTO public.guest_usage (guest_id)
    VALUES (p_guest_id)
    ON CONFLICT (guest_id)
    DO UPDATE SET
        last_seen_at = NOW(),
        visit_count = guest_usage.visit_count + 1;
END;
$$;

REVOKE ALL ON FUNCTION public.record_guest_visit(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_guest_visit(TEXT) TO anon, authenticated;

COMMENT ON TABLE public.guest_usage IS
    'One row per unique guest (browser) that used the sandbox without an account.';
COMMENT ON FUNCTION public.record_guest_visit IS
    'Upserts a guest visit; called by the client once per browser session for guests.';
