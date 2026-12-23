-- Migration: 10-slot cloud save model
-- Replaces history-style snapshot workflows with independent named slots per user.

CREATE TABLE IF NOT EXISTS public.cloud_save_slots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    slot_name TEXT NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_loaded_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cloud_save_slots_owner_name
    ON public.cloud_save_slots(owner_id, lower(slot_name));
CREATE INDEX IF NOT EXISTS idx_cloud_save_slots_owner_updated
    ON public.cloud_save_slots(owner_id, updated_at DESC);

ALTER TABLE public.cloud_save_slots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own cloud save slots" ON public.cloud_save_slots;
CREATE POLICY "Users can view own cloud save slots"
    ON public.cloud_save_slots
    FOR SELECT
    USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can insert own cloud save slots" ON public.cloud_save_slots;
CREATE POLICY "Users can insert own cloud save slots"
    ON public.cloud_save_slots
    FOR INSERT
    WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can update own cloud save slots" ON public.cloud_save_slots;
CREATE POLICY "Users can update own cloud save slots"
    ON public.cloud_save_slots
    FOR UPDATE
    USING (auth.uid() = owner_id)
    WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can delete own cloud save slots" ON public.cloud_save_slots;
CREATE POLICY "Users can delete own cloud save slots"
    ON public.cloud_save_slots
    FOR DELETE
    USING (auth.uid() = owner_id);

CREATE OR REPLACE FUNCTION public.list_cloud_save_slots(
    p_owner_id UUID
)
RETURNS TABLE (
    id UUID,
    slot_name TEXT,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    last_loaded_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_owner_id THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        s.id,
        s.slot_name,
        s.created_at,
        s.updated_at,
        s.last_loaded_at
    FROM public.cloud_save_slots s
    WHERE s.owner_id = p_owner_id
    ORDER BY s.updated_at DESC, s.created_at DESC;
END;
$$;

COMMENT ON FUNCTION public.list_cloud_save_slots(UUID)
    IS 'Lists all cloud save slots for one owner, newest updates first.';

GRANT EXECUTE ON FUNCTION public.list_cloud_save_slots(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_cloud_save_slot(
    p_owner_id UUID,
    p_slot_name TEXT,
    p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS TABLE (
    id UUID,
    slot_name TEXT,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    last_loaded_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_slot_name TEXT := NULLIF(BTRIM(p_slot_name), '');
    v_slot_count INTEGER;
    v_row RECORD;
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_owner_id THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    IF v_slot_name IS NULL THEN
        RAISE EXCEPTION 'Slot name is required' USING ERRCODE = '22023';
    END IF;

    SELECT COUNT(*)
    INTO v_slot_count
    FROM public.cloud_save_slots s
    WHERE s.owner_id = p_owner_id;

    IF v_slot_count >= 10 THEN
        RAISE EXCEPTION 'Slot limit reached (10)' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.cloud_save_slots (
        owner_id,
        slot_name,
        payload
    )
    VALUES (
        p_owner_id,
        v_slot_name,
        COALESCE(p_payload, '{}'::jsonb)
    )
    RETURNING
        cloud_save_slots.id,
        cloud_save_slots.slot_name,
        cloud_save_slots.created_at,
        cloud_save_slots.updated_at,
        cloud_save_slots.last_loaded_at
    INTO v_row;

    RETURN QUERY
    SELECT
        v_row.id,
        v_row.slot_name,
        v_row.created_at,
        v_row.updated_at,
        v_row.last_loaded_at;
EXCEPTION
    WHEN unique_violation THEN
        RAISE EXCEPTION 'Slot name already exists' USING ERRCODE = '23505';
END;
$$;

COMMENT ON FUNCTION public.create_cloud_save_slot(UUID, TEXT, JSONB)
    IS 'Creates one named slot for an owner. Enforces max 10 slots.';

GRANT EXECUTE ON FUNCTION public.create_cloud_save_slot(UUID, TEXT, JSONB) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_cloud_save_slot(
    p_owner_id UUID,
    p_slot_id UUID,
    p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS TABLE (
    id UUID,
    slot_name TEXT,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    last_loaded_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_row RECORD;
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_owner_id THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    UPDATE public.cloud_save_slots s
    SET
        payload = COALESCE(p_payload, '{}'::jsonb),
        updated_at = NOW()
    WHERE s.owner_id = p_owner_id
      AND s.id = p_slot_id
    RETURNING
        s.id,
        s.slot_name,
        s.created_at,
        s.updated_at,
        s.last_loaded_at
    INTO v_row;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Slot not found' USING ERRCODE = 'P0002';
    END IF;

    RETURN QUERY
    SELECT
        v_row.id,
        v_row.slot_name,
        v_row.created_at,
        v_row.updated_at,
        v_row.last_loaded_at;
END;
$$;

COMMENT ON FUNCTION public.update_cloud_save_slot(UUID, UUID, JSONB)
    IS 'Updates payload for one owned slot and bumps updated_at.';

GRANT EXECUTE ON FUNCTION public.update_cloud_save_slot(UUID, UUID, JSONB) TO authenticated;

CREATE OR REPLACE FUNCTION public.rename_cloud_save_slot(
    p_owner_id UUID,
    p_slot_id UUID,
    p_slot_name TEXT
)
RETURNS TABLE (
    id UUID,
    slot_name TEXT,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    last_loaded_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_slot_name TEXT := NULLIF(BTRIM(p_slot_name), '');
    v_row RECORD;
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_owner_id THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    IF v_slot_name IS NULL THEN
        RAISE EXCEPTION 'Slot name is required' USING ERRCODE = '22023';
    END IF;

    UPDATE public.cloud_save_slots s
    SET
        slot_name = v_slot_name,
        updated_at = NOW()
    WHERE s.owner_id = p_owner_id
      AND s.id = p_slot_id
    RETURNING
        s.id,
        s.slot_name,
        s.created_at,
        s.updated_at,
        s.last_loaded_at
    INTO v_row;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Slot not found' USING ERRCODE = 'P0002';
    END IF;

    RETURN QUERY
    SELECT
        v_row.id,
        v_row.slot_name,
        v_row.created_at,
        v_row.updated_at,
        v_row.last_loaded_at;
EXCEPTION
    WHEN unique_violation THEN
        RAISE EXCEPTION 'Slot name already exists' USING ERRCODE = '23505';
END;
$$;

COMMENT ON FUNCTION public.rename_cloud_save_slot(UUID, UUID, TEXT)
    IS 'Renames one owned slot.';

GRANT EXECUTE ON FUNCTION public.rename_cloud_save_slot(UUID, UUID, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_cloud_save_slot(
    p_owner_id UUID,
    p_slot_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_deleted INTEGER := 0;
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_owner_id THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    DELETE FROM public.cloud_save_slots s
    WHERE s.owner_id = p_owner_id
      AND s.id = p_slot_id;

    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted > 0;
END;
$$;

COMMENT ON FUNCTION public.delete_cloud_save_slot(UUID, UUID)
    IS 'Deletes one owned slot.';

GRANT EXECUTE ON FUNCTION public.delete_cloud_save_slot(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_cloud_save_slot(
    p_owner_id UUID,
    p_slot_id UUID
)
RETURNS TABLE (
    id UUID,
    owner_id UUID,
    slot_name TEXT,
    payload JSONB,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    last_loaded_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_owner_id THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        s.id,
        s.owner_id,
        s.slot_name,
        s.payload,
        s.created_at,
        s.updated_at,
        s.last_loaded_at
    FROM public.cloud_save_slots s
    WHERE s.owner_id = p_owner_id
      AND s.id = p_slot_id;
END;
$$;

COMMENT ON FUNCTION public.get_cloud_save_slot(UUID, UUID)
    IS 'Returns full payload for one owned slot.';

GRANT EXECUTE ON FUNCTION public.get_cloud_save_slot(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_cloud_save_slot_loaded(
    p_owner_id UUID,
    p_slot_id UUID
)
RETURNS TABLE (
    id UUID,
    slot_name TEXT,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    last_loaded_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_row RECORD;
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_owner_id THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    UPDATE public.cloud_save_slots s
    SET last_loaded_at = NOW()
    WHERE s.owner_id = p_owner_id
      AND s.id = p_slot_id
    RETURNING
        s.id,
        s.slot_name,
        s.created_at,
        s.updated_at,
        s.last_loaded_at
    INTO v_row;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Slot not found' USING ERRCODE = 'P0002';
    END IF;

    RETURN QUERY
    SELECT
        v_row.id,
        v_row.slot_name,
        v_row.created_at,
        v_row.updated_at,
        v_row.last_loaded_at;
END;
$$;

COMMENT ON FUNCTION public.mark_cloud_save_slot_loaded(UUID, UUID)
    IS 'Marks a slot as loaded now.';

GRANT EXECUTE ON FUNCTION public.mark_cloud_save_slot_loaded(UUID, UUID) TO authenticated;

-- Migrate latest 10 legacy snapshot rows into slot format for each owner.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = 'scenario_snapshots'
    ) THEN
        WITH ranked AS (
            SELECT
                s.owner_id,
                s.payload,
                s.created_at,
                ROW_NUMBER() OVER (
                    PARTITION BY s.owner_id
                    ORDER BY s.created_at DESC
                ) AS rn
            FROM public.scenario_snapshots s
        ),
        limited AS (
            SELECT
                r.owner_id,
                r.payload,
                r.created_at,
                r.rn
            FROM ranked r
            WHERE r.rn <= 10
        ),
        prepared AS (
            SELECT
                l.owner_id,
                ('Migrated Save ' || l.rn::TEXT) AS slot_name,
                l.payload,
                l.created_at
            FROM limited l
        )
        INSERT INTO public.cloud_save_slots (
            owner_id,
            slot_name,
            payload,
            created_at,
            updated_at
        )
        SELECT
            p.owner_id,
            p.slot_name,
            p.payload,
            p.created_at,
            p.created_at
        FROM prepared p
        WHERE NOT EXISTS (
            SELECT 1
            FROM public.cloud_save_slots c
            WHERE c.owner_id = p.owner_id
              AND lower(c.slot_name) = lower(p.slot_name)
        );
    END IF;
END;
$$;
