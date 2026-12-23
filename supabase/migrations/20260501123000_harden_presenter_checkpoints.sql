-- Harden presenter state checkpoints.
-- Adds payload bounds, serializes per-channel version writes, and prevents
-- password-protected channel checkpoints from being read without the password
-- or host ownership.

CREATE OR REPLACE FUNCTION public.validate_presenter_checkpoint_payload(
    p_payload JSONB
)
RETURNS VOID
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
BEGIN
    IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
        RAISE EXCEPTION 'Checkpoint payload must be a JSON object' USING ERRCODE = '22023';
    END IF;

    IF pg_column_size(p_payload) > 5242880 THEN
        RAISE EXCEPTION 'Checkpoint payload exceeds 5MB limit' USING ERRCODE = '22023';
    END IF;
END;
$$;

COMMENT ON FUNCTION public.validate_presenter_checkpoint_payload(JSONB)
    IS 'Validates durable presenter checkpoint payload shape and size.';

REVOKE ALL ON public.presenter_state_checkpoints FROM anon, authenticated;

ALTER TABLE public.presenter_state_checkpoints
    DROP CONSTRAINT IF EXISTS presenter_state_checkpoints_payload_object;

ALTER TABLE public.presenter_state_checkpoints
    ADD CONSTRAINT presenter_state_checkpoints_payload_object
    CHECK (
        jsonb_typeof(state_payload) = 'object'
        AND pg_column_size(state_payload) <= 5242880
    );

CREATE OR REPLACE FUNCTION public.write_presenter_checkpoint(
    p_channel_code TEXT,
    p_payload JSONB
)
RETURNS TABLE (
    checkpoint_version BIGINT,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_channel RECORD;
    v_next_version BIGINT;
    v_created_at TIMESTAMPTZ;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    IF p_channel_code IS NULL OR LENGTH(TRIM(p_channel_code)) = 0 OR LENGTH(p_channel_code) > 64 THEN
        RAISE EXCEPTION 'Invalid channel code' USING ERRCODE = '22023';
    END IF;

    PERFORM public.validate_presenter_checkpoint_payload(p_payload);

    SELECT pc.*
    INTO v_channel
    FROM public.presenter_channels pc
    WHERE pc.channel_code = p_channel_code
      AND pc.host_user_id = auth.uid()
      AND pc.is_closed = FALSE
      AND (pc.expires_at IS NULL OR pc.expires_at > NOW())
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Channel unavailable for checkpoint writes' USING ERRCODE = '42501';
    END IF;

    -- Serialize version allocation per channel to avoid concurrent hosts writing
    -- the same MAX(version)+1 value after reconnects or duplicate tabs.
    PERFORM pg_advisory_xact_lock(hashtext(v_channel.id::TEXT)::BIGINT);

    SELECT COALESCE(MAX(c.checkpoint_version), 0) + 1
    INTO v_next_version
    FROM public.presenter_state_checkpoints c
    WHERE c.channel_id = v_channel.id;

    INSERT INTO public.presenter_state_checkpoints (
        channel_id,
        channel_code,
        checkpoint_version,
        state_payload
    )
    VALUES (
        v_channel.id,
        v_channel.channel_code,
        v_next_version,
        p_payload
    )
    RETURNING presenter_state_checkpoints.created_at
    INTO v_created_at;

    RETURN QUERY
    SELECT v_next_version, v_created_at;
END;
$$;

COMMENT ON FUNCTION public.write_presenter_checkpoint(TEXT, JSONB)
    IS 'Writes a bounded durable presenter state checkpoint for the host channel.';

GRANT EXECUTE ON FUNCTION public.write_presenter_checkpoint(TEXT, JSONB) TO authenticated;

DROP FUNCTION IF EXISTS public.get_latest_presenter_checkpoint(TEXT);

CREATE OR REPLACE FUNCTION public.get_latest_presenter_checkpoint(
    p_channel_code TEXT,
    p_password TEXT DEFAULT NULL
)
RETURNS TABLE (
    checkpoint_version BIGINT,
    state_payload JSONB,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_channel RECORD;
BEGIN
    IF p_channel_code IS NULL OR LENGTH(TRIM(p_channel_code)) = 0 OR LENGTH(p_channel_code) > 64 THEN
        RETURN;
    END IF;

    SELECT pc.*
    INTO v_channel
    FROM public.presenter_channels pc
    WHERE pc.channel_code = p_channel_code
      AND pc.is_closed = FALSE
      AND (pc.expires_at IS NULL OR pc.expires_at > NOW())
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN;
    END IF;

    IF v_channel.password_hash IS NOT NULL THEN
        IF auth.uid() IS NULL OR auth.uid() <> v_channel.host_user_id THEN
            IF p_password IS NULL OR v_channel.password_hash <> crypt(p_password, v_channel.password_hash) THEN
                RETURN;
            END IF;
        END IF;
    END IF;

    RETURN QUERY
    SELECT
        c.checkpoint_version,
        c.state_payload,
        c.created_at
    FROM public.presenter_state_checkpoints c
    WHERE c.channel_id = v_channel.id
    ORDER BY c.checkpoint_version DESC
    LIMIT 1;
END;
$$;

COMMENT ON FUNCTION public.get_latest_presenter_checkpoint(TEXT, TEXT)
    IS 'Gets latest durable checkpoint for an active presenter channel, honoring password protection.';

GRANT EXECUTE ON FUNCTION public.get_latest_presenter_checkpoint(TEXT, TEXT) TO authenticated, anon;

CREATE OR REPLACE FUNCTION public.prune_presenter_checkpoints(
    p_channel_code TEXT,
    p_keep_count INTEGER DEFAULT 120
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_channel RECORD;
    v_keep_count INTEGER := GREATEST(1, LEAST(COALESCE(p_keep_count, 120), 240));
    v_deleted INTEGER := 0;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;

    IF p_channel_code IS NULL OR LENGTH(TRIM(p_channel_code)) = 0 OR LENGTH(p_channel_code) > 64 THEN
        RAISE EXCEPTION 'Invalid channel code' USING ERRCODE = '22023';
    END IF;

    SELECT pc.*
    INTO v_channel
    FROM public.presenter_channels pc
    WHERE pc.channel_code = p_channel_code
      AND pc.host_user_id = auth.uid()
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Channel unavailable for prune' USING ERRCODE = '42501';
    END IF;

    WITH ranked AS (
        SELECT
            c.id,
            ROW_NUMBER() OVER (
                PARTITION BY c.channel_id
                ORDER BY c.checkpoint_version DESC
            ) AS rn
        FROM public.presenter_state_checkpoints c
        WHERE c.channel_id = v_channel.id
    )
    DELETE FROM public.presenter_state_checkpoints c
    USING ranked r
    WHERE c.id = r.id
      AND r.rn > v_keep_count;

    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$$;

COMMENT ON FUNCTION public.prune_presenter_checkpoints(TEXT, INTEGER)
    IS 'Keeps latest N checkpoints for a channel and deletes older rows.';

GRANT EXECUTE ON FUNCTION public.prune_presenter_checkpoints(TEXT, INTEGER) TO authenticated;
