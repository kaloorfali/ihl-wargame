-- Migration: Presenter Grace Period
-- Features: 30-minute grace period after last participant leaves, permanent channel closure
--
-- New behavior:
-- - Presentation stays alive while ANY participant (host or viewer) is connected
-- - 30-minute grace period starts when LAST person leaves (tracked via last_empty_at)
-- - If anyone rejoins within 30 minutes, grace period is cancelled
-- - After 30 minutes of zero participants, channel becomes permanently closed
-- - Host can still manually end via "End Presentation" button anytime

-- =============================================================================
-- 1. ADD NEW COLUMNS TO PRESENTER_CHANNELS
-- =============================================================================

-- Track when the last participant left (NULL = participants present)
ALTER TABLE public.presenter_channels
ADD COLUMN IF NOT EXISTS last_empty_at TIMESTAMPTZ DEFAULT NULL;

COMMENT ON COLUMN public.presenter_channels.last_empty_at IS
    'Timestamp when the last participant left. NULL means participants are present. Used for 30-minute grace period.';

-- Permanent closure flag (cannot rejoin once closed)
ALTER TABLE public.presenter_channels
ADD COLUMN IF NOT EXISTS is_closed BOOLEAN DEFAULT FALSE;

COMMENT ON COLUMN public.presenter_channels.is_closed IS
    'True when channel is permanently closed (manual end or grace period timeout). No one can rejoin a closed channel.';

-- =============================================================================
-- 2. FUNCTION: MARK CHANNEL AS EMPTY
-- =============================================================================
-- Called when the last participant leaves. Sets last_empty_at to start the grace period.

CREATE OR REPLACE FUNCTION public.mark_channel_empty(
    p_channel_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE presenter_channels
    SET last_empty_at = NOW()
    WHERE channel_code = p_channel_code
    AND is_active = TRUE
    AND is_closed = FALSE
    AND last_empty_at IS NULL;  -- Idempotent: only set if not already set

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.mark_channel_empty(TEXT) IS
    'Marks a channel as empty (no participants). Sets last_empty_at to start the 30-minute grace period.';

GRANT EXECUTE ON FUNCTION public.mark_channel_empty(TEXT) TO authenticated, anon;

-- =============================================================================
-- 3. FUNCTION: MARK CHANNEL AS OCCUPIED
-- =============================================================================
-- Called when someone joins/rejoins. Clears last_empty_at to cancel the grace period.

CREATE OR REPLACE FUNCTION public.mark_channel_occupied(
    p_channel_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE presenter_channels
    SET last_empty_at = NULL
    WHERE channel_code = p_channel_code
    AND is_active = TRUE
    AND is_closed = FALSE;

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.mark_channel_occupied(TEXT) IS
    'Marks a channel as occupied (participants present). Clears last_empty_at to cancel the grace period.';

GRANT EXECUTE ON FUNCTION public.mark_channel_occupied(TEXT) TO authenticated, anon;

-- =============================================================================
-- 4. FUNCTION: CLOSE CHANNEL PERMANENTLY
-- =============================================================================
-- Called when host manually ends presentation OR when grace period expires.
-- Sets is_closed = TRUE and is_active = FALSE. No one can rejoin after this.

CREATE OR REPLACE FUNCTION public.close_channel_permanently(
    p_channel_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE presenter_channels
    SET
        is_closed = TRUE,
        is_active = FALSE
    WHERE channel_code = p_channel_code
    AND is_closed = FALSE;  -- Idempotent: only close if not already closed

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.close_channel_permanently(TEXT) IS
    'Permanently closes a channel. Sets is_closed = TRUE and is_active = FALSE. No one can rejoin.';

GRANT EXECUTE ON FUNCTION public.close_channel_permanently(TEXT) TO authenticated, anon;

-- =============================================================================
-- 5. UPDATE JOIN_PRESENTER_CHANNEL TO CHECK NEW COLUMNS
-- =============================================================================
-- Now checks is_closed and last_empty_at (grace period).
-- If grace period expired (30+ minutes since last_empty_at), auto-closes the channel.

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
SET search_path = public
AS $$
DECLARE
    v_channel RECORD;
    v_grace_period_seconds INTEGER := 30 * 60;  -- 30 minutes
    v_elapsed_seconds NUMERIC;
BEGIN
    -- Find the channel
    SELECT * INTO v_channel
    FROM public.presenter_channels
    WHERE channel_code = p_channel_code;

    -- Channel not found
    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'Channel not found'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
        RETURN;
    END IF;

    -- Channel permanently closed
    IF v_channel.is_closed THEN
        RETURN QUERY SELECT false, 'This presentation has ended'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
        RETURN;
    END IF;

    -- Channel not active
    IF NOT v_channel.is_active THEN
        RETURN QUERY SELECT false, 'Channel is not active'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
        RETURN;
    END IF;

    -- Channel expired (7-day expiry)
    IF v_channel.expires_at IS NOT NULL AND v_channel.expires_at <= NOW() THEN
        RETURN QUERY SELECT false, 'Channel has expired'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
        RETURN;
    END IF;

    -- Check grace period if channel was empty
    IF v_channel.last_empty_at IS NOT NULL THEN
        v_elapsed_seconds := EXTRACT(EPOCH FROM (NOW() - v_channel.last_empty_at));

        IF v_elapsed_seconds >= v_grace_period_seconds THEN
            -- Grace period expired - auto-close the channel
            UPDATE presenter_channels
            SET is_closed = TRUE, is_active = FALSE
            WHERE channel_code = p_channel_code;

            RETURN QUERY SELECT false, 'This presentation has ended'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
            RETURN;
        END IF;

        -- Within grace period - clear last_empty_at since we're joining
        -- This cancels the grace period
        UPDATE presenter_channels
        SET last_empty_at = NULL
        WHERE channel_code = p_channel_code;
    END IF;

    -- Check password if required
    IF v_channel.password_hash IS NOT NULL THEN
        IF p_password IS NULL THEN
            RETURN QUERY SELECT false, 'Password required'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
            RETURN;
        END IF;

        -- Verify password using crypt (bcrypt)
        IF v_channel.password_hash != crypt(p_password, v_channel.password_hash) THEN
            RETURN QUERY SELECT false, 'Invalid password'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
            RETURN;
        END IF;
    END IF;

    -- Success
    RETURN QUERY SELECT
        true,
        NULL::TEXT,
        v_channel.id,
        v_channel.scenario_id,
        v_channel.current_slide_index;
END;
$$;

-- =============================================================================
-- 6. UPDATE VALIDATE_PERSISTED_CHANNEL TO CHECK IS_CLOSED
-- =============================================================================
-- Allow host to reconnect if channel is not closed (even if last_empty_at is set)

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
    v_grace_period_seconds INTEGER := 30 * 60;  -- 30 minutes
    v_elapsed_seconds NUMERIC;
BEGIN
    -- Find the channel
    SELECT * INTO v_channel
    FROM presenter_channels
    WHERE channel_code = p_channel_code
    AND host_user_id = p_user_id;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    -- Check if permanently closed
    IF v_channel.is_closed THEN
        RETURN FALSE;
    END IF;

    -- Check if expired
    IF v_channel.expires_at <= NOW() THEN
        RETURN FALSE;
    END IF;

    -- Check grace period if channel was empty
    IF v_channel.last_empty_at IS NOT NULL THEN
        v_elapsed_seconds := EXTRACT(EPOCH FROM (NOW() - v_channel.last_empty_at));

        IF v_elapsed_seconds >= v_grace_period_seconds THEN
            -- Grace period expired - auto-close and return false
            UPDATE presenter_channels
            SET is_closed = TRUE, is_active = FALSE
            WHERE channel_code = p_channel_code;

            RETURN FALSE;
        END IF;
    END IF;

    -- Channel is valid for reconnection
    -- Note: is_active may be FALSE if host left, but that's OK - they can reactivate
    RETURN TRUE;
END;
$$;

-- =============================================================================
-- 7. UPDATE GET_CHANNEL_FOR_RECONNECTION TO INCLUDE NEW COLUMNS
-- =============================================================================
-- Note: Must DROP first because return type is changing (PostgreSQL limitation)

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
        pc.expires_at,
        pc.last_activity,
        pc.created_at
    FROM presenter_channels pc
    WHERE pc.channel_code = p_channel_code
    AND pc.host_user_id = p_user_id
    AND pc.is_closed = FALSE
    AND pc.expires_at > NOW();
END;
$$;
