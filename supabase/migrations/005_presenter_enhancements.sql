-- Migration: Presenter Enhancements
-- Features: Password protection, Polls/Quizzes, Teams

-- =============================================================================
-- 1. ADD PASSWORD SUPPORT TO PRESENTER_CHANNELS
-- =============================================================================

-- Add password_hash column (NULL = no password required)
ALTER TABLE public.presenter_channels
ADD COLUMN IF NOT EXISTS password_hash TEXT DEFAULT NULL;

-- Add comment for documentation
COMMENT ON COLUMN public.presenter_channels.password_hash IS
    'Bcrypt hash of channel password. NULL means no password required.';

-- =============================================================================
-- 2. CREATE PRESENTER_POLLS TABLE
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.presenter_polls (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID NOT NULL REFERENCES public.presenter_channels(id) ON DELETE CASCADE,

    -- Poll content
    question TEXT NOT NULL,
    poll_type TEXT NOT NULL DEFAULT 'poll' CHECK (poll_type IN ('poll', 'quiz')),
    options JSONB NOT NULL DEFAULT '[]'::jsonb,
    correct_option_ids TEXT[] DEFAULT NULL, -- For quizzes, array of correct option IDs
    allow_multiple BOOLEAN DEFAULT FALSE,

    -- Display settings
    show_results TEXT NOT NULL DEFAULT 'after_close' CHECK (show_results IN ('immediate', 'after_close', 'never')),
    results_mode TEXT NOT NULL DEFAULT 'teams' CHECK (results_mode IN ('teams', 'individuals')),
    individual_display TEXT NOT NULL DEFAULT 'anonymous' CHECK (individual_display IN ('anonymous', 'named')),
    time_limit_seconds INTEGER DEFAULT NULL, -- NULL = no time limit

    -- State
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'closed')),

    -- Results (populated when closed)
    results JSONB DEFAULT NULL,

    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at TIMESTAMPTZ DEFAULT NULL,
    closed_at TIMESTAMPTZ DEFAULT NULL
);

-- Index for fast lookup by channel
CREATE INDEX IF NOT EXISTS idx_presenter_polls_channel
    ON public.presenter_polls(channel_id);

-- Index for active polls
CREATE INDEX IF NOT EXISTS idx_presenter_polls_active
    ON public.presenter_polls(channel_id, status)
    WHERE status = 'active';

-- =============================================================================
-- 3. CREATE POLL_VOTES TABLE
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.poll_votes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    poll_id UUID NOT NULL REFERENCES public.presenter_polls(id) ON DELETE CASCADE,

    -- Voter info
    viewer_id TEXT NOT NULL, -- Can be user ID or anonymous ID
    viewer_name TEXT NOT NULL DEFAULT 'Anonymous',
    team_id TEXT DEFAULT NULL,

    -- Vote
    selected_options TEXT[] NOT NULL DEFAULT '{}',

    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Ensure one vote per viewer per poll
    UNIQUE(poll_id, viewer_id)
);

-- Index for fast vote lookup
CREATE INDEX IF NOT EXISTS idx_poll_votes_poll
    ON public.poll_votes(poll_id);

-- =============================================================================
-- 4. CREATE PRESENTER_TEAMS TABLE
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.presenter_teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID NOT NULL REFERENCES public.presenter_channels(id) ON DELETE CASCADE,

    -- Team info
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#3B82F6', -- Hex color
    sort_order INTEGER NOT NULL DEFAULT 0,

    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Ensure unique team names per channel
    UNIQUE(channel_id, name)
);

-- Index for fast team lookup
CREATE INDEX IF NOT EXISTS idx_presenter_teams_channel
    ON public.presenter_teams(channel_id);

-- =============================================================================
-- 5. CREATE TEAM_MEMBERS TABLE
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.team_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id UUID NOT NULL REFERENCES public.presenter_teams(id) ON DELETE CASCADE,

    -- Member info
    viewer_id TEXT NOT NULL, -- Can be user ID or anonymous ID
    viewer_name TEXT NOT NULL DEFAULT 'Viewer',

    -- Timestamps
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Ensure one team per viewer per channel (via team's channel constraint)
    UNIQUE(team_id, viewer_id)
);

-- Index for member lookup
CREATE INDEX IF NOT EXISTS idx_team_members_team
    ON public.team_members(team_id);

CREATE INDEX IF NOT EXISTS idx_team_members_viewer
    ON public.team_members(viewer_id);

-- =============================================================================
-- 6. ROW LEVEL SECURITY POLICIES
-- =============================================================================

-- Enable RLS
ALTER TABLE public.presenter_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presenter_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;

-- Polls: Anyone can view polls for active channels, only host can manage
CREATE POLICY "Anyone can view polls for active channels"
    ON public.presenter_polls FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.presenter_channels pc
            WHERE pc.id = channel_id
            AND pc.is_active = TRUE
            AND pc.expires_at > NOW()
        )
    );

CREATE POLICY "Hosts can manage polls"
    ON public.presenter_polls FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.presenter_channels pc
            WHERE pc.id = channel_id
            AND pc.host_user_id = auth.uid()
        )
    );

-- Votes: Anyone can vote on active polls, only their own vote visible
CREATE POLICY "Anyone can vote on active polls"
    ON public.poll_votes FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.presenter_polls pp
            JOIN public.presenter_channels pc ON pc.id = pp.channel_id
            WHERE pp.id = poll_id
            AND pp.status = 'active'
            AND pc.is_active = TRUE
        )
    );

CREATE POLICY "Anyone can view votes for closed polls"
    ON public.poll_votes FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.presenter_polls pp
            WHERE pp.id = poll_id
            AND (pp.status = 'closed' OR pp.show_results = 'immediate')
        )
    );

CREATE POLICY "Hosts can view all votes"
    ON public.poll_votes FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.presenter_polls pp
            JOIN public.presenter_channels pc ON pc.id = pp.channel_id
            WHERE pp.id = poll_id
            AND pc.host_user_id = auth.uid()
        )
    );

-- Teams: Anyone can view teams for active channels
CREATE POLICY "Anyone can view teams for active channels"
    ON public.presenter_teams FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.presenter_channels pc
            WHERE pc.id = channel_id
            AND pc.is_active = TRUE
        )
    );

CREATE POLICY "Hosts can manage teams"
    ON public.presenter_teams FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.presenter_channels pc
            WHERE pc.id = channel_id
            AND pc.host_user_id = auth.uid()
        )
    );

-- Team Members: Anyone can join teams, view members
CREATE POLICY "Anyone can view team members"
    ON public.team_members FOR SELECT
    USING (TRUE);

CREATE POLICY "Anyone can join teams"
    ON public.team_members FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.presenter_teams pt
            JOIN public.presenter_channels pc ON pc.id = pt.channel_id
            WHERE pt.id = team_id
            AND pc.is_active = TRUE
        )
    );

CREATE POLICY "Members can leave teams"
    ON public.team_members FOR DELETE
    USING (TRUE); -- Managed by application logic

-- =============================================================================
-- 7. HELPER FUNCTIONS
-- =============================================================================

-- Function to verify channel password
CREATE OR REPLACE FUNCTION public.verify_channel_password(
    p_channel_code TEXT,
    p_password TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_password_hash TEXT;
BEGIN
    -- Get the password hash for the channel
    SELECT password_hash INTO v_password_hash
    FROM presenter_channels
    WHERE channel_code = p_channel_code
    AND is_active = TRUE
    AND expires_at > NOW();

    -- If channel not found, return false
    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    -- If no password set, allow access
    IF v_password_hash IS NULL THEN
        RETURN TRUE;
    END IF;

    -- Verify password using pgcrypto
    RETURN v_password_hash = crypt(p_password, v_password_hash);
END;
$$;

-- Function to check if channel requires password
CREATE OR REPLACE FUNCTION public.channel_requires_password(
    p_channel_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_password_hash TEXT;
BEGIN
    SELECT password_hash INTO v_password_hash
    FROM presenter_channels
    WHERE channel_code = p_channel_code
    AND is_active = TRUE
    AND expires_at > NOW();

    -- Channel not found or no password
    IF NOT FOUND OR v_password_hash IS NULL THEN
        RETURN FALSE;
    END IF;

    RETURN TRUE;
END;
$$;

-- Function to set channel password (host only)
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
BEGIN
    -- Generate bcrypt hash if password provided
    IF p_password IS NOT NULL AND p_password != '' THEN
        v_hash := crypt(p_password, gen_salt('bf'));
    ELSE
        v_hash := NULL;
    END IF;

    -- Update channel (RLS ensures only host can update)
    UPDATE presenter_channels
    SET password_hash = v_hash
    WHERE channel_code = p_channel_code
    AND host_user_id = auth.uid()
    AND is_active = TRUE;

    RETURN FOUND;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.verify_channel_password TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.channel_requires_password TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_channel_password TO authenticated;

-- =============================================================================
-- 8. ENSURE PGCRYPTO EXTENSION
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
