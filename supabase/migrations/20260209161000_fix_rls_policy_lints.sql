-- Migration: Fix Supabase RLS lints (auth initplan + multiple permissive policies)
-- Date: 2026-02-09
--
-- Goals:
-- 1) Replace direct auth.uid() policy calls with (select auth.uid()) to avoid per-row initplan re-evaluation.
-- 2) Remove overlapping permissive policies for the same table/action by consolidating SELECT rules and
--    splitting owner/host "manage" policies into explicit INSERT/UPDATE/DELETE policies.

-- =============================================================================
-- DROP EXISTING POLICIES (linted + superseded)
-- =============================================================================

-- profiles
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;

-- user preferences / custom definitions
DROP POLICY IF EXISTS "Users can manage own preferences" ON public.user_preferences;
DROP POLICY IF EXISTS "Users can manage own unit definitions" ON public.custom_unit_definitions;
DROP POLICY IF EXISTS "Users can manage own faction definitions" ON public.custom_faction_definitions;

-- scenarios
DROP POLICY IF EXISTS "Users can view own scenarios" ON public.scenarios;
DROP POLICY IF EXISTS "Users can view public scenarios" ON public.scenarios;
DROP POLICY IF EXISTS "Users can view scenarios they collaborate on" ON public.scenarios;
DROP POLICY IF EXISTS "Users can insert own scenarios" ON public.scenarios;
DROP POLICY IF EXISTS "Users can update own scenarios" ON public.scenarios;
DROP POLICY IF EXISTS "Users can delete own scenarios" ON public.scenarios;
DROP POLICY IF EXISTS "Collaborators can update shared scenarios" ON public.scenarios;
DROP POLICY IF EXISTS "Users can view accessible scenarios" ON public.scenarios;
DROP POLICY IF EXISTS "Users can update accessible scenarios" ON public.scenarios;

-- slides
DROP POLICY IF EXISTS "Users can view slides of accessible scenarios" ON public.slides;
DROP POLICY IF EXISTS "Users can insert slides to own scenarios" ON public.slides;
DROP POLICY IF EXISTS "Users can update slides of own scenarios" ON public.slides;
DROP POLICY IF EXISTS "Users can delete slides of own scenarios" ON public.slides;
DROP POLICY IF EXISTS "Collaborators can manage slides" ON public.slides;
DROP POLICY IF EXISTS "Users can insert editable slides" ON public.slides;
DROP POLICY IF EXISTS "Users can update editable slides" ON public.slides;
DROP POLICY IF EXISTS "Users can delete editable slides" ON public.slides;

-- map tables
DROP POLICY IF EXISTS "Users can view map units" ON public.map_units;
DROP POLICY IF EXISTS "Users can insert map units" ON public.map_units;
DROP POLICY IF EXISTS "Users can update map units" ON public.map_units;
DROP POLICY IF EXISTS "Users can delete map units" ON public.map_units;

DROP POLICY IF EXISTS "Users can view map arrows" ON public.map_arrows;
DROP POLICY IF EXISTS "Users can insert map arrows" ON public.map_arrows;
DROP POLICY IF EXISTS "Users can update map arrows" ON public.map_arrows;
DROP POLICY IF EXISTS "Users can delete map arrows" ON public.map_arrows;

DROP POLICY IF EXISTS "Users can view map zones" ON public.map_zones;
DROP POLICY IF EXISTS "Users can insert map zones" ON public.map_zones;
DROP POLICY IF EXISTS "Users can update map zones" ON public.map_zones;
DROP POLICY IF EXISTS "Users can delete map zones" ON public.map_zones;

DROP POLICY IF EXISTS "Users can view map annotations" ON public.map_annotations;
DROP POLICY IF EXISTS "Users can insert map annotations" ON public.map_annotations;
DROP POLICY IF EXISTS "Users can update map annotations" ON public.map_annotations;
DROP POLICY IF EXISTS "Users can delete map annotations" ON public.map_annotations;

DROP POLICY IF EXISTS "Users can view map rulers" ON public.map_rulers;
DROP POLICY IF EXISTS "Users can insert map rulers" ON public.map_rulers;
DROP POLICY IF EXISTS "Users can update map rulers" ON public.map_rulers;
DROP POLICY IF EXISTS "Users can delete map rulers" ON public.map_rulers;

DROP POLICY IF EXISTS "Users can view map drawings" ON public.map_drawings;
DROP POLICY IF EXISTS "Users can insert map drawings" ON public.map_drawings;
DROP POLICY IF EXISTS "Users can update map drawings" ON public.map_drawings;
DROP POLICY IF EXISTS "Users can delete map drawings" ON public.map_drawings;

DROP POLICY IF EXISTS "Users can view map overlays" ON public.map_overlays;
DROP POLICY IF EXISTS "Users can insert map overlays" ON public.map_overlays;
DROP POLICY IF EXISTS "Users can update map overlays" ON public.map_overlays;
DROP POLICY IF EXISTS "Users can delete map overlays" ON public.map_overlays;

-- mission binder
DROP POLICY IF EXISTS "Users can view mission binder files" ON public.mission_binder_files;
DROP POLICY IF EXISTS "Users can manage own scenario binder files" ON public.mission_binder_files;
DROP POLICY IF EXISTS "Users can insert own scenario binder files" ON public.mission_binder_files;
DROP POLICY IF EXISTS "Users can update own scenario binder files" ON public.mission_binder_files;
DROP POLICY IF EXISTS "Users can delete own scenario binder files" ON public.mission_binder_files;

-- scenario shares
DROP POLICY IF EXISTS "Owners can manage scenario shares" ON public.scenario_shares;
DROP POLICY IF EXISTS "scenario_shares_owner_select" ON public.scenario_shares;
DROP POLICY IF EXISTS "Owners can insert scenario shares" ON public.scenario_shares;
DROP POLICY IF EXISTS "Owners can update scenario shares" ON public.scenario_shares;
DROP POLICY IF EXISTS "Owners can delete scenario shares" ON public.scenario_shares;

-- scenario collaborators
DROP POLICY IF EXISTS "Users can view own collaborations" ON public.scenario_collaborators;
DROP POLICY IF EXISTS "Owners can manage collaborators" ON public.scenario_collaborators;
DROP POLICY IF EXISTS "Users can view accessible collaborations" ON public.scenario_collaborators;
DROP POLICY IF EXISTS "Owners can insert collaborators" ON public.scenario_collaborators;
DROP POLICY IF EXISTS "Owners can update collaborators" ON public.scenario_collaborators;
DROP POLICY IF EXISTS "Owners can delete collaborators" ON public.scenario_collaborators;

-- presenter channels
DROP POLICY IF EXISTS "Anyone can view active channels" ON public.presenter_channels;
DROP POLICY IF EXISTS "Hosts can manage own channels" ON public.presenter_channels;
DROP POLICY IF EXISTS "presenter_channels_host_select" ON public.presenter_channels;
DROP POLICY IF EXISTS "Users can view active channels or own channels" ON public.presenter_channels;
DROP POLICY IF EXISTS "Hosts can insert own channels" ON public.presenter_channels;
DROP POLICY IF EXISTS "Hosts can update own channels" ON public.presenter_channels;
DROP POLICY IF EXISTS "Hosts can delete own channels" ON public.presenter_channels;

-- presenter polls
DROP POLICY IF EXISTS "Anyone can view polls for active channels" ON public.presenter_polls;
DROP POLICY IF EXISTS "Hosts can manage polls" ON public.presenter_polls;
DROP POLICY IF EXISTS "Users can view polls for active channels or as host" ON public.presenter_polls;
DROP POLICY IF EXISTS "Hosts can insert polls" ON public.presenter_polls;
DROP POLICY IF EXISTS "Hosts can update polls" ON public.presenter_polls;
DROP POLICY IF EXISTS "Hosts can delete polls" ON public.presenter_polls;

-- poll votes
DROP POLICY IF EXISTS "Anyone can vote on active polls" ON public.poll_votes;
DROP POLICY IF EXISTS "Anyone can view votes for closed polls" ON public.poll_votes;
DROP POLICY IF EXISTS "Hosts can view all votes" ON public.poll_votes;
DROP POLICY IF EXISTS "Users can view votes for closed polls or as host" ON public.poll_votes;

-- presenter teams
DROP POLICY IF EXISTS "Anyone can view teams for active channels" ON public.presenter_teams;
DROP POLICY IF EXISTS "Hosts can manage teams" ON public.presenter_teams;
DROP POLICY IF EXISTS "Users can view teams for active channels or as host" ON public.presenter_teams;
DROP POLICY IF EXISTS "Hosts can insert teams" ON public.presenter_teams;
DROP POLICY IF EXISTS "Hosts can update teams" ON public.presenter_teams;
DROP POLICY IF EXISTS "Hosts can delete teams" ON public.presenter_teams;

-- api security + rate limiting
DROP POLICY IF EXISTS "Users can view own usage logs" ON public.api_usage_log;
DROP POLICY IF EXISTS "Users can insert own usage logs" ON public.api_usage_log;
DROP POLICY IF EXISTS "Users can view own rate limits" ON public.rate_limit_config;
DROP POLICY IF EXISTS "Users can view own rate limit counters" ON public.rate_limit_counter;

-- =============================================================================
-- RECREATE POLICIES WITH WRAPPED auth.uid() + CONSOLIDATED ACTION RULES
-- =============================================================================

-- PROFILES
CREATE POLICY "Users can view own profile" ON public.profiles
    FOR SELECT USING ((SELECT auth.uid()) = id);

CREATE POLICY "Users can update own profile" ON public.profiles
    FOR UPDATE USING ((SELECT auth.uid()) = id)
    WITH CHECK ((SELECT auth.uid()) = id);

CREATE POLICY "Users can insert own profile" ON public.profiles
    FOR INSERT WITH CHECK ((SELECT auth.uid()) = id);

-- USER PREFERENCES / CUSTOM DEFINITIONS
CREATE POLICY "Users can manage own preferences" ON public.user_preferences
    FOR ALL USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can manage own unit definitions" ON public.custom_unit_definitions
    FOR ALL USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can manage own faction definitions" ON public.custom_faction_definitions
    FOR ALL USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

-- SCENARIOS (single SELECT policy + single UPDATE policy)
CREATE POLICY "Users can view accessible scenarios" ON public.scenarios
    FOR SELECT USING (
        (SELECT auth.uid()) = owner_id
        OR is_public = TRUE
        OR EXISTS (
            SELECT 1
            FROM public.scenario_collaborators sc
            WHERE sc.scenario_id = scenarios.id
              AND sc.user_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Users can insert own scenarios" ON public.scenarios
    FOR INSERT WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY "Users can update accessible scenarios" ON public.scenarios
    FOR UPDATE USING (
        (SELECT auth.uid()) = owner_id
        OR EXISTS (
            SELECT 1
            FROM public.scenario_collaborators sc
            WHERE sc.scenario_id = scenarios.id
              AND sc.user_id = (SELECT auth.uid())
              AND sc.permission = 'EDIT'
        )
    )
    WITH CHECK (
        (SELECT auth.uid()) = owner_id
        OR EXISTS (
            SELECT 1
            FROM public.scenario_collaborators sc
            WHERE sc.scenario_id = scenarios.id
              AND sc.user_id = (SELECT auth.uid())
              AND sc.permission = 'EDIT'
        )
    );

CREATE POLICY "Users can delete own scenarios" ON public.scenarios
    FOR DELETE USING ((SELECT auth.uid()) = owner_id);

-- SLIDES (avoid overlap with old collaborator FOR ALL policy)
CREATE POLICY "Users can view slides of accessible scenarios" ON public.slides
    FOR SELECT USING (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            WHERE s.id = slides.scenario_id
              AND (
                  s.owner_id = (SELECT auth.uid())
                  OR s.is_public = TRUE
                  OR EXISTS (
                      SELECT 1
                      FROM public.scenario_collaborators sc
                      WHERE sc.scenario_id = s.id
                        AND sc.user_id = (SELECT auth.uid())
                  )
              )
        )
    );

CREATE POLICY "Users can insert editable slides" ON public.slides
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            LEFT JOIN public.scenario_collaborators sc
              ON sc.scenario_id = s.id
             AND sc.user_id = (SELECT auth.uid())
            WHERE s.id = slides.scenario_id
              AND (
                  s.owner_id = (SELECT auth.uid())
                  OR sc.permission = 'EDIT'
              )
        )
    );

CREATE POLICY "Users can update editable slides" ON public.slides
    FOR UPDATE USING (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            LEFT JOIN public.scenario_collaborators sc
              ON sc.scenario_id = s.id
             AND sc.user_id = (SELECT auth.uid())
            WHERE s.id = slides.scenario_id
              AND (
                  s.owner_id = (SELECT auth.uid())
                  OR sc.permission = 'EDIT'
              )
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            LEFT JOIN public.scenario_collaborators sc
              ON sc.scenario_id = s.id
             AND sc.user_id = (SELECT auth.uid())
            WHERE s.id = slides.scenario_id
              AND (
                  s.owner_id = (SELECT auth.uid())
                  OR sc.permission = 'EDIT'
              )
        )
    );

CREATE POLICY "Users can delete editable slides" ON public.slides
    FOR DELETE USING (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            LEFT JOIN public.scenario_collaborators sc
              ON sc.scenario_id = s.id
             AND sc.user_id = (SELECT auth.uid())
            WHERE s.id = slides.scenario_id
              AND (
                  s.owner_id = (SELECT auth.uid())
                  OR sc.permission = 'EDIT'
              )
        )
    );

-- MAP UNITS
CREATE POLICY "Users can view map units" ON public.map_units
    FOR SELECT USING (check_slide_access(slide_id, (SELECT auth.uid()), FALSE));

CREATE POLICY "Users can insert map units" ON public.map_units
    FOR INSERT WITH CHECK (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

CREATE POLICY "Users can update map units" ON public.map_units
    FOR UPDATE USING (check_slide_access(slide_id, (SELECT auth.uid()), TRUE))
    WITH CHECK (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

CREATE POLICY "Users can delete map units" ON public.map_units
    FOR DELETE USING (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

-- MAP ARROWS
CREATE POLICY "Users can view map arrows" ON public.map_arrows
    FOR SELECT USING (check_slide_access(slide_id, (SELECT auth.uid()), FALSE));

CREATE POLICY "Users can insert map arrows" ON public.map_arrows
    FOR INSERT WITH CHECK (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

CREATE POLICY "Users can update map arrows" ON public.map_arrows
    FOR UPDATE USING (check_slide_access(slide_id, (SELECT auth.uid()), TRUE))
    WITH CHECK (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

CREATE POLICY "Users can delete map arrows" ON public.map_arrows
    FOR DELETE USING (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

-- MAP ZONES
CREATE POLICY "Users can view map zones" ON public.map_zones
    FOR SELECT USING (check_slide_access(slide_id, (SELECT auth.uid()), FALSE));

CREATE POLICY "Users can insert map zones" ON public.map_zones
    FOR INSERT WITH CHECK (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

CREATE POLICY "Users can update map zones" ON public.map_zones
    FOR UPDATE USING (check_slide_access(slide_id, (SELECT auth.uid()), TRUE))
    WITH CHECK (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

CREATE POLICY "Users can delete map zones" ON public.map_zones
    FOR DELETE USING (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

-- MAP ANNOTATIONS
CREATE POLICY "Users can view map annotations" ON public.map_annotations
    FOR SELECT USING (check_slide_access(slide_id, (SELECT auth.uid()), FALSE));

CREATE POLICY "Users can insert map annotations" ON public.map_annotations
    FOR INSERT WITH CHECK (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

CREATE POLICY "Users can update map annotations" ON public.map_annotations
    FOR UPDATE USING (check_slide_access(slide_id, (SELECT auth.uid()), TRUE))
    WITH CHECK (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

CREATE POLICY "Users can delete map annotations" ON public.map_annotations
    FOR DELETE USING (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

-- MAP RULERS
CREATE POLICY "Users can view map rulers" ON public.map_rulers
    FOR SELECT USING (check_slide_access(slide_id, (SELECT auth.uid()), FALSE));

CREATE POLICY "Users can insert map rulers" ON public.map_rulers
    FOR INSERT WITH CHECK (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

CREATE POLICY "Users can update map rulers" ON public.map_rulers
    FOR UPDATE USING (check_slide_access(slide_id, (SELECT auth.uid()), TRUE))
    WITH CHECK (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

CREATE POLICY "Users can delete map rulers" ON public.map_rulers
    FOR DELETE USING (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

-- MAP DRAWINGS
CREATE POLICY "Users can view map drawings" ON public.map_drawings
    FOR SELECT USING (check_slide_access(slide_id, (SELECT auth.uid()), FALSE));

CREATE POLICY "Users can insert map drawings" ON public.map_drawings
    FOR INSERT WITH CHECK (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

CREATE POLICY "Users can update map drawings" ON public.map_drawings
    FOR UPDATE USING (check_slide_access(slide_id, (SELECT auth.uid()), TRUE))
    WITH CHECK (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

CREATE POLICY "Users can delete map drawings" ON public.map_drawings
    FOR DELETE USING (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

-- MAP OVERLAYS
CREATE POLICY "Users can view map overlays" ON public.map_overlays
    FOR SELECT USING (check_slide_access(slide_id, (SELECT auth.uid()), FALSE));

CREATE POLICY "Users can insert map overlays" ON public.map_overlays
    FOR INSERT WITH CHECK (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

CREATE POLICY "Users can update map overlays" ON public.map_overlays
    FOR UPDATE USING (check_slide_access(slide_id, (SELECT auth.uid()), TRUE))
    WITH CHECK (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

CREATE POLICY "Users can delete map overlays" ON public.map_overlays
    FOR DELETE USING (check_slide_access(slide_id, (SELECT auth.uid()), TRUE));

-- MISSION BINDER FILES
CREATE POLICY "Users can view mission binder files" ON public.mission_binder_files
    FOR SELECT USING (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            WHERE s.id = mission_binder_files.scenario_id
              AND (
                  s.owner_id = (SELECT auth.uid())
                  OR s.is_public = TRUE
                  OR EXISTS (
                      SELECT 1
                      FROM public.scenario_collaborators sc
                      WHERE sc.scenario_id = s.id
                        AND sc.user_id = (SELECT auth.uid())
                  )
              )
        )
    );

CREATE POLICY "Users can insert own scenario binder files" ON public.mission_binder_files
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            WHERE s.id = mission_binder_files.scenario_id
              AND s.owner_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Users can update own scenario binder files" ON public.mission_binder_files
    FOR UPDATE USING (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            WHERE s.id = mission_binder_files.scenario_id
              AND s.owner_id = (SELECT auth.uid())
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            WHERE s.id = mission_binder_files.scenario_id
              AND s.owner_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Users can delete own scenario binder files" ON public.mission_binder_files
    FOR DELETE USING (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            WHERE s.id = mission_binder_files.scenario_id
              AND s.owner_id = (SELECT auth.uid())
        )
    );

-- SCENARIO SHARES
CREATE POLICY "scenario_shares_owner_select" ON public.scenario_shares
    FOR SELECT USING ((SELECT auth.uid()) = created_by);

CREATE POLICY "Owners can insert scenario shares" ON public.scenario_shares
    FOR INSERT WITH CHECK ((SELECT auth.uid()) = created_by);

CREATE POLICY "Owners can update scenario shares" ON public.scenario_shares
    FOR UPDATE USING ((SELECT auth.uid()) = created_by)
    WITH CHECK ((SELECT auth.uid()) = created_by);

CREATE POLICY "Owners can delete scenario shares" ON public.scenario_shares
    FOR DELETE USING ((SELECT auth.uid()) = created_by);

-- SCENARIO COLLABORATORS
CREATE POLICY "Users can view accessible collaborations" ON public.scenario_collaborators
    FOR SELECT USING (
        (SELECT auth.uid()) = user_id
        OR EXISTS (
            SELECT 1
            FROM public.scenarios s
            WHERE s.id = scenario_collaborators.scenario_id
              AND s.owner_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Owners can insert collaborators" ON public.scenario_collaborators
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            WHERE s.id = scenario_collaborators.scenario_id
              AND s.owner_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Owners can update collaborators" ON public.scenario_collaborators
    FOR UPDATE USING (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            WHERE s.id = scenario_collaborators.scenario_id
              AND s.owner_id = (SELECT auth.uid())
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            WHERE s.id = scenario_collaborators.scenario_id
              AND s.owner_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Owners can delete collaborators" ON public.scenario_collaborators
    FOR DELETE USING (
        EXISTS (
            SELECT 1
            FROM public.scenarios s
            WHERE s.id = scenario_collaborators.scenario_id
              AND s.owner_id = (SELECT auth.uid())
        )
    );

-- PRESENTER CHANNELS
CREATE POLICY "Users can view active channels or own channels" ON public.presenter_channels
    FOR SELECT USING (
        (is_active = TRUE AND expires_at > NOW())
        OR host_user_id = (SELECT auth.uid())
    );

CREATE POLICY "Hosts can insert own channels" ON public.presenter_channels
    FOR INSERT WITH CHECK (host_user_id = (SELECT auth.uid()));

CREATE POLICY "Hosts can update own channels" ON public.presenter_channels
    FOR UPDATE USING (host_user_id = (SELECT auth.uid()))
    WITH CHECK (host_user_id = (SELECT auth.uid()));

CREATE POLICY "Hosts can delete own channels" ON public.presenter_channels
    FOR DELETE USING (host_user_id = (SELECT auth.uid()));

-- PRESENTER POLLS
CREATE POLICY "Users can view polls for active channels or as host" ON public.presenter_polls
    FOR SELECT USING (
        EXISTS (
            SELECT 1
            FROM public.presenter_channels pc
            WHERE pc.id = channel_id
              AND pc.is_active = TRUE
              AND pc.expires_at > NOW()
        )
        OR EXISTS (
            SELECT 1
            FROM public.presenter_channels pc
            WHERE pc.id = channel_id
              AND pc.host_user_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Hosts can insert polls" ON public.presenter_polls
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.presenter_channels pc
            WHERE pc.id = channel_id
              AND pc.host_user_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Hosts can update polls" ON public.presenter_polls
    FOR UPDATE USING (
        EXISTS (
            SELECT 1
            FROM public.presenter_channels pc
            WHERE pc.id = channel_id
              AND pc.host_user_id = (SELECT auth.uid())
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.presenter_channels pc
            WHERE pc.id = channel_id
              AND pc.host_user_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Hosts can delete polls" ON public.presenter_polls
    FOR DELETE USING (
        EXISTS (
            SELECT 1
            FROM public.presenter_channels pc
            WHERE pc.id = channel_id
              AND pc.host_user_id = (SELECT auth.uid())
        )
    );

-- POLL VOTES
CREATE POLICY "Anyone can vote on active polls" ON public.poll_votes
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.presenter_polls pp
            JOIN public.presenter_channels pc ON pc.id = pp.channel_id
            WHERE pp.id = poll_id
              AND pp.status = 'active'
              AND pc.is_active = TRUE
        )
    );

CREATE POLICY "Users can view votes for closed polls or as host" ON public.poll_votes
    FOR SELECT USING (
        EXISTS (
            SELECT 1
            FROM public.presenter_polls pp
            WHERE pp.id = poll_id
              AND (pp.status = 'closed' OR pp.show_results = 'immediate')
        )
        OR EXISTS (
            SELECT 1
            FROM public.presenter_polls pp
            JOIN public.presenter_channels pc ON pc.id = pp.channel_id
            WHERE pp.id = poll_id
              AND pc.host_user_id = (SELECT auth.uid())
        )
    );

-- PRESENTER TEAMS
CREATE POLICY "Users can view teams for active channels or as host" ON public.presenter_teams
    FOR SELECT USING (
        EXISTS (
            SELECT 1
            FROM public.presenter_channels pc
            WHERE pc.id = channel_id
              AND pc.is_active = TRUE
        )
        OR EXISTS (
            SELECT 1
            FROM public.presenter_channels pc
            WHERE pc.id = channel_id
              AND pc.host_user_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Hosts can insert teams" ON public.presenter_teams
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.presenter_channels pc
            WHERE pc.id = channel_id
              AND pc.host_user_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Hosts can update teams" ON public.presenter_teams
    FOR UPDATE USING (
        EXISTS (
            SELECT 1
            FROM public.presenter_channels pc
            WHERE pc.id = channel_id
              AND pc.host_user_id = (SELECT auth.uid())
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.presenter_channels pc
            WHERE pc.id = channel_id
              AND pc.host_user_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Hosts can delete teams" ON public.presenter_teams
    FOR DELETE USING (
        EXISTS (
            SELECT 1
            FROM public.presenter_channels pc
            WHERE pc.id = channel_id
              AND pc.host_user_id = (SELECT auth.uid())
        )
    );

-- API USAGE / RATE LIMIT POLICIES
CREATE POLICY "Users can view own usage logs" ON public.api_usage_log
    FOR SELECT USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can insert own usage logs" ON public.api_usage_log
    FOR INSERT WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can view own rate limits" ON public.rate_limit_config
    FOR SELECT USING ((SELECT auth.uid()) = user_id OR is_default = TRUE);

CREATE POLICY "Users can view own rate limit counters" ON public.rate_limit_counter
    FOR SELECT USING ((SELECT auth.uid()) = user_id);
