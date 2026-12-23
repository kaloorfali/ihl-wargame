import { describe, expect, it } from 'vitest';
import { INITIAL_STATE } from '../../constants';
import { ScenarioTimeline, Slide } from '../../types';
import { createTimelineBaseState, isTimelineMovementArrow, projectScenarioAtTime } from './projection';

const start = Date.UTC(2026, 0, 1, 12, 0);

const createTimeline = (overrides: Partial<ScenarioTimeline> = {}): ScenarioTimeline => ({
    clock: {
        mode: 'EVENT_TIMELINE',
        startTime: start,
        currentTime: start,
        timeZone: 'UTC',
        snapMinutes: 15,
        playbackSpeed: 15,
    },
    events: [],
    unitTracks: {},
    itemStates: {},
    ...overrides,
});

describe('timeline projection', () => {
    it('reuses a static scenario when timeline projection has no work to apply', () => {
        const state = {
            ...INITIAL_STATE,
            units: [{
                id: 'u-static',
                faction: 'BLUE',
                type: 'INFANTRY',
                position: { lat: 0, lng: 0 },
            }],
        };

        const projected = projectScenarioAtTime(state, createTimeline(), start + 30_000);

        expect(projected).toBe(state);
    });

    it('interpolates unit positions between recorded timeline entries', () => {
        const state = {
            ...INITIAL_STATE,
            units: [{
                id: 'u-1',
                faction: 'BLUE',
                type: 'INFANTRY',
                position: { lat: 0, lng: 0 },
            }],
        };

        const projected = projectScenarioAtTime(state, createTimeline({
            unitTracks: {
                'u-1': [
                    { id: 'a', unitId: 'u-1', time: start, position: { lat: 0, lng: 0 } },
                    { id: 'b', unitId: 'u-1', time: start + 60_000, position: { lat: 0, lng: 10 } },
                ],
            },
        }), start + 30_000);

        expect(projected.units[0].position).toEqual({ lat: 0, lng: 5 });
    });

    it('interpolates unit positions along routed timeline geometry', () => {
        const state = {
            ...INITIAL_STATE,
            units: [{
                id: 'u-1',
                faction: 'BLUE',
                type: 'INFANTRY',
                position: { lat: 0, lng: 0 },
            }],
        };

        const projected = projectScenarioAtTime(state, createTimeline({
            unitTracks: {
                'u-1': [
                    { id: 'a', unitId: 'u-1', time: start, position: { lat: 0, lng: 0 } },
                    {
                        id: 'b',
                        unitId: 'u-1',
                        time: start + 60_000,
                        position: { lat: 1, lng: 1 },
                        pathMode: 'ROUTED',
                        routePoints: [
                            { lat: 0, lng: 0 },
                            { lat: 0, lng: 1 },
                            { lat: 1, lng: 1 },
                        ],
                    },
                ],
            },
        }), start + 45_000);

        expect(projected.units[0].position.lng).toBeCloseTo(1, 2);
        expect(projected.units[0].position.lat).toBeGreaterThan(0);
        expect(projected.units[0].position.lat).toBeLessThan(1);
    });

    it('adds a non-persistent movement preview line between surrounding keyframes', () => {
        const state = {
            ...INITIAL_STATE,
            units: [{
                id: 'u-1',
                faction: 'BLUE',
                type: 'INFANTRY',
                position: { lat: 0, lng: 0 },
            }],
            arrows: [{
                id: 'timeline-movement:stale',
                from: { lat: 99, lng: 99 },
                to: { lat: 98, lng: 98 },
                color: '#ffffff',
                timelinePreview: true,
            }],
        };

        const projected = projectScenarioAtTime(state, createTimeline({
            unitTracks: {
                'u-1': [
                    { id: 'a', unitId: 'u-1', time: start, position: { lat: 0, lng: 0 } },
                    { id: 'b', unitId: 'u-1', time: start + 60_000, position: { lat: 0, lng: 10 } },
                ],
            },
        }), start + 30_000);

        const previewArrows = projected.arrows.filter(isTimelineMovementArrow);

        expect(previewArrows).toHaveLength(1);
        expect(previewArrows[0]).toEqual(expect.objectContaining({
            from: { lat: 0, lng: 0 },
            to: { lat: 0, lng: 10 },
            timelinePreview: true,
            arrowType: 'MOVEMENT',
        }));
        expect(projected.arrows.some(arrow => arrow.id === 'timeline-movement:stale')).toBe(false);
    });

    it('omits movement preview lines when timeline settings disable them', () => {
        const state = {
            ...INITIAL_STATE,
            units: [{
                id: 'u-1',
                faction: 'BLUE',
                type: 'INFANTRY',
                position: { lat: 0, lng: 0 },
            }],
        };

        const projected = projectScenarioAtTime(state, createTimeline({
            settings: { showMovementPaths: false },
            unitTracks: {
                'u-1': [
                    { id: 'a', unitId: 'u-1', time: start, position: { lat: 0, lng: 0 } },
                    { id: 'b', unitId: 'u-1', time: start + 60_000, position: { lat: 0, lng: 10 } },
                ],
            },
        }), start + 30_000);

        expect(projected.arrows.filter(isTimelineMovementArrow)).toHaveLength(0);
    });

    it('builds a base state from all phases and hides future units/items before their first entry', () => {
        const slides: Slide[] = [
            {
                id: 'phase-1',
                state: {
                    ...INITIAL_STATE,
                    units: [],
                    arrows: [],
                },
                timing: { startsAt: start },
            },
            {
                id: 'phase-2',
                state: {
                    ...INITIAL_STATE,
                    units: [{
                        id: 'u-2',
                        faction: 'RED',
                        type: 'INFANTRY',
                        position: { lat: 1, lng: 1 },
                    }],
                    arrows: [{
                        id: 'arrow-1',
                        from: { lat: 1, lng: 1 },
                        to: { lat: 2, lng: 2 },
                        color: '#ff0000',
                    }],
                },
                timing: { startsAt: start + 60_000 },
            },
        ];

        const baseState = createTimelineBaseState(slides, INITIAL_STATE);
        const projected = projectScenarioAtTime(baseState, createTimeline({
            unitTracks: {
                'u-2': [
                    { id: 'u2-at-phase-2', unitId: 'u-2', time: start + 60_000, position: { lat: 1, lng: 1 } },
                ],
            },
            itemStates: {
                'arrow-1': [
                    { id: 'hidden', itemId: 'arrow-1', itemType: 'ARROW', time: start, visible: false },
                    { id: 'visible', itemId: 'arrow-1', itemType: 'ARROW', time: start + 60_000, visible: true },
                ],
            },
        }), start);

        expect(baseState.units).toHaveLength(1);
        expect(baseState.arrows).toHaveLength(1);
        expect(projected.units).toHaveLength(0);
        expect(projected.arrows).toHaveLength(0);
    });
});
