import React from 'react';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { ScenarioProvider, useScenarioContext } from './ScenarioContext';
import { INITIAL_STATE } from '../constants';
import { TIMELINE_LIMITS } from '../utils/timelineSafety';
import { resolveRoute } from '../services/routing';
import type { MapArrow, Position } from '../types';

vi.mock('../services/routing', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../services/routing')>();
    return {
        ...actual,
        resolveRoute: vi.fn(),
    };
});

const resolveRouteMock = vi.mocked(resolveRoute);

const wrapper = ({ children }: { children: React.ReactNode }) => (
    <ScenarioProvider>{children}</ScenarioProvider>
);

describe('ScenarioContext slide invariants', () => {
    it('normalizes empty replacement to one default slide', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });

        act(() => {
            result.current.handleReplaceSlides([]);
        });

        expect(result.current.slides).toHaveLength(1);
        expect(result.current.currentSlideIndex).toBe(0);
    });

    it('sets active slide to the new last slide after add, even from stale index', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });

        act(() => {
            result.current.setCurrentSlideIndex(999);
        });

        act(() => {
            result.current.handleAddSlide();
        });

        expect(result.current.slides).toHaveLength(2);
        expect(result.current.currentSlideIndex).toBe(1);
    });

    it('ignores invalid copy indices without mutating slides', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        const before = result.current.slides.map(slide => slide.id);

        act(() => {
            result.current.handleCopySlide(-1);
            result.current.handleCopySlide(999);
        });

        expect(result.current.slides.map(slide => slide.id)).toEqual(before);
    });

    it('ignores invalid move indices without mutating order', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });

        act(() => {
            result.current.handleAddSlide();
        });

        const before = result.current.slides.map(slide => slide.id);

        act(() => {
            result.current.handleMoveSlide(-1, 0);
            result.current.handleMoveSlide(0, 999);
        });

        expect(result.current.slides.map(slide => slide.id)).toEqual(before);
    });

    it('keeps the same active slide selected after reorder', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });

        act(() => {
            result.current.handleAddSlide();
            result.current.handleAddSlide();
        });

        const activeSlideId = result.current.slides[0]?.id;

        act(() => {
            result.current.setCurrentSlideIndex(0);
            result.current.handleMoveSlide(0, 2);
        });

        expect(result.current.currentSlideIndex).toBe(2);
        expect(result.current.slides[result.current.currentSlideIndex]?.id).toBe(activeSlideId);
    });

    it('clamps out-of-range index during state updates', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });

        act(() => {
            result.current.setCurrentSlideIndex(999);
        });

        act(() => {
            result.current.handleStateUpdate({
                ...INITIAL_STATE,
                notes: 'safe-update',
            });
        });

        expect(result.current.slides[0]?.state.notes).toBe('safe-update');
    });

    it('normalizes malformed replacement slides before they reach timeline consumers', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        const malformedSlides = [
            {
                id: 'unsafe-phase',
                name: `Injected\u202e ${'x'.repeat(200)}`,
                state: {
                    units: [],
                    arrows: [],
                    rulers: [],
                    environment: { time: '9999' },
                },
                camera: {
                    center: { lat: 999, lng: -999 },
                    zoom: 100,
                },
            },
        ] as unknown as Parameters<typeof result.current.handleReplaceSlides>[0];

        act(() => {
            result.current.handleReplaceSlides(malformedSlides);
        });

        const [slide] = result.current.slides;

        expect(slide.name).not.toContain('\u202e');
        expect(slide.name?.length).toBeLessThanOrEqual(TIMELINE_LIMITS.slideNameMaxLength);
        expect(slide.state.annotations).toEqual([]);
        expect(slide.state.environment.time).toBe('1200');
        expect(slide.camera?.center).toEqual({ lat: 90, lng: -180 });
        expect(slide.camera?.zoom).toBe(18);
        expect(result.current.currentSlideIndex).toBe(0);
    });

    it('sanitizes phase names, speaker notes, and invalid saved cameras', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        const slideId = result.current.slides[0]!.id;

        act(() => {
            result.current.handleRenameSlide(slideId, `Phase\u202e ${'x'.repeat(200)}`);
            result.current.handleUpdateSlideNotes(slideId, `Notes\u202e ${'x'.repeat(5000)}`);
            result.current.setSlideCamera(slideId, {
                center: { lat: Number.NaN, lng: 0 },
                zoom: 12,
            });
        });

        const [slide] = result.current.slides;

        expect(slide.name).not.toContain('\u202e');
        expect(slide.name?.length).toBeLessThanOrEqual(TIMELINE_LIMITS.slideNameMaxLength);
        expect(slide.notes).not.toContain('\u202e');
        expect(slide.notes?.length).toBeLessThanOrEqual(TIMELINE_LIMITS.speakerNotesMaxLength);
        expect(slide.camera).toBeUndefined();
    });

    it('keeps phase environment HHMM in sync when precise timing is set', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        const slideId = result.current.slides[0]!.id;
        const startsAt = new Date(2026, 0, 2, 4, 30).valueOf();

        act(() => {
            result.current.handleUpdateSlideTiming(slideId, { startsAt });
        });

        expect(result.current.slides[0]?.timing?.startsAt).toBe(startsAt);
        expect(result.current.slides[0]?.state.environment.time).toBe('0430');
    });

    it('syncs the phase deck clock to the active phase time', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        const phaseOneTime = new Date(2026, 0, 2, 4, 30).valueOf();
        const phaseTwoTime = new Date(2026, 0, 2, 18, 15).valueOf();

        act(() => {
            result.current.handleReplaceSlides([
                {
                    id: 'phase-1',
                    state: {
                        ...INITIAL_STATE,
                        environment: {
                            ...INITIAL_STATE.environment,
                            time: '0430',
                        },
                    },
                    timing: { startsAt: phaseOneTime },
                },
                {
                    id: 'phase-2',
                    state: {
                        ...INITIAL_STATE,
                        environment: {
                            ...INITIAL_STATE.environment,
                            time: '1815',
                        },
                    },
                    timing: { startsAt: phaseTwoTime },
                },
            ]);
        });

        expect(result.current.scenarioTimeline.clock.currentTime).toBe(phaseOneTime);

        act(() => {
            result.current.setCurrentSlideIndex(1);
        });

        expect(result.current.scenarioTimeline.clock.currentTime).toBe(phaseTwoTime);
    });

    it('preserves a timed phase date when environment time is edited', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        const startsAt = new Date(2026, 0, 2, 4, 30).valueOf();

        act(() => {
            result.current.handleReplaceSlides([{
                id: 'phase-1',
                state: {
                    ...INITIAL_STATE,
                    environment: {
                        ...INITIAL_STATE.environment,
                        time: '0430',
                    },
                },
                timing: { startsAt },
            }]);
        });

        act(() => {
            result.current.handleStateUpdate({
                ...result.current.currentState,
                environment: {
                    ...result.current.currentState.environment,
                    time: '1815',
                },
            });
        });

        const nextStartsAt = result.current.slides[0]?.timing?.startsAt;
        expect(nextStartsAt).toBeDefined();
        const nextDate = new Date(nextStartsAt!);
        expect(nextDate.getFullYear()).toBe(2026);
        expect(nextDate.getMonth()).toBe(0);
        expect(nextDate.getDate()).toBe(2);
        expect(nextDate.getHours()).toBe(18);
        expect(nextDate.getMinutes()).toBe(15);
        expect(result.current.slides[0]?.state.environment.time).toBe('1815');
    });

    it('records the active phase state as a visible timeline keyframe', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        const start = Date.UTC(2026, 0, 1, 12, 0);

        act(() => {
            result.current.handleReplaceSlides([{
                id: 'phase-1',
                state: {
                    ...INITIAL_STATE,
                    units: [{
                        id: 'u-1',
                        faction: 'BLUE',
                        type: 'INFANTRY',
                        position: { lat: 1, lng: 2 },
                    }],
                },
                timing: { startsAt: start },
            }]);
        });

        act(() => {
            result.current.setTimelineMode('EVENT_TIMELINE');
            result.current.setScenarioTime(start + 30_000);
        });

        let recordedCount = 0;
        act(() => {
            recordedCount = result.current.recordCurrentStateAtTime();
        });

        const recordedEntry = result.current.scenarioTimeline.unitTracks['u-1']
            .find(entry => entry.time === start + 30_000);

        expect(recordedCount).toBe(1);
        expect(recordedEntry?.position).toEqual({ lat: 1, lng: 2 });
        expect(result.current.scenarioTimeline.events).toEqual(expect.arrayContaining([
            expect.objectContaining({
                id: `record:${start + 30_000}`,
                title: 'Recorded 1 unit',
            }),
        ]));
    });

    it('does not derive movement tracks just by switching to the time timeline', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        const start = Date.UTC(2026, 0, 1, 12, 0);

        act(() => {
            result.current.handleReplaceSlides([
                {
                    id: 'phase-1',
                    state: {
                        ...INITIAL_STATE,
                        units: [{
                            id: 'u-1',
                            faction: 'BLUE',
                            type: 'INFANTRY',
                            position: { lat: 1, lng: 2 },
                        }],
                    },
                    timing: { startsAt: start },
                },
                {
                    id: 'phase-2',
                    state: {
                        ...INITIAL_STATE,
                        units: [{
                            id: 'u-1',
                            faction: 'BLUE',
                            type: 'INFANTRY',
                            position: { lat: 3, lng: 4 },
                        }],
                    },
                    timing: { startsAt: start + 60_000 },
                },
            ]);
        });

        act(() => {
            result.current.setTimelineMode('EVENT_TIMELINE');
        });

        expect(result.current.scenarioTimeline.unitTracks).toEqual({});
        expect(result.current.currentState.units[0]?.position).toEqual({ lat: 1, lng: 2 });
    });

    it('keeps time timeline map edits as draft state until Record is pressed', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        const start = Date.UTC(2026, 0, 1, 12, 0);

        act(() => {
            result.current.handleReplaceSlides([{
                id: 'phase-1',
                state: {
                    ...INITIAL_STATE,
                    units: [{
                        id: 'u-1',
                        faction: 'BLUE',
                        type: 'INFANTRY',
                        position: { lat: 1, lng: 2 },
                    }],
                },
                timing: { startsAt: start },
            }]);
            result.current.setTimelineMode('EVENT_TIMELINE');
            result.current.setScenarioTime(start + 30_000);
        });

        act(() => {
            result.current.handleStateUpdate({
                ...INITIAL_STATE,
                units: [{
                    id: 'u-1',
                    faction: 'BLUE',
                    type: 'INFANTRY',
                    position: { lat: 5, lng: 6 },
                }],
            });
        });

        expect(result.current.scenarioTimeline.unitTracks['u-1']).toBeUndefined();
        expect(result.current.currentState.units[0]?.position).toEqual({ lat: 5, lng: 6 });
        expect(result.current.slides[0]?.state.units[0]?.position).toEqual({ lat: 1, lng: 2 });

        act(() => {
            result.current.setScenarioTime(start + 60_000);
        });

        expect(result.current.currentState.units[0]?.position).toEqual({ lat: 1, lng: 2 });
    });

    it('records staged time timeline movement only when Record is pressed', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        const start = Date.UTC(2026, 0, 1, 12, 0);

        act(() => {
            result.current.handleReplaceSlides([{
                id: 'phase-1',
                state: {
                    ...INITIAL_STATE,
                    units: [{
                        id: 'u-1',
                        faction: 'BLUE',
                        type: 'INFANTRY',
                        position: { lat: 1, lng: 2 },
                    }],
                },
                timing: { startsAt: start },
            }]);
            result.current.setTimelineMode('EVENT_TIMELINE');
            result.current.setScenarioTime(start + 30_000);
        });

        act(() => {
            result.current.handleStateUpdate({
                ...INITIAL_STATE,
                units: [{
                    id: 'u-1',
                    faction: 'BLUE',
                    type: 'INFANTRY',
                    position: { lat: 5, lng: 6 },
                }],
            });
        });

        let recordedCount = 0;
        act(() => {
            recordedCount = result.current.recordCurrentStateAtTime();
        });

        const recordedEntry = result.current.scenarioTimeline.unitTracks['u-1']
            .find(entry => entry.time === start + 30_000);

        expect(recordedCount).toBe(1);
        expect(recordedEntry?.position).toEqual({ lat: 5, lng: 6 });
        expect(result.current.currentState.units[0]?.position).toEqual({ lat: 5, lng: 6 });
        expect(result.current.slides[0]?.state.units[0]?.position).toEqual({ lat: 1, lng: 2 });
        expect(result.current.scenarioTimeline.events).toEqual(expect.arrayContaining([
            expect.objectContaining({
                id: `record:${start + 30_000}`,
                title: 'Recorded 1 unit',
            }),
        ]));
    });

    it('deletes recorded time keyframes instead of leaving hidden tracks behind', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        const start = Date.UTC(2026, 0, 1, 12, 0);
        const movedTime = start + 30_000;

        act(() => {
            result.current.handleReplaceSlides([{
                id: 'phase-1',
                state: {
                    ...INITIAL_STATE,
                    units: [{
                        id: 'u-1',
                        faction: 'BLUE',
                        type: 'INFANTRY',
                        position: { lat: 1, lng: 2 },
                    }],
                },
                timing: { startsAt: start },
            }]);
        });

        act(() => {
            result.current.setTimelineMode('EVENT_TIMELINE');
            result.current.setScenarioTime(start);
        });
        act(() => {
            result.current.recordCurrentStateAtTime();
        });

        act(() => {
            result.current.setScenarioTime(movedTime);
        });
        act(() => {
            result.current.handleStateUpdate({
                ...INITIAL_STATE,
                units: [{
                    id: 'u-1',
                    faction: 'BLUE',
                    type: 'INFANTRY',
                    position: { lat: 5, lng: 6 },
                }],
            });
        });
        act(() => {
            result.current.recordCurrentStateAtTime();
        });

        expect(result.current.scenarioTimeline.unitTracks['u-1']
            .some(entry => entry.time === movedTime)).toBe(true);

        act(() => {
            result.current.setScenarioTimeline(prev => ({
                ...prev,
                events: prev.events.map(event => event.id === `record:${movedTime}`
                    ? { ...event, time: movedTime + 60_000 }
                    : event
                ),
            }));
        });

        act(() => {
            result.current.deleteTimelineEvent(`record:${movedTime}`);
        });

        expect(result.current.scenarioTimeline.events
            .some(event => event.id === `record:${movedTime}`)).toBe(false);
        expect(result.current.scenarioTimeline.unitTracks['u-1']
            .some(entry => entry.time === movedTime)).toBe(false);
        expect(result.current.currentState.units[0]?.position).toEqual({ lat: 1, lng: 2 });
    });

    it('moves recorded keyframes when a recording marker is retimed', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        const start = Date.UTC(2026, 0, 1, 12, 0);
        const movedTime = start + 30_000;
        const retimedTime = start + 60_000;

        act(() => {
            result.current.handleReplaceSlides([{
                id: 'phase-1',
                state: {
                    ...INITIAL_STATE,
                    units: [{
                        id: 'u-1',
                        faction: 'BLUE',
                        type: 'INFANTRY',
                        position: { lat: 1, lng: 2 },
                    }],
                },
                timing: { startsAt: start },
            }]);
            result.current.setTimelineMode('EVENT_TIMELINE');
        });

        act(() => {
            result.current.setScenarioTime(movedTime);
        });
        act(() => {
            result.current.handleStateUpdate({
                ...INITIAL_STATE,
                units: [{
                    id: 'u-1',
                    faction: 'BLUE',
                    type: 'INFANTRY',
                    position: { lat: 5, lng: 6 },
                }],
            });
        });
        act(() => {
            result.current.recordCurrentStateAtTime();
        });

        const recordEvent = result.current.scenarioTimeline.events
            .find(event => event.id === `record:${movedTime}`);
        expect(recordEvent).toBeDefined();

        act(() => {
            result.current.addTimelineEvent({
                ...recordEvent!,
                time: retimedTime,
            });
        });

        expect(result.current.scenarioTimeline.events
            .some(event => event.id === `record:${movedTime}`)).toBe(false);
        expect(result.current.scenarioTimeline.events
            .some(event => event.id === `record:${retimedTime}`)).toBe(true);
        expect(result.current.scenarioTimeline.unitTracks['u-1']
            .some(entry => entry.time === movedTime)).toBe(false);
        expect(result.current.scenarioTimeline.unitTracks['u-1']
            .find(entry => entry.time === retimedTime)?.position).toEqual({ lat: 5, lng: 6 });
    });

    it('adds custom map images with provided bounds and lock state', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        let imageId = '';

        act(() => {
            imageId = result.current.handleAddMapImage('data:image/png;base64,abc', {
                bounds: [[10, 20], [11, 21]],
                label: 'Custom Map',
                opacity: 1,
                locked: true,
            });
        });

        const image = result.current.currentState.mapImages.find(candidate => candidate.id === imageId);
        expect(image).toMatchObject({
            id: imageId,
            url: 'data:image/png;base64,abc',
            bounds: [[10, 20], [11, 21]],
            label: 'Custom Map',
            opacity: 1,
            locked: true,
        });
    });
});

describe('ScenarioContext time-mode unit recording', () => {
    const START = Date.UTC(2026, 0, 1, 12, 0);

    const enterTimeModeAt = (result: ReturnType<typeof renderHook<ReturnType<typeof useScenarioContext>, unknown>>['result'], time: number) => {
        act(() => {
            result.current.handleReplaceSlides([{
                id: 'phase-1',
                state: { ...INITIAL_STATE, units: [] },
                timing: { startsAt: START },
            }]);
            result.current.setTimelineMode('EVENT_TIMELINE');
        });
        act(() => {
            result.current.setScenarioTime(time);
        });
    };

    it('keeps a unit placed in time mode visible after recording it', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        enterTimeModeAt(result, START);

        // Place a brand-new unit while in time mode (lives only in draft state).
        act(() => {
            result.current.handleStateUpdate({
                ...INITIAL_STATE,
                units: [{ id: 'u-1', faction: 'BLUE', type: 'INFANTRY', position: { lat: 1, lng: 2 } }],
            });
        });

        let firstCount = 0;
        act(() => {
            firstCount = result.current.recordCurrentStateAtTime();
        });

        expect(firstCount).toBe(1);
        // The unit must survive projection after the draft is cleared.
        expect(result.current.currentState.units.map(unit => unit.id)).toContain('u-1');

        let secondCount = 0;
        act(() => {
            secondCount = result.current.recordCurrentStateAtTime();
        });
        expect(secondCount).toBe(1);
    });

    it('moves a time-mode unit to a new position recorded at a later time', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        enterTimeModeAt(result, START);

        act(() => {
            result.current.handleStateUpdate({
                ...INITIAL_STATE,
                units: [{ id: 'u-1', faction: 'BLUE', type: 'INFANTRY', position: { lat: 1, lng: 2 } }],
            });
        });
        act(() => {
            result.current.recordCurrentStateAtTime();
        });

        act(() => {
            result.current.setScenarioTime(START + 60_000);
        });
        act(() => {
            result.current.handleStateUpdate({
                ...INITIAL_STATE,
                units: [{ id: 'u-1', faction: 'BLUE', type: 'INFANTRY', position: { lat: 3, lng: 4 } }],
            });
        });
        act(() => {
            result.current.recordCurrentStateAtTime();
        });

        act(() => {
            result.current.setScenarioTime(START);
        });
        expect(result.current.currentState.units.find(unit => unit.id === 'u-1')?.position)
            .toEqual({ lat: 1, lng: 2 });

        act(() => {
            result.current.setScenarioTime(START + 60_000);
        });
        expect(result.current.currentState.units.find(unit => unit.id === 'u-1')?.position)
            .toEqual({ lat: 3, lng: 4 });
    });
});

describe('ScenarioContext routed movement recording', () => {
    const START = Date.UTC(2026, 0, 1, 12, 0);
    const FIRST_RECORD_TIME = START + 30_000;
    const SECOND_RECORD_TIME = START + 60_000;
    const POS_A: Position = { lat: 1, lng: 2 };
    const POS_B: Position = { lat: 1.02, lng: 2.02 };
    const ROAD_WAYPOINT: Position = { lat: 1.005, lng: 2.015 };

    const unitAt = (position: Position) => ({
        id: 'u-1',
        faction: 'BLUE',
        type: 'INFANTRY',
        position,
    });

    type ScenarioHook = ReturnType<typeof renderHook<ReturnType<typeof useScenarioContext>, unknown>>['result'];

    const setupRecordingAt = (result: ScenarioHook, mode: 'STRAIGHT' | 'ROUTED') => {
        act(() => {
            result.current.handleReplaceSlides([{
                id: 'phase-1',
                state: { ...INITIAL_STATE, units: [unitAt(POS_A)] },
                timing: { startsAt: START },
            }]);
            result.current.setTimelineMode('EVENT_TIMELINE');
        });
        act(() => {
            result.current.setScenarioTimeline(prev => ({
                ...prev,
                settings: {
                    visibleSpanMs: prev.settings?.visibleSpanMs ?? 3_600_000,
                    showMovementPaths: prev.settings?.showMovementPaths ?? true,
                    movementPathMode: mode,
                },
            }));
        });
        act(() => {
            result.current.setScenarioTime(FIRST_RECORD_TIME);
        });
        act(() => {
            result.current.recordCurrentStateAtTime();
        });
    };

    const moveUnitAndRecord = async (result: ScenarioHook, position: Position, arrows: MapArrow[] = []) => {
        act(() => {
            result.current.setScenarioTime(SECOND_RECORD_TIME);
        });
        act(() => {
            result.current.handleStateUpdate({
                ...INITIAL_STATE,
                units: [unitAt(position)],
                arrows,
            });
        });
        await act(async () => {
            result.current.recordCurrentStateAtTime();
        });
    };

    const getSecondEntry = (result: ScenarioHook) => result.current.scenarioTimeline.unitTracks['u-1']
        ?.find(entry => entry.time === SECOND_RECORD_TIME);

    const fallbackRoute = {
        points: [],
        status: 'FALLBACK' as const,
        provider: 'direct',
        distanceMeters: 0,
        durationSeconds: 0,
    };

    const flushRouteRetries = async () => {
        await act(async () => {
            await vi.runAllTimersAsync();
        });
    };

    beforeEach(() => {
        vi.useFakeTimers();
        resolveRouteMock.mockReset();
        resolveRouteMock.mockResolvedValue(fallbackRoute);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('attaches a road route to recorded movement legs in Route mode', async () => {
        resolveRouteMock.mockResolvedValue({
            points: [POS_A, ROAD_WAYPOINT, POS_B],
            status: 'READY',
            provider: 'osrm',
            distanceMeters: 4_000,
            durationSeconds: 2_858,
        });
        const { result } = renderHook(() => useScenarioContext(), { wrapper });

        setupRecordingAt(result, 'ROUTED');
        expect(resolveRouteMock).not.toHaveBeenCalled();

        await moveUnitAndRecord(result, POS_B);
        await flushRouteRetries();

        expect(resolveRouteMock).toHaveBeenCalledWith({ start: POS_A, end: POS_B, snapMode: 'ROAD', preferOsrm: true });
        const entry = getSecondEntry(result);
        expect(entry?.pathMode).toBe('ROUTED');
        expect(entry?.routePoints).toEqual([POS_A, ROAD_WAYPOINT, POS_B]);
        expect(entry?.routeDistanceMeters).toBeGreaterThan(0);
    });

    it('does not request road routes in Straight mode', async () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });

        setupRecordingAt(result, 'STRAIGHT');
        await moveUnitAndRecord(result, POS_B);

        expect(resolveRouteMock).not.toHaveBeenCalled();
        const entry = getSecondEntry(result);
        expect(entry?.position).toEqual(POS_B);
        expect(entry?.routePoints).toBeUndefined();
    });

    it('prefers a routed movement arrow that still spans the recorded leg', async () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        const arrowWaypoint: Position = { lat: 1.012, lng: 2.005 };

        setupRecordingAt(result, 'ROUTED');
        await moveUnitAndRecord(result, POS_B, [{
            id: 'route-arrow',
            from: POS_A,
            to: POS_B,
            color: '#ffffff',
            arrowType: 'MOVEMENT',
            pathMode: 'ROUTED',
            sourceUnitId: 'u-1',
            routePoints: [POS_A, arrowWaypoint, POS_B],
        }]);

        expect(resolveRouteMock).not.toHaveBeenCalled();
        const entry = getSecondEntry(result);
        expect(entry?.pathMode).toBe('ROUTED');
        expect(entry?.routePoints).toEqual([POS_A, arrowWaypoint, POS_B]);
    });

    it('ignores routed arrows that collapsed onto the destination and road-routes instead', async () => {
        resolveRouteMock.mockResolvedValue({
            points: [POS_A, ROAD_WAYPOINT, POS_B],
            status: 'READY',
            provider: 'osrm',
            distanceMeters: 4_000,
            durationSeconds: 2_858,
        });
        const { result } = renderHook(() => useScenarioContext(), { wrapper });

        setupRecordingAt(result, 'ROUTED');
        // Dragging a unit onto its arrow's destination reshapes the arrow to
        // start at the unit, collapsing the planned geometry.
        await moveUnitAndRecord(result, POS_B, [{
            id: 'route-arrow',
            from: POS_B,
            to: POS_B,
            color: '#ffffff',
            arrowType: 'MOVEMENT',
            pathMode: 'ROUTED',
            sourceUnitId: 'u-1',
            routePoints: [{ lat: 1.019, lng: 2.019 }, POS_B],
        }]);
        await flushRouteRetries();

        expect(resolveRouteMock).toHaveBeenCalledWith({ start: POS_A, end: POS_B, snapMode: 'ROAD', preferOsrm: true });
        const entry = getSecondEntry(result);
        expect(entry?.pathMode).toBe('ROUTED');
        expect(entry?.routePoints).toEqual([POS_A, ROAD_WAYPOINT, POS_B]);
    });

    it('keeps straight playback when road routing falls back after retries', async () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });

        setupRecordingAt(result, 'ROUTED');
        await moveUnitAndRecord(result, POS_B);
        await flushRouteRetries();

        // Transient failures are retried before giving up.
        expect(resolveRouteMock.mock.calls.length).toBeGreaterThan(1);
        const entry = getSecondEntry(result);
        expect(entry?.position).toEqual(POS_B);
        expect(entry?.routePoints).toBeUndefined();
    });

    it('recovers the road route when a transient failure clears on retry', async () => {
        resolveRouteMock
            .mockResolvedValueOnce(fallbackRoute)
            .mockResolvedValue({
                points: [POS_A, ROAD_WAYPOINT, POS_B],
                status: 'READY',
                provider: 'osrm',
                distanceMeters: 4_000,
                durationSeconds: 2_858,
            });
        const { result } = renderHook(() => useScenarioContext(), { wrapper });

        setupRecordingAt(result, 'ROUTED');
        await moveUnitAndRecord(result, POS_B);
        // First attempt fell back; the retry resolves the road route.
        await flushRouteRetries();

        const entry = getSecondEntry(result);
        expect(entry?.pathMode).toBe('ROUTED');
        expect(entry?.routePoints).toEqual([POS_A, ROAD_WAYPOINT, POS_B]);
    });

    it('cannot undo into the scenario that was open before', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });

        act(() => result.current.handleUpdateNotes('from the first scenario'));
        expect(result.current.canUndo).toBe(true);
        act(() => result.current.handleReplaceSlides([{ id: 'opened', state: { ...INITIAL_STATE } }]));

        expect(result.current.canUndo).toBe(false);
    });

    it('amends the phases without a step to undo', () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });

        act(() => result.current.amendSlides(slides => slides.map(slide => ({ ...slide, name: 'Amended' }))));

        expect(result.current.slides[0].name).toBe('Amended');
        expect(result.current.canUndo).toBe(false);
    });
});

describe('ScenarioContext edits in time mode', () => {
    const START = Date.UTC(2026, 0, 1, 12, 0);
    const LATER = START + 60_000;
    const attack: MapArrow = {
        id: 'a-1', from: { lat: 0, lng: 0 }, to: { lat: 1, lng: 1 }, color: '#f00', arrowType: 'ATTACK', burstRadius: 50,
    };
    const zone = { id: 'z-1', type: 'CIRCLE' as const, position: { lat: 1, lng: 1 }, radius: 100, color: '#0f0' };

    const openInTimeMode = () => {
        const { result } = renderHook(() => useScenarioContext(), { wrapper });
        act(() => {
            result.current.handleReplaceSlides([{
                id: 'phase-1',
                state: {
                    ...INITIAL_STATE,
                    units: [{ id: 'u-1', faction: 'BLUE', type: 'INFANTRY', position: { lat: 1, lng: 2 } }],
                    arrows: [attack],
                },
                timing: { startsAt: START },
            }]);
            result.current.setScenarioTimeline(timeline => ({
                ...timeline,
                clock: { ...timeline.clock, mode: 'EVENT_TIMELINE', startTime: START, currentTime: LATER },
            }));
        });
        return result;
    };

    it('records new items and changed properties of every kind', () => {
        const result = openInTimeMode();
        act(() => result.current.handleStateUpdate({
            ...result.current.currentState,
            arrows: [{ ...attack, burstRadius: 10 }],
            zones: [zone],
        }));
        act(() => { result.current.recordCurrentStateAtTime(); });

        expect(result.current.hasTimelineDraft).toBe(false);
        expect(result.current.currentState.arrows[0].burstRadius).toBe(10);
        expect(result.current.currentState.zones).toEqual([expect.objectContaining({ id: 'z-1' })]);
    });

    it('records that something without a recording was removed', () => {
        const result = openInTimeMode();
        act(() => result.current.handleStateUpdate({ ...result.current.currentState, units: [], arrows: [] }));
        act(() => { result.current.recordCurrentStateAtTime(); });
        expect(result.current.currentState.units).toEqual([]);
        expect(result.current.currentState.arrows).toEqual([]);

        act(() => result.current.setScenarioTime(START));
        expect(result.current.currentState.units).toHaveLength(1);
        expect(result.current.currentState.arrows).toHaveLength(1);
    });

    it('has unrecorded edits in what is saved', () => {
        const result = openInTimeMode();
        expect(result.current.slidesToSave).toBe(result.current.slides);

        act(() => result.current.handleStateUpdate({
            ...result.current.currentState,
            units: [{ ...result.current.currentState.units[0], position: { lat: 5, lng: 6 } }],
            zones: [zone],
        }));

        expect(result.current.hasTimelineDraft).toBe(true);
        expect(result.current.slides[0].state.zones).toEqual([]);
        expect(result.current.slidesToSave[0].state.zones).toHaveLength(1);
        expect(result.current.timelineToSave.unitTracks['u-1'].at(-1)?.position).toEqual({ lat: 5, lng: 6 });
    });

    it('keeps a text written while map edits are unrecorded', () => {
        const result = openInTimeMode();
        act(() => result.current.handleStateUpdate({ ...result.current.currentState, zones: [zone] }));
        act(() => result.current.handleUpdateROE('Hold fire'));
        expect(result.current.currentState.roe).toBe('Hold fire');

        act(() => { result.current.recordCurrentStateAtTime(); });
        expect(result.current.slides[0].state.roe).toBe('Hold fire');
        expect(result.current.slides[0].state.zones).toHaveLength(1);
    });
});
