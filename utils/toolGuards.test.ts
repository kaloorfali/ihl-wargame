import { describe, expect, it } from 'vitest';
import { ToolMode, type FactionDefinition, type UnitDefinition } from '../types';
import {
    ALL_TOOL_MODES,
    createUnitDragPayload,
    findKnownFactionUnitDefinition,
    getFactionUnitDefinitions,
    normalizeArrowType,
    normalizeZoneShape,
    parseUnitDragPayload,
    resolveKnownFactionId,
} from './toolGuards';

describe('toolGuards', () => {
    it('round-trips bounded unit drag payloads', () => {
        const payload = createUnitDragPayload('infantry', 'BLUE');

        expect(parseUnitDragPayload(payload)).toEqual({
            typeId: 'infantry',
            faction: 'BLUE',
        });
    });

    it('rejects malformed or oversized unit drag payloads', () => {
        expect(parseUnitDragPayload('{nope')).toBeNull();
        expect(parseUnitDragPayload(JSON.stringify({ typeId: '', faction: 'BLUE' }))).toBeNull();
        expect(parseUnitDragPayload('x'.repeat(600))).toBeNull();
    });

    it('resolves only known unit and faction ids when a faction list exists', () => {
        const units: UnitDefinition[] = [{ id: 'infantry', label: 'Infantry', symbol: 'I', type: 'LAND' }];
        const factions: FactionDefinition[] = [{ id: 'BLUE', label: 'Blue', color: '#3b82f6', unitLibrary: { categories: [], units: [] } }];

        expect(findKnownFactionUnitDefinition('infantry', 'BLUE', factions, units)).toBe(units[0]);
        expect(findKnownFactionUnitDefinition('missing', 'BLUE', factions, units)).toBeUndefined();
        expect(resolveKnownFactionId('BLUE', factions)).toBe('BLUE');
        expect(resolveKnownFactionId('UNKNOWN', factions)).toBeNull();
    });

    it('prefers a faction saved library before falling back to global unit definitions', () => {
        const globalInfantry: UnitDefinition = { id: 'INFANTRY', label: 'Built-in Infantry', symbol: 'I', type: 'LAND' };
        const savedInfantry: UnitDefinition = { id: 'INFANTRY', label: 'Saved Scenario Infantry', symbol: 'S', type: 'LAND' };
        const fallbackUnit: UnitDefinition = { id: 'FALLBACK', label: 'Fallback', symbol: 'F', type: 'LAND' };
        const factions: FactionDefinition[] = [{
            id: 'BLUE',
            label: 'Blue',
            color: '#3b82f6',
            unitLibrary: { categories: [], units: [savedInfantry] },
        }];

        expect(getFactionUnitDefinitions('BLUE', factions, [globalInfantry])).toEqual([savedInfantry]);
        expect(findKnownFactionUnitDefinition('INFANTRY', 'BLUE', factions, [globalInfantry])).toBe(savedInfantry);
        expect(findKnownFactionUnitDefinition('FALLBACK', 'BLUE', factions, [fallbackUnit])).toBe(fallbackUnit);
    });

    it('normalizes constrained toolbar enum values', () => {
        expect(normalizeArrowType('ATTACK')).toBe('ATTACK');
        expect(normalizeArrowType('BAD')).toBe('MOVEMENT');
        expect(normalizeZoneShape('RECTANGLE')).toBe('RECTANGLE');
        expect(normalizeZoneShape('BAD')).toBe('CIRCLE');
        expect(ALL_TOOL_MODES).toContain(ToolMode.PEN);
    });
});
