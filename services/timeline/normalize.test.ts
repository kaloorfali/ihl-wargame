import { describe, expect, it } from 'vitest';
import { INITIAL_STATE } from '../../constants';
import { Slide } from '../../types';
import {
    derivePhaseTimelineEntries,
    deriveTimelineEventsFromSlides,
    deriveTimelineFromSlides,
    normalizeScenarioTimeline,
    parseScenarioTimeHint,
} from './normalize';

const start = Date.UTC(2026, 0, 1, 12, 0);

describe('timeline normalization', () => {
    it('parses compact scenario phase times as HHmm on the fallback date', () => {
        expect(parseScenarioTimeHint('1200', start)).toBe(start);
        expect(parseScenarioTimeHint('0830', start)).toBe(Date.UTC(2026, 0, 1, 8, 30));
        expect(parseScenarioTimeHint('8:30', start)).toBe(Date.UTC(2026, 0, 1, 8, 30));
        expect(parseScenarioTimeHint('2460', start)).toBeNull();
    });

    it('repairs malformed timeline values while preserving valid tracks and events', () => {
        const timeline = normalizeScenarioTimeline({
            clock: {
                mode: 'EVENT_TIMELINE',
                startTime: start,
                currentTime: start + 30_000,
                timeZone: 'UTC',
                snapMinutes: 15,
                playbackSpeed: 10,
            },
            events: [
                { id: 'event-1', time: start, type: 'NOTE', title: 'Start' },
                { id: 'bad', time: Number.NaN, title: 'Bad' },
            ],
            unitTracks: {
                'u-1': [
                    { id: 'b', unitId: 'u-1', time: start + 60_000, position: { lat: 1, lng: 1 } },
                    { id: 'a', unitId: 'u-1', time: start, position: { lat: 0, lng: 0 } },
                ],
            },
            itemStates: {
                'arrow-1': [
                    { id: 'visible', itemId: 'arrow-1', itemType: 'ARROW', time: start, visible: true },
                ],
            },
            settings: {
                visibleSpanMs: 48 * 60 * 60 * 1000,
                showMovementPaths: false,
            },
        });

        expect(timeline.clock.mode).toBe('EVENT_TIMELINE');
        expect(timeline.events).toHaveLength(1);
        expect(timeline.unitTracks['u-1'].map(entry => entry.id)).toEqual(['a', 'b']);
        expect(timeline.itemStates?.['arrow-1'][0].itemType).toBe('ARROW');
        expect(timeline.settings?.visibleSpanMs).toBe(48 * 60 * 60 * 1000);
        expect(timeline.settings?.showMovementPaths).toBe(false);
    });

    it('derives phase events, unit tracks, and item visibility from phase slides', () => {
        const slides: Slide[] = [
            {
                id: 'phase-1',
                name: 'Setup',
                timing: { startsAt: start },
                state: {
                    ...INITIAL_STATE,
                    units: [{
                        id: 'u-1',
                        faction: 'BLUE',
                        type: 'INFANTRY',
                        position: { lat: 0, lng: 0 },
                    }],
                    arrows: [],
                },
            },
            {
                id: 'phase-2',
                name: 'Assault',
                timing: { startsAt: start + 60_000 },
                state: {
                    ...INITIAL_STATE,
                    units: [{
                        id: 'u-1',
                        faction: 'BLUE',
                        type: 'INFANTRY',
                        position: { lat: 0, lng: 1 },
                    }],
                    arrows: [{
                        id: 'attack-1',
                        from: { lat: 0, lng: 1 },
                        to: { lat: 0, lng: 2 },
                        color: '#ff0000',
                        arrowType: 'ATTACK',
                    }],
                },
            },
        ];

        const timeline = deriveTimelineFromSlides(slides);
        const events = deriveTimelineEventsFromSlides(slides, timeline);

        expect(timeline.clock.currentTime).toBe(start);
        expect(timeline.unitTracks['u-1']).toHaveLength(2);
        expect(timeline.itemStates?.['attack-1'].map(entry => entry.visible)).toEqual([false, true]);
        expect(events.filter(event => event.type === 'PHASE').map(event => event.title)).toEqual(['Setup', 'Assault']);
    });

    it('rolls derived phase times forward when environment times cross midnight', () => {
        const slides: Slide[] = [
            {
                id: 'phase-1',
                state: {
                    ...INITIAL_STATE,
                    environment: {
                        ...INITIAL_STATE.environment,
                        time: '2300',
                    },
                },
            },
            {
                id: 'phase-2',
                state: {
                    ...INITIAL_STATE,
                    environment: {
                        ...INITIAL_STATE.environment,
                        time: '0100',
                    },
                },
            },
            {
                id: 'phase-3',
                state: {
                    ...INITIAL_STATE,
                    environment: {
                        ...INITIAL_STATE.environment,
                        time: '0300',
                    },
                },
            },
        ];

        const entries = derivePhaseTimelineEntries(slides, start);
        const timeline = deriveTimelineFromSlides(slides);
        const phaseEvents = deriveTimelineEventsFromSlides(slides, timeline)
            .filter(event => event.type === 'PHASE');

        expect(entries.map(entry => entry.time)).toEqual([
            Date.UTC(2026, 0, 1, 23, 0),
            Date.UTC(2026, 0, 2, 1, 0),
            Date.UTC(2026, 0, 2, 3, 0),
        ]);
        expect(timeline.clock.startTime).toBe(Date.UTC(2026, 0, 1, 23, 0));
        expect(phaseEvents.map(event => event.time)).toEqual(entries.map(entry => entry.time));
    });
});
