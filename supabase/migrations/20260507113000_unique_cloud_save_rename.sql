-- Apply the same duplicate-name suffixing to cloud save rename operations.

CREATE OR REPLACE FUNCTION public.next_cloud_save_slot_name(
    p_owner_id UUID,
    p_slot_name TEXT,
    p_excluded_slot_id UUID
)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
    v_base_name TEXT := public.normalize_cloud_save_slot_name(p_slot_name);
    v_candidate TEXT;
    v_suffix INTEGER := 2;
    v_suffix_text TEXT;
    v_base_limit INTEGER;
BEGIN
    IF v_base_name IS NULL THEN
        RAISE EXCEPTION 'Slot name is required' USING ERRCODE = '22023';
    END IF;

    IF char_length(v_base_name) > 48 THEN
        v_base_name := BTRIM(left(v_base_name, 48));
    END IF;

    v_candidate := v_base_name;

    WHILE EXISTS (
        SELECT 1
        FROM public.cloud_save_slots s
        WHERE s.owner_id = p_owner_id
          AND (p_excluded_slot_id IS NULL OR s.id <> p_excluded_slot_id)
          AND lower(s.slot_name) = lower(v_candidate)
    ) LOOP
        IF v_suffix > 99 THEN
            RAISE EXCEPTION 'No available cloud save name' USING ERRCODE = '22023';
        END IF;

        v_suffix_text := ' ' || v_suffix::TEXT;
        v_base_limit := GREATEST(1, 48 - char_length(v_suffix_text));
        v_candidate := BTRIM(left(v_base_name, v_base_limit)) || v_suffix_text;
        v_suffix := v_suffix + 1;
    END LOOP;

    RETURN v_candidate;
END;
$$;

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
    v_slot_name TEXT;
    v_existing RECORD;
    v_row RECORD;
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_owner_id THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext(p_owner_id::text)::bigint);

    SELECT s.id, s.slot_name
    INTO v_existing
    FROM public.cloud_save_slots s
    WHERE s.owner_id = p_owner_id
      AND s.id = p_slot_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Slot not found' USING ERRCODE = 'P0002';
    END IF;

    v_slot_name := public.next_cloud_save_slot_name(p_owner_id, p_slot_name, p_slot_id);

    IF lower(v_existing.slot_name) = lower(v_slot_name) THEN
        RETURN QUERY
        SELECT
            s.id,
            s.slot_name,
            s.created_at,
            s.updated_at,
            s.last_loaded_at
        FROM public.cloud_save_slots s
        WHERE s.owner_id = p_owner_id
          AND s.id = p_slot_id;
        RETURN;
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

    RETURN QUERY
    SELECT
        v_row.id,
        v_row.slot_name,
        v_row.created_at,
        v_row.updated_at,
        v_row.last_loaded_at;
END;
$$;

COMMENT ON FUNCTION public.next_cloud_save_slot_name(UUID, TEXT, UUID)
    IS 'Returns an owned cloud save slot name with a numeric suffix, excluding one existing slot when provided.';
COMMENT ON FUNCTION public.rename_cloud_save_slot(UUID, UUID, TEXT)
    IS 'Renames one owned slot, automatically suffixing duplicate names.';

REVOKE EXECUTE ON FUNCTION public.next_cloud_save_slot_name(UUID, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.next_cloud_save_slot_name(UUID, TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rename_cloud_save_slot(UUID, UUID, TEXT) TO authenticated;
