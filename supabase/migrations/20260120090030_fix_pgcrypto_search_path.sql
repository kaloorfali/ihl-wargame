-- Fix set_channel_password function to include extensions schema in search_path
-- This ensures pgcrypto functions (gen_salt, crypt) are accessible

CREATE OR REPLACE FUNCTION public.set_channel_password(
    p_channel_code TEXT,
    p_password TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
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

-- Also fix verify_channel_password function
CREATE OR REPLACE FUNCTION public.verify_channel_password(
    p_channel_code TEXT,
    p_password TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_stored_hash TEXT;
BEGIN
    -- Get the stored password hash
    SELECT password_hash INTO v_stored_hash
    FROM presenter_channels
    WHERE channel_code = p_channel_code
    AND is_active = TRUE;

    -- If no channel found or no password set, return false
    IF v_stored_hash IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Verify the password using crypt
    RETURN v_stored_hash = crypt(p_password, v_stored_hash);
END;
$$;
