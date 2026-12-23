import type { ComponentProps } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToolMode } from '../../types';
import SandboxPanels from './SandboxPanels';
import { INITIAL_STATE } from '../../constants';
import { createDefaultScenarioTimeline } from '../../services/timeline';

const timelineState = {
    ...INITIAL_STATE,
    environment: {
        ...INITIAL_STATE.environment,
        time: '0200',
    },
};

vi.mock('../Toolbar', () => ({
    default: () => <div>Toolbar</div>,
}));

vi.mock('../InfoPanel', () => ({
    default: () => <div>InfoPanel</div>,
}));

vi.mock('../Timeline', () => ({
    default: () => <div>Timeline</div>,
}));

const createProps = (overrides: Partial<ComponentProps<typeof SandboxPanels>> = {}): ComponentProps<typeof SandboxPanels> => ({
    leftOpen: false,
    rightOpen: false,
    bottomOpen: false,
    clampedLeftWidth: 256,
    clampedRightWidth: 320,
    clampedBottomHeight: 192,
    isMobileViewport: false,
    uiTheme: 'DARK',
    themeColors: {
        panelBg: 'bg-black',
        panelBorder: 'border-white/10',
        panelButtonBg: 'bg-black/80',
        sideButtonText: 'text-white',
    },
    onToggleLeft: vi.fn(),
    onToggleRight: vi.fn(),
    onToggleBottom: vi.fn(),
    onClosePanels: vi.fn(),
    onExpandTimeline: vi.fn(),
    toolbarProps: {
        toolMode: ToolMode.SELECT,
        setToolMode: () => {},
        selectedFaction: 'BLUE',
        setSelectedFaction: () => {},
        selectedUnitType: '',
        setSelectedUnitType: () => {},
        unitDefinitions: [],
        setUnitDefinitions: () => {},
        factions: [],
        setFactions: () => {},
        arrowThickness: 3,
        setArrowThickness: () => {},
        colorMode: 'STANDARD',
        symbolStandard: 'MIL-STD-2525',
        selectedZoneShape: 'CIRCLE',
        setSelectedZoneShape: () => {},
        selectedZoneColor: '#fff',
        setSelectedZoneColor: () => {},
        selectedZoneLabel: '',
        setSelectedZoneLabel: () => {},
        selectedPenColor: '#fff',
        setSelectedPenColor: () => {},
        selectedArrowColor: '#fff',
        setSelectedArrowColor: () => {},
        selectedArrowLabel: '',
        setSelectedArrowLabel: () => {},
        uiTheme: 'DARK',
        activeArrowType: 'MOVEMENT',
        setActiveArrowType: () => {},
        activeArrowPathMode: 'STRAIGHT',
        setActiveArrowPathMode: () => {},
    },
    infoPanelProps: {
        currentState: {
            ...timelineState,
        },
        selection: null,
        onUpdateState: () => {},
        onUpdateNotes: () => {},
        onUpdateOperationalNotes: () => {},
        onUpdateROE: () => {},
        colorMode: 'STANDARD',
        mapTheme: 'DARK',
        unitDefinitions: [],
        factions: [],
        uiTheme: 'DARK',
        lintResults: [],
    },
    timelineProps: {
        slides: [{
            id: 'phase-2',
            name: 'Phase 2',
            state: timelineState,
        }],
        currentSlideIndex: 0,
        setCurrentSlideIndex: () => {},
        onAddSlide: () => {},
        onCopySlide: () => {},
        onDeleteSlide: () => {},
        onMoveSlide: () => {},
        onRenameSlide: () => {},
        onUpdateSlideNotes: () => {},
        uiTheme: 'DARK',
        isPresenting: false,
        getCurrentMapView: () => null,
        onSetSlideCamera: () => {},
        followPhaseCamera: false,
        onToggleFollowPhaseCamera: () => {},
    },
    ...overrides,
});

describe('SandboxPanels', () => {
    it('renders the collapsed timeline summary and expands it on click', () => {
        const onExpandTimeline = vi.fn();

        render(<SandboxPanels {...createProps({ onExpandTimeline })} />);

        const phaseLabel = screen.getByText(/Phase 2/i);

        expect(phaseLabel).toBeInTheDocument();
        expect(screen.getByText('1/1')).toBeInTheDocument();
        expect(screen.getByText('0 Units')).toBeInTheDocument();
        expect(screen.getByText('0200 Hrs')).toBeInTheDocument();
        fireEvent.click(phaseLabel);

        expect(onExpandTimeline).toHaveBeenCalledTimes(1);
    });

    it('omits phase navigation buttons from the minimized timeline', () => {
        const setCurrentSlideIndex = vi.fn();
        const onExpandTimeline = vi.fn();

        render(
            <SandboxPanels
                {...createProps({
                    onExpandTimeline,
                    timelineProps: {
                        ...createProps().timelineProps,
                        slides: [
                            { id: 'phase-1', name: 'Phase 1', state: timelineState },
                            { id: 'phase-2', name: 'Phase 2', state: timelineState },
                            { id: 'phase-3', name: 'Phase 3', state: timelineState },
                        ],
                        currentSlideIndex: 1,
                        setCurrentSlideIndex,
                    },
                })}
            />
        );

        expect(screen.queryByRole('button', { name: /previous phase/i })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /next phase/i })).not.toBeInTheDocument();

        fireEvent.click(screen.getByText(/Phase 2/i));

        expect(setCurrentSlideIndex).not.toHaveBeenCalled();
        expect(onExpandTimeline).toHaveBeenCalledTimes(1);
    });

    it('renders time timeline details in the collapsed summary when time mode is active', () => {
        const props = createProps();
        const startTime = Date.UTC(2026, 0, 1, 12, 0);

        render(
            <SandboxPanels
                {...props}
                timelineProps={{
                    ...props.timelineProps,
                    scenarioTimeline: {
                        clock: {
                            mode: 'EVENT_TIMELINE',
                            startTime,
                            currentTime: startTime + 90 * 60 * 1000,
                            timeZone: 'UTC',
                            snapMinutes: 15,
                            playbackSpeed: 15,
                        },
                        events: [],
                        unitTracks: {},
                        itemStates: {},
                    },
                }}
            />
        );

        expect(screen.queryByText(/Phase 2/i)).not.toBeInTheDocument();
        expect(screen.getByText(/Time:/i)).toBeInTheDocument();
        expect(screen.getByText('Time mode')).toBeInTheDocument();
        expect(screen.getByText(/Start/i)).toBeInTheDocument();
    });

    it('keeps compact time controls available while the timeline is minimized', () => {
        vi.useFakeTimers();
        const performanceNowSpy = vi.spyOn(performance, 'now');
        let now = 0;
        performanceNowSpy.mockImplementation(() => now);
        const props = createProps();
        const startTime = Date.UTC(2026, 0, 1, 12, 0);
        const nextEventTime = startTime + 60_000;
        const onSetScenarioTime = vi.fn();
        const onRecordCurrentStateAtTime = vi.fn();
        const onGenerateTimelineFromPhases = vi.fn();

        try {
            render(
                <SandboxPanels
                    {...props}
                    timelineProps={{
                        ...props.timelineProps,
                        onSetScenarioTime,
                        onRecordCurrentStateAtTime,
                        onGenerateTimelineFromPhases,
                        scenarioTimeline: {
                            ...createDefaultScenarioTimeline(),
                            clock: {
                                ...createDefaultScenarioTimeline().clock,
                                mode: 'EVENT_TIMELINE',
                                startTime,
                                currentTime: startTime,
                                timeZone: 'UTC',
                            },
                            events: [{
                                id: 'event-1',
                                time: nextEventTime,
                                type: 'NOTE',
                                title: 'Checkpoint',
                                source: 'USER',
                            }],
                        },
                    }}
                />
            );

            expect(screen.queryByRole('button', { name: /previous phase/i })).not.toBeInTheDocument();
            expect(screen.queryByRole('button', { name: /next phase/i })).not.toBeInTheDocument();
            expect(screen.getByRole('button', { name: /^next event$/i })).toBeInTheDocument();

            fireEvent.click(screen.getByRole('button', { name: /play to next event/i }));
            act(() => {
                now = 100;
                vi.advanceTimersByTime(100);
            });
            fireEvent.click(screen.getByRole('button', { name: /record current state/i }));
            fireEvent.click(screen.getByRole('button', { name: /build timeline from phases/i }));

            expect(onSetScenarioTime).toHaveBeenCalledWith(nextEventTime);
            expect(onRecordCurrentStateAtTime).toHaveBeenCalledTimes(1);
            expect(onGenerateTimelineFromPhases).toHaveBeenCalledTimes(1);
        } finally {
            performanceNowSpy.mockRestore();
            vi.useRealTimers();
        }
    });

    it('renders toggle buttons with correct aria state and layout offsets', () => {
        const onToggleLeft = vi.fn();
        const onToggleRight = vi.fn();
        const onToggleBottom = vi.fn();

        render(
            <SandboxPanels
                {...createProps({
                    leftOpen: true,
                    rightOpen: true,
                    bottomOpen: true,
                    onToggleLeft,
                    onToggleRight,
                    onToggleBottom,
                })}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: /collapse sandbox panel/i }));
        fireEvent.click(screen.getByRole('button', { name: /collapse intelligence panel/i }));
        fireEvent.click(screen.getByRole('button', { name: /collapse timeline/i }));

        expect(onToggleLeft).toHaveBeenCalledTimes(1);
        expect(onToggleRight).toHaveBeenCalledTimes(1);
        expect(onToggleBottom).toHaveBeenCalledTimes(1);

        const timelinePanel = document.getElementById('timeline-panel');
        expect(timelinePanel).toHaveStyle({ left: '256px', right: '320px' });
    });

    it('shows a mobile scrim that closes open panels', () => {
        const onClosePanels = vi.fn();

        render(
            <SandboxPanels
                {...createProps({
                    isMobileViewport: true,
                    leftOpen: true,
                    onClosePanels,
                })}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: /close open panels/i }));

        expect(onClosePanels).toHaveBeenCalledTimes(1);
    });

    it('keeps the bottom timeline full width in compact drawer layout', () => {
        render(
            <SandboxPanels
                {...createProps({
                    isMobileViewport: true,
                    leftOpen: true,
                    rightOpen: true,
                    bottomOpen: true,
                })}
            />
        );

        const timelinePanel = document.getElementById('timeline-panel');
        expect(timelinePanel).toHaveStyle({
            left: 'var(--safe-left)',
            right: 'var(--safe-right)',
        });
    });

    it('paints the timeline shell through the bottom safe-area inset', () => {
        render(
            <SandboxPanels
                {...createProps({
                    bottomOpen: true,
                })}
            />
        );

        const timelinePanel = document.getElementById('timeline-panel');
        expect(timelinePanel).toHaveClass('bg-black');
    });
});
