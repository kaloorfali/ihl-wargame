import { describe, expect, it } from 'vitest';
import {
    addSelectionIds,
    getSelectionCount,
    getSelectedTypes,
    isItemSelected,
    normalizeSelectionGroups,
    removeSelectionGroups,
    setSingleSelection,
    toggleSelectionItem,
} from './selection';

describe('selection utils', () => {
    it('normalizes groups and removes empty selections', () => {
        expect(normalizeSelectionGroups({ UNIT: ['u1', 'u1'], ARROW: [] })).toEqual({
            groups: { UNIT: ['u1'] },
        });
        expect(normalizeSelectionGroups({ UNIT: [] })).toBeNull();
    });

    it('supports additive mixed-type selection', () => {
        const selection = addSelectionIds(setSingleSelection('UNIT', ['u1']), 'ANNOTATION', ['a1']);
        expect(getSelectedTypes(selection)).toEqual(['UNIT', 'ANNOTATION']);
        expect(getSelectionCount(selection)).toBe(2);
        expect(isItemSelected(selection, 'ANNOTATION', 'a1')).toBe(true);
    });

    it('toggles and prunes grouped selections', () => {
        const selection = normalizeSelectionGroups({
            UNIT: ['u1'],
            ANNOTATION: ['a1'],
        });
        const toggled = toggleSelectionItem(selection, 'ANNOTATION', 'a1');
        expect(toggled).toEqual({ groups: { UNIT: ['u1'] } });

        expect(removeSelectionGroups(selection, { UNIT: ['u1'], ANNOTATION: ['a1'] })).toBeNull();
    });
});
