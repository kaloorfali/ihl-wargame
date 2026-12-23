-- Migration: Cloud autosave snapshots
-- Features: Versioned scenario snapshots, dedupe-by-hash, restore retrieval RPCs

CREATE TABLE IF NOT EXISTS public.scenario_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    scenario_id UUID REFERENCES public.scenarios(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    source TEXT NOT NULL DEFAULT 'autosave' CHECK (source IN ('autosave', 'manual', 'import')),
    payload JSONB NOT NULL,
    content_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scenario_snapshots_owner_created
    ON public.scenario_snapshots(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scenario_snapshots_scenario_version
    ON public.scenario_snapshots(scenario_id, version DESC);
CREATE INDEX IF NOT EXISTS idx_scenario_snapshots_owner_hash
    ON public.scenario_snapshots(owner_id, content_hash);

ALTER TABLE public.scenario_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own scenario snapshots" ON public.scenario_snapshots;
CREATE POLICY "Users can view own scenario snapshots"
    ON public.scenario_snapshots
    FOR SELECT
    USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can insert own scenario snapshots" ON public.scenario_snapshots;
CREATE POLICY "Users can insert own scenario snapshots"
    ON public.scenario_snapshots
    FOR INSERT
    WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can delete own scenario snapshots" ON public.scenario_snapshots;
CREATE POLICY "Users can delete own scenario snapshots"
    ON public.scenario_snapshots
    FOR DELETE
    USING (auth.uid() = owner_id);

CREATE OR REPLACE FUNCTION public.create_snapshot_if_changed(
    p_owner_id UUID,
    p_scenario_id UUID DEFAULT NULL,
    p_payload JSONB DEFAULT '{}'::jsonb,
    p_source TEXT DEFAULT 'autosave'
)
RETURNS TABLE (
    snapshot_id UUID,
    version INTEGER,
    created BOOLEAN,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_hash TEXT;
    v_latest RECORD;
    v_next_version INTEGER;
    v_inserted RECORD;
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_owner_id THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    IF p_source NOT IN ('autosave', 'manual', 'import') THEN
        RAISE EXCEPTION 'Invalid source value: %', p_source USING ERRCODE = '22023';
    END IF;

    v_hash := encode(digest(convert_to(p_payload::text, 'UTF8'), 'sha256'), 'hex');

    SELECT s.id, s.version, s.content_hash, s.created_at
    INTO v_latest
    FROM public.scenario_snapshots s
    WHERE s.owner_id = p_owner_id
      AND s.scenario_id IS NOT DISTINCT FROM p_scenario_id
    ORDER BY s.version DESC, s.created_at DESC
    LIMIT 1;

    IF FOUND AND v_latest.content_hash = v_hash THEN
        RETURN QUERY
        SELECT v_latest.id, v_latest.version, FALSE, v_latest.created_at;
        RETURN;
    END IF;

    v_next_version := COALESCE(v_latest.version, 0) + 1;

    INSERT INTO public.scenario_snapshots (
        owner_id,
        scenario_id,
        version,
        source,
        payload,
        content_hash
    )
    VALUES (
        p_owner_id,
        p_scenario_id,
        v_next_version,
        p_source,
        p_payload,
        v_hash
    )
    RETURNING id, version, created_at
    INTO v_inserted;

    RETURN QUERY
    SELECT v_inserted.id, v_inserted.version, TRUE, v_inserted.created_at;
END;
$$;

COMMENT ON FUNCTION public.create_snapshot_if_changed(UUID, UUID, JSONB, TEXT)
    IS 'Creates a new scenario snapshot only when payload hash changed from latest snapshot.';

GRANT EXECUTE ON FUNCTION public.create_snapshot_if_changed(UUID, UUID, JSONB, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_recent_snapshots(
    p_owner_id UUID,
    p_scenario_id UUID DEFAULT NULL,
    p_limit INTEGER DEFAULT 20
)
RETURNS TABLE (
    id UUID,
    scenario_id UUID,
    version INTEGER,
    source TEXT,
    content_hash TEXT,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_limit, 20), 100));
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_owner_id THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        s.id,
        s.scenario_id,
        s.version,
        s.source,
        s.content_hash,
        s.created_at
    FROM public.scenario_snapshots s
    WHERE s.owner_id = p_owner_id
      AND s.scenario_id IS NOT DISTINCT FROM p_scenario_id
    ORDER BY s.created_at DESC
    LIMIT v_limit;
END;
$$;

COMMENT ON FUNCTION public.list_recent_snapshots(UUID, UUID, INTEGER)
    IS 'Returns recent snapshots for the owner/scenario scope.';

GRANT EXECUTE ON FUNCTION public.list_recent_snapshots(UUID, UUID, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_snapshot(
    p_snapshot_id UUID
)
RETURNS TABLE (
    id UUID,
    owner_id UUID,
    scenario_id UUID,
    version INTEGER,
    source TEXT,
    payload JSONB,
    content_hash TEXT,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        s.id,
        s.owner_id,
        s.scenario_id,
        s.version,
        s.source,
        s.payload,
        s.content_hash,
        s.created_at
    FROM public.scenario_snapshots s
    WHERE s.id = p_snapshot_id
      AND s.owner_id = auth.uid();
END;
$$;

COMMENT ON FUNCTION public.get_snapshot(UUID)
    IS 'Returns one snapshot payload when requester owns it.';

GRANT EXECUTE ON FUNCTION public.get_snapshot(UUID) TO authenticated;
