import { describe, expect, it } from 'vitest';
import { normalizeCloudSlotPayload } from './useScenarioPersistence';

describe('normalizeCloudSlotPayload', () => {
    const minimalScenario = {
        scenarioName: 'Alpha',
        version: '2.0',
        slides: [{
            id: 'slide-1',
            state: {
                units: [],
                arrows: [],
                rulers: [],
                annotations: [],
                drawings: [],
                mapImages: [],
                zones: [],
                buildingClassifications: [],
                environment: {
                    time: '1200',
                    weather: 'CLEAR',
                    visibility: 'GOOD',
                    civilianPattern: 'NORMAL',
                },
            },
        }],
        settings: {},
        viewSettings: {},
        presenterSettings: {},
    };

    it('returns valid scenario payload unchanged', () => {
        expect(normalizeCloudSlotPayload(minimalScenario)).toEqual(minimalScenario);
    });

    it('unwraps nested payload keys and parses stringified JSON', () => {
        const wrapped = {
            payload: {
                file: JSON.stringify({
                    scenario: {
                        data: minimalScenario,
                    },
                }),
            },
        };

        expect(normalizeCloudSlotPayload(wrapped)).toEqual(minimalScenario);
    });

    it('converts legacy state-only payload into a loadable scenario file', () => {
        const legacyState = {
            units: [],
            arrows: [],
            rulers: [],
            notes: 'legacy',
        };

        const normalized = normalizeCloudSlotPayload(legacyState) as {
            slides: Array<{ state: unknown }>;
            scenarioName: string;
            version: string;
        };

        expect(normalized.scenarioName).toBe('Cloud Save');
        expect(normalized.version).toBe('2.0');
        expect(normalized.slides).toHaveLength(1);
        expect(normalized.slides[0].state).toEqual(expect.objectContaining(legacyState));
        expect((normalized.slides[0].state as Record<string, unknown>).annotations).toEqual([]);
        expect((normalized.slides[0].state as Record<string, unknown>).drawings).toEqual([]);
        expect((normalized.slides[0].state as Record<string, unknown>).mapImages).toEqual([]);
        expect((normalized.slides[0].state as Record<string, unknown>).zones).toEqual([]);
        expect((normalized.slides[0].state as Record<string, unknown>).environment).toEqual(expect.objectContaining({
            time: '1200',
            weather: 'CLEAR',
        }));
    });

    it('converts wrapper payloads with a top-level state object', () => {
        const wrappedState = {
            scenarioName: 'Legacy Wrapper',
            state: {
                units: [],
                arrows: [],
                rulers: [],
            },
        };

        const normalized = normalizeCloudSlotPayload(wrappedState) as {
            scenarioName: string;
            slides: Array<{ state: unknown }>;
        };

        expect(normalized.scenarioName).toBe('Legacy Wrapper');
        expect(normalized.slides[0].state).toEqual(expect.objectContaining(wrappedState.state));
    });

    it('fills missing state arrays in top-level legacy state payloads', () => {
        const partialLegacyState = {
            units: [{ id: 'u-1' }],
            notes: 'legacy without arrows/rulers',
        };

        const normalized = normalizeCloudSlotPayload(partialLegacyState) as {
            slides: Array<{
                state: {
                    units: unknown[];
                    arrows: unknown[];
                    rulers: unknown[];
                    notes: string;
                };
            }>;
        };

        expect(normalized.slides[0].state.units).toEqual([{ id: 'u-1' }]);
        expect(normalized.slides[0].state.arrows).toEqual([]);
        expect(normalized.slides[0].state.rulers).toEqual([]);
        expect(normalized.slides[0].state.notes).toBe('legacy without arrows/rulers');
    });

    it('fills missing state arrays in slide-based payloads', () => {
        const slidePayload = {
            scenarioName: 'Slide Legacy',
            slides: [{
                id: 'slide-a',
                state: {
                    units: [],
                },
            }],
        };

        const normalized = normalizeCloudSlotPayload(slidePayload) as {
            slides: Array<{
                id: string;
                state: {
                    units: unknown[];
                    arrows: unknown[];
                    rulers: unknown[];
                };
            }>;
        };

        expect(normalized.slides[0].id).toBe('slide-a');
        expect(normalized.slides[0].state.units).toEqual([]);
        expect(normalized.slides[0].state.arrows).toEqual([]);
        expect(normalized.slides[0].state.rulers).toEqual([]);
    });

    it('unwraps state_payload wrappers used by older cloud formats', () => {
        const wrapped = {
            snapshot_payload: {
                state_payload: {
                    units: [],
                    arrows: [],
                    rulers: [],
                },
            },
        };

        const normalized = normalizeCloudSlotPayload(wrapped) as {
            slides: Array<{ state: unknown }>;
        };

        expect(normalized.slides).toHaveLength(1);
        expect(normalized.slides[0].state).toEqual(expect.objectContaining({
            units: [],
            arrows: [],
            rulers: [],
        }));
    });

    it('finds deeply nested scenario payloads inside arrays', () => {
        const wrapped = {
            snapshots: [
                {
                    envelope: {
                        data: JSON.stringify({
                            payload: {
                                scenario: minimalScenario,
                            },
                        }),
                    },
                },
            ],
        };

        const normalized = normalizeCloudSlotPayload(wrapped);
        expect(normalized).toEqual(minimalScenario);
    });

    it('maps legacy phases arrays to slides', () => {
        const legacyPhases = {
            scenarioName: 'Phase format',
            phases: [
                {
                    id: 'phase-1',
                    state: { units: [], arrows: [], rulers: [] },
                },
                {
                    id: 'phase-2',
                    state: { units: [], arrows: [], rulers: [] },
                },
            ],
        };

        const normalized = normalizeCloudSlotPayload(legacyPhases) as {
            slides: Array<{ id: string; state: Record<string, unknown> }>;
        };

        expect(normalized.slides).toHaveLength(2);
        expect(normalized.slides[0].id).toBe('phase-1');
        expect(normalized.slides[1].id).toBe('phase-2');
    });

    it('converts numeric legacy environment visibility to enum values', () => {
        const legacyState = {
            units: [],
            arrows: [],
            rulers: [],
            environment: {
                time: 930,
                visibility: 8000,
                weather: 'CLOUDY',
            },
        };

        const normalized = normalizeCloudSlotPayload(legacyState) as {
            slides: Array<{
                state: {
                    environment: {
                        time: string;
                        visibility: string;
                        weather: string;
                    };
                };
            }>;
        };

        expect(normalized.slides[0].state.environment.time).toBe('0930');
        expect(normalized.slides[0].state.environment.visibility).toBe('GOOD');
        expect(normalized.slides[0].state.environment.weather).toBe('OVERCAST');
    });
});
