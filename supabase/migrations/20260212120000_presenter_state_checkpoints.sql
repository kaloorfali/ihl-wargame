-- Migration: Presenter state checkpoints
-- Features: Periodic durable checkpoints for presenter sync recovery

CREATE TABLE IF NOT EXISTS public.presenter_state_checkpoints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID NOT NULL REFERENCES public.presenter_channels(id) ON DELETE CASCADE,
    channel_code TEXT NOT NULL,
    checkpoint_version BIGINT NOT NULL,
    state_payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_presenter_state_checkpoints_channel_version
    ON public.presenter_state_checkpoints(channel_id, checkpoint_version);
CREATE INDEX IF NOT EXISTS idx_presenter_state_checkpoints_code_created
    ON public.presenter_state_checkpoints(channel_code, created_at DESC);

ALTER TABLE public.presenter_state_checkpoints ENABLE ROW LEVEL SECURITY;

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
    IS 'Writes a durable presenter state checkpoint for the host channel.';

GRANT EXECUTE ON FUNCTION public.write_presenter_checkpoint(TEXT, JSONB) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_latest_presenter_checkpoint(
    p_channel_code TEXT
)
RETURNS TABLE (
    checkpoint_version BIGINT,
    state_payload JSONB,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_channel RECORD;
BEGIN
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

COMMENT ON FUNCTION public.get_latest_presenter_checkpoint(TEXT)
    IS 'Gets latest durable checkpoint for active presenter channel.';

GRANT EXECUTE ON FUNCTION public.get_latest_presenter_checkpoint(TEXT) TO authenticated, anon;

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
    v_keep_count INTEGER := GREATEST(1, LEAST(COALESCE(p_keep_count, 120), 1000));
    v_deleted INTEGER := 0;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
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
