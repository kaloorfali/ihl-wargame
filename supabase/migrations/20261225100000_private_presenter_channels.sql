-- Presenter channels: only the host may read the table, and everything sent live goes over
-- private Realtime topics whose names hold a secret token.
--
-- The token is 128 random bits. The host gets it with get_presenter_realtime_token, a viewer
-- from join_presenter_channel after the right password. It is replaced when the password
-- changes, so nobody who came in with an old password can follow along.
--
--   presenter:<token>:live    host -> viewers.  Read: viewers and host. Write: only the host.
--   presenter:<token>:room    everybody.        Read and write: viewers and host.
--   presenter:<token>:inbox   viewers -> host.  Read: only the host. Write: viewers and host.
--
-- The host shows its presence on "live" and the viewers show theirs on "room", so a viewer can
-- never pass for the host.
--
-- Can be run again without harm, also on a database that has drifted from these files.

-- ---------------------------------------------------------------------------
-- The table
-- ---------------------------------------------------------------------------

ALTER TABLE public.presenter_channels
    ADD COLUMN IF NOT EXISTS realtime_token TEXT NOT NULL DEFAULT encode(extensions.gen_random_bytes(16), 'hex');

CREATE UNIQUE INDEX IF NOT EXISTS presenter_channels_realtime_token_key
    ON public.presenter_channels (realtime_token);

COMMENT ON COLUMN public.presenter_channels.realtime_token IS
    'Secret part of the Realtime topic names. Given only to the host and to viewers who were let in.';

ALTER TABLE public.presenter_channels ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    v_policy RECORD;
BEGIN
    FOR v_policy IN
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'presenter_channels'
    LOOP
        EXECUTE format('DROP POLICY %I ON public.presenter_channels', v_policy.policyname);
    END LOOP;
END;
$$;

CREATE POLICY "Hosts can view own channels"
    ON public.presenter_channels
    FOR SELECT
    TO authenticated
    USING (host_user_id = (SELECT auth.uid()));

-- Everything else goes through the functions, which check the caller.
REVOKE ALL ON public.presenter_channels FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, channel_code, scenario_id, host_user_id, is_active, is_closed, current_slide_index, created_at, expires_at)
    ON public.presenter_channels TO authenticated;

-- ---------------------------------------------------------------------------
-- Functions for host and viewers
-- ---------------------------------------------------------------------------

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
    v_user_id UUID := auth.uid();
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    PERFORM public.validate_presenter_channel_code(p_channel_code);

    -- NULL takes the password away.
    IF p_password IS NOT NULL AND length(p_password) < 4 THEN
        RAISE EXCEPTION 'Password must be at least 4 characters';
    END IF;

    UPDATE public.presenter_channels
    SET
        password_hash = CASE WHEN p_password IS NULL THEN NULL ELSE crypt(p_password, gen_salt('bf')) END,
        realtime_token = encode(gen_random_bytes(16), 'hex')
    WHERE channel_code = p_channel_code
      AND host_user_id = v_user_id
      AND is_active = TRUE;

    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.set_channel_password(TEXT, TEXT) IS
    'Sets or removes the password of the caller''s own channel, and replaces its Realtime token.';

CREATE OR REPLACE FUNCTION public.get_presenter_realtime_token(
    p_channel_code TEXT
)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT pc.realtime_token
    FROM public.presenter_channels pc
    WHERE pc.channel_code = p_channel_code
      AND pc.host_user_id = auth.uid()
      AND pc.is_active = TRUE
      AND pc.is_closed IS NOT TRUE;
$$;

COMMENT ON FUNCTION public.get_presenter_realtime_token(TEXT) IS
    'Gives the host the Realtime token of its own open channel. NULL for everybody else.';

DROP FUNCTION IF EXISTS public.join_presenter_channel(TEXT, TEXT);

CREATE FUNCTION public.join_presenter_channel(
    p_channel_code TEXT,
    p_password TEXT DEFAULT NULL
)
RETURNS TABLE (
    success BOOLEAN,
    error_message TEXT,
    channel_id UUID,
    scenario_id UUID,
    current_slide_index INTEGER,
    realtime_token TEXT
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
        RETURN QUERY SELECT false, 'Channel not found'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER, NULL::TEXT;
        RETURN;
    END IF;

    IF v_channel.is_closed THEN
        RETURN QUERY SELECT false, 'This presentation has ended'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER, NULL::TEXT;
        RETURN;
    END IF;

    IF NOT v_channel.is_active THEN
        RETURN QUERY SELECT false, 'Channel is not active'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER, NULL::TEXT;
        RETURN;
    END IF;

    IF v_channel.expires_at IS NOT NULL AND v_channel.expires_at <= NOW() THEN
        UPDATE public.presenter_channels
        SET is_closed = TRUE, is_active = FALSE, closed_reason = COALESCE(closed_reason, 'expired')
        WHERE channel_code = p_channel_code;

        RETURN QUERY SELECT false, 'Channel has expired'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER, NULL::TEXT;
        RETURN;
    END IF;

    IF COALESCE(v_channel.host_last_seen_at, v_channel.created_at) <= NOW() - INTERVAL '30 minutes'
       OR v_channel.host_grace_started_at <= NOW() - INTERVAL '30 minutes' THEN
        UPDATE public.presenter_channels
        SET is_closed = TRUE, is_active = FALSE, closed_reason = COALESCE(closed_reason, 'host_timeout')
        WHERE channel_code = p_channel_code;

        RETURN QUERY SELECT false, 'This presentation has ended'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER, NULL::TEXT;
        RETURN;
    END IF;

    IF v_channel.last_empty_at IS NOT NULL THEN
        v_elapsed_seconds := EXTRACT(EPOCH FROM (NOW() - v_channel.last_empty_at));

        IF v_elapsed_seconds >= v_grace_period_seconds THEN
            UPDATE public.presenter_channels
            SET is_closed = TRUE, is_active = FALSE, closed_reason = COALESCE(closed_reason, 'empty_timeout')
            WHERE channel_code = p_channel_code;

            RETURN QUERY SELECT false, 'This presentation has ended'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER, NULL::TEXT;
            RETURN;
        END IF;
    END IF;

    IF v_channel.password_hash IS NOT NULL THEN
        IF p_password IS NULL THEN
            RETURN QUERY SELECT false, 'Password required'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER, NULL::TEXT;
            RETURN;
        END IF;

        IF v_channel.password_hash != crypt(p_password, v_channel.password_hash) THEN
            RETURN QUERY SELECT false, 'Invalid password'::TEXT, NULL::UUID, NULL::UUID, NULL::INTEGER, NULL::TEXT;
            RETURN;
        END IF;
    END IF;

    -- Only someone who may come in ends the wait for an empty room.
    UPDATE public.presenter_channels
    SET last_empty_at = NULL
    WHERE channel_code = p_channel_code
      AND last_empty_at IS NOT NULL;

    RETURN QUERY SELECT
        true,
        NULL::TEXT,
        v_channel.id,
        v_channel.scenario_id,
        v_channel.current_slide_index,
        v_channel.realtime_token;
END;
$$;

COMMENT ON FUNCTION public.join_presenter_channel(TEXT, TEXT) IS
    'Lets a viewer in, after the right password if there is one, and returns the Realtime token.';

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

    -- Every viewer asks for itself, so the answer is also yes when somebody else was first.
    RETURN FOUND OR EXISTS (
        SELECT 1
        FROM public.presenter_channels
        WHERE channel_code = p_channel_code
          AND is_closed = TRUE
    );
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

    IF auth.uid() IS NULL OR p_user_id IS DISTINCT FROM auth.uid() THEN
        RETURN FALSE;
    END IF;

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

-- Replaced by the functions above, or never used by the app. Two of them gave out who the host is.
DROP FUNCTION IF EXISTS public.validate_presenter_channel(TEXT);
DROP FUNCTION IF EXISTS public.get_channel_for_reconnection(TEXT, UUID);
DROP FUNCTION IF EXISTS public.verify_channel_password(TEXT, TEXT);
DROP FUNCTION IF EXISTS public.expire_presenter_empty_timeout(TEXT);

REVOKE ALL ON FUNCTION public.set_channel_password(TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_presenter_realtime_token(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.validate_persisted_channel(TEXT, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_presenter_channel(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_channel_password(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_presenter_realtime_token(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.validate_persisted_channel(TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_presenter_channel(TEXT, TEXT) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- Who may read and write on which topic
-- ---------------------------------------------------------------------------

-- Not a schema the REST API offers, so these can only be used by the policies below.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO anon, authenticated;

CREATE OR REPLACE FUNCTION private.presenter_topic(p_topic TEXT)
RETURNS TABLE (part TEXT, is_host BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        split_part(p_topic, ':', 3),
        COALESCE(pc.host_user_id = auth.uid(), FALSE)
    FROM public.presenter_channels pc
    WHERE p_topic ~ '^presenter:[0-9a-f]{32}:(live|room|inbox)$'
      AND pc.realtime_token = split_part(p_topic, ':', 2)
      AND pc.is_active = TRUE
      AND pc.is_closed IS NOT TRUE
      AND (pc.expires_at IS NULL OR pc.expires_at > NOW());
$$;

CREATE OR REPLACE FUNCTION private.can_send_to_presenter_topic(p_topic TEXT, p_extension TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT COALESCE((
        SELECT CASE t.part
            WHEN 'live' THEN t.is_host
            WHEN 'room' THEN TRUE
            ELSE p_extension = 'broadcast'
        END
        FROM private.presenter_topic(p_topic) t
        WHERE p_extension IN ('broadcast', 'presence')
    ), FALSE);
$$;

-- Realtime tests whether a client may send by inserting a row it then rolls back. Up to at
-- least version 2.90 it does so with RETURNING, and Postgres then asks for the right to read
-- that row too. Without the exception for the insert, nobody could write to the inbox without
-- also being able to listen to it. Listening is tested with a SELECT, so it stays closed.
CREATE OR REPLACE FUNCTION private.can_receive_from_presenter_topic(p_topic TEXT, p_extension TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT COALESCE((
        SELECT t.part <> 'inbox'
            OR t.is_host
            OR (p_extension = 'broadcast' AND current_query() ~* '^\s*insert\s')
        FROM private.presenter_topic(p_topic) t
        WHERE p_extension IN ('broadcast', 'presence')
    ), FALSE);
$$;

REVOKE ALL ON FUNCTION private.presenter_topic(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.can_send_to_presenter_topic(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.can_receive_from_presenter_topic(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.can_send_to_presenter_topic(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION private.can_receive_from_presenter_topic(TEXT, TEXT) TO anon, authenticated;

DO $$
BEGIN
    IF to_regclass('realtime.messages') IS NULL OR to_regprocedure('realtime.topic()') IS NULL THEN
        RAISE WARNING 'Realtime has not set up its tables yet. Presenter mode and live updates from AI assistants will not work until this file has been run again with Realtime started.';
        RETURN;
    END IF;

    DROP POLICY IF EXISTS "Presenter topics can be received" ON realtime.messages;
    CREATE POLICY "Presenter topics can be received"
        ON realtime.messages
        FOR SELECT
        TO anon, authenticated
        USING (private.can_receive_from_presenter_topic((SELECT realtime.topic()), extension));

    DROP POLICY IF EXISTS "Presenter topics can be sent to" ON realtime.messages;
    CREATE POLICY "Presenter topics can be sent to"
        ON realtime.messages
        FOR INSERT
        TO anon, authenticated
        WITH CHECK (private.can_send_to_presenter_topic((SELECT realtime.topic()), extension));

    -- The MCP server tells the owner's open windows about changes to a cloud save.
    -- It sends with the service role, which needs no policy.
    DROP POLICY IF EXISTS "Users can receive news of their own cloud saves" ON realtime.messages;
    CREATE POLICY "Users can receive news of their own cloud saves"
        ON realtime.messages
        FOR SELECT
        TO authenticated
        USING (
            extension = 'broadcast'
            AND starts_with((SELECT realtime.topic()), 'mcp-cloud:' || (SELECT auth.uid())::TEXT || ':')
        );
END;
$$;

NOTIFY pgrst, 'reload schema';
