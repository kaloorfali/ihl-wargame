import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_FACTIONS, DEFAULT_UNIT_DEFINITIONS, INITIAL_STATE } from '../../../constants';
import { createCurrentScenarioFile, CurrentScenarioFile } from '../../../services/scenario/schema';
import type { ScenarioState, Slide } from '../../../types';
import { CloudConflictError } from './cloud';
import { McpToolContext, callMcpTool, filterMcpToolsForScopes, MCP_TOOL_DEFINITIONS } from './scenarioTools';

const OWNER_ID = '00000000-0000-4000-8000-000000000000';
const SLOT_ID = '11111111-1111-4111-8111-111111111111';

interface FakeSlot {
    id: string;
    ownerId: string;
    slotName: string;
    createdAt: string;
    updatedAt: string;
    lastLoadedAt: string | null;
    payload: Record<string, unknown>;
}

interface SchemaWithProperties {
    properties: Record<string, { enum?: unknown[] }>;
}

interface TestSlidePayload {
    state: {
        environment: { weather: string };
        buildingClassifications: Array<Record<string, unknown>>;
        units: Array<Record<string, unknown>>;
        arrows: Array<Record<string, unknown>>;
    };
}

function cloneJson<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

function createState(overrides: Partial<ScenarioState> = {}): ScenarioState {
    return {
        ...cloneJson(INITIAL_STATE),
        ...overrides,
    } as ScenarioState;
}

function createScenario(input: { slides?: Slide[] } = {}): CurrentScenarioFile {
    return createCurrentScenarioFile({
        scenarioName: 'Codex MCP Probe',
        timestamp: '2026-05-08T10:00:00.000Z',
        slides: input.slides ?? [{
            id: 'phase-1',
            name: 'Urban IHL Phase',
            state: createState({
                notes: 'IHL training notes for an urban probe.',
            }),
        }],
        factions: DEFAULT_FACTIONS,
        unitDefinitions: DEFAULT_UNIT_DEFINITIONS,
    });
}

class FakeRepository {
    public slot: FakeSlot;
    public deletedSlot: FakeSlot | null = null;

    constructor(payload: CurrentScenarioFile = createScenario()) {
        this.slot = {
            id: SLOT_ID,
            ownerId: OWNER_ID,
            slotName: 'Codex MCP Slot',
            createdAt: '2026-05-08T10:00:00.000Z',
            updatedAt: '2026-05-08T10:00:00.000Z',
            lastLoadedAt: null,
            payload: cloneJson(payload) as unknown as Record<string, unknown>,
        };
    }

    async listSlots() {
        return this.deletedSlot ? [] : [this.summary()];
    }

    async getSlot(_ownerId: string, slotId: string) {
        return !this.deletedSlot && slotId === this.slot.id ? this.slot : null;
    }

    async resolveSlot(_ownerId: string, input: { slotId?: string; slotName?: string }) {
        if (this.deletedSlot) throw new Error('Cloud save slot not found.');
        if (input.slotId && input.slotId !== this.slot.id) throw new Error('Cloud save slot not found.');
        if (input.slotName && input.slotName !== this.slot.slotName) throw new Error('Cloud save slot not found.');
        return this.slot;
    }

    async createSlot(_ownerId: string, slotName: string, payload: Record<string, unknown>) {
        this.slot = {
            ...this.slot,
            slotName,
            payload: cloneJson(payload),
            updatedAt: '2026-05-08T10:01:00.000Z',
        };
        return this.summary();
    }

    async renameSlot(_ownerId: string, _slotId: string, slotName: string, expectedUpdatedAt?: string) {
        if (expectedUpdatedAt && expectedUpdatedAt !== this.slot.updatedAt) throw new CloudConflictError();
        this.slot.slotName = slotName;
        this.slot.updatedAt = '2026-05-08T10:01:00.000Z';
        return this.summary();
    }

    async deleteSlot(_ownerId: string, _slotId: string, expectedUpdatedAt?: string) {
        if (expectedUpdatedAt && expectedUpdatedAt !== this.slot.updatedAt) throw new CloudConflictError();
        this.deletedSlot = this.slot;
        return this.summary();
    }

    async updateSlotGuarded(input: { payload: Record<string, unknown>; expectedUpdatedAt: string; updatedAt?: string }) {
        if (input.expectedUpdatedAt !== this.slot.updatedAt) throw new CloudConflictError();
        this.slot.payload = cloneJson(input.payload);
        this.slot.updatedAt = input.updatedAt ?? '2026-05-08T10:01:00.000Z';
        return this.summary();
    }

    private summary() {
        return {
            id: this.slot.id,
            slotName: this.slot.slotName,
            createdAt: this.slot.createdAt,
            updatedAt: this.slot.updatedAt,
            lastLoadedAt: this.slot.lastLoadedAt,
        };
    }
}

function createContext(repository = new FakeRepository(), channelStatus = 'SUBSCRIBED', channels: unknown[] = []): McpToolContext {
    const supabase = {
        channel: (name: string, options: unknown) => ({
            subscribe: (callback: (status: string) => void) => {
                channels.push({ name, options });
                callback(channelStatus);
            },
            send: async () => 'ok',
        }),
        removeChannel: async () => undefined,
    };

    return {
        config: {
            appOrigin: 'https://wargame.example.org',
        },
        supabase: supabase as never,
        repository: repository as never,
        session: {
            clientId: 'client-1',
            clientName: 'Test Client',
            userId: OWNER_ID,
            scopes: ['scenario:read', 'scenario:write', 'cloud:create', 'cloud:rename', 'cloud:delete'],
        },
        requestId: 'request-1',
    };
}

describe('MCP scenario tools', () => {
    it('publishes enum-rich input schemas for common constrained fields', () => {
        const tools = Object.fromEntries(MCP_TOOL_DEFINITIONS.map((tool) => [tool.name, tool]));
        const propertiesFor = (toolName: string) => (
            tools[toolName].inputSchema as unknown as SchemaWithProperties
        ).properties;

        expect(propertiesFor('deploy_unit').status.enum).toContain('SURRENDERING');
        expect(propertiesFor('deploy_unit').rangePurpose.enum).toContain('PROTECTED_BUFFER');
        expect(propertiesFor('draw_tactical_arrow').type.enum).toEqual(['MOVEMENT', 'ATTACK']);
        expect(propertiesFor('classify_building').legalStatus.enum).toContain('PROTECTED_MEDICAL');
        expect(propertiesFor('update_environment').weather.enum).toContain('SNOW');
        expect(propertiesFor('manage_faction').action.enum).toEqual(['ADD', 'UPDATE', 'REMOVE']);
        expect(propertiesFor('update_map_item').itemType.enum).toContain('ANNOTATION');
        expect(propertiesFor('manage_team').action.enum).toEqual(['UPSERT', 'DELETE', 'ASSIGN_VIEWER', 'REMOVE_VIEWER']);
        expect(propertiesFor('manage_presenter_session').action.enum).toContain('START_POLL');
        expect(propertiesFor('bulk_transform_map_items').action.enum).toContain('RESNAP');
        expect(propertiesFor('manage_mission_binder').action.enum).toContain('SUMMARIZE');
    });

    it('filters listed tools according to granted OAuth scopes', () => {
        const readOnlyTools = filterMcpToolsForScopes(MCP_TOOL_DEFINITIONS, ['scenario:read']);
        const readOnlyNames = readOnlyTools.map((tool) => tool.name);

        expect(readOnlyNames).toContain('read_phase');
        expect(readOnlyNames).toContain('export_cloud_save');
        expect(readOnlyNames).toContain('query_map_features_in_area');
        expect(readOnlyNames).toContain('scenario_consistency_check');
        expect(readOnlyNames).toContain('scenario_quality_check');
        expect(readOnlyNames).not.toContain('deploy_unit');
        expect(readOnlyNames).not.toContain('create_cloud_save');
    });

    it('rejects stale expectedUpdatedAt values before mutating a slot', async () => {
        const repository = new FakeRepository();
        const result = await callMcpTool(createContext(repository), 'update_environment', {
            slotId: SLOT_ID,
            expectedUpdatedAt: '2026-05-08T09:59:00.000Z',
            weather: 'SNOW',
        });

        expect(result.isError).toBe(true);
        expect(result.content[0]?.text).toContain('changed by another client');
        expect((repository.slot.payload.slides as TestSlidePayload[])[0].state.environment.weather).toBe('CLEAR');
    });

    it('rejects nested phase.state payloads for generate_complex_scenario', async () => {
        const result = await callMcpTool(createContext(), 'generate_complex_scenario', {
            slotId: SLOT_ID,
            phases: [{ name: 'Bad Phase', state: { units: [] } }],
        });

        expect(result.isError).toBe(true);
        expect(result.content[0]?.text).toContain('Unsupported generate_complex_scenario payload');
    });

    it('reports scenario quality problems and blocks ground units in no-ground zones', async () => {
        const repository = new FakeRepository(createScenario({
            slides: [{
                id: 'phase-1',
                name: 'Coastal Phase',
                state: createState({
                    learningObjectives: ['Apply precautions before movement near a coastline.'],
                    roe: 'Keep ground units on land and protect civilians.',
                    units: [{
                        id: 'unit-water',
                        faction: 'BLUE',
                        type: 'INFANTRY',
                        position: { lat: 30.89, lng: 28.95 },
                        label: 'Infantry in water',
                    }],
                    decisionPoints: [{
                        id: 'dp-1',
                        phaseId: 'phase-1',
                        title: 'Move or halt',
                        description: 'The route appears to cross invalid terrain.',
                        legalImplications: 'Precautions require verifying route feasibility before movement.',
                        options: [
                            { id: 'halt', label: 'Halt', description: 'Verify terrain.', legalAssessment: 'LIKELY_LAWFUL' },
                            { id: 'move', label: 'Move', description: 'Continue without verification.', legalAssessment: 'LIKELY_UNLAWFUL' },
                        ],
                    }],
                }),
            }],
        }));

        const check = await callMcpTool(createContext(repository), 'scenario_quality_check', {
            slotId: SLOT_ID,
            qualityModel: {
                noGroundUnitZones: [{
                    label: 'Mediterranean waterline',
                    north: 31,
                    south: 30.86,
                    east: 29.2,
                    west: 28.7,
                }],
            },
        });

        expect(check.isError).toBeUndefined();
        expect((check.structuredContent as { ok: boolean }).ok).toBe(false);
        expect(JSON.stringify((check.structuredContent as { issues: unknown[] }).issues)).toContain('GROUND_UNIT_IN_NO_GROUND_ZONE');

        const replacement = await callMcpTool(createContext(repository), 'generate_complex_scenario', {
            slotId: SLOT_ID,
            title: 'Blocked Scenario',
            qualityModel: {
                noGroundUnitZones: [{
                    label: 'Mediterranean waterline',
                    north: 31,
                    south: 30.86,
                    east: 29.2,
                    west: 28.7,
                }],
            },
            phases: [{
                name: 'Bad Placement',
                roe: 'Verify routes.',
                learningObjectives: ['Terrain verification'],
                units: [{ faction: 'BLUE', type: 'INFANTRY', lat: 30.89, lng: 28.95, label: 'Infantry in water' }],
                decisionPoints: [{
                    title: 'Route check',
                    description: 'Ground unit appears in a forbidden water area.',
                    legalImplications: 'Movement must be feasible and controlled.',
                    options: [
                        { label: 'Reposition', description: 'Move to land.', legalAssessment: 'LIKELY_LAWFUL' },
                        { label: 'Ignore', description: 'Leave as-is.', legalAssessment: 'LIKELY_UNLAWFUL' },
                    ],
                }],
            }],
        });

        expect(replacement.isError).toBe(true);
        expect(replacement.content[0]?.text).toContain('quality check blocked');
    });

    it('marks MCP-authored building classifications with MCP provenance', async () => {
        const repository = new FakeRepository();
        const result = await callMcpTool(createContext(repository), 'classify_building', {
            slotId: SLOT_ID,
            lat: 59.3293,
            lng: 18.0686,
            label: 'Hospital',
            legalStatus: 'PROTECTED_MEDICAL',
        });

        expect(result.isError).toBeUndefined();
        const buildings = (repository.slot.payload.slides as TestSlidePayload[])[0].state.buildingClassifications;
        expect(buildings[0]).toMatchObject({ label: 'Hospital', source: 'MCP', legalStatus: 'PROTECTED_MEDICAL' });
    });

    it('returns compact faction mutation responses unless full output is requested', async () => {
        const result = await callMcpTool(createContext(), 'manage_faction', {
            slotId: SLOT_ID,
            action: 'ADD',
            id: 'GREEN',
            label: 'Green Cell',
            color: '#22c55e',
        });

        expect(result.isError).toBeUndefined();
        expect(result.structuredContent).toMatchObject({ action: 'ADD', id: 'GREEN', factionCount: expect.any(Number) });
        expect(result.structuredContent as Record<string, unknown>).not.toHaveProperty('factions');
    });

    it('matches cloud save search queries across multiple scenario fields', async () => {
        const result = await callMcpTool(createContext(), 'search', {
            query: 'Codex MCP Probe Urban IHL',
        });

        expect(result.isError).toBeUndefined();
        expect((result.structuredContent as { results: unknown[] }).results).toHaveLength(1);
    });

    it('records reversible item edits and can undo the latest MCP edit', async () => {
        const repository = new FakeRepository();
        const context = createContext(repository);
        const deploy = await callMcpTool(context, 'deploy_unit', {
            slotId: SLOT_ID,
            faction: 'BLUE',
            type: 'INFANTRY',
            lat: 59.3293,
            lng: 18.0686,
        });
        expect(deploy.isError).toBeUndefined();
        expect((repository.slot.payload.slides as TestSlidePayload[])[0].state.units).toHaveLength(1);

        const undo = await callMcpTool(context, 'undo_last_mcp_edit', {
            slotId: SLOT_ID,
        });

        expect(undo.isError).toBeUndefined();
        expect((repository.slot.payload.slides as TestSlidePayload[])[0].state.units).toHaveLength(0);
    });

    it('adds, updates, and deletes non-unit map items through first-class MCP tools', async () => {
        const repository = new FakeRepository();
        const context = createContext(repository);

        const addAnnotation = await callMcpTool(context, 'add_annotations', {
            slotId: SLOT_ID,
            annotations: [{
                lat: 59.3293,
                lng: 18.0686,
                text: 'Civilian assembly area',
                color: '#f59e0b',
            }],
        });
        expect(addAnnotation.isError).toBeUndefined();
        const annotationId = ((addAnnotation.structuredContent as { annotations: Array<{ id: string }> }).annotations[0].id);

        const addRuler = await callMcpTool(context, 'add_rulers', {
            slotId: SLOT_ID,
            rulers: [{
                from: { lat: 59.3293, lng: 18.0686 },
                to: { lat: 59.331, lng: 18.071 },
                label: 'Standoff',
            }],
        });
        expect(addRuler.isError).toBeUndefined();

        const addDrawing = await callMcpTool(context, 'add_drawings', {
            slotId: SLOT_ID,
            drawings: [{
                points: [{ lat: 59.3293, lng: 18.0686 }, { lat: 59.331, lng: 18.071 }],
                color: '#22c55e',
            }],
        });
        expect(addDrawing.isError).toBeUndefined();

        const addImage = await callMcpTool(context, 'add_map_images', {
            slotId: SLOT_ID,
            images: [{
                url: 'data:image/png;base64,AAAA',
                bounds: [[18.06, 59.32], [18.08, 59.34]],
                opacity: 0.5,
                locked: true,
                label: 'Overlay',
            }],
        });
        expect(addImage.isError).toBeUndefined();

        const update = await callMcpTool(context, 'update_map_item', {
            slotId: SLOT_ID,
            itemType: 'ANNOTATION',
            itemId: annotationId,
            patch: { text: 'Updated civilian assembly area' },
        });
        expect(update.isError).toBeUndefined();

        const phaseState = (repository.slot.payload.slides as Array<{ state: ScenarioState }>)[0].state;
        expect(phaseState.annotations[0]).toMatchObject({ id: annotationId, text: 'Updated civilian assembly area' });
        expect(phaseState.rulers).toHaveLength(1);
        expect(phaseState.drawings).toHaveLength(1);
        expect(phaseState.mapImages).toHaveLength(1);
        expect(phaseState.mapImages?.[0].bounds).toEqual([[59.32, 18.06], [59.34, 18.08]]);

        const deleteResult = await callMcpTool(context, 'delete_phase_items', {
            slotId: SLOT_ID,
            itemType: 'ANNOTATION',
            itemIds: [annotationId],
        });
        expect(deleteResult.isError).toBeUndefined();
        expect((repository.slot.payload.slides as Array<{ state: ScenarioState }>)[0].state.annotations).toHaveLength(0);
    });

    it('updates persisted display settings and persists camera tilt', async () => {
        const repository = new FakeRepository();
        const context = createContext(repository);

        const display = await callMcpTool(context, 'update_display_settings', {
            slotId: SLOT_ID,
            settings: {
                mapTheme: 'SATELLITE',
                mapEngine: 'maplibre-3d',
                mapTerrainEnabled: true,
                mapTerrainDemProvider: 'AWS_MAPZEN',
                mapBuildingsEnabled: true,
                mapGlobeEnabled: true,
            },
            viewSettings: {
                leftPanelOpen: false,
                rightPanelOpen: false,
                bottomPanelOpen: true,
            },
        });
        expect(display.isError).toBeUndefined();
        expect(repository.slot.payload.settings).toMatchObject({
            mapTheme: 'SATELLITE',
            mapEngine: 'maplibre-3d',
            mapTerrainEnabled: true,
            mapTerrainDemProvider: 'AWS_MAPZEN',
            mapBuildingsEnabled: true,
            mapGlobeEnabled: true,
        });
        expect(repository.slot.payload.viewSettings).toMatchObject({
            leftPanelOpen: false,
            rightPanelOpen: false,
            bottomPanelOpen: true,
        });

        const camera = await callMcpTool(context, 'set_camera', {
            slotId: SLOT_ID,
            lat: 59.3293,
            lng: 18.0686,
            zoom: 15,
            bearing: 35,
            pitch: 62,
        });
        expect(camera.isError).toBeUndefined();
        expect((repository.slot.payload.slides as Array<{ camera: Record<string, unknown> }>)[0].camera).toMatchObject({
            center: { lat: 59.3293, lng: 18.0686 },
            zoom: 15,
            bearing: 35,
            pitch: 62,
        });
    });

    it('manages advanced unit templates and categories in faction unit libraries', async () => {
        const repository = new FakeRepository();
        const context = createContext(repository);

        const categoryResult = await callMcpTool(context, 'manage_unit_category', {
            slotId: SLOT_ID,
            factionId: 'BLUE',
            action: 'UPSERT',
            category: {
                id: 'cat_electronic',
                label: 'Electronic Warfare',
                order: 99,
            },
        });
        expect(categoryResult.isError).toBeUndefined();

        const unitResult = await callMcpTool(context, 'manage_unit_template', {
            slotId: SLOT_ID,
            factionId: 'BLUE',
            action: 'UPSERT',
            unit: {
                id: 'EW_TEAM',
                label: 'EW Team',
                type: 'LAND',
                categoryId: 'cat_electronic',
                canonicalSidc: '10031000141211000000',
                standard: 'APP-6',
                capabilities: ['Electronic Attack', 'Signals Intelligence'],
                context: 'Specialized team for training cyber-electromagnetic effects in IHL scenarios.',
                symbol: {
                    type: 'MILSYMBOL',
                    sidc: '10031000141211000000',
                    colorStrategy: 'FACTION',
                    milsymbolOptions: {
                        uniqueDesignation: 'EW-1',
                        direction: 45,
                    },
                },
            },
        });
        expect(unitResult.isError).toBeUndefined();

        const blueFaction = (repository.slot.payload.factions as Array<{
            id: string;
            unitLibrary: { categories: Array<Record<string, unknown>>; units: Array<Record<string, unknown>> };
        }>).find((faction) => faction.id === 'BLUE');
        expect(blueFaction?.unitLibrary.categories).toContainEqual(expect.objectContaining({
            id: 'cat_electronic',
            label: 'Electronic Warfare',
        }));
        expect(blueFaction?.unitLibrary.units).toContainEqual(expect.objectContaining({
            id: 'EW_TEAM',
            categoryId: 'cat_electronic',
            canonicalSidc: '10031000141211000000',
            symbol: expect.objectContaining({
                type: 'MILSYMBOL',
                sidc: '10031000141211000000',
                milsymbolOptions: expect.objectContaining({ uniqueDesignation: 'EW-1', direction: 45 }),
            }),
        }));
    });

    it('creates faction-linked buildings with information and explicit geometry', async () => {
        const repository = new FakeRepository();
        const result = await callMcpTool(createContext(repository), 'create_building', {
            slotId: SLOT_ID,
            lat: 59.3293,
            lng: 18.0686,
            label: 'Blue Command Post',
            factionId: 'BLUE',
            legalStatus: 'MILITARY_OBJECTIVE',
            controlStatus: 'CONTROLLED',
            militaryUse: 'CONFIRMED',
            information: 'Battalion command node with antenna mast and generator.',
            sizeMeters: 80,
            heightMeters: 18,
            baseMeters: 0,
        });

        expect(result.isError).toBeUndefined();
        const buildings = (repository.slot.payload.slides as TestSlidePayload[])[0].state.buildingClassifications;
        expect(buildings[0]).toMatchObject({
            label: 'Blue Command Post',
            factionId: 'BLUE',
            source: 'MCP',
            legalStatus: 'MILITARY_OBJECTIVE',
            controlStatus: 'CONTROLLED',
            militaryUse: 'CONFIRMED',
            notes: 'Battalion command node with antenna mast and generator.',
            heightMeters: 18,
        });
        expect(buildings[0].footprint).toHaveLength(4);
    });

    it('classifies existing map buildings, suggests factual status updates, and updates building metadata', async () => {
        const repository = new FakeRepository();
        const context = createContext(repository);

        const existing = await callMcpTool(context, 'classify_existing_map_building', {
            slotId: SLOT_ID,
            label: 'Riverside School',
            sourceFeatureId: 'osm-building-1',
            sourceLayerId: 'openmaptiles-building',
            footprint: [
                { lat: 59.329, lng: 18.068 },
                { lat: 59.329, lng: 18.069 },
                { lat: 59.328, lng: 18.069 },
                { lat: 59.328, lng: 18.068 },
            ],
            legalStatus: 'UNKNOWN',
            notes: 'Primary school with civilian shelter activity.',
            evidence: ['OSM amenity=school'],
        });
        expect(existing.isError).toBeUndefined();
        const buildingId = (existing.structuredContent as { building: { id: string } }).building.id;

        const suggestions = await callMcpTool(context, 'suggest_building_classifications', {
            slotId: SLOT_ID,
            buildingIds: [buildingId],
        });
        expect(suggestions.isError).toBeUndefined();
        expect((suggestions.structuredContent as { suggestions: Array<Record<string, unknown>> }).suggestions[0]).toMatchObject({
            buildingId,
            suggested: expect.objectContaining({
                legalStatus: 'PROTECTED_EDUCATIONAL',
                protectedFunction: 'Education',
            }),
        });

        const update = await callMcpTool(context, 'update_building_classification', {
            slotId: SLOT_ID,
            buildingId,
            legalStatus: 'PROTECTED_EDUCATIONAL',
            militaryUse: 'NONE',
            protectedFunction: 'Education',
            observedUse: 'Primary school and shelter',
            classificationReason: 'Scenario facts identify the site as a functioning school.',
            classificationNotes: 'Treat as protected unless later facts show loss of protection.',
            evidence: ['OSM amenity=school', 'Instructor note: shelter activity'],
        });
        expect(update.isError).toBeUndefined();

        const batch = await callMcpTool(context, 'batch_classify_buildings', {
            slotId: SLOT_ID,
            buildings: [{
                lat: 59.33,
                lng: 18.07,
                label: 'Ammo Depot',
                legalStatus: 'MILITARY_OBJECTIVE',
                militaryUse: 'CONFIRMED',
                sourceFeatureId: 'osm-building-2',
                evidence: ['Instructor marked ammunition storage.'],
            }],
        });
        expect(batch.isError).toBeUndefined();

        const buildings = (repository.slot.payload.slides as TestSlidePayload[])[0].state.buildingClassifications;
        expect(buildings).toHaveLength(2);
        expect(buildings[0]).toMatchObject({
            id: buildingId,
            source: 'OSM',
            legalStatus: 'PROTECTED_EDUCATIONAL',
            protectedFunction: 'Education',
            observedUse: 'Primary school and shelter',
            classificationReason: 'Scenario facts identify the site as a functioning school.',
            evidence: ['OSM amenity=school', 'Instructor note: shelter activity'],
        });
        expect(buildings[0]).not.toHaveProperty('confidence');
        expect(buildings[1]).toMatchObject({
            label: 'Ammo Depot',
            source: 'OSM',
            legalStatus: 'MILITARY_OBJECTIVE',
            militaryUse: 'CONFIRMED',
        });
    });

    it('imports faction unit generator libraries in one operation', async () => {
        const repository = new FakeRepository();
        const result = await callMcpTool(createContext(repository), 'manage_unit_library_import', {
            slotId: SLOT_ID,
            factionId: 'RED',
            mode: 'REPLACE',
            categories: [{
                id: 'cat_air_defense',
                label: 'Air Defense',
                order: 1,
            }],
            units: [{
                id: 'SAM_TEAM',
                label: 'SAM Team',
                type: 'LAND',
                categoryId: 'cat_air_defense',
                canonicalSidc: '10061000141412000000',
                standard: 'APP-6',
                capabilities: ['Air defense', 'Radar-guided engagement'],
                context: 'Scenario-only air defense team for IHL targeting analysis.',
                symbol: {
                    type: 'MILSYMBOL',
                    sidc: '10061000141412000000',
                    colorStrategy: 'FACTION',
                },
            }],
        });

        expect(result.isError).toBeUndefined();
        const redFaction = (repository.slot.payload.factions as Array<{
            id: string;
            unitLibrary: { categories: Array<Record<string, unknown>>; units: Array<Record<string, unknown>> };
        }>).find((faction) => faction.id === 'RED');
        expect(redFaction?.unitLibrary.categories).toEqual([expect.objectContaining({ id: 'cat_air_defense' })]);
        expect(redFaction?.unitLibrary.units).toEqual([expect.objectContaining({
            id: 'SAM_TEAM',
            categoryId: 'cat_air_defense',
            symbol: expect.objectContaining({ type: 'MILSYMBOL', sidc: '10061000141412000000' }),
        })]);
    });

    it('manages battlefield settings, objectives, and route plans', async () => {
        const repository = new FakeRepository();
        const context = createContext(repository);

        const settings = await callMcpTool(context, 'manage_battlefield_settings', {
            slotId: SLOT_ID,
            weather: 'FOG',
            windSpeed: 12,
            visibility: 800,
            civilianPattern: 'EVACUATION',
            civilianDensity: 'DENSE',
            terrain: 'URBAN',
            difficulty: 'ADVANCED',
            trainingObjectives: ['Assess precautions in low visibility', 'Track civilian evacuation routes'],
            operationalNotes: 'Fog has reduced ISR reliability.',
        });
        expect(settings.isError).toBeUndefined();

        const objectives = await callMcpTool(context, 'manage_scenario_objectives', {
            slotId: SLOT_ID,
            action: 'UPSERT',
            learningObjectives: ['Explain feasible precautions before attack'],
            decisionPoints: [{
                id: 'decision-low-vis',
                title: 'Engage convoy in fog?',
                description: 'A suspected hostile convoy is near an evacuation corridor.',
                legalImplications: 'Tests distinction, precautions, and proportionality under uncertainty.',
                options: [
                    { id: 'hold', label: 'Hold', description: 'Delay pending verification.', legalAssessment: 'LIKELY_LAWFUL' },
                    { id: 'engage', label: 'Engage now', description: 'Strike on the first report.', legalAssessment: 'LIKELY_UNLAWFUL' },
                ],
            }],
            injects: [{
                id: 'inject-civilians',
                type: 'CIVILIAN',
                title: 'Evacuees enter the route',
                description: 'A civilian group moves into the suspected convoy route.',
                impact: 'HIGH',
                requiresAction: true,
                relatedDecisionPointId: 'decision-low-vis',
            }],
        });
        expect(objectives.isError).toBeUndefined();

        const route = await callMcpTool(context, 'create_route_plan', {
            slotId: SLOT_ID,
            faction: 'BLUE',
            label: 'Evacuation Support Route',
            routeSnapMode: 'FREE',
            waypoints: [
                { lat: 59.3293, lng: 18.0686 },
                { lat: 59.33, lng: 18.0695 },
                { lat: 59.331, lng: 18.071 },
            ],
        });
        expect(route.isError).toBeUndefined();

        const state = (repository.slot.payload.slides as Array<{ state: ScenarioState }>)[0].state;
        expect(state.environment).toMatchObject({
            weather: 'FOG',
            windSpeed: 12,
            visibility: 800,
            civilianPattern: 'EVACUATION',
            civilianDensity: 'DENSE',
            terrain: 'URBAN',
            difficulty: 'ADVANCED',
        });
        expect(state.learningObjectives).toEqual([
            'Assess precautions in low visibility',
            'Track civilian evacuation routes',
            'Explain feasible precautions before attack',
        ]);
        expect(state.decisionPoints?.[0]).toMatchObject({ id: 'decision-low-vis', phaseId: 'phase-1' });
        expect(state.injects?.[0]).toMatchObject({ id: 'inject-civilians', relatedDecisionPointId: 'decision-low-vis' });
        expect(state.arrows[0]).toMatchObject({
            label: 'Evacuation Support Route',
            pathMode: 'ROUTED',
            routeSnapMode: 'FREE',
            routeStatus: 'READY',
        });
        expect(state.arrows[0].routeWaypoints).toHaveLength(1);
    });

    it('imports, queries, exports, reviews, and checks GeoJSON-backed map layers', async () => {
        const repository = new FakeRepository();
        const context = createContext(repository);

        const imported = await callMcpTool(context, 'import_geojson_layer', {
            slotId: SLOT_ID,
            layerId: 'layer-imported',
            layerLabel: 'Imported urban features',
            featureCollection: {
                type: 'FeatureCollection',
                features: [
                    {
                        type: 'Feature',
                        geometry: {
                            type: 'Polygon',
                            coordinates: [[
                                [18.068, 59.329],
                                [18.069, 59.329],
                                [18.069, 59.33],
                                [18.068, 59.33],
                                [18.068, 59.329],
                            ]],
                        },
                        properties: {
                            building: true,
                            label: 'Imported Hospital',
                            legalStatus: 'PROTECTED_MEDICAL',
                            observedUse: 'Emergency ward',
                        },
                    },
                    {
                        type: 'Feature',
                        geometry: { type: 'LineString', coordinates: [[18.067, 59.328], [18.071, 59.332]] },
                        properties: { label: 'Evacuation trace', color: '#22c55e' },
                    },
                ],
            },
        });
        expect(imported.isError).toBeUndefined();

        const attack = await callMcpTool(context, 'draw_tactical_arrow', {
            slotId: SLOT_ID,
            from_lat: 59.327,
            from_lng: 18.066,
            to_lat: 59.3295,
            to_lng: 18.0685,
            type: 'ATTACK',
            burstRadius: 120,
            munitionType: 'Training munition',
            targetDescription: 'Point near imported hospital',
        });
        expect(attack.isError).toBeUndefined();

        const query = await callMcpTool(context, 'query_map_features_in_area', {
            slotId: SLOT_ID,
            bbox: { north: 59.333, south: 59.327, east: 18.072, west: 18.066 },
            includeGeometry: true,
        });
        expect(query.isError).toBeUndefined();
        expect((query.structuredContent as { counts: { scenarioFeatures: number } }).counts.scenarioFeatures).toBeGreaterThanOrEqual(2);

        const exported = await callMcpTool(context, 'export_geojson_layer', {
            slotId: SLOT_ID,
            layerId: 'layer-imported',
        });
        expect(exported.isError).toBeUndefined();
        expect((exported.structuredContent as { featureCount: number }).featureCount).toBeGreaterThanOrEqual(2);

        const check = await callMcpTool(context, 'scenario_consistency_check', {
            slotId: SLOT_ID,
        });
        expect(check.isError).toBeUndefined();
        expect((check.structuredContent as { issueCount: number }).issueCount).toBeGreaterThan(0);

        const review = await callMcpTool(context, 'create_after_action_review', {
            slotId: SLOT_ID,
            includeGeojson: true,
        });
        expect(review.isError).toBeUndefined();
        expect((review.structuredContent as { strikeReview: { impactedBuildingCount: number } }).strikeReview.impactedBuildingCount).toBeGreaterThan(0);
    });

    it('manages mission binder metadata, bulk transforms map items, and recalculates routes', async () => {
        const repository = new FakeRepository();
        const context = createContext(repository);

        const route = await callMcpTool(context, 'create_route_plan', {
            slotId: SLOT_ID,
            faction: 'BLUE',
            routeSnapMode: 'FREE',
            waypoints: [
                { lat: 59.3293, lng: 18.0686 },
                { lat: 59.33, lng: 18.0695 },
                { lat: 59.331, lng: 18.071 },
            ],
        });
        expect(route.isError).toBeUndefined();
        const arrowId = ((route.structuredContent as { arrows: Array<{ id: string }> }).arrows[0]).id;

        const recalc = await callMcpTool(context, 'route_recalculate', {
            slotId: SLOT_ID,
            arrowIds: [arrowId],
            routeSnapMode: 'FREE',
        });
        expect(recalc.isError).toBeUndefined();

        const unit = await callMcpTool(context, 'deploy_unit', {
            slotId: SLOT_ID,
            faction: 'BLUE',
            type: 'INFANTRY',
            lat: 59.3293,
            lng: 18.0686,
            label: 'Bulk Move Unit',
        });
        expect(unit.isError).toBeUndefined();
        const unitId = (unit.structuredContent as { unit: { id: string } }).unit.id;

        const moved = await callMcpTool(context, 'bulk_transform_map_items', {
            slotId: SLOT_ID,
            action: 'MOVE',
            items: [{ itemType: 'UNIT', itemId: unitId }],
            dxMeters: 100,
            dyMeters: 0,
        });
        expect(moved.isError).toBeUndefined();

        const binder = await callMcpTool(context, 'manage_mission_binder', {
            slotId: SLOT_ID,
            action: 'UPSERT',
            documents: [{
                name: 'ROE Annex.txt',
                mimeType: 'text/plain',
                data: 'Um9F',
                kind: 'ROE',
                tags: ['roe', 'training'],
                summary: 'Rules for the training lane.',
            }],
        });
        expect(binder.isError).toBeUndefined();

        const tagged = await callMcpTool(context, 'manage_mission_binder', {
            slotId: SLOT_ID,
            action: 'TAG',
            documentNames: ['ROE Annex.txt'],
            tags: ['reviewed'],
            source: 'MCP test',
        });
        expect(tagged.isError).toBeUndefined();

        const state = (repository.slot.payload.slides as Array<{ state: ScenarioState }>)[0].state;
        expect(state.units[0].position.lng).toBeGreaterThan(18.0686);
        expect(state.arrows[0]).toMatchObject({ routeSnapMode: 'FREE', routeStatus: 'READY' });
        expect(state.missionBinder?.[0]).toMatchObject({
            name: 'ROE Annex.txt',
            kind: 'ROE',
            tags: ['roe', 'training', 'reviewed'],
            source: 'MCP test',
        });
    });

    it('manages presenter polls, teams, and viewer permissions in persisted presenter settings', async () => {
        const repository = new FakeRepository();
        const context = createContext(repository);

        const pollResult = await callMcpTool(context, 'upsert_poll', {
            slotId: SLOT_ID,
            poll: {
                question: 'Was the target verification sufficient?',
                type: 'quiz',
                options: [
                    { text: 'Yes' },
                    { text: 'No', isCorrect: true },
                ],
            },
            setActive: true,
        });
        expect(pollResult.isError).toBeUndefined();

        const teamResult = await callMcpTool(context, 'manage_team', {
            slotId: SLOT_ID,
            action: 'UPSERT',
            teamId: 'alpha',
            name: 'Alpha',
            color: '#2563eb',
        });
        expect(teamResult.isError).toBeUndefined();

        const assignResult = await callMcpTool(context, 'manage_team', {
            slotId: SLOT_ID,
            action: 'ASSIGN_VIEWER',
            teamId: 'alpha',
            viewerId: 'viewer-1',
        });
        expect(assignResult.isError).toBeUndefined();

        const permissionsResult = await callMcpTool(context, 'update_viewer_permissions', {
            slotId: SLOT_ID,
            permissions: {
                canMeasure: true,
                canAddAnnotations: true,
            },
        });
        expect(permissionsResult.isError).toBeUndefined();

        const objectivesResult = await callMcpTool(context, 'manage_scenario_objectives', {
            slotId: SLOT_ID,
            learningObjectives: ['Explain why target verification changes the IHL assessment'],
        });
        expect(objectivesResult.isError).toBeUndefined();

        const generatedPolls = await callMcpTool(context, 'create_poll_or_quiz_from_objectives', {
            slotId: SLOT_ID,
            type: 'quiz',
            questionCount: 1,
        });
        expect(generatedPolls.isError).toBeUndefined();

        const sessionResult = await callMcpTool(context, 'manage_presenter_session', {
            slotId: SLOT_ID,
            action: 'SET_VIEW',
            viewSettings: {
                showMapLayerControls: true,
                syncViewerCamera: true,
            },
        });
        expect(sessionResult.isError).toBeUndefined();

        const presenterSettings = repository.slot.payload.presenterSettings as Record<string, unknown>;
        expect(presenterSettings.activePollId).toBe((pollResult.structuredContent as { poll: { id: string } }).poll.id);
        expect((presenterSettings.polls as unknown[])).toHaveLength(2);
        expect(presenterSettings.viewerPermissions).toMatchObject({ canMeasure: true, canAddAnnotations: true });
        expect(presenterSettings.viewSettings).toMatchObject({ showMapLayerControls: true, syncViewerCamera: true });
        expect(presenterSettings.teamSettings).toMatchObject({
            enabled: true,
            teams: [expect.objectContaining({ id: 'alpha', members: ['viewer-1'] })],
        });
    });

    it('exports cloud saves with selective export options without mutating the slot', async () => {
        const repository = new FakeRepository(createScenario({
            slides: [{
                id: 'phase-1',
                name: 'Export Phase',
                state: createState({
                    units: [{ id: 'unit-1', faction: 'BLUE', type: 'INFANTRY', position: { lat: 59.3293, lng: 18.0686 } }],
                    notes: 'Training context',
                }),
            }],
        }));

        const result = await callMcpTool(createContext(repository), 'export_cloud_save', {
            slotId: SLOT_ID,
            options: {
                includeMapState: false,
                includeTrainingContext: true,
            },
        });

        expect(result.isError).toBeUndefined();
        const payload = (result.structuredContent as { payload: CurrentScenarioFile }).payload;
        expect(payload.slides[0].state.units).toHaveLength(0);
        expect((repository.slot.payload.slides as TestSlidePayload[])[0].state.units).toHaveLength(1);
    });

    it('rejects malformed raw commands and live-session payloads before dispatching them', async () => {
        const badCommand = await callMcpTool(createContext(), 'apply_scenario_commands', {
            slotId: SLOT_ID,
            commands: [{
                type: 'item.delete',
                itemType: 'UNIT',
                itemIds: ['unit-1'],
            }],
        });
        expect(badCommand.isError).toBe(true);
        expect(badCommand.content[0]?.text).toContain('commandId');

        const badLiveAction = await callMcpTool(createContext(), 'send_live_session_action', {
            slotId: SLOT_ID,
            action: {
                type: 'SET_CAMERA',
                payload: { zoom: 12 },
            },
        });
        expect(badLiveAction.isError).toBe(true);
        expect(badLiveAction.content[0]?.text).toContain('lat');
    });

    it('duplicates linked units and arrows without pointing copied arrows back to the source phase', async () => {
        const repository = new FakeRepository(createScenario({
            slides: [
                {
                    id: 'phase-source',
                    name: 'Source Phase',
                    state: createState({
                        units: [
                            { id: 'unit-source-1', faction: 'BLUE', type: 'INFANTRY', position: { lat: 59.3293, lng: 18.0686 } },
                            { id: 'unit-source-2', faction: 'RED', type: 'INFANTRY', position: { lat: 59.331, lng: 18.071 } },
                        ],
                        arrows: [{
                            id: 'arrow-source-1',
                            from: { lat: 59.3293, lng: 18.0686 },
                            to: { lat: 59.331, lng: 18.071 },
                            color: '#2563eb',
                            arrowType: 'MOVEMENT',
                            sourceUnitId: 'unit-source-1',
                            targetUnitId: 'unit-source-2',
                        }],
                    }),
                },
                {
                    id: 'phase-target',
                    name: 'Target Phase',
                    state: createState(),
                },
            ],
        }));

        const result = await callMcpTool(createContext(repository), 'duplicate_phase_items', {
            slotId: SLOT_ID,
            fromPhaseIndex: 0,
            toPhaseIndex: 1,
            itemTypes: ['units', 'arrows'],
        });

        expect(result.isError).toBeUndefined();
        const targetState = (repository.slot.payload.slides as TestSlidePayload[])[1].state;
        expect(targetState.units).toHaveLength(2);
        expect(targetState.arrows).toHaveLength(1);
        expect(targetState.units.map((unit) => unit.id)).not.toContain('unit-source-1');
        expect(targetState.arrows[0].sourceUnitId).toBe(targetState.units[0].id);
        expect(targetState.arrows[0].targetUnitId).toBe(targetState.units[1].id);
    });

    it('deletes cloud saves through the MCP repository surface', async () => {
        const repository = new FakeRepository();
        const result = await callMcpTool(createContext(repository), 'delete_cloud_save', {
            slotId: SLOT_ID,
        });

        expect(result.isError).toBeUndefined();
        expect(repository.deletedSlot?.id).toBe(SLOT_ID);
    });

    it('sends live actions on a private channel, and says so when they could not be sent', async () => {
        const action = { slotId: SLOT_ID, action: { type: 'CLOSE_POLL', payload: {} } };
        const channels: unknown[] = [];
        const sent = await callMcpTool(createContext(undefined, 'SUBSCRIBED', channels), 'send_live_session_action', action);
        expect(sent.isError).toBeUndefined();
        expect(channels).toEqual([{
            name: `mcp-cloud:${OWNER_ID}:${SLOT_ID}`,
            options: { config: expect.objectContaining({ private: true }) },
        }]);

        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const failed = await callMcpTool(createContext(undefined, 'CHANNEL_ERROR'), 'send_live_session_action', action);
        warn.mockRestore();
        expect(failed.isError).toBe(true);
    });

    const suggestFor = async (label: string, notes?: string) => {
        const context = createContext(new FakeRepository(createScenario({
            slides: [{
                id: 'phase-1',
                name: 'Names',
                state: createState({
                    buildingClassifications: [{
                        id: 'building-1', label, notes, centroid: { lat: 1, lng: 1 },
                        footprint: [{ lat: 1, lng: 1 }, { lat: 1, lng: 2 }, { lat: 2, lng: 1 }],
                        legalStatus: 'UNKNOWN', controlStatus: 'UNKNOWN', militaryUse: 'UNKNOWN', source: 'MCP',
                    }] as unknown as ScenarioState['buildingClassifications'],
                }),
            }],
        })));
        const result = await callMcpTool(context, 'suggest_building_classifications', { slotId: SLOT_ID });
        expect(result.isError).toBeUndefined();
        return (result.structuredContent as { suggestions: Array<{ suggested: Record<string, unknown> }> }).suggestions[0]?.suggested;
    };

    it.each(['Bus depot', 'Inactive factory', 'Sports hall', 'Company headquarters', 'Support centre'])('has no opinion about "%s"', async (label) => {
        expect(await suggestFor(label)).toBeUndefined();
    });

    it('sees a humanitarian organization in "UNHCR headquarters"', async () => {
        expect(await suggestFor('UNHCR headquarters')).toMatchObject({ legalStatus: 'CIVILIAN_OBJECT', militaryUse: 'UNKNOWN' });
    });

    it.each(['Army barracks', 'Command post, confirmed active', 'Ammo depot'])('only suspects military use from the name "%s"', async (label) => {
        const suggested = await suggestFor(label);
        expect(suggested).toMatchObject({
            legalStatus: 'UNKNOWN',
            militaryUse: 'SUSPECTED',
            classificationReason: 'The name suggests possible military use; verify.',
        });
        expect(suggested).not.toHaveProperty('controlStatus');
    });

    it('keeps the protected status of a school with ammunition in it, and raises the suspicion', async () => {
        expect(await suggestFor('Riverside School', 'Ammunition reported in the cellar')).toMatchObject({
            legalStatus: 'PROTECTED_EDUCATIONAL', militaryUse: 'SUSPECTED',
        });
    });

    it('does not call an attack lawful because it was verified', async () => {
        const result = await callMcpTool(createContext(), 'start_learn_session', { slotId: SLOT_ID });
        const { cards } = (result.structuredContent as {
            learnSession: { cards: Array<{ options?: Array<{ label: string; legalAssessment: string }> }> };
        }).learnSession;
        expect(cards[0].options?.find(({ label }) => label.startsWith('Corroborate'))?.legalAssessment).toBe('UNCERTAIN');
    });
});
