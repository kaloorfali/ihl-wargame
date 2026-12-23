-- Migration: Presenter Channel Persistence
-- Features: 7-day expiry, activity tracking, channel validation for reconnection

-- =============================================================================
-- 1. UPDATE DEFAULT EXPIRY TO 7 DAYS
-- =============================================================================

-- Note: This only affects new channels, not existing ones
ALTER TABLE public.presenter_channels
ALTER COLUMN expires_at SET DEFAULT NOW() + INTERVAL '7 days';

-- =============================================================================
-- 2. ADD LAST_ACTIVITY COLUMN
-- =============================================================================

ALTER TABLE public.presenter_channels
ADD COLUMN IF NOT EXISTS last_activity TIMESTAMPTZ DEFAULT NOW();

COMMENT ON COLUMN public.presenter_channels.last_activity IS
    'Timestamp of last presenter activity. Used for activity-based expiry refresh.';

-- Update existing channels to have last_activity = created_at
UPDATE public.presenter_channels
SET last_activity = created_at
WHERE last_activity IS NULL;

-- =============================================================================
-- 3. FUNCTION: VALIDATE PERSISTED CHANNEL
-- =============================================================================
-- Used to check if a channel code stored in localStorage is still valid

CREATE OR REPLACE FUNCTION public.validate_persisted_channel(
    p_channel_code TEXT,
    p_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM presenter_channels
        WHERE channel_code = p_channel_code
        AND host_user_id = p_user_id
        AND is_active = TRUE
        AND expires_at > NOW()
    );
END;
$$;

COMMENT ON FUNCTION public.validate_persisted_channel(TEXT, UUID) IS
    'Validates if a persisted channel code is still valid for reconnection.';

GRANT EXECUTE ON FUNCTION public.validate_persisted_channel(TEXT, UUID) TO authenticated;

-- =============================================================================
-- 4. FUNCTION: UPDATE CHANNEL ACTIVITY
-- =============================================================================
-- Called when presenter broadcasts to refresh the 7-day expiry timer

CREATE OR REPLACE FUNCTION public.update_channel_activity(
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
        last_activity = NOW(),
        expires_at = NOW() + INTERVAL '7 days'
    WHERE channel_code = p_channel_code
    AND host_user_id = auth.uid()
    AND is_active = TRUE;

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.update_channel_activity(TEXT) IS
    'Updates channel activity timestamp and extends expiry by 7 days.';

GRANT EXECUTE ON FUNCTION public.update_channel_activity(TEXT) TO authenticated;

-- =============================================================================
-- 5. FUNCTION: GET CHANNEL INFO FOR RECONNECTION
-- =============================================================================
-- Returns channel details for reconnection UI

CREATE OR REPLACE FUNCTION public.get_channel_for_reconnection(
    p_channel_code TEXT,
    p_user_id UUID
)
RETURNS TABLE (
    channel_id UUID,
    channel_code TEXT,
    is_active BOOLEAN,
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
        pc.expires_at,
        pc.last_activity,
        pc.created_at
    FROM presenter_channels pc
    WHERE pc.channel_code = p_channel_code
    AND pc.host_user_id = p_user_id
    AND pc.is_active = TRUE
    AND pc.expires_at > NOW();
END;
$$;

COMMENT ON FUNCTION public.get_channel_for_reconnection(TEXT, UUID) IS
    'Returns channel information for reconnection. Only returns if channel is valid.';

GRANT EXECUTE ON FUNCTION public.get_channel_for_reconnection(TEXT, UUID) TO authenticated;
