import type { ComponentProps } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Timeline from './Timeline';
import { INITIAL_STATE } from '../constants';
import { createDefaultScenarioTimeline } from '../services/timeline';

const scrollToMock = vi.fn();

beforeAll(() => {
    Object.defineProperty(window.HTMLElement.prototype, 'scrollTo', {
        configurable: true,
        value: scrollToMock,
    });
});

const mockRect = (element: Element, rect: Partial<DOMRect>) => {
    Object.defineProperty(element, 'getBoundingClientRect', {
        configurable: true,
        value: () => ({
            left: rect.left ?? 0,
            right: rect.right ?? 0,
            top: rect.top ?? 0,
            bottom: rect.bottom ?? 0,
            width: rect.width ?? 0,
            height: rect.height ?? 0,
            x: rect.left ?? 0,
            y: rect.top ?? 0,
            toJSON: () => ({}),
        }),
    });
};

const buildSlides = () => ([
    {
        id: 'phase-1',
        name: 'Phase 1',
        state: {
            ...INITIAL_STATE,
            environment: {
                ...INITIAL_STATE.environment,
                time: '0100',
            },
        },
    },
    {
        id: 'phase-2',
        name: 'Phase 2',
        state: {
            ...INITIAL_STATE,
            environment: {
                ...INITIAL_STATE.environment,
                time: '0200',
            },
        },
    },
    {
        id: 'phase-3',
        name: 'Phase 3',
        state: {
            ...INITIAL_STATE,
            environment: {
                ...INITIAL_STATE.environment,
                time: '0300',
            },
        },
    },
]);

const createProps = (overrides: Partial<ComponentProps<typeof Timeline>> = {}): ComponentProps<typeof Timeline> => ({
    slides: buildSlides(),
    currentSlideIndex: 0,
    setCurrentSlideIndex: vi.fn(),
    onAddSlide: vi.fn(),
    onCopySlide: vi.fn(),
    onDeleteSlide: vi.fn(),
    onMoveSlide: vi.fn(),
    onRenameSlide: vi.fn(),
    onUpdateSlideNotes: vi.fn(),
    onUpdateSlideTiming: vi.fn(),
    onUpdateSlidePhaseType: vi.fn(),
    uiTheme: 'DARK',
    getCurrentMapView: () => ({
        center: { lat: 1, lng: 2 },
        zoom: 5,
    }),
    onSetSlideCamera: vi.fn(),
    followPhaseCamera: false,
    onToggleFollowPhaseCamera: vi.fn(),
    isPresenting: false,
    ...overrides,
});

const createDataTransfer = () => ({
    effectAllowed: 'move',
    dropEffect: 'move',
    setData: vi.fn(),
});

const dispatchPointerEvent = (
    target: Element | Document | Window,
    type: 'pointerdown' | 'pointermove' | 'pointerup',
    properties: Record<string, number>,
) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.entries(properties).forEach(([name, value]) => {
        Object.defineProperty(event, name, { configurable: true, value });
    });
    fireEvent(target, event);
};

describe('Timeline', () => {
    it('auto-scrolls only the phase strip when selection changes', () => {
        const { rerender } = render(<Timeline {...createProps({ currentSlideIndex: 0 })} />);
        const scroller = screen.getByTestId('phase-timeline-scroller');
        const targetPhase = screen.getByRole('button', { name: /phase 3, phase 3/i });

        mockRect(scroller, { left: 0, right: 300, width: 300, top: 0, bottom: 96, height: 96 });
        mockRect(targetPhase, { left: 520, right: 680, width: 160, top: 0, bottom: 64, height: 64 });
        scroller.scrollLeft = 24;

        scrollToMock.mockClear();

        rerender(<Timeline {...createProps({ currentSlideIndex: 2 })} />);

        expect(scrollToMock).toHaveBeenCalledTimes(1);
        expect(scrollToMock).toHaveBeenLastCalledWith(expect.objectContaining({
            left: 474,
            behavior: 'smooth',
        }));
    });

    it('does not show the expanded phase counter in the header', () => {
        render(<Timeline {...createProps({ currentSlideIndex: 1 })} />);

        const headerControls = screen.getByTestId('timeline-header-controls');

        expect(headerControls).not.toHaveTextContent('2 / 3');
    });

    it('opens the action menu and moves the active phase right', () => {
        const onMoveSlide = vi.fn();

        render(<Timeline {...createProps({ currentSlideIndex: 1, onMoveSlide })} />);

        fireEvent.click(screen.getByRole('button', { name: /open actions for phase 2/i }));
        fireEvent.click(screen.getByRole('menuitem', { name: /move right/i }));

        expect(onMoveSlide).toHaveBeenCalledWith(1, 2);
    });

    it('toggles the action menu closed from the phase actions button', () => {
        render(<Timeline {...createProps({ currentSlideIndex: 1 })} />);

        const actionButton = screen.getByRole('button', { name: /open actions for phase 2/i });
        fireEvent.click(actionButton);
        expect(screen.getByRole('menu')).toBeInTheDocument();

        fireEvent.mouseDown(actionButton);
        fireEvent.click(actionButton);

        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('keeps card actions clickable by limiting dragging to the drag handle', () => {
        render(<Timeline {...createProps()} />);

        expect(screen.getByRole('button', { name: /phase 1, phase 1/i })).not.toHaveAttribute('draggable', 'true');
        expect(screen.getByTestId('phase-drag-handle-phase-1')).toHaveAttribute('draggable', 'true');
    });

    it('reorders phases deterministically when dropped on the right half of a target card', () => {
        const onMoveSlide = vi.fn();
        const dataTransfer = createDataTransfer();

        render(<Timeline {...createProps({ onMoveSlide })} />);

        const sourceHandle = screen.getByTestId('phase-drag-handle-phase-1');
        const targetCard = screen.getByRole('button', { name: /phase 3, phase 3/i });

        Object.defineProperty(targetCard, 'getBoundingClientRect', {
            configurable: true,
            value: () => ({
                left: 100,
                top: 0,
                right: 200,
                bottom: 50,
                width: 100,
                height: 50,
                x: 100,
                y: 0,
                toJSON: () => ({}),
            }),
        });

        fireEvent.dragStart(sourceHandle, { dataTransfer });
        fireEvent.dragOver(targetCard, { dataTransfer, clientX: 190 });
        fireEvent.drop(targetCard, { dataTransfer, clientX: 190 });

        expect(onMoveSlide).toHaveBeenCalledWith(0, 2);
    });

    it('activates a phase from keyboard', () => {
        const setCurrentSlideIndex = vi.fn();

        render(<Timeline {...createProps({ setCurrentSlideIndex })} />);

        fireEvent.keyDown(screen.getByRole('button', { name: /phase 2, phase 2/i }), { key: 'Enter' });

        expect(setCurrentSlideIndex).toHaveBeenCalledWith(1);
    });

    it('does not enter rename mode when rendered read-only', () => {
        const onRenameSlide = vi.fn();

        render(<Timeline {...createProps({ readOnly: true, onRenameSlide })} />);

        fireEvent.doubleClick(screen.getByText('Phase 1'));

        expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
        expect(onRenameSlide).not.toHaveBeenCalled();
    });

    it('switches to the event timeline mode from the header control', () => {
        const onSetTimelineMode = vi.fn();

        render(<Timeline {...createProps({ onSetTimelineMode })} />);

        fireEvent.click(screen.getByRole('button', { name: /time/i }));

        expect(onSetTimelineMode).toHaveBeenCalledWith('EVENT_TIMELINE');
    });

    it('renders the event timeline scrubber when time mode is active', () => {
        const scenarioTimeline = {
            ...createDefaultScenarioTimeline(),
            clock: {
                ...createDefaultScenarioTimeline().clock,
                mode: 'EVENT_TIMELINE' as const,
            },
        };

        render(<Timeline {...createProps({ scenarioTimeline })} />);

        expect(screen.getByRole('slider', { name: /scenario time/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /from phases/i })).toBeInTheDocument();
    });

    it('coalesces timeline scrubbing to the latest pointer position per animation frame', () => {
        const scenarioTimeline = {
            ...createDefaultScenarioTimeline(),
            clock: {
                ...createDefaultScenarioTimeline().clock,
                mode: 'EVENT_TIMELINE' as const,
            },
        };
        const onSetScenarioTime = vi.fn();
        const frames: FrameRequestCallback[] = [];
        const requestAnimationFrameSpy = vi.spyOn(window, 'requestAnimationFrame')
            .mockImplementation((callback) => {
                frames.push(callback);
                return frames.length;
            });
        const cancelAnimationFrameSpy = vi.spyOn(window, 'cancelAnimationFrame')
            .mockImplementation(() => undefined);

        try {
            render(<Timeline {...createProps({ scenarioTimeline, onSetScenarioTime })} />);
            const scrubber = screen.getByRole('slider', { name: /scenario time/i });
            mockRect(scrubber, { left: 0, right: 1000, width: 1000 });
            Object.defineProperties(scrubber, {
                setPointerCapture: { configurable: true, value: vi.fn() },
                hasPointerCapture: { configurable: true, value: vi.fn(() => false) },
            });

            dispatchPointerEvent(scrubber, 'pointerdown', { button: 0, clientX: 100, pointerId: 1 });
            dispatchPointerEvent(scrubber, 'pointermove', { clientX: 200, pointerId: 1 });
            dispatchPointerEvent(scrubber, 'pointermove', { clientX: 300, pointerId: 1 });

            expect(requestAnimationFrameSpy).toHaveBeenCalledTimes(1);
            expect(onSetScenarioTime).toHaveBeenCalledTimes(1);

            act(() => frames[0](16));

            expect(onSetScenarioTime).toHaveBeenCalledTimes(2);
            expect(onSetScenarioTime.mock.calls[1][0]).toBeGreaterThan(onSetScenarioTime.mock.calls[0][0]);

            dispatchPointerEvent(scrubber, 'pointermove', { clientX: 400, pointerId: 1 });
            dispatchPointerEvent(scrubber, 'pointermove', { clientX: 500, pointerId: 1 });
            dispatchPointerEvent(scrubber, 'pointerup', { clientX: 600, pointerId: 1 });

            expect(requestAnimationFrameSpy).toHaveBeenCalledTimes(2);
            expect(cancelAnimationFrameSpy).toHaveBeenCalledWith(2);
            expect(onSetScenarioTime).toHaveBeenCalledTimes(3);
            expect(onSetScenarioTime.mock.calls[2][0]).toBeGreaterThan(onSetScenarioTime.mock.calls[1][0]);
        } finally {
            requestAnimationFrameSpy.mockRestore();
            cancelAnimationFrameSpy.mockRestore();
        }
    });

    it('registers event timeline wheel zoom as a non-passive native listener', () => {
        const addEventListenerSpy = vi.spyOn(window.HTMLElement.prototype, 'addEventListener');
        const scenarioTimeline = {
            ...createDefaultScenarioTimeline(),
            clock: {
                ...createDefaultScenarioTimeline().clock,
                mode: 'EVENT_TIMELINE' as const,
            },
        };

        try {
            render(<Timeline {...createProps({ scenarioTimeline })} />);

            expect(addEventListenerSpy).toHaveBeenCalledWith('wheel', expect.any(Function), { passive: false });
        } finally {
            addEventListenerSpy.mockRestore();
        }
    });

    it('renders numbered phase milestones with custom names in time mode', () => {
        const scenarioTimeline = {
            ...createDefaultScenarioTimeline(),
            clock: {
                ...createDefaultScenarioTimeline().clock,
                mode: 'EVENT_TIMELINE' as const,
                currentTime: Date.UTC(2026, 0, 1, 1, 0),
            },
        };
        const slides = buildSlides().map((slide, index) => ({
            ...slide,
            name: index === 0 ? 'Recon Setup' : slide.name,
        }));

        render(<Timeline {...createProps({ slides, scenarioTimeline })} />);

        expect(screen.getByRole('button', { name: /phase 1, recon setup, 0100 hrs/i })).toBeInTheDocument();
        expect(screen.getByText('Phase 1')).toBeInTheDocument();
        expect(screen.getByText('Recon Setup')).toBeInTheDocument();
    });

    it('prefers precise phase timing over environment time on phase cards', () => {
        const startsAt = new Date(2026, 0, 2, 14, 30).valueOf();
        const slides = buildSlides().map((slide, index) => index === 0
            ? {
                ...slide,
                timing: { startsAt },
                state: {
                    ...slide.state,
                    environment: {
                        ...slide.state.environment,
                        time: '0100',
                    },
                },
            }
            : slide
        );

        render(<Timeline {...createProps({ slides })} />);

        expect(screen.getByText('1430 Hrs')).toBeInTheDocument();
    });

    it('selects a phase and sets scenario time from a time-mode phase milestone', () => {
        const setCurrentSlideIndex = vi.fn();
        const onSetScenarioTime = vi.fn();
        const scenarioTimeline = {
            ...createDefaultScenarioTimeline(),
            clock: {
                ...createDefaultScenarioTimeline().clock,
                mode: 'EVENT_TIMELINE' as const,
                currentTime: Date.UTC(2026, 0, 1, 1, 0),
            },
        };

        render(<Timeline {...createProps({
            scenarioTimeline,
            setCurrentSlideIndex,
            onSetScenarioTime,
        })} />);

        fireEvent.click(screen.getByRole('button', { name: /phase 2/i }));

        expect(onSetScenarioTime).toHaveBeenCalledWith(Date.UTC(2026, 0, 1, 2, 0));
        expect(setCurrentSlideIndex).toHaveBeenCalledWith(1);
    });

    it('keeps decisions and injects visible on the event lane in time mode', () => {
        const scenarioTimeline = {
            ...createDefaultScenarioTimeline(),
            clock: {
                ...createDefaultScenarioTimeline().clock,
                mode: 'EVENT_TIMELINE' as const,
                currentTime: Date.UTC(2026, 0, 1, 1, 0),
            },
        };
        const slides = [{
            ...buildSlides()[0],
            state: {
                ...buildSlides()[0].state,
                decisionPoints: [{
                    id: 'decision-1',
                    phaseId: 'phase-1',
                    title: 'Engage or hold',
                    description: 'Choose whether to engage.',
                    options: [],
                    legalImplications: 'Assess distinction and precautions.',
                }],
                injects: [{
                    id: 'inject-1',
                    phaseId: 'phase-1',
                    type: 'CIVILIAN' as const,
                    title: 'Market opens',
                    description: 'Civilians enter the area.',
                    impact: 'HIGH' as const,
                    requiresAction: true,
                }],
            },
        }];

        render(<Timeline {...createProps({ slides, scenarioTimeline })} />);

        expect(screen.getByRole('button', { name: 'Engage or hold' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Market opens' })).toBeInTheDocument();
    });

    it('replaces phase header controls with time controls in time mode', () => {
        const scenarioTimeline = {
            ...createDefaultScenarioTimeline(),
            clock: {
                ...createDefaultScenarioTimeline().clock,
                mode: 'EVENT_TIMELINE' as const,
            },
        };

        render(<Timeline {...createProps({ scenarioTimeline })} />);

        const headerControls = screen.getByTestId('timeline-header-controls');

        expect(headerControls).toContainElement(screen.getByRole('button', { name: /record/i }));
        expect(headerControls).toContainElement(screen.getByTitle('Play to next event'));
        expect(headerControls).not.toHaveTextContent('1 / 3');
        expect(screen.getByTestId('timeline-header-time')).toHaveTextContent('Start');
        expect(screen.queryByRole('button', { name: /follow/i })).not.toBeInTheDocument();
    });

    it('shows the year and applies time timeline settings from the modal', () => {
        const onSetScenarioTime = vi.fn();
        const onUpdateTimelineClock = vi.fn();
        const onUpdateTimelineSettings = vi.fn();
        const start = Date.UTC(2026, 0, 1, 12, 0);
        const scenarioTimeline = {
            ...createDefaultScenarioTimeline(),
            clock: {
                ...createDefaultScenarioTimeline().clock,
                mode: 'EVENT_TIMELINE' as const,
                startTime: start,
                currentTime: start,
            },
            settings: {
                visibleSpanMs: 24 * 60 * 60 * 1000,
                showMovementPaths: true,
            },
        };

        render(<Timeline {...createProps({
            scenarioTimeline,
            onSetScenarioTime,
            onUpdateTimelineClock,
            onUpdateTimelineSettings,
        })} />);

        expect(screen.getByTestId('timeline-header-time')).toHaveTextContent('2026');

        fireEvent.click(screen.getByRole('button', { name: /edit timeline time/i }));
        fireEvent.change(screen.getByLabelText(/current time/i), { target: { value: '2026-01-02T13:30' } });
        fireEvent.change(screen.getByLabelText(/visible range/i), { target: { value: String(48 * 60 * 60 * 1000) } });
        fireEvent.change(screen.getByLabelText(/snap increment/i), { target: { value: '30' } });
        fireEvent.change(screen.getByLabelText(/playback/i), { target: { value: '60' } });
        fireEvent.click(screen.getByLabelText(/show movement paths/i));
        fireEvent.click(screen.getByRole('button', { name: /apply/i }));

        expect(onSetScenarioTime).toHaveBeenCalledWith(expect.any(Number));
        expect(onUpdateTimelineClock).toHaveBeenCalledWith(expect.objectContaining({
            snapMinutes: 30,
            playbackSpeed: 60,
        }));
        expect(onUpdateTimelineSettings).toHaveBeenCalledWith({
            visibleSpanMs: 48 * 60 * 60 * 1000,
            showMovementPaths: false,
            movementPathMode: 'STRAIGHT',
        });
    });

    it('wires event timeline action buttons to their handlers', () => {
        const onRecordCurrentStateAtTime = vi.fn(() => 2);
        const onGenerateTimelineFromPhases = vi.fn();
        const scenarioTimeline = {
            ...createDefaultScenarioTimeline(),
            clock: {
                ...createDefaultScenarioTimeline().clock,
                mode: 'EVENT_TIMELINE' as const,
            },
        };

        render(<Timeline {...createProps({
            scenarioTimeline,
            onRecordCurrentStateAtTime,
            onGenerateTimelineFromPhases,
        })} />);

        fireEvent.click(screen.getByRole('button', { name: /record/i }));
        fireEvent.click(screen.getByRole('button', { name: /from phases/i }));

        expect(onRecordCurrentStateAtTime).toHaveBeenCalledTimes(1);
        expect(onGenerateTimelineFromPhases).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('status')).toHaveTextContent('Recorded 2 units');
    });

    it('advances event timeline playback in small smooth increments', () => {
        vi.useFakeTimers();
        const performanceNowSpy = vi.spyOn(performance, 'now');
        let now = 0;
        performanceNowSpy.mockImplementation(() => now);
        try {
            const onSetScenarioTime = vi.fn();
            const start = Date.UTC(2026, 0, 1, 0, 0);
            const scenarioTimeline = {
                ...createDefaultScenarioTimeline(),
                clock: {
                    ...createDefaultScenarioTimeline().clock,
                    mode: 'EVENT_TIMELINE' as const,
                    currentTime: start,
                    playbackSpeed: 15,
                },
            };

            render(<Timeline {...createProps({
                scenarioTimeline,
                onSetScenarioTime,
            })} />);

            fireEvent.click(screen.getByTitle('Play timeline'));

            act(() => {
                now = 100;
                vi.advanceTimersByTime(100);
                now = 200;
                vi.advanceTimersByTime(100);
                now = 300;
                vi.advanceTimersByTime(100);
            });

            expect(onSetScenarioTime).toHaveBeenCalledTimes(3);
            const firstTime = onSetScenarioTime.mock.calls[0]?.[0];
            const lastTime = onSetScenarioTime.mock.calls[2]?.[0];
            expect(firstTime).toBeGreaterThan(start);
            expect(firstTime).toBeLessThan(start + 15 * 60 * 1000);
            expect(lastTime).toBeGreaterThan(firstTime);
        } finally {
            performanceNowSpy.mockRestore();
            vi.useRealTimers();
        }
    });

    it('stops main event timeline playback at the last timeline event', () => {
        vi.useFakeTimers();
        const performanceNowSpy = vi.spyOn(performance, 'now');
        let now = 0;
        performanceNowSpy.mockImplementation(() => now);
        try {
            const onSetScenarioTime = vi.fn();
            const start = Date.UTC(2026, 0, 1, 0, 0);
            const lastPhaseTime = Date.UTC(2026, 0, 1, 3, 0);
            const scenarioTimeline = {
                ...createDefaultScenarioTimeline(),
                clock: {
                    ...createDefaultScenarioTimeline().clock,
                    mode: 'EVENT_TIMELINE' as const,
                    currentTime: start,
                    playbackSpeed: 60,
                },
            };

            render(<Timeline {...createProps({
                scenarioTimeline,
                onSetScenarioTime,
            })} />);

            fireEvent.click(screen.getByTitle('Play timeline'));

            act(() => {
                for (let tick = 0; tick < 30; tick += 1) {
                    now += 100;
                    vi.advanceTimersByTime(100);
                }
            });

            expect(onSetScenarioTime).toHaveBeenLastCalledWith(lastPhaseTime);
            expect(onSetScenarioTime.mock.calls.every(([timestamp]) => timestamp <= lastPhaseTime)).toBe(true);
            const callCountAtEnd = onSetScenarioTime.mock.calls.length;

            act(() => {
                now += 500;
                vi.advanceTimersByTime(500);
            });

            expect(onSetScenarioTime).toHaveBeenCalledTimes(callCountAtEnd);
            expect(screen.getByTitle('Play timeline')).toBeInTheDocument();
        } finally {
            performanceNowSpy.mockRestore();
            vi.useRealTimers();
        }
    });

    it('stops playback at the last recorded keyframe instead of later phase markers', () => {
        vi.useFakeTimers();
        const performanceNowSpy = vi.spyOn(performance, 'now');
        let now = 0;
        performanceNowSpy.mockImplementation(() => now);
        try {
            const onSetScenarioTime = vi.fn();
            const start = Date.UTC(2026, 0, 1, 0, 0);
            const recordTime = Date.UTC(2026, 0, 1, 0, 30);
            const scenarioTimeline = {
                ...createDefaultScenarioTimeline(),
                clock: {
                    ...createDefaultScenarioTimeline().clock,
                    mode: 'EVENT_TIMELINE' as const,
                    currentTime: start,
                    playbackSpeed: 60,
                },
                events: [{
                    id: `record:${recordTime}`,
                    time: recordTime,
                    type: 'MOVEMENT' as const,
                    title: 'Recorded state',
                    source: 'USER' as const,
                }],
                unitTracks: {
                    'unit-1': [{
                        id: `record:${recordTime}:unit:unit-1`,
                        unitId: 'unit-1',
                        time: recordTime,
                        position: { lat: 1, lng: 2 },
                    }],
                },
            };

            render(<Timeline {...createProps({
                scenarioTimeline,
                onSetScenarioTime,
            })} />);

            fireEvent.click(screen.getByTitle('Play timeline'));

            act(() => {
                for (let tick = 0; tick < 10; tick += 1) {
                    now += 100;
                    vi.advanceTimersByTime(100);
                }
            });

            // Phase markers derived from the slides extend to 03:00, but playback
            // must stop at the last recorded keyframe (00:30).
            expect(onSetScenarioTime).toHaveBeenLastCalledWith(recordTime);
            expect(onSetScenarioTime.mock.calls.every(([timestamp]) => timestamp <= recordTime)).toBe(true);
            const callCountAtEnd = onSetScenarioTime.mock.calls.length;

            act(() => {
                now += 500;
                vi.advanceTimersByTime(500);
            });

            expect(onSetScenarioTime).toHaveBeenCalledTimes(callCountAtEnd);
        } finally {
            performanceNowSpy.mockRestore();
            vi.useRealTimers();
        }
    });

    it('plays only to the next timeline event when requested', () => {
        vi.useFakeTimers();
        const performanceNowSpy = vi.spyOn(performance, 'now');
        let now = 0;
        performanceNowSpy.mockImplementation(() => now);
        try {
            const onSetScenarioTime = vi.fn();
            const start = Date.UTC(2026, 0, 1, 12, 0);
            const nextEventTime = start + 60 * 1000;
            const scenarioTimeline = {
                ...createDefaultScenarioTimeline(),
                clock: {
                    ...createDefaultScenarioTimeline().clock,
                    mode: 'EVENT_TIMELINE' as const,
                    currentTime: start,
                    playbackSpeed: 15,
                },
                events: [{
                    id: 'event-1',
                    time: nextEventTime,
                    type: 'NOTE' as const,
                    title: 'Checkpoint',
                    source: 'USER' as const,
                }],
            };

            render(<Timeline {...createProps({
                scenarioTimeline,
                onSetScenarioTime,
            })} />);

            fireEvent.click(screen.getByTitle('Play to next event'));
            act(() => {
                now = 100;
                vi.advanceTimersByTime(100);
            });

            expect(onSetScenarioTime).toHaveBeenLastCalledWith(nextEventTime);
            expect(onSetScenarioTime.mock.calls.every(([timestamp]) => timestamp <= nextEventTime)).toBe(true);
        } finally {
            performanceNowSpy.mockRestore();
            vi.useRealTimers();
        }
    });

    it('renders notes above recorded movement events at the same time', () => {
        const start = Date.UTC(2026, 0, 1, 12, 0);
        const scenarioTimeline = {
            ...createDefaultScenarioTimeline(),
            clock: {
                ...createDefaultScenarioTimeline().clock,
                mode: 'EVENT_TIMELINE' as const,
                currentTime: start,
            },
            events: [
                {
                    id: 'note-1',
                    time: start + 60 * 1000,
                    type: 'NOTE' as const,
                    title: 'Instructor note',
                    source: 'USER' as const,
                },
                {
                    id: 'record-1',
                    time: start + 60 * 1000,
                    type: 'MOVEMENT' as const,
                    title: 'Recorded movement',
                    source: 'USER' as const,
                },
            ],
        };

        render(<Timeline {...createProps({ scenarioTimeline })} />);

        expect(screen.getByRole('button', { name: 'Instructor note' })).toHaveStyle('top: 4.55rem');
        expect(screen.getByRole('button', { name: 'Recorded movement' })).toHaveStyle('top: 5.65rem');
    });

    it('stacks same-time event markers on separate rows in time mode', () => {
        const start = Date.UTC(2026, 0, 1, 12, 0);
        const eventTime = start + 60 * 1000;
        const scenarioTimeline = {
            ...createDefaultScenarioTimeline(),
            clock: {
                ...createDefaultScenarioTimeline().clock,
                mode: 'EVENT_TIMELINE' as const,
                currentTime: start,
            },
            events: [
                {
                    id: 'note-1',
                    time: eventTime,
                    type: 'NOTE' as const,
                    title: 'First note',
                    source: 'USER' as const,
                },
                {
                    id: 'note-2',
                    time: eventTime,
                    type: 'NOTE' as const,
                    title: 'Second note',
                    source: 'USER' as const,
                },
            ],
        };

        render(<Timeline {...createProps({ scenarioTimeline })} />);

        expect(screen.getByRole('button', { name: 'First note' })).toHaveStyle('top: 4.55rem');
        expect(screen.getByRole('button', { name: 'Second note' })).toHaveStyle('top: 5.65rem');
    });

    it('opens an event context menu and edits user timeline events', () => {
        const onAddTimelineEvent = vi.fn(() => 'event-1');
        const promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('Renamed Checkpoint');
        const start = Date.UTC(2026, 0, 1, 12, 0);
        const scenarioTimeline = {
            ...createDefaultScenarioTimeline(),
            clock: {
                ...createDefaultScenarioTimeline().clock,
                mode: 'EVENT_TIMELINE' as const,
                currentTime: start,
            },
            events: [{
                id: 'event-1',
                time: start + 60 * 1000,
                type: 'NOTE' as const,
                title: 'Checkpoint',
                source: 'USER' as const,
            }],
        };

        try {
            render(<Timeline {...createProps({
                scenarioTimeline,
                onAddTimelineEvent,
            })} />);

            fireEvent.contextMenu(screen.getByRole('button', { name: 'Checkpoint' }));
            fireEvent.click(screen.getByRole('menuitem', { name: /rename event/i }));

            expect(onAddTimelineEvent).toHaveBeenCalledWith(expect.objectContaining({
                id: 'event-1',
                title: 'Renamed Checkpoint',
            }));
        } finally {
            promptSpy.mockRestore();
        }
    });

    it('keeps phase cards free of inline timing controls', () => {
        render(<Timeline {...createProps({
            slides: [{
                ...buildSlides()[0],
                timing: { durationMinutes: 30 },
                phaseType: 'MOVEMENT',
            }, ...buildSlides().slice(1)],
        })} />);

        expect(screen.queryByLabelText(/duration minutes for phase 1/i)).not.toBeInTheDocument();
        expect(screen.queryByLabelText(/phase type for phase 1/i)).not.toBeInTheDocument();
    });

    it('sets phase timing through the phase action menu dialog', () => {
        const onUpdateSlideTiming = vi.fn();
        const nextValue = '2026-01-02T04:30';

        render(<Timeline {...createProps({ onUpdateSlideTiming })} />);

        fireEvent.click(screen.getByRole('button', { name: /open actions for phase 1/i }));
        fireEvent.click(screen.getByRole('menuitem', { name: /set phase time/i }));
        fireEvent.change(screen.getByLabelText(/^phase time$/i, { selector: 'input' }), { target: { value: nextValue } });
        fireEvent.click(screen.getByRole('button', { name: /apply/i }));

        expect(onUpdateSlideTiming).toHaveBeenCalledWith('phase-1', expect.objectContaining({
            startsAt: Date.parse(nextValue),
        }));
    });
});
