import { describe, expect, it } from 'vitest';
import type { MapArrow, ScenarioState } from '../types';
import { normalizeStateDeltas } from './presenterEventValidation';
import { applyDeltas, computeStateDiff } from './stateDiff';

const stateWith = (...arrows: MapArrow[]) => ({
    units: [],
    arrows,
    annotations: [],
    rulers: [],
    zones: [],
    drawings: [],
    mapImages: [],
}) as unknown as ScenarioState;

const straight: MapArrow = {
    id: 'arrow-1',
    from: { lat: 10, lng: 20 },
    to: { lat: 11, lng: 21 },
    color: '#ffffff',
    arrowType: 'MOVEMENT',
};
const other: MapArrow = { ...straight, id: 'arrow-2' };
const routed: MapArrow = {
    ...straight,
    label: 'Route A',
    pathMode: 'ROUTED',
    routeStatus: 'READY',
    routePoints: [straight.from, { lat: 10.5, lng: 20.2 }, straight.to],
};

/** What a viewer ends up with: the changes pass through JSON and the viewer's checks. */
const seenByViewer = (before: ScenarioState, after: ScenarioState) => {
    const sent = JSON.parse(JSON.stringify(computeStateDiff(before, after)));
    return applyDeltas(before, normalizeStateDeltas(sent));
};

describe('changes sent to viewers', () => {
    it('carry the route of an arrow', () => {
        const after = stateWith(routed, other);
        expect(seenByViewer(stateWith(straight, other), after).arrows).toEqual(after.arrows);
    });

    it('carry that something was taken away, and keep the order', () => {
        const after = stateWith(straight, other);
        expect(seenByViewer(stateWith(routed, other), after).arrows).toEqual(after.arrows);
        const cleared = stateWith({ ...routed, label: undefined }, other);
        expect(seenByViewer(stateWith(routed, other), cleared).arrows[0]).not.toHaveProperty('label');
    });

    it('do not add an item twice', () => {
        const before = stateWith(straight);
        const after = stateWith(straight, other);
        const deltas = computeStateDiff(before, after);
        expect(applyDeltas(applyDeltas(before, deltas), deltas).arrows).toHaveLength(2);
    });
});
