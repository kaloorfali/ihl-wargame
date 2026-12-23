export type Json =
    | string
    | number
    | boolean
    | null
    | { [key: string]: Json | undefined }
    | Json[];

export type UnitStatusDB = 'ACTIVE' | 'DAMAGED' | 'INCAPACITATED' | 'SURRENDERING' | 'MEDICAL';
export type ArrowTypeDB = 'MOVEMENT' | 'ATTACK';
export type ZoneTypeDB = 'CIRCLE' | 'RECTANGLE' | 'TRIANGLE';
export type WeatherDB = 'CLEAR' | 'CLOUDY' | 'RAIN' | 'FOG' | 'SANDSTORM' | 'SNOW';
export type CivilianPatternDB = 'NORMAL' | 'MARKET_DAY' | 'RELIGIOUS_GATHERING' | 'CURFEW' | 'EVACUATION' | 'PANIC';
export type CivilianDensityDB = 'SPARSE' | 'MODERATE' | 'DENSE' | 'EXTREME';
export type GridTypeDB = 'RECT' | 'HEX';
export type SymbolStandardDB = 'MIL-STD-2525' | 'APP-6' | 'SIMPLIFIED';
export type ColorModeDB = 'STANDARD' | 'PROTANOPIA' | 'DEUTERANOPIA' | 'TRITANOPIA';
export type UiThemeDB = 'DARK' | 'LIGHT';
export type MapThemeDB =
  | 'DARK'
  | 'LIGHT'
  | 'OSM'
  | 'GRAY'
  | 'OPEN_TOPO'
  | 'SATELLITE'
  | 'TERRAIN'
  | 'POSITRON'
  | 'BRIGHT'
  | 'LIBERTY'
  | 'LIBERTY_3D';
export type AIProviderDB = 'OPENROUTER';
export type DifficultyDB = 'BASIC' | 'INTERMEDIATE' | 'ADVANCED';
export type PermissionDB = 'VIEW' | 'EDIT';
export type UnitTypeDB = 'LAND' | 'AIR' | 'SEA' | 'STRUCTURE';

export type Database = {
    public: {
        Tables: {
            profiles: {
                Row: {
                    id: string;
                    email: string;
                    display_name: string | null;
                    avatar_url: string | null;
                    created_at: string;
                    updated_at: string;
                };
                Insert: {
                    id: string;
                    email: string;
                    display_name?: string | null;
                    avatar_url?: string | null;
                    created_at?: string;
                    updated_at?: string;
                };
                Update: {
                    id?: string;
                    email?: string;
                    display_name?: string | null;
                    avatar_url?: string | null;
                    updated_at?: string;
                };
            };
            user_preferences: {
                Row: {
                    id: string;
                    user_id: string;
                    symbol_size: number;
                    arrow_thickness: number;
                    show_labels: boolean;
                    show_unit_labels: boolean;
                    show_status: boolean;
                    grid_type: GridTypeDB;
                    grid_size: number;
                    symbol_standard: SymbolStandardDB;
                    color_mode: ColorModeDB;
                    ui_theme: UiThemeDB;
                    map_theme: MapThemeDB;
                    ui_scale: number;
                    gemini_api_key: string | null;
                    openai_api_key: string | null;
                    anthropic_api_key: string | null;
                    advisor_provider: AIProviderDB;
                    searcher_provider: AIProviderDB;
                    created_at: string;
                    updated_at: string;
                };
                Insert: {
                    id?: string;
                    user_id: string;
                    symbol_size?: number;
                    arrow_thickness?: number;
                    show_labels?: boolean;
                    show_unit_labels?: boolean;
                    show_status?: boolean;
                    grid_type?: GridTypeDB;
                    grid_size?: number;
                    symbol_standard?: SymbolStandardDB;
                    color_mode?: ColorModeDB;
                    ui_theme?: UiThemeDB;
                    map_theme?: MapThemeDB;
                    ui_scale?: number;
                    gemini_api_key?: string | null;
                    openai_api_key?: string | null;
                    anthropic_api_key?: string | null;
                    advisor_provider?: AIProviderDB;
                    searcher_provider?: AIProviderDB;
                };
                Update: Partial<Database['public']['Tables']['user_preferences']['Insert']>;
            };
            custom_unit_definitions: {
                Row: {
                    id: string;
                    user_id: string;
                    definition_id: string;
                    label: string;
                    symbol: string;
                    unit_type: UnitTypeDB;
                    default_label: string | null;
                    capabilities: string[] | null;
                    created_at: string;
                    updated_at: string;
                };
                Insert: {
                    id?: string;
                    user_id: string;
                    definition_id: string;
                    label: string;
                    symbol: string;
                    unit_type: UnitTypeDB;
                    default_label?: string | null;
                    capabilities?: string[] | null;
                };
                Update: Partial<Database['public']['Tables']['custom_unit_definitions']['Insert']>;
            };
            custom_faction_definitions: {
                Row: {
                    id: string;
                    user_id: string;
                    faction_id: string;
                    label: string;
                    color: string;
                    context: string | null;
                    created_at: string;
                    updated_at: string;
                };
                Insert: {
                    id?: string;
                    user_id: string;
                    faction_id: string;
                    label: string;
                    color: string;
                    context?: string | null;
                };
                Update: Partial<Database['public']['Tables']['custom_faction_definitions']['Insert']>;
            };
            scenarios: {
                Row: {
                    id: string;
                    owner_id: string;
                    name: string;
                    description: string | null;
                    is_public: boolean;
                    is_template: boolean;
                    difficulty: DifficultyDB | null;
                    legal_focus: string[] | null;
                    terrain_type: string | null;
                    learning_objectives: string[] | null;
                    thumbnail_url: string | null;
                    version: number;
                    created_at: string;
                    updated_at: string;
                };
                Insert: {
                    id?: string;
                    owner_id: string;
                    name?: string;
                    description?: string | null;
                    is_public?: boolean;
                    is_template?: boolean;
                    difficulty?: DifficultyDB | null;
                    legal_focus?: string[] | null;
                    terrain_type?: string | null;
                    learning_objectives?: string[] | null;
                    thumbnail_url?: string | null;
                    version?: number;
                };
                Update: Partial<Database['public']['Tables']['scenarios']['Insert']>;
            };
            slides: {
                Row: {
                    id: string;
                    scenario_id: string;
                    slide_order: number;
                    name: string | null;
                    environment_time: string;
                    environment_weather: WeatherDB;
                    environment_wind_speed: number;
                    environment_visibility: number;
                    environment_civilian_pattern: CivilianPatternDB;
                    environment_civilian_density: CivilianDensityDB;
                    notes: string;
                    operational_notes: string | null;
                    roe: string | null;
                    created_at: string;
                    updated_at: string;
                };
                Insert: {
                    id?: string;
                    scenario_id: string;
                    slide_order: number;
                    name?: string | null;
                    environment_time?: string;
                    environment_weather?: WeatherDB;
                    environment_wind_speed?: number;
                    environment_visibility?: number;
                    environment_civilian_pattern?: CivilianPatternDB;
                    environment_civilian_density?: CivilianDensityDB;
                    notes?: string;
                    operational_notes?: string | null;
                    roe?: string | null;
                };
                Update: Partial<Database['public']['Tables']['slides']['Insert']>;
            };
            map_units: {
                Row: {
                    id: string;
                    slide_id: string;
                    faction: string;
                    unit_type: string;
                    position_lat: number;
                    position_lng: number;
                    label: string | null;
                    capabilities: string[] | null;
                    context: string | null;
                    status: UnitStatusDB;
                    created_at: string;
                };
                Insert: {
                    id?: string;
                    slide_id: string;
                    faction: string;
                    unit_type: string;
                    position_lat: number;
                    position_lng: number;
                    label?: string | null;
                    capabilities?: string[] | null;
                    context?: string | null;
                    status?: UnitStatusDB;
                };
                Update: Partial<Database['public']['Tables']['map_units']['Insert']>;
            };
            map_arrows: {
                Row: {
                    id: string;
                    slide_id: string;
                    from_lat: number;
                    from_lng: number;
                    to_lat: number;
                    to_lng: number;
                    color: string;
                    label: string | null;
                    faction: string | null;
                    arrow_type: ArrowTypeDB;
                    source_unit_id: string | null;
                    target_unit_id: string | null;
                    burst_radius: number | null;
                    stroke_width: number | null;
                    munition_type: string | null;
                    target_description: string | null;
                    collateral_estimate: string | null;
                    created_at: string;
                };
                Insert: {
                    id?: string;
                    slide_id: string;
                    from_lat: number;
                    from_lng: number;
                    to_lat: number;
                    to_lng: number;
                    color: string;
                    label?: string | null;
                    faction?: string | null;
                    arrow_type?: ArrowTypeDB;
                    source_unit_id?: string | null;
                    target_unit_id?: string | null;
                    burst_radius?: number | null;
                    stroke_width?: number | null;
                    munition_type?: string | null;
                    target_description?: string | null;
                    collateral_estimate?: string | null;
                };
                Update: Partial<Database['public']['Tables']['map_arrows']['Insert']>;
            };
            map_zones: {
                Row: {
                    id: string;
                    slide_id: string;
                    zone_type: ZoneTypeDB;
                    position_lat: number;
                    position_lng: number;
                    radius: number | null;
                    width: number | null;
                    height: number | null;
                    color: string;
                    label: string | null;
                    created_at: string;
                };
                Insert: {
                    id?: string;
                    slide_id: string;
                    zone_type: ZoneTypeDB;
                    position_lat: number;
                    position_lng: number;
                    radius?: number | null;
                    width?: number | null;
                    height?: number | null;
                    color: string;
                    label?: string | null;
                };
                Update: Partial<Database['public']['Tables']['map_zones']['Insert']>;
            };
            map_annotations: {
                Row: {
                    id: string;
                    slide_id: string;
                    position_lat: number;
                    position_lng: number;
                    text: string;
                    color: string | null;
                    created_at: string;
                };
                Insert: {
                    id?: string;
                    slide_id: string;
                    position_lat: number;
                    position_lng: number;
                    text: string;
                    color?: string | null;
                };
                Update: Partial<Database['public']['Tables']['map_annotations']['Insert']>;
            };
            map_rulers: {
                Row: {
                    id: string;
                    slide_id: string;
                    from_lat: number;
                    from_lng: number;
                    to_lat: number;
                    to_lng: number;
                    label: string | null;
                    created_at: string;
                };
                Insert: {
                    id?: string;
                    slide_id: string;
                    from_lat: number;
                    from_lng: number;
                    to_lat: number;
                    to_lng: number;
                    label?: string | null;
                };
                Update: Partial<Database['public']['Tables']['map_rulers']['Insert']>;
            };
            map_drawings: {
                Row: {
                    id: string;
                    slide_id: string;
                    points: Json;
                    color: string;
                    created_at: string;
                };
                Insert: {
                    id?: string;
                    slide_id: string;
                    points: Json;
                    color: string;
                };
                Update: Partial<Database['public']['Tables']['map_drawings']['Insert']>;
            };
            map_overlays: {
                Row: {
                    id: string;
                    slide_id: string;
                    storage_path: string;
                    bounds_sw_lat: number;
                    bounds_sw_lng: number;
                    bounds_ne_lat: number;
                    bounds_ne_lng: number;
                    opacity: number;
                    locked: boolean;
                    label: string | null;
                    created_at: string;
                };
                Insert: {
                    id?: string;
                    slide_id: string;
                    storage_path: string;
                    bounds_sw_lat: number;
                    bounds_sw_lng: number;
                    bounds_ne_lat: number;
                    bounds_ne_lng: number;
                    opacity?: number;
                    locked?: boolean;
                    label?: string | null;
                };
                Update: Partial<Database['public']['Tables']['map_overlays']['Insert']>;
            };
            mission_binder_files: {
                Row: {
                    id: string;
                    scenario_id: string;
                    storage_path: string;
                    file_name: string;
                    mime_type: string;
                    file_size: number | null;
                    created_at: string;
                };
                Insert: {
                    id?: string;
                    scenario_id: string;
                    storage_path: string;
                    file_name: string;
                    mime_type: string;
                    file_size?: number | null;
                };
                Update: Partial<Database['public']['Tables']['mission_binder_files']['Insert']>;
            };
            scenario_shares: {
                Row: {
                    id: string;
                    scenario_id: string;
                    share_token: string;
                    permission: PermissionDB;
                    expires_at: string | null;
                    max_uses: number | null;
                    use_count: number;
                    created_by: string;
                    created_at: string;
                };
                Insert: {
                    id?: string;
                    scenario_id: string;
                    share_token?: string;
                    permission?: PermissionDB;
                    expires_at?: string | null;
                    max_uses?: number | null;
                    created_by: string;
                };
                Update: Partial<Database['public']['Tables']['scenario_shares']['Insert']>;
            };
            scenario_collaborators: {
                Row: {
                    id: string;
                    scenario_id: string;
                    user_id: string;
                    permission: PermissionDB;
                    invited_by: string | null;
                    created_at: string;
                };
                Insert: {
                    id?: string;
                    scenario_id: string;
                    user_id: string;
                    permission?: PermissionDB;
                    invited_by?: string | null;
                };
                Update: Partial<Database['public']['Tables']['scenario_collaborators']['Insert']>;
            };
            presenter_channels: {
                Row: {
                    id: string;
                    channel_code: string;
                    scenario_id: string | null;
                    host_user_id: string;
                    is_active: boolean;
                    is_closed: boolean;
                    password_hash: string | null;
                    current_slide_index: number;
                    created_at: string;
                    expires_at: string;
                    last_empty_at: string | null;
                    last_activity: string | null;
                    host_last_seen_at: string | null;
                    host_grace_started_at: string | null;
                    closed_reason: string | null;
                };
                Insert: {
                    id?: string;
                    channel_code?: string;
                    scenario_id?: string | null;
                    host_user_id: string;
                    is_active?: boolean;
                    is_closed?: boolean;
                    password_hash?: string | null;
                    current_slide_index?: number;
                    expires_at?: string;
                    last_empty_at?: string | null;
                    last_activity?: string | null;
                    host_last_seen_at?: string | null;
                    host_grace_started_at?: string | null;
                    closed_reason?: string | null;
                };
                Update: Partial<Database['public']['Tables']['presenter_channels']['Insert']>;
            };
            cloud_save_slots: {
                Row: {
                    id: string;
                    owner_id: string;
                    slot_name: string;
                    payload: Json;
                    created_at: string;
                    updated_at: string;
                    last_loaded_at: string | null;
                };
                Insert: {
                    id?: string;
                    owner_id: string;
                    slot_name: string;
                    payload: Json;
                    created_at?: string;
                    updated_at?: string;
                    last_loaded_at?: string | null;
                };
                Update: Partial<Database['public']['Tables']['cloud_save_slots']['Insert']>;
            };
            presenter_state_checkpoints: {
                Row: {
                    id: string;
                    channel_id: string;
                    channel_code: string;
                    checkpoint_version: number;
                    state_payload: Json;
                    created_at: string;
                };
                Insert: {
                    id?: string;
                    channel_id: string;
                    channel_code: string;
                    checkpoint_version: number;
                    state_payload: Json;
                    created_at?: string;
                };
                Update: Partial<Database['public']['Tables']['presenter_state_checkpoints']['Insert']>;
            };
            api_usage_log: {
                Row: {
                    id: string;
                    user_id: string;
                    provider: AIProviderDB;
                    model: string | null;
                    request_type: string;
                    tokens_input: number | null;
                    tokens_output: number | null;
                    success: boolean;
                    error_type: string | null;
                    latency_ms: number | null;
                    created_at: string;
                };
                Insert: {
                    id?: string;
                    user_id: string;
                    provider: AIProviderDB;
                    model?: string | null;
                    request_type?: string;
                    tokens_input?: number | null;
                    tokens_output?: number | null;
                    success?: boolean;
                    error_type?: string | null;
                    latency_ms?: number | null;
                };
                Update: Partial<Database['public']['Tables']['api_usage_log']['Insert']>;
            };
            rate_limit_config: {
                Row: {
                    id: string;
                    user_id: string | null;
                    provider: AIProviderDB | 'ALL' | null;
                    requests_per_minute: number;
                    requests_per_hour: number;
                    requests_per_day: number;
                    is_default: boolean;
                    created_at: string;
                    updated_at: string;
                };
                Insert: {
                    id?: string;
                    user_id?: string | null;
                    provider?: AIProviderDB | 'ALL' | null;
                    requests_per_minute?: number;
                    requests_per_hour?: number;
                    requests_per_day?: number;
                    is_default?: boolean;
                };
                Update: Partial<Database['public']['Tables']['rate_limit_config']['Insert']>;
            };
        };
        Views: {
            [_ in never]: never;
        };
        Functions: {
            check_slide_access: {
                Args: {
                    p_slide_id: string;
                    p_user_id: string;
                    p_require_edit?: boolean;
                };
                Returns: boolean;
            };
            check_rate_limit: {
                Args: {
                    p_user_id: string;
                    p_provider?: string;
                };
                Returns: boolean;
            };
            create_presenter_channel: {
                Args: {
                    p_scenario_id: string | null;
                };
                Returns: {
                    channel_code: string;
                }[];
            };
            mark_channel_empty: {
                Args: {
                    p_channel_code: string;
                };
                Returns: boolean;
            };
            mark_channel_occupied: {
                Args: {
                    p_channel_code: string;
                };
                Returns: boolean;
            };
            close_channel_permanently: {
                Args: {
                    p_channel_code: string;
                };
                Returns: boolean;
            };
            record_presenter_host_heartbeat: {
                Args: {
                    p_channel_code: string;
                };
                Returns: boolean;
            };
            mark_presenter_host_disconnected: {
                Args: {
                    p_channel_code: string;
                };
                Returns: boolean;
            };
            mark_presenter_host_absent: {
                Args: {
                    p_channel_code: string;
                };
                Returns: boolean;
            };
            expire_presenter_host_timeout: {
                Args: {
                    p_channel_code: string;
                };
                Returns: boolean;
            };
            expire_presenter_empty_timeout: {
                Args: {
                    p_channel_code: string;
                };
                Returns: boolean;
            };
            join_presenter_channel: {
                Args: {
                    p_channel_code: string;
                    p_password?: string | null;
                };
                Returns: {
                    success: boolean;
                    error_message: string | null;
                    channel_id: string | null;
                    scenario_id: string | null;
                    current_slide_index: number | null;
                }[];
            };
            validate_persisted_channel: {
                Args: {
                    p_channel_code: string;
                    p_user_id: string;
                };
                Returns: boolean;
            };
            channel_requires_password: {
                Args: {
                    p_channel_code: string;
                };
                Returns: boolean;
            };
            verify_channel_password: {
                Args: {
                    p_channel_code: string;
                    p_password: string;
                };
                Returns: boolean;
            };
            set_channel_password: {
                Args: {
                    p_channel_code: string;
                    p_password?: string | null;
                };
                Returns: boolean;
            };
            update_channel_activity: {
                Args: {
                    p_channel_code: string;
                };
                Returns: boolean;
            };
            write_presenter_checkpoint: {
                Args: {
                    p_channel_code: string;
                    p_payload: Json;
                };
                Returns: {
                    checkpoint_version: number;
                    created_at: string;
                }[];
            };
            get_latest_presenter_checkpoint: {
                Args: {
                    p_channel_code: string;
                    p_password?: string | null;
                };
                Returns: {
                    checkpoint_version: number;
                    state_payload: Json;
                    created_at: string;
                }[];
            };
            prune_presenter_checkpoints: {
                Args: {
                    p_channel_code: string;
                    p_keep_count?: number;
                };
                Returns: number;
            };
            list_cloud_save_slots: {
                Args: {
                    p_owner_id: string;
                };
                Returns: {
                    id: string;
                    slot_name: string;
                    created_at: string;
                    updated_at: string;
                    last_loaded_at: string | null;
                }[];
            };
            create_cloud_save_slot: {
                Args: {
                    p_owner_id: string;
                    p_slot_name: string;
                    p_payload: Json;
                };
                Returns: {
                    id: string;
                    slot_name: string;
                    created_at: string;
                    updated_at: string;
                    last_loaded_at: string | null;
                }[];
            };
            update_cloud_save_slot_guarded: {
                Args: {
                    p_owner_id: string;
                    p_slot_id: string;
                    p_payload: Json;
                    p_expected_updated_at?: string | null;
                };
                Returns: {
                    id: string;
                    slot_name: string;
                    created_at: string;
                    updated_at: string;
                    last_loaded_at: string | null;
                }[];
            };
            rename_cloud_save_slot: {
                Args: {
                    p_owner_id: string;
                    p_slot_id: string;
                    p_slot_name: string;
                };
                Returns: {
                    id: string;
                    slot_name: string;
                    created_at: string;
                    updated_at: string;
                    last_loaded_at: string | null;
                }[];
            };
            delete_cloud_save_slot: {
                Args: {
                    p_owner_id: string;
                    p_slot_id: string;
                };
                Returns: boolean;
            };
            get_cloud_save_slot: {
                Args: {
                    p_owner_id: string;
                    p_slot_id: string;
                };
                Returns: {
                    id: string;
                    owner_id: string;
                    slot_name: string;
                    payload: Json;
                    created_at: string;
                    updated_at: string;
                    last_loaded_at: string | null;
                }[];
            };
            mark_cloud_save_slot_loaded: {
                Args: {
                    p_owner_id: string;
                    p_slot_id: string;
                };
                Returns: {
                    id: string;
                    slot_name: string;
                    created_at: string;
                    updated_at: string;
                    last_loaded_at: string | null;
                }[];
            };
        };
        Enums: {
            [_ in never]: never;
        };
    };
}

// Helper types for common operations
export type Profile = Database['public']['Tables']['profiles']['Row'];
export type ProfileInsert = Database['public']['Tables']['profiles']['Insert'];
export type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

export type UserPreferences = Database['public']['Tables']['user_preferences']['Row'];
export type UserPreferencesInsert = Database['public']['Tables']['user_preferences']['Insert'];
export type UserPreferencesUpdate = Database['public']['Tables']['user_preferences']['Update'];

export type Scenario = Database['public']['Tables']['scenarios']['Row'];
export type ScenarioInsert = Database['public']['Tables']['scenarios']['Insert'];
export type ScenarioUpdate = Database['public']['Tables']['scenarios']['Update'];

export type SlideDB = Database['public']['Tables']['slides']['Row'];
export type SlideInsert = Database['public']['Tables']['slides']['Insert'];
export type SlideUpdate = Database['public']['Tables']['slides']['Update'];

export type MapUnitDB = Database['public']['Tables']['map_units']['Row'];
export type MapUnitInsert = Database['public']['Tables']['map_units']['Insert'];

export type MapArrowDB = Database['public']['Tables']['map_arrows']['Row'];
export type MapArrowInsert = Database['public']['Tables']['map_arrows']['Insert'];

export type MapZoneDB = Database['public']['Tables']['map_zones']['Row'];
export type MapZoneInsert = Database['public']['Tables']['map_zones']['Insert'];

export type MapAnnotationDB = Database['public']['Tables']['map_annotations']['Row'];
export type MapAnnotationInsert = Database['public']['Tables']['map_annotations']['Insert'];

export type MapRulerDB = Database['public']['Tables']['map_rulers']['Row'];
export type MapRulerInsert = Database['public']['Tables']['map_rulers']['Insert'];

export type MapDrawingDB = Database['public']['Tables']['map_drawings']['Row'];
export type MapDrawingInsert = Database['public']['Tables']['map_drawings']['Insert'];

export type MapOverlayDB = Database['public']['Tables']['map_overlays']['Row'];
export type MapOverlayInsert = Database['public']['Tables']['map_overlays']['Insert'];

export type MissionBinderFile = Database['public']['Tables']['mission_binder_files']['Row'];
export type MissionBinderFileInsert = Database['public']['Tables']['mission_binder_files']['Insert'];

export type ScenarioShare = Database['public']['Tables']['scenario_shares']['Row'];
export type ScenarioShareInsert = Database['public']['Tables']['scenario_shares']['Insert'];

export type ScenarioCollaborator = Database['public']['Tables']['scenario_collaborators']['Row'];
export type ScenarioCollaboratorInsert = Database['public']['Tables']['scenario_collaborators']['Insert'];

export type PresenterChannel = Database['public']['Tables']['presenter_channels']['Row'];
export type PresenterChannelInsert = Database['public']['Tables']['presenter_channels']['Insert'];

// API Security types
export type ApiUsageLog = Database['public']['Tables']['api_usage_log']['Row'];
export type ApiUsageLogInsert = Database['public']['Tables']['api_usage_log']['Insert'];

export type RateLimitConfig = Database['public']['Tables']['rate_limit_config']['Row'];
export type RateLimitConfigInsert = Database['public']['Tables']['rate_limit_config']['Insert'];
