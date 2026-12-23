-- Migration: Security Hardening
-- Description: Private storage buckets, RLS token validation functions, restricted SELECT policies
-- Date: 2026-01-13

-- ============================================================================
-- SECTION 1: STORAGE BUCKET POLICIES
-- ============================================================================
-- Note: Bucket privacy must be set via Supabase Dashboard or CLI:
--   supabase storage update mission-binder --public false
--   supabase storage update map-overlays --public false
--   supabase storage update avatars --public false
--
-- After setting buckets to private, these storage policies control access.

-- Drop existing storage policies if they exist
DROP POLICY IF EXISTS "mission_binder_select" ON storage.objects;
DROP POLICY IF EXISTS "mission_binder_insert" ON storage.objects;
DROP POLICY IF EXISTS "mission_binder_update" ON storage.objects;
DROP POLICY IF EXISTS "mission_binder_delete" ON storage.objects;
DROP POLICY IF EXISTS "map_overlays_select" ON storage.objects;
DROP POLICY IF EXISTS "map_overlays_insert" ON storage.objects;
DROP POLICY IF EXISTS "map_overlays_delete" ON storage.objects;
DROP POLICY IF EXISTS "avatars_select" ON storage.objects;
DROP POLICY IF EXISTS "avatars_insert" ON storage.objects;
DROP POLICY IF EXISTS "avatars_update" ON storage.objects;
DROP POLICY IF EXISTS "avatars_delete" ON storage.objects;

-- Mission Binder: Only scenario owners and collaborators can access files
CREATE POLICY "mission_binder_select" ON storage.objects
    FOR SELECT
    USING (
        bucket_id = 'mission-binder' AND
        EXISTS (
            SELECT 1 FROM public.mission_binder_files mbf
            JOIN public.scenarios s ON mbf.scenario_id = s.id
            LEFT JOIN public.scenario_collaborators sc ON s.id = sc.scenario_id AND sc.user_id = auth.uid()
            WHERE mbf.storage_path = storage.objects.name
            AND (s.owner_id = auth.uid() OR s.is_public = true OR sc.user_id IS NOT NULL)
        )
    );

CREATE POLICY "mission_binder_insert" ON storage.objects
    FOR INSERT
    WITH CHECK (
        bucket_id = 'mission-binder' AND
        auth.uid() IS NOT NULL
    );

CREATE POLICY "mission_binder_delete" ON storage.objects
    FOR DELETE
    USING (
        bucket_id = 'mission-binder' AND
        EXISTS (
            SELECT 1 FROM public.mission_binder_files mbf
            JOIN public.scenarios s ON mbf.scenario_id = s.id
            WHERE mbf.storage_path = storage.objects.name
            AND s.owner_id = auth.uid()
        )
    );

-- Map Overlays: Only slide owners and collaborators can access
CREATE POLICY "map_overlays_select" ON storage.objects
    FOR SELECT
    USING (
        bucket_id = 'map-overlays' AND
        (
            -- Check if user owns the scenario or is a collaborator
            EXISTS (
                SELECT 1 FROM public.slides sl
                JOIN public.scenarios s ON sl.scenario_id = s.id
                LEFT JOIN public.scenario_collaborators sc ON s.id = sc.scenario_id AND sc.user_id = auth.uid()
                WHERE storage.objects.name LIKE sl.id::text || '/%'
                AND (s.owner_id = auth.uid() OR s.is_public = true OR sc.user_id IS NOT NULL)
            )
        )
    );

CREATE POLICY "map_overlays_insert" ON storage.objects
    FOR INSERT
    WITH CHECK (
        bucket_id = 'map-overlays' AND
        auth.uid() IS NOT NULL
    );

CREATE POLICY "map_overlays_delete" ON storage.objects
    FOR DELETE
    USING (
        bucket_id = 'map-overlays' AND
        EXISTS (
            SELECT 1 FROM public.slides sl
            JOIN public.scenarios s ON sl.scenario_id = s.id
            WHERE storage.objects.name LIKE sl.id::text || '/%'
            AND s.owner_id = auth.uid()
        )
    );

-- Avatars: Users can only access their own avatars
CREATE POLICY "avatars_select" ON storage.objects
    FOR SELECT
    USING (
        bucket_id = 'avatars' AND
        storage.objects.name LIKE auth.uid()::text || '/%'
    );

CREATE POLICY "avatars_insert" ON storage.objects
    FOR INSERT
    WITH CHECK (
        bucket_id = 'avatars' AND
        storage.objects.name LIKE auth.uid()::text || '/%'
    );

CREATE POLICY "avatars_update" ON storage.objects
    FOR UPDATE
    USING (
        bucket_id = 'avatars' AND
        storage.objects.name LIKE auth.uid()::text || '/%'
    );

CREATE POLICY "avatars_delete" ON storage.objects
    FOR DELETE
    USING (
        bucket_id = 'avatars' AND
        storage.objects.name LIKE auth.uid()::text || '/%'
    );

-- ============================================================================
-- SECTION 2: RLS TOKEN VALIDATION FUNCTIONS (SECURITY DEFINER)
-- ============================================================================
-- These functions allow anonymous token validation without exposing all tokens

-- Function to validate a scenario share token and return scenario details if valid
CREATE OR REPLACE FUNCTION public.validate_share_token(p_token UUID)
RETURNS TABLE (
    scenario_id UUID,
    share_type TEXT,
    permissions TEXT,
    expires_at TIMESTAMPTZ,
    is_valid BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN QUERY
    SELECT
        ss.scenario_id,
        ss.share_type::TEXT,
        ss.permissions::TEXT,
        ss.expires_at,
        CASE
            WHEN ss.expires_at IS NULL OR ss.expires_at > NOW() THEN true
            ELSE false
        END AS is_valid
    FROM public.scenario_shares ss
    WHERE ss.share_token = p_token
    LIMIT 1;

    -- Return empty result if token not found
    IF NOT FOUND THEN
        RETURN;
    END IF;
END;
$$;

-- Function to validate a presenter channel code and return channel details if valid
CREATE OR REPLACE FUNCTION public.validate_presenter_channel(p_channel_code TEXT)
RETURNS TABLE (
    channel_id UUID,
    host_user_id UUID,
    scenario_id UUID,
    current_slide_index INTEGER,
    is_active BOOLEAN,
    is_valid BOOLEAN,
    requires_password BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN QUERY
    SELECT
        pc.id AS channel_id,
        pc.host_user_id,
        pc.scenario_id,
        pc.current_slide_index,
        pc.is_active,
        CASE
            WHEN pc.is_active = true AND (pc.expires_at IS NULL OR pc.expires_at > NOW()) THEN true
            ELSE false
        END AS is_valid,
        CASE
            WHEN pc.password_hash IS NOT NULL THEN true
            ELSE false
        END AS requires_password
    FROM public.presenter_channels pc
    WHERE pc.channel_code = p_channel_code
    LIMIT 1;

    -- Return empty result if channel not found
    IF NOT FOUND THEN
        RETURN;
    END IF;
END;
$$;

-- Function to join a presenter channel (validates and optionally checks password)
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

    -- Channel not active
    IF NOT v_channel.is_active THEN
        RETURN QUERY SELECT false, 'Channel is not active'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
        RETURN;
    END IF;

    -- Channel expired
    IF v_channel.expires_at IS NOT NULL AND v_channel.expires_at <= NOW() THEN
        RETURN QUERY SELECT false, 'Channel has expired'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER;
        RETURN;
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

-- Grant execute permissions on validation functions
GRANT EXECUTE ON FUNCTION public.validate_share_token(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_presenter_channel(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_presenter_channel(TEXT, TEXT) TO anon, authenticated;

-- ============================================================================
-- SECTION 3: RESTRICTED SELECT POLICIES FOR TOKENS/CHANNELS
-- ============================================================================
-- Replace permissive policies with owner-only SELECT

-- Drop the overly permissive scenario_shares SELECT policy
DROP POLICY IF EXISTS "Anyone can view share tokens for validation" ON public.scenario_shares;
DROP POLICY IF EXISTS "scenario_shares_view" ON public.scenario_shares;

-- New restricted policy: Only owners can list their share tokens
CREATE POLICY "scenario_shares_owner_select" ON public.scenario_shares
    FOR SELECT
    USING (auth.uid() = created_by);

-- Drop the overly permissive presenter_channels SELECT policy
DROP POLICY IF EXISTS "Anyone can view active presenter channels" ON public.presenter_channels;
DROP POLICY IF EXISTS "presenter_channels_view" ON public.presenter_channels;

-- New restricted policy: Only hosts can list their channels
CREATE POLICY "presenter_channels_host_select" ON public.presenter_channels
    FOR SELECT
    USING (auth.uid() = host_user_id);

-- ============================================================================
-- SECTION 4: FILE CONTENT TYPE VALIDATION TRIGGER
-- ============================================================================
-- Add a trigger to validate file metadata on insert to mission_binder_files

CREATE OR REPLACE FUNCTION public.validate_mission_binder_file()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    allowed_mimes TEXT[] := ARRAY[
        'application/pdf',
        'text/plain',
        'text/markdown',
        'text/x-markdown',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];
    allowed_extensions TEXT[] := ARRAY['pdf', 'txt', 'md', 'doc', 'docx'];
    file_extension TEXT;
BEGIN
    -- Extract extension from file_name
    file_extension := lower(split_part(NEW.file_name, '.', -1));

    -- Validate extension
    IF NOT file_extension = ANY(allowed_extensions) THEN
        RAISE EXCEPTION 'Invalid file extension: %. Allowed: %', file_extension, array_to_string(allowed_extensions, ', ');
    END IF;

    -- Validate MIME type (allow empty for browser compatibility)
    IF NEW.mime_type IS NOT NULL AND NEW.mime_type != '' AND NOT NEW.mime_type = ANY(allowed_mimes) THEN
        RAISE EXCEPTION 'Invalid MIME type: %. Allowed: %', NEW.mime_type, array_to_string(allowed_mimes, ', ');
    END IF;

    RETURN NEW;
END;
$$;

-- Create trigger (drop if exists first)
DROP TRIGGER IF EXISTS validate_mission_binder_file_trigger ON public.mission_binder_files;
CREATE TRIGGER validate_mission_binder_file_trigger
    BEFORE INSERT ON public.mission_binder_files
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_mission_binder_file();

-- ============================================================================
-- SECTION 5: COMMENTS AND DOCUMENTATION
-- ============================================================================

COMMENT ON FUNCTION public.validate_share_token IS 'Validates a scenario share token without exposing all tokens. Returns scenario access details if token is valid.';
COMMENT ON FUNCTION public.validate_presenter_channel IS 'Validates a presenter channel code without exposing all channels. Returns channel details if code is valid.';
COMMENT ON FUNCTION public.join_presenter_channel IS 'Validates and joins a presenter channel, optionally checking password. Returns success status and channel details.';
COMMENT ON FUNCTION public.validate_mission_binder_file IS 'Trigger function to validate file type on mission_binder_files insert.';
