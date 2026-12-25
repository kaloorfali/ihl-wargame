import { describe, expect, it } from 'vitest';
import { DEFAULT_FACTIONS, DEFAULT_UNIT_DEFINITIONS, INITIAL_STATE } from '../../constants';
import type { FactionDefinition, Slide, UnitDefinition } from '../../types';
import { compactScenarioFile } from './compact';
import { createCurrentScenarioFile, parseAndMigrateScenario } from './schema';

const makeFile = (factions: FactionDefinition[] = DEFAULT_FACTIONS, unitDefinitions: UnitDefinition[] = DEFAULT_UNIT_DEFINITIONS) => (
    createCurrentScenarioFile({
        scenarioName: 'Test',
        timestamp: '2026-12-25T00:00:00.000Z',
        slides: [{
            id: 'one',
            state: {
                ...structuredClone(INITIAL_STATE),
                units: [{ id: 'u', faction: 'BLUE', type: 'INFANTRY', position: { lat: 59.32932345678912, lng: 18.5 } }],
            },
        }] as Slide[],
        factions,
        unitDefinitions,
    })
);
const open = (file: unknown) => parseAndMigrateScenario(JSON.stringify(file));

describe('compactScenarioFile', () => {
    it('saves the default units by name and restores them all', () => {
        const file = makeFile();
        const compact = compactScenarioFile(file);

        expect(JSON.stringify(compact).length).toBeLessThan(JSON.stringify(file).length / 5);
        const { factions, unitDefinitions } = open(compact);
        const full = open(file);
        expect(factions).toEqual(full.factions);
        expect(unitDefinitions).toEqual(full.unitDefinitions);
    });

    it('stays small when an opened scenario is saved again', () => {
        const first = compactScenarioFile(makeFile());
        const again = compactScenarioFile(open(first));
        expect(again.factions).toEqual(first.factions);
        expect(again.unitDefinitions).toEqual(first.unitDefinitions);
    });

    it('keeps units, categories and order that somebody has changed', () => {
        const factions = structuredClone(DEFAULT_FACTIONS);
        const { unitLibrary } = factions[0];
        unitLibrary.units[1].label = 'Renamed';
        unitLibrary.units.splice(3, 1);
        unitLibrary.units.unshift({ ...structuredClone(unitLibrary.units[0]), id: 'MY_UNIT', label: 'My unit' });
        unitLibrary.categories.push({ ...unitLibrary.categories[0], id: 'MY_CATEGORY', label: 'Mine' });
        const file = makeFile(factions, []);

        expect(open(compactScenarioFile(file)).factions).toEqual(open(file).factions);
    });

    it('rounds coordinates to about a centimetre and leaves the open scenario alone', () => {
        const file = makeFile();
        const before = JSON.stringify(file);

        expect(open(compactScenarioFile(file)).slides[0].state.units[0].position).toEqual({ lat: 59.3293235, lng: 18.5 });
        expect(JSON.stringify(file)).toBe(before);
    });

    it('does not give a side units it did not have when the file is opened', () => {
        const factions = structuredClone(DEFAULT_FACTIONS);
        factions[0].unitLibrary.units = factions[0].unitLibrary.units.filter((unit) => unit.id !== 'ARMOR');
        const custom = { ...structuredClone(DEFAULT_UNIT_DEFINITIONS[0]), id: 'MY_UNIT', label: 'My unit' };
        const blue = open(makeFile(factions, [...DEFAULT_UNIT_DEFINITIONS, custom])).factions[0].unitLibrary.units.map((unit) => unit.id);
        expect(blue).toEqual([...factions[0].unitLibrary.units.map((unit) => unit.id), 'MY_UNIT']);
    });

    it('saves the layers only when somebody has changed them', () => {
        const file = makeFile();
        const layers = file.slides[0].state.layerStack!;
        expect(layers.length).toBeGreaterThan(0);
        const compact = compactScenarioFile(file);
        expect(compact.slides[0].state.layerStack).toBeUndefined();
        expect(open(compact).slides[0].state.layerStack).toEqual(layers);

        layers[0].locked = !layers[0].locked;
        expect(open(compactScenarioFile(file)).slides[0].state.layerStack).toEqual(layers);
    });

    it('opens a file that names a unit the app no longer has', () => {
        const file = compactScenarioFile(makeFile()) as unknown as { unitDefinitions: unknown[] };
        file.unitDefinitions.push('REMOVED_UNIT');
        expect(open(file).unitDefinitions).toHaveLength(DEFAULT_UNIT_DEFINITIONS.length);
    });
});
