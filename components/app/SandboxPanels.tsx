import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronUp,
    FastForward,
    Pause,
    Play,
    Radio,
    Rewind,
    SkipBack,
    SkipForward,
    Wand2,
    X,
} from 'lucide-react';
import { ToolMode, type UiTheme } from '../../types';
import Toolbar from '../Toolbar';
import InfoPanel from '../InfoPanel';
import Timeline from '../Timeline';
import TimelineCollapsedSummary from '../TimelineCollapsedSummary';
import { deriveTimelineEventsFromSlides, getTimelinePlaybackEndTime, TIMELINE_TIME } from '../../services/timeline';
import { normalizeSlideIndex } from '../../utils/timelineSafety';

interface PanelThemeColors {
    panelBg: string;
    panelBorder: string;
    panelButtonBg: string;
    sideButtonText: string;
}

interface SandboxPanelsProps {
    leftOpen: boolean;
    rightOpen: boolean;
    bottomOpen: boolean;
    clampedLeftWidth: number;
    clampedRightWidth: number;
    clampedBottomHeight: number;
    isMobileViewport?: boolean;
    uiTheme: UiTheme;
    themeColors: PanelThemeColors;
    currentSlideName?: string;
    onToggleLeft: () => void;
    onToggleRight: () => void;
    onToggleBottom: () => void;
    onClosePanels?: () => void;
    onExpandTimeline: () => void;
    toolbarProps: React.ComponentPropsWithoutRef<typeof Toolbar>;
    infoPanelProps: React.ComponentPropsWithoutRef<typeof InfoPanel>;
    timelineProps: React.ComponentPropsWithoutRef<typeof Timeline>;
}

/** Shown over the map on phones and tablets, where the menu is closed while a tool is used. */
const TOOL_LABELS: Partial<Record<ToolMode, string>> = {
    [ToolMode.DRAW_ARROW]: 'Arrow: tap start, then end',
    [ToolMode.MEASURE]: 'Ruler: tap start, then end',
    [ToolMode.PLACE_ZONE]: 'Area: tap the map',
    [ToolMode.ERASE]: 'Erase: tap an item',
    [ToolMode.PEN]: 'Pen: draw on the map',
    [ToolMode.CLASSIFY_BUILDING]: 'Classify: tap a building',
};

/** The tabs that open the side panels: shorter on a phone held sideways, to stay clear of the map buttons. */
const SIDE_TAB_CLASS = 'pointer-events-auto absolute top-1/2 -translate-y-1/2 w-8 sm:w-6 pointer-coarse:w-8 h-32 sm:h-28 [@media(max-height:500px)]:h-24 [@media(max-height:500px)]:top-[34%] border flex flex-col items-center justify-center gap-1 z-50 transition-colors';

const SandboxPanels: React.FC<SandboxPanelsProps> = ({
    leftOpen,
    rightOpen,
    bottomOpen,
    clampedLeftWidth,
    clampedRightWidth,
    clampedBottomHeight,
    isMobileViewport,
    uiTheme,
    themeColors,
    currentSlideName,
    onToggleLeft,
    onToggleRight,
    onToggleBottom,
    onClosePanels,
    onExpandTimeline,
    toolbarProps,
    infoPanelProps,
    timelineProps,
}) => {
    const isAnyPanelOpen = leftOpen || rightOpen || bottomOpen;
    const slideCount = timelineProps.slides.length;
    const safeCurrentSlideIndex = normalizeSlideIndex(timelineProps.currentSlideIndex, slideCount);
    const currentSlide = timelineProps.slides[safeCurrentSlideIndex];
    const canClosePanels = typeof onClosePanels === 'function';
    const useCompactDrawers = Boolean(isMobileViewport);
    const sideDrawerOpen = useCompactDrawers && (leftOpen || rightOpen);
    const isReadOnlyTimeline = Boolean(timelineProps.readOnly);
    const scenarioTimeline = timelineProps.scenarioTimeline;
    const isEventTimeline = scenarioTimeline?.clock.mode === 'EVENT_TIMELINE';
    const [isCompactTimePlaying, setIsCompactTimePlaying] = useState(false);
    const [compactPlayTargetTime, setCompactPlayTargetTime] = useState<number | null>(null);
    const compactPlaybackTimeRef = useRef(scenarioTimeline?.clock.currentTime ?? 0);
    const compactPlayTargetTimeRef = useRef<number | null>(null);
    const sidePanelMaxWidth = useCompactDrawers
        ? 'calc(100vw - var(--safe-left) - var(--safe-right) - 40px)'
        : '90vw';
    // The folded timeline lies over the foot of the drawers.
    const sidePanelPaddingBottom = useCompactDrawers ? 'calc(28px + var(--safe-bottom))' : undefined;
    const timelineLeft = useCompactDrawers
        ? 'var(--safe-left)'
        : leftOpen ? `${clampedLeftWidth}px` : '0';
    const timelineRight = useCompactDrawers
        ? 'var(--safe-right)'
        : rightOpen ? `${clampedRightWidth}px` : '0';
    const timelineHeight = bottomOpen
        ? useCompactDrawers
            ? `min(calc(55dvh - var(--safe-bottom)), ${clampedBottomHeight}px)`
            : `${clampedBottomHeight}px`
        : useCompactDrawers ? '28px' : '20px';
    const collapsedButtonClass = uiTheme === 'LIGHT'
        ? 'border-slate-200 bg-white/90 text-slate-600 hover:bg-slate-100 disabled:text-slate-300'
        : 'border-white/10 bg-black/20 text-gray-300 hover:bg-white/10 disabled:text-gray-600';
    // Depend on the parts deriveTimelineEventsFromSlides actually reads so
    // playback ticks (which only change clock.currentTime) reuse the result.
    const compactTimelineEvents = useMemo(() => {
        if (!scenarioTimeline) return [];
        return deriveTimelineEventsFromSlides(timelineProps.slides, scenarioTimeline)
            .sort((left, right) => left.time - right.time);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scenarioTimeline?.events, scenarioTimeline?.clock.startTime, timelineProps.slides]);

    const getCompactAdjacentEvent = useCallback((direction: -1 | 1) => {
        if (!scenarioTimeline) return undefined;
        const currentTime = scenarioTimeline.clock.currentTime;
        return direction > 0
            ? compactTimelineEvents.find(event => event.time > currentTime)
            : [...compactTimelineEvents].reverse().find(event => event.time < currentTime);
    }, [compactTimelineEvents, scenarioTimeline]);

    const jumpToCompactAdjacentEvent = useCallback((direction: -1 | 1) => {
        if (isReadOnlyTimeline || !timelineProps.onSetScenarioTime) return;
        const target = getCompactAdjacentEvent(direction);
        if (target) {
            timelineProps.onSetScenarioTime(target.time);
        }
    }, [getCompactAdjacentEvent, isReadOnlyTimeline, timelineProps]);

    const playToCompactAdjacentEvent = useCallback((direction: -1 | 1) => {
        if (isReadOnlyTimeline || !scenarioTimeline || !timelineProps.onSetScenarioTime) return;
        const target = getCompactAdjacentEvent(direction);
        if (!target) return;
        compactPlaybackTimeRef.current = scenarioTimeline.clock.currentTime;
        compactPlayTargetTimeRef.current = target.time;
        setCompactPlayTargetTime(target.time);
        setIsCompactTimePlaying(true);
    }, [getCompactAdjacentEvent, isReadOnlyTimeline, scenarioTimeline, timelineProps]);

    const toggleCompactTimelinePlayback = useCallback(() => {
        if (isReadOnlyTimeline || !scenarioTimeline || !timelineProps.onSetScenarioTime) return;
        if (isCompactTimePlaying) {
            setIsCompactTimePlaying(false);
            setCompactPlayTargetTime(null);
            compactPlayTargetTimeRef.current = null;
            return;
        }

        // Stop at the last recorded keyframe / real event, not at auto-derived
        // phase markers that may extend past the recorded content.
        const playbackEndTime = getTimelinePlaybackEndTime(scenarioTimeline, compactTimelineEvents);
        if (playbackEndTime === null || scenarioTimeline.clock.currentTime >= playbackEndTime) return;
        compactPlaybackTimeRef.current = scenarioTimeline.clock.currentTime;
        compactPlayTargetTimeRef.current = playbackEndTime;
        setCompactPlayTargetTime(playbackEndTime);
        setIsCompactTimePlaying(true);
    }, [compactTimelineEvents, isCompactTimePlaying, isReadOnlyTimeline, scenarioTimeline, timelineProps]);

    useEffect(() => {
        // While playing, the interval owns the ref; syncing from props here
        // would drag it back to the last rendered frame and slow playback.
        if (scenarioTimeline && !isCompactTimePlaying) {
            compactPlaybackTimeRef.current = scenarioTimeline.clock.currentTime;
        }
    }, [scenarioTimeline?.clock.currentTime, scenarioTimeline, isCompactTimePlaying]);

    useEffect(() => {
        compactPlayTargetTimeRef.current = compactPlayTargetTime;
    }, [compactPlayTargetTime]);

    // Depend only on stable values so the interval survives playback ticks
    // instead of being torn down and recreated on every time update.
    const onSetScenarioTime = timelineProps.onSetScenarioTime;
    const hasScenarioTimeline = Boolean(scenarioTimeline);
    const compactPlaybackSpeed = scenarioTimeline?.clock.playbackSpeed ?? 1;
    useEffect(() => {
        if (!isCompactTimePlaying || isReadOnlyTimeline || !hasScenarioTimeline || !onSetScenarioTime) {
            return undefined;
        }

        let lastTick = performance.now();
        // Tick at display rate so playback movement reads as continuous.
        const interval = setInterval(() => {
            const now = performance.now();
            const elapsedMs = now - lastTick;
            if (elapsedMs <= 0) return;
            lastTick = now;
            const targetTime = compactPlayTargetTimeRef.current;
            if (targetTime === null) {
                setIsCompactTimePlaying(false);
                return;
            }

            const direction = targetTime >= compactPlaybackTimeRef.current ? 1 : -1;
            let nextTime = compactPlaybackTimeRef.current + direction * elapsedMs * compactPlaybackSpeed * TIMELINE_TIME.MINUTE_MS / 1000;
            const reachedTarget = direction > 0 ? nextTime >= targetTime : nextTime <= targetTime;
            if (reachedTarget) {
                nextTime = targetTime;
                compactPlayTargetTimeRef.current = null;
                setCompactPlayTargetTime(null);
                setIsCompactTimePlaying(false);
            }

            compactPlaybackTimeRef.current = nextTime;
            onSetScenarioTime(nextTime);
        }, 16);

        return () => clearInterval(interval);
    }, [isCompactTimePlaying, isReadOnlyTimeline, hasScenarioTimeline, onSetScenarioTime, compactPlaybackSpeed]);

    useEffect(() => {
        if (!isEventTimeline || bottomOpen) {
            setIsCompactTimePlaying(false);
            setCompactPlayTargetTime(null);
            compactPlayTargetTimeRef.current = null;
        }
    }, [bottomOpen, isEventTimeline]);

    const activeToolLabel = toolbarProps.toolMode === ToolMode.PLACE_UNIT
        ? `${toolbarProps.unitDefinitions.find((unit) => unit.id === toolbarProps.selectedUnitType)?.label ?? 'Unit'}: tap the map`
        : TOOL_LABELS[toolbarProps.toolMode] ?? '';

    const renderCollapsedIconButton = (
        label: string,
        onClick: () => void,
        icon: React.ReactNode,
        disabled = false,
    ) => (
        <button
            type="button"
            onClick={(event) => {
                event.stopPropagation();
                onClick();
            }}
            disabled={disabled}
            aria-label={label}
            title={label}
            className={`${useCompactDrawers ? 'h-7 w-7' : 'h-5 w-5'} flex flex-none items-center justify-center rounded border transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${collapsedButtonClass}`}
        >
            {icon}
        </button>
    );

    return (
        <>
            {useCompactDrawers && isAnyPanelOpen && canClosePanels && (
                <button
                    type="button"
                    onClick={onClosePanels}
                    aria-label="Close open panels"
                    className="absolute inset-0 z-10 bg-black/25 backdrop-blur-[1px]"
                />
            )}

            {useCompactDrawers && !isAnyPanelOpen && toolbarProps.toolMode !== ToolMode.SELECT && (
                <div
                    role="status"
                    className={`absolute left-1/2 top-14 z-20 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-1 rounded-lg border p-1 pl-3 text-xs shadow-lg ${themeColors.panelBg} ${themeColors.panelBorder} ${uiTheme === 'LIGHT' ? 'text-slate-800' : 'text-gray-100'}`}
                >
                    <span className="truncate">{activeToolLabel}</span>
                    <button type="button" onClick={onToggleLeft} className="flex-none rounded-md px-3 py-2 font-semibold hover:bg-white/10">
                        Options
                    </button>
                    <button
                        type="button"
                        onClick={() => toolbarProps.setToolMode(ToolMode.SELECT)}
                        aria-label="Stop using the tool"
                        className="flex-none rounded-md p-2 hover:bg-white/10"
                    >
                        <X size={16} aria-hidden="true" />
                    </button>
                </div>
            )}

            {/* On its way out, a panel lets a tap through to the map. */}
            <div className={`pointer-events-none absolute top-0 left-0 h-full z-20 transition-transform duration-300 ease-in-out ${leftOpen ? 'translate-x-0' : '-translate-x-full'}`}>
                <aside
                    id="sandbox-panel"
                    aria-hidden={!leftOpen}
                    className={`${leftOpen ? 'pointer-events-auto' : ''} h-full border-r backdrop-blur-sm overflow-hidden flex flex-col ${themeColors.panelBg} ${themeColors.panelBorder}`}
                    style={{ width: `${clampedLeftWidth}px`, maxWidth: sidePanelMaxWidth, paddingBottom: sidePanelPaddingBottom }}
                >
                    <Toolbar {...toolbarProps} />
                </aside>
                <button
                    type="button"
                    onClick={onToggleLeft}
                    aria-label={leftOpen ? 'Collapse sandbox panel' : 'Expand sandbox panel'}
                    aria-expanded={leftOpen}
                    aria-controls="sandbox-panel"
                    className={`${SIDE_TAB_CLASS} left-full border-l-0 rounded-r-md ${sideDrawerOpen && !leftOpen ? 'hidden' : ''} ${bottomOpen ? '[@media(max-height:500px)]:hidden' : ''} ${themeColors.panelButtonBg} ${themeColors.panelBorder}`}
                >
                    {leftOpen ? <ChevronLeft size={10} className={themeColors.sideButtonText} /> : <ChevronRight size={10} className={themeColors.sideButtonText} />}
                    <span className={`[writing-mode:vertical-rl] rotate-180 text-[9px] font-bold uppercase tracking-wider ${themeColors.sideButtonText}`}>Sandbox</span>
                </button>
            </div>

            <div className={`pointer-events-none absolute top-0 right-0 h-full z-20 transition-transform duration-300 ease-in-out ${rightOpen ? 'translate-x-0' : 'translate-x-full'}`}>
                <aside
                    id="intelligence-panel"
                    aria-hidden={!rightOpen}
                    className={`${rightOpen ? 'pointer-events-auto' : ''} h-full border-l backdrop-blur-sm overflow-hidden flex flex-col ${themeColors.panelBg} ${themeColors.panelBorder}`}
                    style={{ width: `${clampedRightWidth}px`, maxWidth: sidePanelMaxWidth, paddingBottom: sidePanelPaddingBottom }}
                >
                    <InfoPanel {...infoPanelProps} />
                </aside>
                <button
                    type="button"
                    onClick={onToggleRight}
                    aria-label={rightOpen ? 'Collapse intelligence panel' : 'Expand intelligence panel'}
                    aria-expanded={rightOpen}
                    aria-controls="intelligence-panel"
                    className={`${SIDE_TAB_CLASS} right-full border-r-0 rounded-l-md ${sideDrawerOpen && !rightOpen ? 'hidden' : ''} ${bottomOpen ? '[@media(max-height:500px)]:hidden' : ''} ${themeColors.panelButtonBg} ${themeColors.panelBorder}`}
                >
                    {rightOpen ? <ChevronRight size={10} className={themeColors.sideButtonText} /> : <ChevronLeft size={10} className={themeColors.sideButtonText} />}
                    <span className={`[writing-mode:vertical-rl] text-[9px] font-bold uppercase tracking-wider ${themeColors.sideButtonText}`}>Intelligence</span>
                </button>
            </div>

            <div
                id="timeline-panel"
                className={`absolute bottom-0 z-30 backdrop-blur-sm transition-all duration-300 ease-in-out ${themeColors.panelBg}`}
                style={{
                    height: `calc(${timelineHeight} + var(--safe-bottom))`,
                    left: timelineLeft,
                    right: timelineRight,
                    paddingBottom: bottomOpen ? 'var(--safe-bottom)' : '0',
                }}
            >
                <div className={`relative w-full h-full border-t ${themeColors.panelBg} ${themeColors.panelBorder}`}>
                    <div className={`absolute bottom-full left-1/2 -translate-x-1/2 z-40 ${sideDrawerOpen ? 'hidden' : ''}`}>
                        <button
                            type="button"
                            onClick={onToggleBottom}
                            aria-label={bottomOpen ? 'Collapse timeline' : 'Expand timeline'}
                            aria-expanded={bottomOpen}
                            aria-controls="timeline-panel"
                            className={`h-6 sm:h-5 pointer-coarse:h-8 px-4 border border-b-0 rounded-t-md flex items-center justify-center gap-1 text-[9px] font-bold uppercase tracking-wider ${themeColors.panelButtonBg} ${themeColors.panelBorder} ${themeColors.sideButtonText}`}
                        >
                            {bottomOpen ? <ChevronDown size={10} /> : <ChevronUp size={10} />} Timeline
                        </button>
                    </div>
                    {bottomOpen ? (
                        <Timeline {...timelineProps} />
                    ) : (
                        <div className={`w-full h-full flex items-center justify-between gap-2 px-2 sm:px-4 cursor-pointer transition-colors ${uiTheme === 'LIGHT' ? 'hover:bg-slate-100' : 'hover:bg-[#2c2c2e]'}`} onClick={onExpandTimeline}>
                            <div className="min-w-0 flex-1 overflow-hidden">
                                <TimelineCollapsedSummary
                                    slide={currentSlide}
                                    currentSlideIndex={safeCurrentSlideIndex}
                                    slideCount={slideCount}
                                    scenarioTimeline={timelineProps.scenarioTimeline}
                                    uiTheme={uiTheme}
                                    textClassName={themeColors.sideButtonText}
                                    fallbackName={currentSlideName}
                                />
                            </div>
                            {isEventTimeline && (
                                <div className="flex flex-none items-center gap-1 overflow-hidden" onClick={(event) => event.stopPropagation()}>
                                    {renderCollapsedIconButton(
                                        'Previous event',
                                        () => jumpToCompactAdjacentEvent(-1),
                                        <SkipBack size={10} />,
                                        isReadOnlyTimeline || !timelineProps.onSetScenarioTime,
                                    )}
                                    {renderCollapsedIconButton(
                                        'Play to previous event',
                                        () => playToCompactAdjacentEvent(-1),
                                        <Rewind size={10} />,
                                        isReadOnlyTimeline || !timelineProps.onSetScenarioTime,
                                    )}
                                    {renderCollapsedIconButton(
                                        isCompactTimePlaying ? 'Pause timeline' : 'Play timeline',
                                        toggleCompactTimelinePlayback,
                                        isCompactTimePlaying ? <Pause size={10} /> : <Play size={10} />,
                                        isReadOnlyTimeline || !timelineProps.onSetScenarioTime,
                                    )}
                                    {renderCollapsedIconButton(
                                        'Play to next event',
                                        () => playToCompactAdjacentEvent(1),
                                        <FastForward size={10} />,
                                        isReadOnlyTimeline || !timelineProps.onSetScenarioTime,
                                    )}
                                    {renderCollapsedIconButton(
                                        'Next event',
                                        () => jumpToCompactAdjacentEvent(1),
                                        <SkipForward size={10} />,
                                        isReadOnlyTimeline || !timelineProps.onSetScenarioTime,
                                    )}
                                    {renderCollapsedIconButton(
                                        'Record current state',
                                        () => timelineProps.onRecordCurrentStateAtTime?.(),
                                        <Radio size={10} />,
                                        isReadOnlyTimeline || !timelineProps.onRecordCurrentStateAtTime,
                                    )}
                                    {renderCollapsedIconButton(
                                        'Build timeline from phases',
                                        () => timelineProps.onGenerateTimelineFromPhases?.(),
                                        <Wand2 size={10} />,
                                        isReadOnlyTimeline || !timelineProps.onGenerateTimelineFromPhases,
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </>
    );
};

export default React.memo(SandboxPanels);
