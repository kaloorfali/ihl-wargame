-- Presenter host heartbeat and timeout hardening.
--
-- A presentation should survive a transient presenter disconnect for 30 minutes,
-- but audience presence must not keep an abandoned session alive indefinitely.

ALTER TABLE public.presenter_channels
ADD COLUMN IF NOT EXISTS host_last_seen_at TIMESTAMPTZ DEFAULT NOW(),
ADD COLUMN IF NOT EXISTS host_grace_started_at TIMESTAMPTZ DEFAULT NULL,
ADD COLUMN IF NOT EXISTS closed_reason TEXT DEFAULT NULL;

UPDATE public.presenter_channels
SET host_last_seen_at = COALESCE(host_last_seen_at, last_activity, created_at, NOW())
WHERE host_last_seen_at IS NULL;

COMMENT ON COLUMN public.presenter_channels.host_last_seen_at IS
    'Last presenter heartbeat timestamp. Used to close abandoned sessions after the 30-minute host grace period.';

COMMENT ON COLUMN public.presenter_channels.host_grace_started_at IS
    'Timestamp when the presenter was first observed missing. Presenter heartbeat clears this value.';

COMMENT ON COLUMN public.presenter_channels.closed_reason IS
    'Machine-readable closure reason, such as ended_by_host, host_timeout, empty_timeout, or expired.';

CREATE OR REPLACE FUNCTION public.validate_presenter_channel_code(
    p_channel_code TEXT
)
RETURNS VOID
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
BEGIN
    IF p_channel_code IS NULL
       OR length(p_channel_code) != 24
       OR p_channel_code !~ '^[0-9a-f]+$' THEN
        RAISE EXCEPTION 'Invalid channel code format';
    END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.validate_presenter_channel_code(TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.record_presenter_host_heartbeat(
    p_channel_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    PERFORM public.validate_presenter_channel_code(p_channel_code);

    UPDATE public.presenter_channels
    SET
        host_last_seen_at = NOW(),
        host_grace_started_at = NULL,
        last_empty_at = NULL,
        last_activity = NOW(),
        expires_at = NOW() + INTERVAL '7 days'
    WHERE channel_code = p_channel_code
      AND host_user_id = v_user_id
      AND is_active = TRUE
      AND is_closed = FALSE;

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.record_presenter_host_heartbeat(TEXT) IS
    'Records presenter activity, clears presenter grace state, and refreshes channel expiry. Requires host ownership.';

GRANT EXECUTE ON FUNCTION public.record_presenter_host_heartbeat(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_presenter_host_disconnected(
    p_channel_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    PERFORM public.validate_presenter_channel_code(p_channel_code);

    UPDATE public.presenter_channels
    SET host_grace_started_at = COALESCE(host_grace_started_at, NOW())
    WHERE channel_code = p_channel_code
      AND host_user_id = v_user_id
      AND is_active = TRUE
      AND is_closed = FALSE;

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.mark_presenter_host_disconnected(TEXT) IS
    'Starts the presenter grace period when the host intentionally leaves without ending the session.';

GRANT EXECUTE ON FUNCTION public.mark_presenter_host_disconnected(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_presenter_host_absent(
    p_channel_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM public.validate_presenter_channel_code(p_channel_code);

    UPDATE public.presenter_channels
    SET host_grace_started_at = COALESCE(host_grace_started_at, NOW())
    WHERE channel_code = p_channel_code
      AND is_active = TRUE
      AND is_closed = FALSE
      AND COALESCE(host_last_seen_at, created_at) <= NOW() - INTERVAL '90 seconds';

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.mark_presenter_host_absent(TEXT) IS
    'Marks the presenter missing once heartbeat is stale. Time-gated so viewers cannot start grace while the host is active.';

GRANT EXECUTE ON FUNCTION public.mark_presenter_host_absent(TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.expire_presenter_host_timeout(
    p_channel_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM public.validate_presenter_channel_code(p_channel_code);

    UPDATE public.presenter_channels
    SET
        is_closed = TRUE,
        is_active = FALSE,
        closed_reason = COALESCE(closed_reason, 'host_timeout')
    WHERE channel_code = p_channel_code
      AND is_active = TRUE
      AND is_closed = FALSE
      AND (
        COALESCE(host_last_seen_at, created_at) <= NOW() - INTERVAL '30 minutes'
        OR host_grace_started_at <= NOW() - INTERVAL '30 minutes'
      );

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.expire_presenter_host_timeout(TEXT) IS
    'Closes a channel after 30 minutes without presenter heartbeat. Time-gated and safe for viewers to call.';

GRANT EXECUTE ON FUNCTION public.expire_presenter_host_timeout(TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.expire_presenter_empty_timeout(
    p_channel_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM public.validate_presenter_channel_code(p_channel_code);

    UPDATE public.presenter_channels
    SET
        is_closed = TRUE,
        is_active = FALSE,
        closed_reason = COALESCE(closed_reason, 'empty_timeout')
    WHERE channel_code = p_channel_code
      AND is_active = TRUE
      AND is_closed = FALSE
      AND last_empty_at IS NOT NULL
      AND last_empty_at <= NOW() - INTERVAL '30 minutes';

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.expire_presenter_empty_timeout(TEXT) IS
    'Closes a channel after the 30-minute zero-participant grace period expires.';

GRANT EXECUTE ON FUNCTION public.expire_presenter_empty_timeout(TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.mark_channel_empty(
    p_channel_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    PERFORM public.validate_presenter_channel_code(p_channel_code);

    UPDATE public.presenter_channels
    SET
        last_empty_at = COALESCE(last_empty_at, NOW()),
        host_grace_started_at = COALESCE(host_grace_started_at, NOW())
    WHERE channel_code = p_channel_code
      AND host_user_id = v_user_id
      AND is_active = TRUE
      AND is_closed = FALSE;

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.mark_channel_empty(TEXT) IS
    'Marks a host-owned channel idle and starts grace when the presenter leaves without ending.';

CREATE OR REPLACE FUNCTION public.mark_channel_occupied(
    p_channel_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    PERFORM public.validate_presenter_channel_code(p_channel_code);

    UPDATE public.presenter_channels
    SET
        last_empty_at = NULL,
        host_grace_started_at = NULL,
        host_last_seen_at = NOW(),
        last_activity = NOW(),
        expires_at = NOW() + INTERVAL '7 days'
    WHERE channel_code = p_channel_code
      AND host_user_id = v_user_id
      AND is_active = TRUE
      AND is_closed = FALSE;

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.mark_channel_occupied(TEXT) IS
    'Marks a host-owned channel occupied, clears grace state, and records presenter activity.';

CREATE OR REPLACE FUNCTION public.close_channel_permanently(
    p_channel_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    PERFORM public.validate_presenter_channel_code(p_channel_code);

    UPDATE public.presenter_channels
    SET
        is_closed = TRUE,
        is_active = FALSE,
        closed_reason = COALESCE(closed_reason, 'ended_by_host')
    WHERE channel_code = p_channel_code
      AND host_user_id = v_user_id
      AND is_closed = FALSE;

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.close_channel_permanently(TEXT) IS
    'Permanently closes a host-owned channel and records ended_by_host when no reason exists.';

CREATE OR REPLACE FUNCTION public.update_channel_activity(
    p_channel_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    PERFORM public.validate_presenter_channel_code(p_channel_code);

    UPDATE public.presenter_channels
    SET
        last_activity = NOW(),
        host_last_seen_at = NOW(),
        host_grace_started_at = NULL,
        expires_at = NOW() + INTERVAL '7 days'
    WHERE channel_code = p_channel_code
      AND host_user_id = v_user_id
      AND is_active = TRUE
      AND is_closed = FALSE;

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.update_channel_activity(TEXT) IS
    'Updates presenter activity, host heartbeat timestamp, and extends expiry by 7 days.';

CREATE OR REPLACE FUNCTION public.join_presenter_channel(
    p_channel_code TEXT,
    p_password TEXT DEFAULT NULL
)
RETURNS TABLE (
    success BOOLEAN,
    error_message TEXT,
    channel_id UUID,
    scenario_id UUID,
    current_slide_index INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_channel RECORD;
    v_grace_period_seconds INTEGER := 30 * 60;
    v_elapsed_seconds NUMERIC;
BEGIN
    PERFORM public.validate_presenter_channel_code(p_channel_code);

    SELECT * INTO v_channel
    FROM public.presenter_channels
    WHERE channel_code = p_channel_code;

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'Channel not found'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
        RETURN;
    END IF;

    IF v_channel.is_closed THEN
        RETURN QUERY SELECT false, 'This presentation has ended'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
        RETURN;
    END IF;

    IF NOT v_channel.is_active THEN
        RETURN QUERY SELECT false, 'Channel is not active'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
        RETURN;
    END IF;

    IF v_channel.expires_at IS NOT NULL AND v_channel.expires_at <= NOW() THEN
        UPDATE public.presenter_channels
        SET is_closed = TRUE, is_active = FALSE, closed_reason = COALESCE(closed_reason, 'expired')
        WHERE channel_code = p_channel_code;

        RETURN QUERY SELECT false, 'Channel has expired'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
        RETURN;
    END IF;

    IF COALESCE(v_channel.host_last_seen_at, v_channel.created_at) <= NOW() - INTERVAL '30 minutes'
       OR v_channel.host_grace_started_at <= NOW() - INTERVAL '30 minutes' THEN
        UPDATE public.presenter_channels
        SET is_closed = TRUE, is_active = FALSE, closed_reason = COALESCE(closed_reason, 'host_timeout')
        WHERE channel_code = p_channel_code;

        RETURN QUERY SELECT false, 'This presentation has ended'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
        RETURN;
    END IF;

    IF v_channel.last_empty_at IS NOT NULL THEN
        v_elapsed_seconds := EXTRACT(EPOCH FROM (NOW() - v_channel.last_empty_at));

        IF v_elapsed_seconds >= v_grace_period_seconds THEN
            UPDATE public.presenter_channels
            SET is_closed = TRUE, is_active = FALSE, closed_reason = COALESCE(closed_reason, 'empty_timeout')
            WHERE channel_code = p_channel_code;

            RETURN QUERY SELECT false, 'This presentation has ended'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
            RETURN;
        END IF;

        UPDATE public.presenter_channels
        SET last_empty_at = NULL
        WHERE channel_code = p_channel_code;
    END IF;

    IF v_channel.password_hash IS NOT NULL THEN
        IF p_password IS NULL THEN
            RETURN QUERY SELECT false, 'Password required'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
            RETURN;
        END IF;

        IF v_channel.password_hash != crypt(p_password, v_channel.password_hash) THEN
            RETURN QUERY SELECT false, 'Invalid password'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
            RETURN;
        END IF;
    END IF;

    RETURN QUERY SELECT
        true,
        NULL::TEXT,
        v_channel.id,
        v_channel.scenario_id,
        v_channel.current_slide_index;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_persisted_channel(
    p_channel_code TEXT,
    p_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_channel RECORD;
    v_grace_period_seconds INTEGER := 30 * 60;
    v_elapsed_seconds NUMERIC;
BEGIN
    PERFORM public.validate_presenter_channel_code(p_channel_code);

    SELECT * INTO v_channel
    FROM public.presenter_channels
    WHERE channel_code = p_channel_code
      AND host_user_id = p_user_id;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    IF v_channel.is_closed THEN
        RETURN FALSE;
    END IF;

    IF v_channel.expires_at <= NOW() THEN
        UPDATE public.presenter_channels
        SET is_closed = TRUE, is_active = FALSE, closed_reason = COALESCE(closed_reason, 'expired')
        WHERE channel_code = p_channel_code;

        RETURN FALSE;
    END IF;

    IF COALESCE(v_channel.host_last_seen_at, v_channel.created_at) <= NOW() - INTERVAL '30 minutes'
       OR v_channel.host_grace_started_at <= NOW() - INTERVAL '30 minutes' THEN
        UPDATE public.presenter_channels
        SET is_closed = TRUE, is_active = FALSE, closed_reason = COALESCE(closed_reason, 'host_timeout')
        WHERE channel_code = p_channel_code;

        RETURN FALSE;
    END IF;

    IF v_channel.last_empty_at IS NOT NULL THEN
        v_elapsed_seconds := EXTRACT(EPOCH FROM (NOW() - v_channel.last_empty_at));

        IF v_elapsed_seconds >= v_grace_period_seconds THEN
            UPDATE public.presenter_channels
            SET is_closed = TRUE, is_active = FALSE, closed_reason = COALESCE(closed_reason, 'empty_timeout')
            WHERE channel_code = p_channel_code;

            RETURN FALSE;
        END IF;
    END IF;

    RETURN TRUE;
END;
$$;

DROP FUNCTION IF EXISTS public.get_channel_for_reconnection(TEXT, UUID);

CREATE OR REPLACE FUNCTION public.get_channel_for_reconnection(
    p_channel_code TEXT,
    p_user_id UUID
)
RETURNS TABLE (
    channel_id UUID,
    channel_code TEXT,
    is_active BOOLEAN,
    is_closed BOOLEAN,
    last_empty_at TIMESTAMPTZ,
    host_last_seen_at TIMESTAMPTZ,
    host_grace_started_at TIMESTAMPTZ,
    closed_reason TEXT,
    expires_at TIMESTAMPTZ,
    last_activity TIMESTAMPTZ,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN QUERY
    SELECT
        pc.id,
        pc.channel_code,
        pc.is_active,
        pc.is_closed,
        pc.last_empty_at,
        pc.host_last_seen_at,
        pc.host_grace_started_at,
        pc.closed_reason,
        pc.expires_at,
        pc.last_activity,
        pc.created_at
    FROM public.presenter_channels pc
    WHERE pc.channel_code = p_channel_code
      AND pc.host_user_id = p_user_id
      AND pc.is_closed = FALSE
      AND pc.expires_at > NOW();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.mark_channel_empty(TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.mark_channel_occupied(TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.close_channel_permanently(TEXT) FROM anon;

GRANT EXECUTE ON FUNCTION public.mark_channel_empty(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_channel_occupied(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_channel_permanently(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_channel_activity(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_presenter_channel(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_persisted_channel(TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_channel_for_reconnection(TEXT, UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
