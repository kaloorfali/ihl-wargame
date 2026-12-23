-- Ensure authenticated users can update their own profile even if direct REST
-- upsert policies drift in production.

DROP FUNCTION IF EXISTS public.update_current_user_profile(text, text);

CREATE OR REPLACE FUNCTION public.update_current_user_profile(
    p_display_name text DEFAULT NULL,
    p_avatar_url text DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_email text;
    v_profile public.profiles;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
    END IF;

    SELECT email
    INTO v_email
    FROM auth.users
    WHERE id = v_user_id;

    IF v_email IS NULL OR btrim(v_email) = '' THEN
        RAISE EXCEPTION 'Profile email is unavailable' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.profiles (
        id,
        email,
        display_name,
        avatar_url,
        updated_at
    )
    VALUES (
        v_user_id,
        v_email,
        NULLIF(btrim(p_display_name), ''),
        NULLIF(btrim(p_avatar_url), ''),
        NOW()
    )
    ON CONFLICT (id) DO UPDATE
    SET
        email = EXCLUDED.email,
        display_name = COALESCE(NULLIF(btrim(p_display_name), ''), public.profiles.display_name),
        avatar_url = COALESCE(NULLIF(btrim(p_avatar_url), ''), public.profiles.avatar_url),
        updated_at = NOW()
    RETURNING *
    INTO v_profile;

    RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.update_current_user_profile(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_current_user_profile(text, text) TO authenticated;

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;

CREATE POLICY "Users can view own profile" ON public.profiles
    FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON public.profiles
    FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can insert own profile" ON public.profiles
    FOR INSERT
    WITH CHECK (auth.uid() = id);
