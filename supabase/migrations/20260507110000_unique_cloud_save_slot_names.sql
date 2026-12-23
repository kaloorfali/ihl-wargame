-- Make cloud save creation idempotent for default/autosave names.
-- Autosave often starts from "New Operation"; this resolves duplicate names
-- server-side instead of returning 409 conflicts.

CREATE OR REPLACE FUNCTION public.next_cloud_save_slot_name(
    p_owner_id UUID,
    p_slot_name TEXT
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
    v_payload JSONB := public.validate_cloud_save_payload(p_payload);
    v_slot_name TEXT;
    v_slot_count INTEGER;
    v_row RECORD;
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_owner_id THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext(p_owner_id::text)::bigint);

    SELECT COUNT(*)
    INTO v_slot_count
    FROM public.cloud_save_slots s
    WHERE s.owner_id = p_owner_id;

    IF v_slot_count >= 10 THEN
        RAISE EXCEPTION 'Slot limit reached (10)' USING ERRCODE = '22023';
    END IF;

    v_slot_name := public.next_cloud_save_slot_name(p_owner_id, p_slot_name);

    INSERT INTO public.cloud_save_slots (
        owner_id,
        slot_name,
        payload
    )
    VALUES (
        p_owner_id,
        v_slot_name,
        v_payload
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
END;
$$;

COMMENT ON FUNCTION public.next_cloud_save_slot_name(UUID, TEXT)
    IS 'Returns an owned cloud save slot name with a numeric suffix when needed.';
COMMENT ON FUNCTION public.create_cloud_save_slot(UUID, TEXT, JSONB)
    IS 'Creates one named slot for an owner, automatically suffixing duplicate names. Enforces max 10 slots.';

REVOKE EXECUTE ON FUNCTION public.next_cloud_save_slot_name(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.next_cloud_save_slot_name(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_cloud_save_slot(UUID, TEXT, JSONB) TO authenticated;
