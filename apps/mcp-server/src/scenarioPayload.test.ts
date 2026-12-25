import { describe, expect, it } from 'vitest';
import { normalizeCloudSlotPayload, parseCloudScenarioPayload } from './scenarioPayload';

describe('MCP cloud scenario payload normalization', () => {
    it('unwraps nested cloud payload containers before schema migration', () => {
        const normalized = normalizeCloudSlotPayload({
            payload: {
                snapshotData: JSON.stringify({
                    scenarioName: 'Nested Scenario',
                    version: '2.0',
                    slides: [{
                        id: 'phase-1',
                        state: {
                            units: [],
                            arrows: [],
                            rulers: [],
                            environment: { time: 930, weather: 'CLEAR' },
                        },
                    }],
                    factions: [],
                    unitDefinitions: [],
                }),
            },
        });

        expect(normalized).toMatchObject({
            scenarioName: 'Nested Scenario',
            slides: [{
                id: 'phase-1',
                state: {
                    units: [],
                    arrows: [],
                    environment: {
                        time: '0930',
                    },
                },
            }],
        });
    });

    it('parses loadable payloads into the current scenario schema', () => {
        const parsed = parseCloudScenarioPayload({
            scenarioName: 'MCP Scenario',
            version: '2.0',
            slides: [{
                id: 'phase-1',
                state: {
                    units: [],
                    arrows: [],
                    rulers: [],
                    annotations: [],
                    drawings: [],
                    mapImages: [],
                    zones: [],
                    environment: {
                        time: '1200',
                        weather: 'CLEAR',
                        windSpeed: 0,
                        visibility: 10000,
                        civilianPattern: 'NORMAL',
                        civilianDensity: 'MODERATE',
                    },
                    notes: '',
                },
            }],
            factions: [],
            unitDefinitions: [],
        });

        expect(parsed.schemaVersion).toBe('3.0');
        expect(parsed.slides[0]?.state.layerStack?.length).toBeGreaterThan(0);
    });

    it('keeps weather and visibility that the app itself has written', () => {
        const { slides } = parseCloudScenarioPayload({
            version: '2.0',
            slides: [{ id: 'phase-1', state: { units: [], arrows: [], rulers: [], environment: { time: '1200', weather: 'CLOUDY', visibility: 150 } } }],
            factions: [],
        });
        expect(slides[0].state.environment).toMatchObject({ weather: 'CLOUDY', visibility: 150 });
    });
});
