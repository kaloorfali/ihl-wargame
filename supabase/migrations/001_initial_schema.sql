-- IHL Wargame Application - Initial Database Schema
-- Run this in Supabase SQL Editor or via supabase db push

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================================================
-- USERS & PROFILES
-- =============================================================================

CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    display_name TEXT,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- User preferences (display settings)
CREATE TABLE public.user_preferences (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    symbol_size INTEGER DEFAULT 32,
    arrow_thickness INTEGER DEFAULT 4,
    show_labels BOOLEAN DEFAULT FALSE,
    show_unit_labels BOOLEAN DEFAULT FALSE,
    show_status BOOLEAN DEFAULT FALSE,
    grid_type TEXT DEFAULT 'RECT' CHECK (grid_type IN ('RECT', 'HEX')),
    grid_size NUMERIC(4,2) DEFAULT 1.0,
    symbol_standard TEXT DEFAULT 'SIMPLIFIED' CHECK (symbol_standard IN ('MIL-STD-2525', 'APP-6', 'SIMPLIFIED')),
    color_mode TEXT DEFAULT 'STANDARD' CHECK (color_mode IN ('STANDARD', 'PROTANOPIA', 'DEUTERANOPIA', 'TRITANOPIA')),
    ui_theme TEXT DEFAULT 'DARK' CHECK (ui_theme IN ('DARK', 'LIGHT')),
    map_theme TEXT DEFAULT 'DARK' CHECK (map_theme IN ('DARK', 'LIGHT', 'OSM', 'GRAY', 'OPEN_TOPO', 'SATELLITE', 'TERRAIN', 'POSITRON', 'BRIGHT', 'LIBERTY', 'LIBERTY_3D')),
    ui_scale INTEGER DEFAULT 100,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id)
);

-- =============================================================================
-- CUSTOM DEFINITIONS (User's custom units and factions)
-- =============================================================================

CREATE TABLE public.custom_unit_definitions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    definition_id TEXT NOT NULL,
    label TEXT NOT NULL,
    symbol TEXT NOT NULL,
    unit_type TEXT NOT NULL CHECK (unit_type IN ('LAND', 'AIR', 'SEA', 'STRUCTURE')),
    default_label TEXT,
    capabilities TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, definition_id)
);

CREATE TABLE public.custom_faction_definitions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    faction_id TEXT NOT NULL,
    label TEXT NOT NULL,
    color TEXT NOT NULL,
    context TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, faction_id)
);

-- =============================================================================
-- SCENARIOS
-- =============================================================================

CREATE TABLE public.scenarios (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL DEFAULT 'Untitled Scenario',
    description TEXT,
    is_public BOOLEAN DEFAULT FALSE,
    is_template BOOLEAN DEFAULT FALSE,
    difficulty TEXT CHECK (difficulty IN ('BASIC', 'INTERMEDIATE', 'ADVANCED')),
    legal_focus TEXT[],
    terrain_type TEXT,
    learning_objectives TEXT[],
    thumbnail_url TEXT,
    version INTEGER DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_scenarios_public ON public.scenarios(is_public) WHERE is_public = TRUE;
CREATE INDEX idx_scenarios_owner ON public.scenarios(owner_id);
CREATE INDEX idx_scenarios_template ON public.scenarios(is_template) WHERE is_template = TRUE;

-- =============================================================================
-- SLIDES (Phases within a scenario)
-- =============================================================================

CREATE TABLE public.slides (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    scenario_id UUID NOT NULL REFERENCES public.scenarios(id) ON DELETE CASCADE,
    slide_order INTEGER NOT NULL,
    name TEXT,
    environment_time TEXT DEFAULT '1200',
    environment_weather TEXT DEFAULT 'CLEAR' CHECK (environment_weather IN ('CLEAR', 'CLOUDY', 'RAIN', 'FOG', 'SANDSTORM')),
    environment_wind_speed INTEGER DEFAULT 5,
    environment_visibility INTEGER DEFAULT 10000,
    environment_civilian_pattern TEXT DEFAULT 'NORMAL' CHECK (environment_civilian_pattern IN ('NORMAL', 'MARKET_DAY', 'RELIGIOUS_GATHERING', 'CURFEW', 'EVACUATION', 'PANIC')),
    environment_civilian_density TEXT DEFAULT 'MODERATE' CHECK (environment_civilian_density IN ('SPARSE', 'MODERATE', 'DENSE', 'EXTREME')),
    notes TEXT DEFAULT '',
    operational_notes TEXT,
    roe TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(scenario_id, slide_order)
);

CREATE INDEX idx_slides_scenario ON public.slides(scenario_id);

-- =============================================================================
-- MAP ELEMENTS
-- =============================================================================

CREATE TABLE public.map_units (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slide_id UUID NOT NULL REFERENCES public.slides(id) ON DELETE CASCADE,
    faction TEXT NOT NULL,
    unit_type TEXT NOT NULL,
    position_lat DOUBLE PRECISION NOT NULL,
    position_lng DOUBLE PRECISION NOT NULL,
    label TEXT,
    capabilities TEXT[],
    context TEXT,
    status TEXT DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DAMAGED', 'INCAPACITATED', 'SURRENDERING', 'MEDICAL')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_map_units_slide ON public.map_units(slide_id);

CREATE TABLE public.map_arrows (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slide_id UUID NOT NULL REFERENCES public.slides(id) ON DELETE CASCADE,
    from_lat DOUBLE PRECISION NOT NULL,
    from_lng DOUBLE PRECISION NOT NULL,
    to_lat DOUBLE PRECISION NOT NULL,
    to_lng DOUBLE PRECISION NOT NULL,
    color TEXT NOT NULL,
    label TEXT,
    faction TEXT,
    arrow_type TEXT DEFAULT 'MOVEMENT' CHECK (arrow_type IN ('MOVEMENT', 'ATTACK')),
    source_unit_id UUID REFERENCES public.map_units(id) ON DELETE SET NULL,
    target_unit_id UUID REFERENCES public.map_units(id) ON DELETE SET NULL,
    burst_radius INTEGER,
    stroke_width INTEGER,
    munition_type TEXT,
    target_description TEXT,
    collateral_estimate TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_map_arrows_slide ON public.map_arrows(slide_id);

CREATE TABLE public.map_zones (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slide_id UUID NOT NULL REFERENCES public.slides(id) ON DELETE CASCADE,
    zone_type TEXT NOT NULL CHECK (zone_type IN ('CIRCLE', 'RECTANGLE', 'TRIANGLE')),
    position_lat DOUBLE PRECISION NOT NULL,
    position_lng DOUBLE PRECISION NOT NULL,
    radius INTEGER,
    width INTEGER,
    height INTEGER,
    color TEXT NOT NULL,
    label TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_map_zones_slide ON public.map_zones(slide_id);

CREATE TABLE public.map_annotations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slide_id UUID NOT NULL REFERENCES public.slides(id) ON DELETE CASCADE,
    position_lat DOUBLE PRECISION NOT NULL,
    position_lng DOUBLE PRECISION NOT NULL,
    text TEXT NOT NULL,
    color TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_map_annotations_slide ON public.map_annotations(slide_id);

CREATE TABLE public.map_rulers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slide_id UUID NOT NULL REFERENCES public.slides(id) ON DELETE CASCADE,
    from_lat DOUBLE PRECISION NOT NULL,
    from_lng DOUBLE PRECISION NOT NULL,
    to_lat DOUBLE PRECISION NOT NULL,
    to_lng DOUBLE PRECISION NOT NULL,
    label TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_map_rulers_slide ON public.map_rulers(slide_id);

CREATE TABLE public.map_drawings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slide_id UUID NOT NULL REFERENCES public.slides(id) ON DELETE CASCADE,
    points JSONB NOT NULL,
    color TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_map_drawings_slide ON public.map_drawings(slide_id);

CREATE TABLE public.map_overlays (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slide_id UUID NOT NULL REFERENCES public.slides(id) ON DELETE CASCADE,
    storage_path TEXT NOT NULL,
    bounds_sw_lat DOUBLE PRECISION NOT NULL,
    bounds_sw_lng DOUBLE PRECISION NOT NULL,
    bounds_ne_lat DOUBLE PRECISION NOT NULL,
    bounds_ne_lng DOUBLE PRECISION NOT NULL,
    opacity NUMERIC(3,2) DEFAULT 0.8,
    locked BOOLEAN DEFAULT FALSE,
    label TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_map_overlays_slide ON public.map_overlays(slide_id);

-- =============================================================================
-- MISSION BINDER (File attachments)
-- =============================================================================

CREATE TABLE public.mission_binder_files (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    scenario_id UUID NOT NULL REFERENCES public.scenarios(id) ON DELETE CASCADE,
    storage_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_mission_binder_scenario ON public.mission_binder_files(scenario_id);

-- =============================================================================
-- SHARING & PERMISSIONS
-- =============================================================================

CREATE TABLE public.scenario_shares (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    scenario_id UUID NOT NULL REFERENCES public.scenarios(id) ON DELETE CASCADE,
    share_token TEXT UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex'),
    permission TEXT NOT NULL DEFAULT 'VIEW' CHECK (permission IN ('VIEW', 'EDIT')),
    expires_at TIMESTAMPTZ,
    max_uses INTEGER,
    use_count INTEGER DEFAULT 0,
    created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_scenario_shares_token ON public.scenario_shares(share_token);
CREATE INDEX idx_scenario_shares_scenario ON public.scenario_shares(scenario_id);

CREATE TABLE public.scenario_collaborators (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    scenario_id UUID NOT NULL REFERENCES public.scenarios(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    permission TEXT NOT NULL DEFAULT 'VIEW' CHECK (permission IN ('VIEW', 'EDIT')),
    invited_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(scenario_id, user_id)
);

CREATE INDEX idx_scenario_collaborators_user ON public.scenario_collaborators(user_id);
CREATE INDEX idx_scenario_collaborators_scenario ON public.scenario_collaborators(scenario_id);

-- =============================================================================
-- PRESENTER MODE CHANNELS
-- =============================================================================

CREATE TABLE public.presenter_channels (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    channel_code TEXT UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(4), 'hex'),
    scenario_id UUID REFERENCES public.scenarios(id) ON DELETE SET NULL,
    host_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    is_active BOOLEAN DEFAULT TRUE,
    current_slide_index INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ DEFAULT NOW() + INTERVAL '24 hours'
);

CREATE INDEX idx_presenter_channels_code ON public.presenter_channels(channel_code);
CREATE INDEX idx_presenter_channels_active ON public.presenter_channels(is_active) WHERE is_active = TRUE;

-- =============================================================================
-- ROW LEVEL SECURITY POLICIES
-- =============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_unit_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_faction_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.slides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.map_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.map_arrows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.map_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.map_annotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.map_rulers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.map_drawings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.map_overlays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mission_binder_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scenario_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scenario_collaborators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presenter_channels ENABLE ROW LEVEL SECURITY;

-- PROFILES
CREATE POLICY "Users can view own profile" ON public.profiles
    FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON public.profiles
    FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile" ON public.profiles
    FOR INSERT WITH CHECK (auth.uid() = id);

-- USER PREFERENCES
CREATE POLICY "Users can manage own preferences" ON public.user_preferences
    FOR ALL USING (auth.uid() = user_id);

-- CUSTOM DEFINITIONS
CREATE POLICY "Users can manage own unit definitions" ON public.custom_unit_definitions
    FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own faction definitions" ON public.custom_faction_definitions
    FOR ALL USING (auth.uid() = user_id);

-- SCENARIOS
CREATE POLICY "Users can view own scenarios" ON public.scenarios
    FOR SELECT USING (auth.uid() = owner_id);

CREATE POLICY "Users can view public scenarios" ON public.scenarios
    FOR SELECT USING (is_public = TRUE);

CREATE POLICY "Users can view scenarios they collaborate on" ON public.scenarios
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.scenario_collaborators
            WHERE scenario_id = scenarios.id AND user_id = auth.uid()
        )
    );

CREATE POLICY "Users can insert own scenarios" ON public.scenarios
    FOR INSERT WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Users can update own scenarios" ON public.scenarios
    FOR UPDATE USING (auth.uid() = owner_id);

CREATE POLICY "Users can delete own scenarios" ON public.scenarios
    FOR DELETE USING (auth.uid() = owner_id);

CREATE POLICY "Collaborators can update shared scenarios" ON public.scenarios
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.scenario_collaborators
            WHERE scenario_id = scenarios.id
            AND user_id = auth.uid()
            AND permission = 'EDIT'
        )
    );

-- Helper function to check slide access
CREATE OR REPLACE FUNCTION check_slide_access(p_slide_id UUID, p_user_id UUID, p_require_edit BOOLEAN DEFAULT FALSE)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.slides sl
        JOIN public.scenarios s ON s.id = sl.scenario_id
        LEFT JOIN public.scenario_collaborators sc ON sc.scenario_id = s.id AND sc.user_id = p_user_id
        WHERE sl.id = p_slide_id
        AND (
            s.owner_id = p_user_id
            OR (NOT p_require_edit AND s.is_public = TRUE)
            OR (NOT p_require_edit AND sc.user_id IS NOT NULL)
            OR (p_require_edit AND sc.permission = 'EDIT')
        )
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- SLIDES
CREATE POLICY "Users can view slides of accessible scenarios" ON public.slides
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.scenarios s
            WHERE s.id = slides.scenario_id
            AND (s.owner_id = auth.uid() OR s.is_public = TRUE OR
                EXISTS (SELECT 1 FROM public.scenario_collaborators sc
                        WHERE sc.scenario_id = s.id AND sc.user_id = auth.uid()))
        )
    );

CREATE POLICY "Users can insert slides to own scenarios" ON public.slides
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.scenarios s
            WHERE s.id = slides.scenario_id AND s.owner_id = auth.uid()
        )
    );

CREATE POLICY "Users can update slides of own scenarios" ON public.slides
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.scenarios s
            WHERE s.id = slides.scenario_id AND s.owner_id = auth.uid()
        )
    );

CREATE POLICY "Users can delete slides of own scenarios" ON public.slides
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM public.scenarios s
            WHERE s.id = slides.scenario_id AND s.owner_id = auth.uid()
        )
    );

CREATE POLICY "Collaborators can manage slides" ON public.slides
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.scenario_collaborators sc
            JOIN public.scenarios s ON s.id = sc.scenario_id
            WHERE s.id = slides.scenario_id
            AND sc.user_id = auth.uid()
            AND sc.permission = 'EDIT'
        )
    );

-- MAP UNITS
CREATE POLICY "Users can view map units" ON public.map_units
    FOR SELECT USING (check_slide_access(slide_id, auth.uid(), FALSE));

CREATE POLICY "Users can insert map units" ON public.map_units
    FOR INSERT WITH CHECK (check_slide_access(slide_id, auth.uid(), TRUE));

CREATE POLICY "Users can update map units" ON public.map_units
    FOR UPDATE USING (check_slide_access(slide_id, auth.uid(), TRUE));

CREATE POLICY "Users can delete map units" ON public.map_units
    FOR DELETE USING (check_slide_access(slide_id, auth.uid(), TRUE));

-- MAP ARROWS
CREATE POLICY "Users can view map arrows" ON public.map_arrows
    FOR SELECT USING (check_slide_access(slide_id, auth.uid(), FALSE));

CREATE POLICY "Users can insert map arrows" ON public.map_arrows
    FOR INSERT WITH CHECK (check_slide_access(slide_id, auth.uid(), TRUE));

CREATE POLICY "Users can update map arrows" ON public.map_arrows
    FOR UPDATE USING (check_slide_access(slide_id, auth.uid(), TRUE));

CREATE POLICY "Users can delete map arrows" ON public.map_arrows
    FOR DELETE USING (check_slide_access(slide_id, auth.uid(), TRUE));

-- MAP ZONES
CREATE POLICY "Users can view map zones" ON public.map_zones
    FOR SELECT USING (check_slide_access(slide_id, auth.uid(), FALSE));

CREATE POLICY "Users can insert map zones" ON public.map_zones
    FOR INSERT WITH CHECK (check_slide_access(slide_id, auth.uid(), TRUE));

CREATE POLICY "Users can update map zones" ON public.map_zones
    FOR UPDATE USING (check_slide_access(slide_id, auth.uid(), TRUE));

CREATE POLICY "Users can delete map zones" ON public.map_zones
    FOR DELETE USING (check_slide_access(slide_id, auth.uid(), TRUE));

-- MAP ANNOTATIONS
CREATE POLICY "Users can view map annotations" ON public.map_annotations
    FOR SELECT USING (check_slide_access(slide_id, auth.uid(), FALSE));

CREATE POLICY "Users can insert map annotations" ON public.map_annotations
    FOR INSERT WITH CHECK (check_slide_access(slide_id, auth.uid(), TRUE));

CREATE POLICY "Users can update map annotations" ON public.map_annotations
    FOR UPDATE USING (check_slide_access(slide_id, auth.uid(), TRUE));

CREATE POLICY "Users can delete map annotations" ON public.map_annotations
    FOR DELETE USING (check_slide_access(slide_id, auth.uid(), TRUE));

-- MAP RULERS
CREATE POLICY "Users can view map rulers" ON public.map_rulers
    FOR SELECT USING (check_slide_access(slide_id, auth.uid(), FALSE));

CREATE POLICY "Users can insert map rulers" ON public.map_rulers
    FOR INSERT WITH CHECK (check_slide_access(slide_id, auth.uid(), TRUE));

CREATE POLICY "Users can update map rulers" ON public.map_rulers
    FOR UPDATE USING (check_slide_access(slide_id, auth.uid(), TRUE));

CREATE POLICY "Users can delete map rulers" ON public.map_rulers
    FOR DELETE USING (check_slide_access(slide_id, auth.uid(), TRUE));

-- MAP DRAWINGS
CREATE POLICY "Users can view map drawings" ON public.map_drawings
    FOR SELECT USING (check_slide_access(slide_id, auth.uid(), FALSE));

CREATE POLICY "Users can insert map drawings" ON public.map_drawings
    FOR INSERT WITH CHECK (check_slide_access(slide_id, auth.uid(), TRUE));

CREATE POLICY "Users can update map drawings" ON public.map_drawings
    FOR UPDATE USING (check_slide_access(slide_id, auth.uid(), TRUE));

CREATE POLICY "Users can delete map drawings" ON public.map_drawings
    FOR DELETE USING (check_slide_access(slide_id, auth.uid(), TRUE));

-- MAP OVERLAYS
CREATE POLICY "Users can view map overlays" ON public.map_overlays
    FOR SELECT USING (check_slide_access(slide_id, auth.uid(), FALSE));

CREATE POLICY "Users can insert map overlays" ON public.map_overlays
    FOR INSERT WITH CHECK (check_slide_access(slide_id, auth.uid(), TRUE));

CREATE POLICY "Users can update map overlays" ON public.map_overlays
    FOR UPDATE USING (check_slide_access(slide_id, auth.uid(), TRUE));

CREATE POLICY "Users can delete map overlays" ON public.map_overlays
    FOR DELETE USING (check_slide_access(slide_id, auth.uid(), TRUE));

-- MISSION BINDER FILES
CREATE POLICY "Users can view mission binder files" ON public.mission_binder_files
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.scenarios s
            WHERE s.id = mission_binder_files.scenario_id
            AND (s.owner_id = auth.uid() OR s.is_public = TRUE OR
                EXISTS (SELECT 1 FROM public.scenario_collaborators sc
                        WHERE sc.scenario_id = s.id AND sc.user_id = auth.uid()))
        )
    );

CREATE POLICY "Users can manage own scenario binder files" ON public.mission_binder_files
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.scenarios s
            WHERE s.id = mission_binder_files.scenario_id AND s.owner_id = auth.uid()
        )
    );

-- SCENARIO SHARES
CREATE POLICY "Owners can manage scenario shares" ON public.scenario_shares
    FOR ALL USING (auth.uid() = created_by);

CREATE POLICY "Anyone can view share tokens for validation" ON public.scenario_shares
    FOR SELECT USING (TRUE);

-- SCENARIO COLLABORATORS
CREATE POLICY "Users can view own collaborations" ON public.scenario_collaborators
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Owners can manage collaborators" ON public.scenario_collaborators
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.scenarios s
            WHERE s.id = scenario_collaborators.scenario_id AND s.owner_id = auth.uid()
        )
    );

-- PRESENTER CHANNELS
CREATE POLICY "Anyone can view active channels" ON public.presenter_channels
    FOR SELECT USING (is_active = TRUE AND expires_at > NOW());

CREATE POLICY "Hosts can manage own channels" ON public.presenter_channels
    FOR ALL USING (auth.uid() = host_user_id);

-- =============================================================================
-- TRIGGERS
-- =============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_preferences_updated_at
    BEFORE UPDATE ON public.user_preferences
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_scenarios_updated_at
    BEFORE UPDATE ON public.scenarios
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_slides_updated_at
    BEFORE UPDATE ON public.slides
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_custom_unit_definitions_updated_at
    BEFORE UPDATE ON public.custom_unit_definitions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_custom_faction_definitions_updated_at
    BEFORE UPDATE ON public.custom_faction_definitions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- AUTO-CREATE PROFILE ON SIGNUP
-- =============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, email, display_name)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1))
    );

    INSERT INTO public.user_preferences (user_id)
    VALUES (NEW.id);

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
