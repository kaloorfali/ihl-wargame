import { describe, expect, it } from 'vitest';
import { findUnknownFields } from './inputChecks';

const schema = { properties: { label: {}, items: { items: { properties: { radius: {} }, additionalProperties: false } } } };

describe('findUnknownFields', () => {
    it('suggests the right name, also inside lists', () => {
        expect(findUnknownFields(schema, { lable: 'x', items: [{ radius: 1 }, { radus: 1 }] })).toEqual([
            'lable: unknown field. Did you mean "label"?',
            'items.1.radus: unknown field. Did you mean "radius"?',
        ]);
    });

    it('does not compare or repeat very long names', () => {
        const [problem] = findUnknownFields(schema, { ['x'.repeat(5_000_000)]: 1 });
        expect(problem.length).toBeLessThan(200);
    });

    it('stops after eight problems', () => {
        const many = Object.fromEntries(Array.from({ length: 200_000 }, (_, index) => [`unknown${index}`, 1]));
        expect(findUnknownFields(schema, many)).toHaveLength(8);
    });

    it('does not take built-in names for known fields', () => {
        expect(findUnknownFields(schema, { constructor: 1 })).toHaveLength(1);
    });
});
