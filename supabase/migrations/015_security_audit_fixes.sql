-- Migration: Security Audit Fixes
-- Date: 2026-01-18
-- Addresses findings from security audit:
--   1. team_members USING(TRUE) policy - allows anyone to view all team members
--   2. Grace period RPCs lack host verification - anyone can control any channel
--   3. Missing input validation on channel code parameters
--   4. Anonymous access to sensitive channel management functions

-- =============================================================================
-- 1. FIX TEAM_MEMBERS OVERLY PERMISSIVE SELECT POLICY
-- =============================================================================
-- ISSUE: Original policy uses USING(TRUE), allowing ANY user to view ALL team
--        members from ALL presenter channels, regardless of access rights.
-- FIX: Restrict to members of active channels only.

DROP POLICY IF EXISTS "Anyone can view team members" ON public.team_members;

CREATE POLICY "View team members in active channels"
    ON public.team_members FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.presenter_teams pt
            JOIN public.presenter_channels pc ON pc.id = pt.channel_id
            WHERE pt.id = team_members.team_id
            AND pc.is_active = TRUE
            AND pc.is_closed = FALSE
        )
    );

COMMENT ON POLICY "View team members in active channels" ON public.team_members IS
    'Security fix: Only allow viewing team members for active, non-closed channels. Replaces overly permissive USING(TRUE) policy.';

-- =============================================================================
-- 2. FIX MARK_CHANNEL_EMPTY - ADD HOST VERIFICATION & INPUT VALIDATION
-- =============================================================================
-- ISSUE: Function was callable by ANY user (anon or authenticated) for ANY channel.
--        This allowed malicious users to start grace period on others' channels.
-- FIX: Require authentication AND verify caller is the channel host.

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
    -- Security: Validate caller is authenticated
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- Security: Validate channel code format (24 hex characters)
    IF p_channel_code IS NULL
       OR length(p_channel_code) != 24
       OR p_channel_code !~ '^[0-9a-f]+$' THEN
        RAISE EXCEPTION 'Invalid channel code format';
    END IF;

    -- Security: Only the host can mark their own channel as empty
    UPDATE presenter_channels
    SET last_empty_at = NOW()
    WHERE channel_code = p_channel_code
    AND host_user_id = v_user_id  -- SECURITY FIX: Verify ownership
    AND is_active = TRUE
    AND is_closed = FALSE
    AND last_empty_at IS NULL;  -- Idempotent: only set if not already set

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.mark_channel_empty(TEXT) IS
    'Marks a channel as empty (no participants). Security: Requires authentication and host ownership. Sets last_empty_at to start the 30-minute grace period.';

-- =============================================================================
-- 3. FIX MARK_CHANNEL_OCCUPIED - ADD HOST VERIFICATION & INPUT VALIDATION
-- =============================================================================
-- ISSUE: Function was callable by ANY user for ANY channel.
--        This allowed malicious users to cancel grace period on others' channels.
-- FIX: Require authentication AND verify caller is the channel host.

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
    -- Security: Validate caller is authenticated
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- Security: Validate channel code format (24 hex characters)
    IF p_channel_code IS NULL
       OR length(p_channel_code) != 24
       OR p_channel_code !~ '^[0-9a-f]+$' THEN
        RAISE EXCEPTION 'Invalid channel code format';
    END IF;

    -- Security: Only the host can mark their own channel as occupied
    UPDATE presenter_channels
    SET last_empty_at = NULL
    WHERE channel_code = p_channel_code
    AND host_user_id = v_user_id  -- SECURITY FIX: Verify ownership
    AND is_active = TRUE
    AND is_closed = FALSE;

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.mark_channel_occupied(TEXT) IS
    'Marks a channel as occupied (participants present). Security: Requires authentication and host ownership. Clears last_empty_at to cancel the grace period.';

-- =============================================================================
-- 4. FIX CLOSE_CHANNEL_PERMANENTLY - ADD HOST VERIFICATION & INPUT VALIDATION
-- =============================================================================
-- ISSUE: Function was callable by ANY user for ANY channel.
--        This allowed malicious users to terminate others' presentations.
-- FIX: Require authentication AND verify caller is the channel host.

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
    -- Security: Validate caller is authenticated
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- Security: Validate channel code format (24 hex characters)
    IF p_channel_code IS NULL
       OR length(p_channel_code) != 24
       OR p_channel_code !~ '^[0-9a-f]+$' THEN
        RAISE EXCEPTION 'Invalid channel code format';
    END IF;

    -- Security: Only the host can close their own channel
    UPDATE presenter_channels
    SET
        is_closed = TRUE,
        is_active = FALSE
    WHERE channel_code = p_channel_code
    AND host_user_id = v_user_id  -- SECURITY FIX: Verify ownership
    AND is_closed = FALSE;  -- Idempotent: only close if not already closed

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.close_channel_permanently(TEXT) IS
    'Permanently closes a channel. Security: Requires authentication and host ownership. Sets is_closed = TRUE and is_active = FALSE.';

-- =============================================================================
-- 5. REVOKE ANONYMOUS ACCESS TO GRACE PERIOD FUNCTIONS
-- =============================================================================
-- ISSUE: Functions were granted to 'anon' role, allowing unauthenticated access.
-- FIX: Revoke anon access, keep only authenticated.

REVOKE EXECUTE ON FUNCTION public.mark_channel_empty(TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.mark_channel_occupied(TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.close_channel_permanently(TEXT) FROM anon;

-- Ensure authenticated users still have access
GRANT EXECUTE ON FUNCTION public.mark_channel_empty(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_channel_occupied(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_channel_permanently(TEXT) TO authenticated;

-- =============================================================================
-- 6. ADD EARLY VALIDATION TO SET_CHANNEL_PASSWORD
-- =============================================================================
-- ISSUE: Function relies on auth.uid() check in WHERE clause but doesn't validate
--        authentication upfront, which is a SECURITY DEFINER best practice.
-- FIX: Add explicit authentication check at function entry.

CREATE OR REPLACE FUNCTION public.set_channel_password(
    p_channel_code TEXT,
    p_password TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_hash TEXT;
    v_user_id UUID;
BEGIN
    -- Security: Validate caller is authenticated (early check)
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- Security: Validate channel code format
    IF p_channel_code IS NULL
       OR length(p_channel_code) != 24
       OR p_channel_code !~ '^[0-9a-f]+$' THEN
        RAISE EXCEPTION 'Invalid channel code format';
    END IF;

    -- Validate password (if provided, must be 4+ chars; NULL to remove)
    IF p_password IS NOT NULL AND length(p_password) < 4 THEN
        RAISE EXCEPTION 'Password must be at least 4 characters';
    END IF;

    -- Hash the password using bcrypt (via pgcrypto)
    IF p_password IS NOT NULL THEN
        v_hash := crypt(p_password, gen_salt('bf'));
    ELSE
        v_hash := NULL;
    END IF;

    -- Update the channel (only if owned by caller)
    UPDATE presenter_channels
    SET password_hash = v_hash
    WHERE channel_code = p_channel_code
    AND host_user_id = v_user_id
    AND is_active = TRUE;

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.set_channel_password(TEXT, TEXT) IS
    'Sets or removes password protection on a presenter channel. Security: Requires authentication and host ownership. Pass NULL to remove password.';

-- =============================================================================
-- 7. AUDIT LOG: RECORD THIS MIGRATION
-- =============================================================================
-- This creates a record that security fixes have been applied.

DO $$
BEGIN
    -- Log the security fixes (if audit table exists)
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'api_usage_log') THEN
        INSERT INTO public.api_usage_log (user_id, provider, model, success, error_message)
        SELECT
            auth.uid(),
            'SYSTEM',
            'SECURITY_MIGRATION',
            TRUE,
            'Applied 015_security_audit_fixes: Fixed team_members RLS, grace period RPCs, input validation'
        WHERE auth.uid() IS NOT NULL;
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        -- Ignore errors from audit logging
        NULL;
END;
$$;

-- =============================================================================
-- MIGRATION COMPLETE
-- =============================================================================
-- Summary of fixes:
--   [HIGH]   team_members USING(TRUE) -> restricted to active channels
--   [MEDIUM] mark_channel_empty -> requires auth + host ownership
--   [MEDIUM] mark_channel_occupied -> requires auth + host ownership
--   [MEDIUM] close_channel_permanently -> requires auth + host ownership
--   [MEDIUM] All grace period functions -> input validation added
--   [MEDIUM] set_channel_password -> early auth validation added
--   [LOW]    Revoked anon access to grace period functions
