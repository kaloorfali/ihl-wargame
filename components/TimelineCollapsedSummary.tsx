import React from 'react';
import type { ScenarioTimeline, Slide, UiTheme } from '../types';
import {
    formatScenarioClockLabel,
    formatSlideTimeLabel,
    getSlideDisplayName,
    getSlideUnitCount,
    normalizeSlideIndex,
} from '../utils/timelineSafety';

interface TimelineCollapsedSummaryProps {
    slide?: Slide;
    currentSlideIndex: number;
    slideCount: number;
    scenarioTimeline?: ScenarioTimeline;
    uiTheme: UiTheme;
    textClassName: string;
    fallbackName?: string;
}

const TimelineCollapsedSummary: React.FC<TimelineCollapsedSummaryProps> = ({
    slide,
    currentSlideIndex,
    slideCount,
    scenarioTimeline,
    uiTheme,
    textClassName,
    fallbackName,
}) => {
    const safeSlideCount = Math.max(0, slideCount);
    const safeCurrentSlideIndex = normalizeSlideIndex(currentSlideIndex, safeSlideCount);
    const metaTextClass = uiTheme === 'LIGHT' ? 'text-slate-500' : 'text-gray-400';
    const isEventTimeline = scenarioTimeline?.clock.mode === 'EVENT_TIMELINE';

    if (isEventTimeline && scenarioTimeline) {
        const currentTimeLabel = formatScenarioClockLabel(scenarioTimeline.clock.currentTime, scenarioTimeline.clock.timeZone) ?? 'Invalid time';
        const startTimeLabel = formatScenarioClockLabel(scenarioTimeline.clock.startTime, scenarioTimeline.clock.timeZone) ?? 'Invalid time';

        return (
            <div
                className="flex min-w-0 items-center gap-3"
                aria-label={`Time timeline, current ${currentTimeLabel}, start ${startTimeLabel}`}
            >
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 flex-none"></span>
                <div className="min-w-0 flex items-center gap-3 overflow-hidden">
                    <span className={`min-w-0 truncate text-[10px] font-bold uppercase tracking-wider ${textClassName}`}>
                        Time: {currentTimeLabel}
                    </span>
                    <div className={`flex flex-none items-center gap-2 text-[9px] font-mono ${metaTextClass}`}>
                        <span>Time mode</span>
                        <span>&middot;</span>
                        <span>Start {startTimeLabel}</span>
                    </div>
                </div>
            </div>
        );
    }

    const displayName = getSlideDisplayName(slide, safeCurrentSlideIndex, fallbackName);
    const unitsLabel = `${getSlideUnitCount(slide)} Units`;
    const timeLabel = formatSlideTimeLabel(slide);
    const phasePositionLabel = safeSlideCount === 0
        ? '0 of 0'
        : `${safeCurrentSlideIndex + 1} of ${safeSlideCount}`;

    return (
        <div
            className="flex min-w-0 items-center gap-3"
            aria-label={`${displayName}, phase ${phasePositionLabel}, ${unitsLabel}, ${timeLabel}`}
        >
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 flex-none"></span>
            <div className="min-w-0 flex items-center gap-3 overflow-hidden">
                <span className={`min-w-0 truncate text-[10px] font-bold uppercase tracking-wider ${textClassName}`}>
                    {displayName}
                </span>
                <div className={`flex flex-none items-center gap-2 text-[9px] font-mono ${metaTextClass}`}>
                    <span>{safeSlideCount === 0 ? '0/0' : `${safeCurrentSlideIndex + 1}/${safeSlideCount}`}</span>
                    <span>&middot;</span>
                    <span>{unitsLabel}</span>
                    <span>&middot;</span>
                    <span>{timeLabel}</span>
                </div>
            </div>
        </div>
    );
};

export default TimelineCollapsedSummary;
