import { describe, it, expect } from 'vitest';
import {
    PositionSchema,
    MapUnitSchema,
    MapArrowSchema,
    MapOverlaySchema,
    MapZoneSchema,
    ScenarioStateSchema,
    SlideSchema,
    ScenarioFileSchemaV3,
    validateScenarioFile,
    validateScenarioState,
    isValidScenarioFile,
    parseAndValidateScenario,
    detectScenarioVersion,
    EnvironmentWeatherSchema,
    EnvironmentVisibilitySchema,
} from './validation';

describe('validation schemas', () => {
    describe('PositionSchema', () => {
        it('should validate valid position', () => {
            const result = PositionSchema.safeParse({ lat: 51.505, lng: -0.09 });
            expect(result.success).toBe(true);
        });

        it('should reject position without lat', () => {
            const result = PositionSchema.safeParse({ lng: -0.09 });
            expect(result.success).toBe(false);
        });

        it('should reject position without lng', () => {
            const result = PositionSchema.safeParse({ lat: 51.505 });
            expect(result.success).toBe(false);
        });

        it('should reject non-numeric coordinates', () => {
            const result = PositionSchema.safeParse({ lat: 'north', lng: 'west' });
            expect(result.success).toBe(false);
        });

        it('should reject out-of-range coordinates', () => {
            const result = PositionSchema.safeParse({ lat: 95, lng: -190 });
            expect(result.success).toBe(false);
        });
    });

    describe('MapUnitSchema', () => {
        it('should validate minimal unit', () => {
            const unit = {
                id: 'unit-1',
                faction: 'BLUE',
                type: 'INFANTRY',
                position: { lat: 51.505, lng: -0.09 },
            };
            const result = MapUnitSchema.safeParse(unit);
            expect(result.success).toBe(true);
        });

        it('should validate unit with optional fields', () => {
            const unit = {
                id: 'unit-1',
                faction: 'BLUE',
                type: 'INFANTRY',
                position: { lat: 51.505, lng: -0.09 },
                label: '1st Platoon',
                capabilities: ['Direct Fire', 'Medical'],
                rangeMeters: 1200,
                rangePurpose: 'ENGAGEMENT',
                status: 'ACTIVE',
                context: 'Defending position',
                createdByViewerId: 'viewer-1',
                createdByViewerName: 'Presenter',
                isPresenterCreated: true,
                createdAt: 1700000000,
            };
            const result = MapUnitSchema.safeParse(unit);
            expect(result.success).toBe(true);
        });

        it('rejects invalid unit range purposes', () => {
            const result = MapUnitSchema.safeParse({
                id: 'unit-1',
                faction: 'CIV',
                type: 'CIVILIAN',
                position: { lat: 51.505, lng: -0.09 },
                rangeMeters: 250,
                rangePurpose: 'ATTACKED_AREA',
            });

            expect(result.success).toBe(false);
        });

        it('should reject unit without id', () => {
            const unit = {
                faction: 'BLUE',
                type: 'INFANTRY',
                position: { lat: 51.505, lng: -0.09 },
            };
            const result = MapUnitSchema.safeParse(unit);
            expect(result.success).toBe(false);
        });

        it('should validate all unit statuses', () => {
            const statuses = ['ACTIVE', 'DAMAGED', 'INCAPACITATED', 'SURRENDERING', 'MEDICAL'];
            for (const status of statuses) {
                const unit = {
                    id: 'unit-1',
                    faction: 'BLUE',
                    type: 'INFANTRY',
                    position: { lat: 51.505, lng: -0.09 },
                    status,
                };
                const result = MapUnitSchema.safeParse(unit);
                expect(result.success).toBe(true);
            }
        });
    });

    describe('MapArrowSchema', () => {
        it('should validate minimal arrow', () => {
            const arrow = {
                id: 'arrow-1',
                from: { lat: 51.505, lng: -0.09 },
                to: { lat: 51.51, lng: -0.08 },
                color: '#ff0000',
            };
            const result = MapArrowSchema.safeParse(arrow);
            expect(result.success).toBe(true);
        });

        it('should validate attack arrow with all fields', () => {
            const arrow = {
                id: 'arrow-1',
                from: { lat: 51.505, lng: -0.09 },
                to: { lat: 51.51, lng: -0.08 },
                color: '#ff0000',
                faction: 'BLUE',
                arrowType: 'ATTACK',
                sourceUnitId: 'unit-1',
                targetUnitId: 'unit-2',
                label: 'Main Effort',
                burstRadius: 50,
                munitionType: '155mm HE',
                targetDescription: 'Enemy position',
                collateralEstimate: 'Low',
                strokeWidth: 3,
                createdByViewerId: 'viewer-1',
                createdByViewerName: 'Presenter',
                isPresenterCreated: true,
                createdAt: 1700000000,
            };
            const result = MapArrowSchema.safeParse(arrow);
            expect(result.success).toBe(true);
        });

        it('should reject invalid arrow type', () => {
            const arrow = {
                id: 'arrow-1',
                from: { lat: 51.505, lng: -0.09 },
                to: { lat: 51.51, lng: -0.08 },
                color: '#ff0000',
                arrowType: 'INVALID',
            };
            const result = MapArrowSchema.safeParse(arrow);
            expect(result.success).toBe(false);
        });

        it('should reject degenerate arrows', () => {
            const arrow = {
                id: 'arrow-1',
                from: { lat: 51.505, lng: -0.09 },
                to: { lat: 51.505, lng: -0.09 },
                color: '#ff0000',
            };
            const result = MapArrowSchema.safeParse(arrow);
            expect(result.success).toBe(false);
        });
    });

    describe('MapZoneSchema', () => {
        it('should reject non-positive rectangle dimensions', () => {
            const zone = {
                id: 'zone-1',
                type: 'RECTANGLE',
                position: { lat: 51.505, lng: -0.09 },
                width: 0,
                height: 100,
                color: '#ffffff',
            };
            const result = MapZoneSchema.safeParse(zone);
            expect(result.success).toBe(false);
        });
    });

    describe('MapOverlaySchema', () => {
        it('should normalize inverted bounds', () => {
            const overlay = {
                id: 'overlay-1',
                url: 'data:image/png;base64,abc',
                bounds: [[12, 20], [10, 18]],
            };
            const result = MapOverlaySchema.safeParse(overlay);
            expect(result.success).toBe(true);
            if (result.success) {
                expect(result.data.bounds).toEqual([[10, 18], [12, 20]]);
            }
        });

        it('should reject scriptable image overlay sources', () => {
            const overlay = {
                id: 'overlay-1',
                url: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIi8+',
                bounds: [[10, 18], [12, 20]],
            };

            const result = MapOverlaySchema.safeParse(overlay);
            expect(result.success).toBe(false);
        });

        it('should trim safe image overlay sources during validation', () => {
            const overlay = {
                id: 'overlay-1',
                url: '  https://example.com/overlay.png  ',
                bounds: [[10, 18], [12, 20]],
            };

            const result = MapOverlaySchema.safeParse(overlay);
            expect(result.success).toBe(true);
            if (result.success) {
                expect(result.data.url).toBe('https://example.com/overlay.png');
            }
        });
    });

    describe('EnvironmentSchemas', () => {
        it('should validate weather options', () => {
            const weathers = ['CLEAR', 'OVERCAST', 'RAIN', 'STORM', 'FOG', 'SNOW'];
            for (const weather of weathers) {
                const result = EnvironmentWeatherSchema.safeParse(weather);
                expect(result.success).toBe(true);
            }
        });

        it('should validate visibility options', () => {
            const visibilities = ['EXCELLENT', 'GOOD', 'MODERATE', 'POOR', 'VERY_POOR'];
            for (const visibility of visibilities) {
                const result = EnvironmentVisibilitySchema.safeParse(visibility);
                expect(result.success).toBe(true);
            }
        });
    });

    describe('ScenarioStateSchema', () => {
        it('should validate minimal scenario state', () => {
            const state = {
                units: [],
                arrows: [],
                rulers: [],
            };
            const result = ScenarioStateSchema.safeParse(state);
            expect(result.success).toBe(true);
        });

        it('should validate full scenario state', () => {
            const state = {
                units: [
                    { id: 'u1', faction: 'BLUE', type: 'INFANTRY', position: { lat: 51.5, lng: -0.1 } },
                ],
                arrows: [
                    { id: 'a1', from: { lat: 51.5, lng: -0.1 }, to: { lat: 51.51, lng: -0.09 }, color: '#ff0000' },
                ],
                rulers: [],
                zones: [
                    { id: 'z1', type: 'CIRCLE', position: { lat: 51.5, lng: -0.1 }, radius: 100, color: '#00ff00' },
                ],
                annotations: [
                    { id: 'an1', position: { lat: 51.5, lng: -0.1 }, text: 'Note' },
                ],
                environment: {
                    time: '0600',
                    weather: 'CLEAR',
                    visibility: 'GOOD',
                    windSpeed: 15,
                    civilianDensity: 'DENSE',
                },
                notes: 'Test notes',
                missionBinder: [
                    { name: 'ROE.pdf', mimeType: 'application/pdf', data: 'base64' },
                ],
                decisionPoints: [
                    {
                        id: 'dp-1',
                        phaseId: 'slide-1',
                        title: 'Engage or hold?',
                        description: 'Enemy at school perimeter',
                        options: [
                            { id: 'opt-1', label: 'Hold', description: 'Hold fire' },
                        ],
                        legalImplications: 'Distinction and precautions',
                    },
                ],
                injects: [
                    {
                        id: 'inj-1',
                        phaseId: 'slide-1',
                        type: 'INTEL',
                        title: 'New ISR feed',
                        description: 'Civilians moved toward AO',
                        impact: 'MEDIUM',
                        requiresAction: true,
                    },
                ],
                roe: 'Rules of engagement',
            };
            const result = ScenarioStateSchema.safeParse(state);
            expect(result.success).toBe(true);
        });
    });

    describe('SlideSchema', () => {
        it('should validate slide with minimal state', () => {
            const slide = {
                id: 'slide-1',
                state: {
                    units: [],
                    arrows: [],
                    rulers: [],
                },
            };
            const result = SlideSchema.safeParse(slide);
            expect(result.success).toBe(true);
        });

        it('should validate slide with name', () => {
            const slide = {
                id: 'slide-1',
                name: 'Phase 1: Initial Deployment',
                state: {
                    units: [],
                    arrows: [],
                    rulers: [],
                },
                camera: {
                    center: { lat: 51.505, lng: -0.09 },
                    zoom: 13,
                    bearing: 45,
                    pitch: 30,
                },
                notes: 'Presenter briefing notes',
            };
            const result = SlideSchema.safeParse(slide);
            expect(result.success).toBe(true);
        });
    });

    describe('ScenarioFileSchemaV3', () => {
        it('preserves timeline settings during validation', () => {
            const result = ScenarioFileSchemaV3.safeParse({
                schemaVersion: '3.0',
                slides: [
                    {
                        id: 'slide-1',
                        state: {
                            units: [],
                            arrows: [],
                            rulers: [],
                        },
                    },
                ],
                factions: [],
                scenarioTimeline: {
                    clock: {
                        mode: 'EVENT_TIMELINE',
                        startTime: 1767225600000,
                        currentTime: 1767229200000,
                        timeZone: 'UTC',
                        snapMinutes: 15,
                        playbackSpeed: 1,
                    },
                    events: [],
                    unitTracks: {},
                    settings: {
                        visibleSpanMs: 172800000,
                        showMovementPaths: false,
                    },
                },
            });

            expect(result.success).toBe(true);
            if (result.success) {
                expect(result.data.scenarioTimeline?.settings).toEqual({
                    visibleSpanMs: 172800000,
                    showMovementPaths: false,
                });
            }
        });

        it('preserves global fallback unit definitions during validation', () => {
            const result = ScenarioFileSchemaV3.safeParse({
                schemaVersion: '3.0',
                slides: [
                    {
                        id: 'slide-1',
                        state: {
                            units: [],
                            arrows: [],
                            rulers: [],
                        },
                    },
                ],
                factions: [],
                unitDefinitions: [
                    {
                        id: 'CUSTOM_RECON',
                        label: 'Custom Recon',
                        symbol: {
                            type: 'SVG',
                            svgKey: 'RECON',
                        },
                        type: 'LAND',
                    },
                ],
            });

            expect(result.success).toBe(true);
            if (result.success) {
                expect(result.data.unitDefinitions?.[0]?.id).toBe('CUSTOM_RECON');
            }
        });

        it('preserves presenter location settings during validation', () => {
            const result = ScenarioFileSchemaV3.safeParse({
                schemaVersion: '3.0',
                slides: [
                    {
                        id: 'slide-1',
                        state: {
                            units: [],
                            arrows: [],
                            rulers: [],
                        },
                    },
                ],
                factions: [],
                presenterSettings: {
                    locationSettings: {
                        enabled: true,
                        requestActive: true,
                        requestId: 'request-1',
                    },
                },
            });

            expect(result.success).toBe(true);
            if (result.success) {
                expect(result.data.presenterSettings?.locationSettings).toEqual(expect.objectContaining({
                    enabled: true,
                    requestActive: true,
                    requestId: 'request-1',
                }));
            }
        });
    });
});

describe('validation functions', () => {
    const validScenario = {
        slides: [
            {
                id: 'slide-1',
                state: {
                    units: [],
                    arrows: [],
                    rulers: [],
                },
            },
        ],
    };

    describe('validateScenarioFile', () => {
        it('should validate valid scenario file', () => {
            const result = validateScenarioFile(validScenario);
            expect(result.slides).toHaveLength(1);
        });

        it('should allow empty slide arrays for runtime auto-repair', () => {
            const result = validateScenarioFile({ slides: [] });
            expect(result.slides).toEqual([]);
        });

        it('should throw on invalid scenario', () => {
            expect(() => validateScenarioFile({})).toThrow();
        });

        it('should throw with helpful error messages', () => {
            try {
                validateScenarioFile({ slides: [{ id: 'test' }] });
            } catch (error) {
                expect((error as Error).message).toContain('Could not load scenario file');
            }
        });
    });

    describe('validateScenarioState', () => {
        it('should validate valid state', () => {
            const state = { units: [], arrows: [], rulers: [] };
            const result = validateScenarioState(state);
            expect(result.units).toEqual([]);
        });

        it('should throw on invalid state', () => {
            expect(() => validateScenarioState(null)).toThrow('Invalid scenario state');
        });
    });

    describe('isValidScenarioFile', () => {
        it('should return true for valid scenario', () => {
            expect(isValidScenarioFile(validScenario)).toBe(true);
        });

        it('should return false for invalid scenario', () => {
            expect(isValidScenarioFile({})).toBe(false);
            expect(isValidScenarioFile(null)).toBe(false);
            expect(isValidScenarioFile('string')).toBe(false);
        });
    });

    describe('parseAndValidateScenario', () => {
        it('should parse and validate valid JSON', () => {
            const json = JSON.stringify(validScenario);
            const result = parseAndValidateScenario(json);
            expect(result.slides).toHaveLength(1);
        });

        it('should normalize legacy grid sizes from kilometers to meters', () => {
            const result = parseAndValidateScenario(JSON.stringify({
                ...validScenario,
                settings: {
                    gridType: 'RECT',
                    gridSize: 1,
                },
            }));

            expect(result.settings?.gridSize).toBe(1000);
            expect(result.settings?.gridSizeUnit).toBe('meters');
        });

        it('should accept presenter pointer style "cursor"', () => {
            const scenarioWithCursorPointer = {
                ...validScenario,
                presenterSettings: {
                    pointerSettings: {
                        style: 'cursor',
                    },
                },
            };
            const json = JSON.stringify(scenarioWithCursorPointer);

            expect(() => parseAndValidateScenario(json)).not.toThrow();
        });

        it('should accept presenter settings with showLegend, showAudienceTools, and polls', () => {
            const scenarioWithPolls = {
                ...validScenario,
                presenterSettings: {
                    viewSettings: {
                        showLegend: true,
                        showAudienceTools: true,
                    },
                    polls: [
                        {
                            id: 'poll-1',
                            question: 'Which target is lawful?',
                            type: 'quiz',
                            options: [
                                { id: 'a', text: 'School', isCorrect: false },
                                { id: 'b', text: 'Confirmed artillery position', isCorrect: true },
                            ],
                            allowMultiple: false,
                            showResults: 'after_close',
                            resultsMode: 'teams',
                            individualDisplay: 'anonymous',
                            status: 'draft',
                            createdAt: 1700000000,
                        },
                    ],
                    activePollId: null,
                },
            };

            const json = JSON.stringify(scenarioWithPolls);
            expect(() => parseAndValidateScenario(json)).not.toThrow();
        });

        it('should accept legacy custom symbols without lastModified', () => {
            const scenarioWithLegacySymbol = {
                ...validScenario,
                unitDefinitions: [
                    {
                        id: 'INFANTRY',
                        label: 'Infantry',
                        symbol: {
                            type: 'SVG',
                            svgKey: 'INFANTRY',
                        },
                        type: 'LAND',
                    },
                ],
            };
            const json = JSON.stringify(scenarioWithLegacySymbol);

            expect(() => parseAndValidateScenario(json)).not.toThrow();
        });

        it('should accept canonical SIDC metadata on unit definitions', () => {
            const scenarioWithCanonicalSidc = {
                ...validScenario,
                unitDefinitions: [
                    {
                        id: 'INFANTRY',
                        label: 'Infantry',
                        symbol: {
                            type: 'SVG',
                            svgKey: 'INFANTRY',
                        },
                        type: 'LAND',
                        canonicalSidc: 'SFGPUCI--------',
                    },
                ],
            };

            expect(() => parseAndValidateScenario(JSON.stringify(scenarioWithCanonicalSidc))).not.toThrow();
        });

        it('should throw on invalid JSON', () => {
            expect(() => parseAndValidateScenario('not json')).toThrow('Invalid JSON format');
        });

        it('should throw on valid JSON but invalid scenario', () => {
            expect(() => parseAndValidateScenario('{}')).toThrow();
        });

        it('should surface field-level validation details instead of root invalid input', () => {
            try {
                parseAndValidateScenario('{}');
                throw new Error('Expected parseAndValidateScenario to throw');
            } catch (error) {
                const message = (error as Error).message;
                expect(message).toContain('Could not load scenario file');
                expect(message).toContain('- ');
                expect(message).not.toContain('file: Invalid input');
            }
        });

        it('should normalize overlay bounds when importing', () => {
            const result = parseAndValidateScenario(JSON.stringify({
                ...validScenario,
                slides: [
                    {
                        id: 'slide-1',
                        state: {
                            units: [],
                            arrows: [],
                            rulers: [],
                            mapImages: [
                                {
                                    id: 'img-1',
                                    url: 'data:image/png;base64,abc',
                                    bounds: [[20, 30], [10, -5]],
                                },
                            ],
                            zones: [],
                            annotations: [],
                            drawings: [],
                            environment: {},
                            notes: '',
                        },
                    },
                ],
            }));

            if (!result) {
                throw new Error('Expected scenario validation to succeed');
            }

            const mapImage = result.slides[0]!.state.mapImages?.[0];
            expect(mapImage?.bounds).toEqual([[10, -5], [20, 30]]);
        });
    });

    describe('detectScenarioVersion', () => {
        it('should detect V1 for basic scenario', () => {
            expect(detectScenarioVersion(validScenario)).toBe('1.0');
        });

        it('should detect V2 when version field is present', () => {
            const v2Scenario = { ...validScenario, version: '2.0' };
            expect(detectScenarioVersion(v2Scenario)).toBe('2.0');
        });

        it('should detect V2 when factions have unitLibrary', () => {
            const v2Scenario = {
                ...validScenario,
                factions: [
                    {
                        id: 'BLUE',
                        label: 'Blue Force',
                        color: '#0000ff',
                        unitLibrary: { units: [], categories: [] },
                    },
                ],
            };
            expect(detectScenarioVersion(v2Scenario)).toBe('2.0');
        });

        it('should return 1.0 for null/undefined', () => {
            expect(detectScenarioVersion(null)).toBe('1.0');
            expect(detectScenarioVersion(undefined)).toBe('1.0');
        });
    });
});
