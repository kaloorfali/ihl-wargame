import { describe, expect, it } from 'vitest';
import { describeScenarioRepair } from './repair';
import { openScenario, parseAndMigrateScenario } from './schema';

const position = { lat: 59.3, lng: 18 };
const unit = (id: string, extra: Record<string, unknown> = {}) => ({ id, faction: 'BLUE', type: 'INFANTRY', position, ...extra });
const arrow = (extra: Record<string, unknown> = {}) => ({
    id: 'a1', from: position, to: { lat: 59.31, lng: 18.01 }, color: '#f00', arrowType: 'ATTACK', ...extra,
});
const file = (state: Record<string, unknown>, extra: Record<string, unknown> = {}) => JSON.stringify({
    schemaVersion: '3.0', version: '3.0', scenarioName: 'Exercise', factions: [],
    slides: [{ id: 'p1', state: { units: [], arrows: [], rulers: [], environment: {}, ...state } }],
    ...extra,
});

describe('openScenario', () => {
    it('leaves a sound scenario alone', () => {
        const json = file({ units: [unit('u1')], arrows: [arrow({ burstRadius: 0 })] });
        const { data, repair } = openScenario(json);
        expect(repair).toBeNull();
        expect(data.slides[0].state.arrows[0].burstRadius).toBe(0);
        expect(describeScenarioRepair(repair)).toBeNull();
    });

    it('drops only the item that cannot be used', () => {
        const json = file({
            units: [unit('u1'), unit('u2', { position: { lat: 'x', lng: 18 } }), unit('u3')],
            arrows: [arrow(), { ...arrow(), id: 'a2', to: position }],
        });
        expect(() => parseAndMigrateScenario(json)).toThrow();
        const { data, repair } = openScenario(json);
        expect(data.slides[0].state.units.map(({ id }) => id)).toEqual(['u1', 'u3']);
        expect(data.slides[0].state.arrows.map(({ id }) => id)).toEqual(['a1']);
        expect(repair?.removedItems).toBe(2);
        expect(describeScenarioRepair(repair)).toContain('2 damaged items were left out');
    });

    it('keeps an item that can do without the bad value', () => {
        const { data, repair } = openScenario(file({ arrows: [arrow({ burstRadius: -5, strokeWidth: 0 })] }));
        expect(data.slides[0].state.arrows).toHaveLength(1);
        expect(data.slides[0].state.arrows[0].burstRadius).toBeUndefined();
        expect(repair).toEqual({ removedItems: 0, correctedValues: 2 });
    });

    it('puts items from beyond the 180th meridian back on the map', () => {
        const { data } = openScenario(file({ units: [unit('u1', { position: { lat: -17, lng: 181.5 } })] }));
        expect(data.slides[0].state.units[0].position).toEqual({ lat: -17, lng: -178.5 });
    });

    it('opens the other phases, and the scenario without unknown settings', () => {
        const good = { id: 'p1', state: { units: [unit('u1')], arrows: [], rulers: [] } };
        const { data } = openScenario(JSON.stringify({
            schemaVersion: '3.0', version: '3.0', slides: [good, { id: 'p2' }],
            factions: [
                { id: 'BLUE', label: 'Blue', color: '#00f', unitLibrary: { units: [{ id: 5 }], categories: [] } },
                { label: 'No id' },
            ],
            settings: { mapTheme: 'NEON', symbolSize: 40 },
            scenarioTimeline: { clock: 'broken', events: [], unitTracks: {} },
        }));
        expect(data.slides.map(({ id }) => id)).toEqual(['p1']);
        expect(data.factions.some(({ id }) => id === 'BLUE')).toBe(true);
        expect(data.settings?.symbolSize).toBe(40);
        expect(data.settings?.mapTheme).toBeUndefined();
    });

    it('still refuses what is not a scenario', () => {
        expect(() => openScenario('not json')).toThrow('Invalid JSON format');
        expect(() => openScenario('{}')).toThrow('Could not load scenario file');
        expect(() => openScenario('{"slides":[{"id":"p1"}]}')).toThrow('Could not load scenario file');
    });
});
