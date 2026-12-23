-- Fix join_presenter_channel function to include extensions schema in search_path
-- This ensures crypt() function from pgcrypto is accessible for password verification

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
