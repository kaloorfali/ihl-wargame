-- Migration: Share Token Hardening
-- Description: Replace public SELECT with secure RPCs for share token access
-- Date: 2026-01-14

-- ============================================================================
-- SECTION 1: REMOVE PUBLIC SELECT POLICY
-- ============================================================================

DROP POLICY IF EXISTS "Anyone can view share tokens for validation" ON public.scenario_shares;
DROP POLICY IF EXISTS "scenario_shares_view" ON public.scenario_shares;
DROP FUNCTION IF EXISTS public.validate_share_token(UUID);
DROP FUNCTION IF EXISTS public.validate_share_token(TEXT);
DROP FUNCTION IF EXISTS public.consume_share_token(TEXT);

-- ============================================================================
-- SECTION 2: TOKEN VALIDATION RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.validate_share_token(p_token TEXT)
RETURNS TABLE (
    share_id UUID,
    scenario_id UUID,
    permission TEXT,
    expires_at TIMESTAMPTZ,
    max_uses INTEGER,
    use_count INTEGER,
    created_by UUID,
    is_valid BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_share RECORD;
BEGIN
    SELECT *
    INTO v_share
    FROM public.scenario_shares
    WHERE share_token = p_token
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        v_share.id,
        v_share.scenario_id,
        v_share.permission,
        v_share.expires_at,
        v_share.max_uses,
        v_share.use_count,
        v_share.created_by,
        CASE
            WHEN (v_share.expires_at IS NULL OR v_share.expires_at > NOW())
             AND (v_share.max_uses IS NULL OR v_share.use_count < v_share.max_uses)
            THEN true
            ELSE false
        END AS is_valid;
END;
$$;

-- ============================================================================
-- SECTION 3: TOKEN CONSUMPTION RPC (VALIDATE + INCREMENT)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.consume_share_token(p_token TEXT)
RETURNS TABLE (
    share_id UUID,
    scenario_id UUID,
    permission TEXT,
    expires_at TIMESTAMPTZ,
    max_uses INTEGER,
    use_count INTEGER,
    created_by UUID,
    is_valid BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_share RECORD;
    v_new_count INTEGER;
    v_is_valid BOOLEAN;
BEGIN
    SELECT *
    INTO v_share
    FROM public.scenario_shares
    WHERE share_token = p_token
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN;
    END IF;

    v_is_valid := (v_share.expires_at IS NULL OR v_share.expires_at > NOW())
        AND (v_share.max_uses IS NULL OR v_share.use_count < v_share.max_uses);

    IF NOT v_is_valid THEN
        RETURN QUERY
        SELECT v_share.id, v_share.scenario_id, v_share.permission, v_share.expires_at,
               v_share.max_uses, v_share.use_count, v_share.created_by, false;
        RETURN;
    END IF;

    v_new_count := v_share.use_count + 1;

    UPDATE public.scenario_shares
    SET use_count = v_new_count
    WHERE id = v_share.id;

    RETURN QUERY
    SELECT v_share.id, v_share.scenario_id, v_share.permission, v_share.expires_at,
           v_share.max_uses, v_new_count, v_share.created_by, true;
END;
$$;

-- ============================================================================
-- SECTION 4: GRANTS
-- ============================================================================

GRANT EXECUTE ON FUNCTION public.validate_share_token(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_share_token(TEXT) TO anon, authenticated;

COMMENT ON FUNCTION public.validate_share_token(TEXT) IS
    'Validates a scenario share token without exposing all tokens.';

COMMENT ON FUNCTION public.consume_share_token(TEXT) IS
    'Validates and increments usage for a share token without exposing all tokens.';
