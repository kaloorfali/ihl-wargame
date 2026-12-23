-- Harden cloud save slots with server-side payload limits, name normalization,
-- and guarded updates to prevent stale-tab overwrites.

CREATE OR REPLACE FUNCTION public.normalize_cloud_save_slot_name(
    p_slot_name TEXT
)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
    SELECT NULLIF(
        BTRIM(regexp_replace(COALESCE(p_slot_name, ''), '[[:cntrl:]]+', ' ', 'g')),
        ''
    );
$$;

CREATE OR REPLACE FUNCTION public.validate_cloud_save_payload(
    p_payload JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
    v_payload JSONB := COALESCE(p_payload, '{}'::jsonb);
    v_payload_bytes INTEGER;
BEGIN
    IF jsonb_typeof(v_payload) <> 'object' THEN
        RAISE EXCEPTION 'Cloud save payload must be a JSON object' USING ERRCODE = '22023';
    END IF;

    v_payload_bytes := pg_column_size(v_payload);
    IF v_payload_bytes > 5242880 THEN
        RAISE EXCEPTION 'Cloud save payload exceeds 5 MB limit' USING ERRCODE = '22023';
    END IF;

    RETURN v_payload;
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
    v_slot_name TEXT := public.normalize_cloud_save_slot_name(p_slot_name);
    v_payload JSONB := public.validate_cloud_save_payload(p_payload);
    v_slot_count INTEGER;
    v_row RECORD;
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_owner_id THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    IF v_slot_name IS NULL THEN
        RAISE EXCEPTION 'Slot name is required' USING ERRCODE = '22023';
    END IF;

    IF char_length(v_slot_name) > 48 THEN
        RAISE EXCEPTION 'Slot name must be 48 characters or fewer' USING ERRCODE = '22023';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext(p_owner_id::text)::bigint);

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
EXCEPTION
    WHEN unique_violation THEN
        RAISE EXCEPTION 'Slot name already exists' USING ERRCODE = '23505';
END;
$$;

CREATE OR REPLACE FUNCTION public.update_cloud_save_slot_guarded(
    p_owner_id UUID,
    p_slot_id UUID,
    p_payload JSONB DEFAULT '{}'::jsonb,
    p_expected_updated_at TIMESTAMPTZ DEFAULT NULL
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
    v_existing RECORD;
    v_row RECORD;
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_owner_id THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    SELECT
        s.id,
        s.updated_at
    INTO v_existing
    FROM public.cloud_save_slots s
    WHERE s.owner_id = p_owner_id
      AND s.id = p_slot_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Slot not found' USING ERRCODE = 'P0002';
    END IF;

    IF p_expected_updated_at IS NOT NULL
       AND v_existing.updated_at IS DISTINCT FROM p_expected_updated_at THEN
        RAISE EXCEPTION 'Save conflict. Project changed in another tab or device. Refresh or load the latest version before saving.'
            USING ERRCODE = '40001';
    END IF;

    UPDATE public.cloud_save_slots s
    SET
        payload = v_payload,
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
BEGIN
    RETURN QUERY
    SELECT *
    FROM public.update_cloud_save_slot_guarded(
        p_owner_id,
        p_slot_id,
        p_payload,
        NULL::timestamptz
    );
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
    v_slot_name TEXT := public.normalize_cloud_save_slot_name(p_slot_name);
    v_row RECORD;
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_owner_id THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    IF v_slot_name IS NULL THEN
        RAISE EXCEPTION 'Slot name is required' USING ERRCODE = '22023';
    END IF;

    IF char_length(v_slot_name) > 48 THEN
        RAISE EXCEPTION 'Slot name must be 48 characters or fewer' USING ERRCODE = '22023';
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

COMMENT ON FUNCTION public.update_cloud_save_slot_guarded(UUID, UUID, JSONB, TIMESTAMPTZ)
    IS 'Updates one owned cloud save slot with optional updated_at precondition for conflict detection.';

REVOKE EXECUTE ON FUNCTION public.normalize_cloud_save_slot_name(TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.validate_cloud_save_payload(JSONB) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.update_cloud_save_slot_guarded(UUID, UUID, JSONB, TIMESTAMPTZ) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.normalize_cloud_save_slot_name(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.validate_cloud_save_payload(JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_cloud_save_slot(UUID, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_cloud_save_slot(UUID, UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_cloud_save_slot_guarded(UUID, UUID, JSONB, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rename_cloud_save_slot(UUID, UUID, TEXT) TO authenticated;
