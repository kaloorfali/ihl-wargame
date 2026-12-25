import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { MapArrowPathMode, PhaseType, ScenarioTimeline, Slide, SlideTiming, TimelineEvent, UiTheme, Position } from '../types';
import {
    AlertCircle,
    ArrowUpRight,
    Check,
    ChevronLeft,
    ChevronRight,
    Clock3,
    Copy,
    GripVertical,
    FastForward,
    History,
    MapPin,
    MoreHorizontal,
    Pause,
    Pencil,
    Play,
    Plus,
    Radio,
    Rewind,
    Route,
    Settings,
    SkipBack,
    SkipForward,
    Trash2,
    Wand2,
    X,
    Zap,
} from 'lucide-react';
import { safeConfirm } from '../utils/browserGuards';
import {
    formatScenarioClockLabel,
    formatSlideTimeLabel,
    getSlideDisplayName,
    getSlideUnitCount,
    normalizeSlideIndex,
    sanitizeSlideName,
    sanitizeTimelineText,
    TIMELINE_LIMITS,
} from '../utils/timelineSafety';
import {
    buildTimelineTicks,
    createDefaultScenarioTimeline,
    DEFAULT_TIMELINE_VISIBLE_SPAN_MS,
    derivePhaseTimelineEntries,
    deriveTimelineEventsFromSlides,
    getTimelinePlaybackEndTime,
    getTimelineRange,
    localXToTime,
    MAX_TIMELINE_VISIBLE_SPAN_MS,
    MIN_TIMELINE_VISIBLE_SPAN_MS,
    TIMELINE_TIME,
    timeToPercent,
} from '../services/timeline';

const ACTION_MENU_WIDTH = 176;
const ACTION_MENU_HEIGHT = 256;
const SLIDE_DRAG_MIME = 'application/x-ihl-slide-index';
// Tick at display rate so playback movement reads as continuous rather than 10fps steps.
const PLAYBACK_TICK_MS = 16;
const EVENT_MARKER_ROW_TOPS_REM = [4.55, 5.65] as const;
const EVENT_MARKER_COLLISION_THRESHOLD_PERCENT = 6;

type DropPosition = 'before' | 'after';

interface TimelineProps {
    slides: Slide[];
    currentSlideIndex: number;
    setCurrentSlideIndex: (index: number) => void;
    scenarioTimeline?: ScenarioTimeline;
    onSetTimelineMode?: (mode: ScenarioTimeline['clock']['mode']) => void;
    onSetScenarioTime?: (timestamp: number) => void;
    onUpdateTimelineClock?: (updates: Partial<ScenarioTimeline['clock']>) => void;
    onUpdateTimelineSettings?: (updates: Partial<NonNullable<ScenarioTimeline['settings']>>) => void;
    onAddTimelineEvent?: (event: Omit<TimelineEvent, 'id'> & { id?: string }) => string;
    onDeleteTimelineEvent?: (eventId: string) => void;
    onRecordCurrentStateAtTime?: () => number | void;
    onGenerateTimelineFromPhases?: () => void;
    onAddSlide: () => void;
    onCopySlide: (index: number) => void;
    onDeleteSlide: (index: number) => void;
    onMoveSlide: (fromIndex: number, toIndex: number) => void;
    onRenameSlide: (id: string, newName: string) => void;
    onUpdateSlideNotes?: (id: string, notes: string) => void;
    onUpdateSlideTiming?: (id: string, timing: SlideTiming | undefined) => void;
    onUpdateSlidePhaseType?: (id: string, phaseType: PhaseType | undefined) => void;
    uiTheme: UiTheme;
    readOnly?: boolean;
    getCurrentMapView?: () => { center: Position; zoom: number } | null;
    onSetSlideCamera?: (slideId: string, camera: { center: Position; zoom: number } | null) => void;
    followPhaseCamera?: boolean;
    onToggleFollowPhaseCamera?: () => void;
    isPresenting?: boolean;
}

interface DropTargetState {
    index: number;
    position: DropPosition;
}

interface ActionMenuState {
    slideId: string;
    x: number;
    y: number;
}

interface EventMenuState {
    eventId: string;
    x: number;
    y: number;
}

interface PhaseTimeEditorState {
    slideId: string;
    value: string;
    error: string | null;
}

const formatScenarioClock = (timestamp: number, timeZone: string): string =>
    formatScenarioClockLabel(timestamp, timeZone) ?? 'Invalid time';

// Intl.DateTimeFormat construction is expensive; cache per time zone since the
// timeline re-renders these labels on every playback frame.
const timeOfDayFormatterCache = new Map<string, Intl.DateTimeFormat>();

const getTimeOfDayFormatter = (timeZone: string): Intl.DateTimeFormat => {
    const key = timeZone || 'UTC';
    let formatter = timeOfDayFormatterCache.get(key);
    if (!formatter) {
        formatter = new Intl.DateTimeFormat(undefined, {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
            timeZone: key,
        });
        timeOfDayFormatterCache.set(key, formatter);
    }
    return formatter;
};

const formatTimelineTimeOfDayLabel = (timestamp: number, timeZone: string): string => {
    try {
        const parts = getTimeOfDayFormatter(timeZone).formatToParts(new Date(timestamp));
        const hour = parts.find(part => part.type === 'hour')?.value ?? '00';
        const minute = parts.find(part => part.type === 'minute')?.value ?? '00';
        return `${hour === '24' ? '00' : hour}${minute} Hrs`;
    } catch {
        const date = new Date(timestamp);
        const pad = (value: number) => value.toString().padStart(2, '0');
        return `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())} Hrs`;
    }
};

const formatTimelineInputTime = (timestamp: number): string => {
    const date = new Date(timestamp);
    const pad = (value: number) => value.toString().padStart(2, '0');
    return [
        date.getFullYear(),
        pad(date.getMonth() + 1),
        pad(date.getDate()),
    ].join('-') + ` ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const parseTimelineInputTime = (value: string): number | null => {
    const normalized = value.trim().includes('T') ? value.trim() : value.trim().replace(' ', 'T');
    const parsed = Date.parse(normalized);
    return Number.isFinite(parsed) ? parsed : null;
};

const formatTimelineDateTimeLocalValue = (timestamp: number): string =>
    formatTimelineInputTime(timestamp).replace(' ', 'T');

const clampTimelineVisibleSpanMs = (value: number): number =>
    Math.min(MAX_TIMELINE_VISIBLE_SPAN_MS, Math.max(MIN_TIMELINE_VISIBLE_SPAN_MS, value));

const getTimelineVisibleSpanMs = (timeline: ScenarioTimeline): number =>
    clampTimelineVisibleSpanMs(timeline.settings?.visibleSpanMs ?? DEFAULT_TIMELINE_VISIBLE_SPAN_MS);

const TIMELINE_VISIBLE_RANGE_OPTIONS = [
    { label: '6 hours', value: 6 * TIMELINE_TIME.HOUR_MS },
    { label: '12 hours', value: 12 * TIMELINE_TIME.HOUR_MS },
    { label: '24 hours', value: 24 * TIMELINE_TIME.HOUR_MS },
    { label: '48 hours', value: 48 * TIMELINE_TIME.HOUR_MS },
    { label: '3 days', value: 3 * TIMELINE_TIME.DAY_MS },
    { label: '7 days', value: 7 * TIMELINE_TIME.DAY_MS },
    { label: '14 days', value: 14 * TIMELINE_TIME.DAY_MS },
] as const;

const TIMELINE_SNAP_OPTIONS = [5, 15, 30, 60, 120] as const;
const TIMELINE_PLAYBACK_SPEED_OPTIONS = [1, 5, 15, 30, 60, 120] as const;

interface TimelineSettingsDraft {
    currentTime: string;
    startTime: string;
    visibleSpanMs: string;
    snapMinutes: string;
    playbackSpeed: string;
    showMovementPaths: boolean;
    movementPathMode: MapArrowPathMode;
}

const createTimelineSettingsDraft = (
    timeline: ScenarioTimeline,
    visibleSpanMs: number,
): TimelineSettingsDraft => ({
    currentTime: formatTimelineDateTimeLocalValue(timeline.clock.currentTime),
    startTime: formatTimelineDateTimeLocalValue(timeline.clock.startTime),
    visibleSpanMs: String(clampTimelineVisibleSpanMs(visibleSpanMs)),
    snapMinutes: String(timeline.clock.snapMinutes),
    playbackSpeed: String(timeline.clock.playbackSpeed),
    showMovementPaths: timeline.settings?.showMovementPaths !== false,
    movementPathMode: timeline.settings?.movementPathMode ?? 'STRAIGHT',
});

const isEditableTimelineEvent = (event: TimelineEvent): boolean =>
    event.source === undefined || event.source === 'USER' || event.source === 'SYSTEM';

const isRecordedTimelineEvent = (event: TimelineEvent): boolean =>
    event.id.startsWith('record:') && event.type === 'MOVEMENT';

interface PositionedTimelineEvent {
    event: TimelineEvent;
    leftPercent: number;
    laneIndex: number;
    xOffsetPx: number;
}

const getEventMarkerTop = (laneIndex: number): string =>
    `${EVENT_MARKER_ROW_TOPS_REM[Math.min(laneIndex, EVENT_MARKER_ROW_TOPS_REM.length - 1)]}rem`;

const layoutSecondaryTimelineEvents = (
    events: TimelineEvent[],
    range: { start: number; end: number },
): PositionedTimelineEvent[] => {
    const lanePercents: number[][] = EVENT_MARKER_ROW_TOPS_REM.map(() => []);

    return events.map((event) => {
        const leftPercent = timeToPercent(event.time, range);
        const preferredLaneIndex = event.type === 'MOVEMENT' ? 1 : 0;
        const alternateLaneIndex = preferredLaneIndex === 0 ? 1 : 0;
        const collidesInLane = (laneIndex: number) =>
            lanePercents[laneIndex].some(percent =>
                Math.abs(percent - leftPercent) < EVENT_MARKER_COLLISION_THRESHOLD_PERCENT
            );

        const laneIndex = collidesInLane(preferredLaneIndex) && !collidesInLane(alternateLaneIndex)
            ? alternateLaneIndex
            : preferredLaneIndex;
        const laneCollisionCount = lanePercents[laneIndex].filter(percent =>
            Math.abs(percent - leftPercent) < EVENT_MARKER_COLLISION_THRESHOLD_PERCENT
        ).length;

        lanePercents[laneIndex].push(leftPercent);

        const xOffsetMagnitudePx = Math.ceil(laneCollisionCount / 2) * 12;
        const xOffsetDirection = laneCollisionCount % 2 === 1 ? -1 : 1;

        return {
            event,
            leftPercent,
            laneIndex,
            xOffsetPx: laneCollisionCount === 0 ? 0 : xOffsetMagnitudePx * xOffsetDirection,
        };
    });
};

const clampMenuPosition = (x: number, y: number) => {
    if (typeof window === 'undefined') {
        return { x, y };
    }

    return {
        x: Math.max(8, Math.min(x, window.innerWidth - ACTION_MENU_WIDTH - 8)),
        y: Math.max(8, Math.min(y, window.innerHeight - ACTION_MENU_HEIGHT - 8)),
    };
};

const parseDragIndex = (value: string, slideCount: number): number | null => {
    if (!/^\d+$/.test(value)) return null;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed >= slideCount) return null;
    return parsed;
};

interface EventTimelineViewProps {
    slides: Slide[];
    timeline: ScenarioTimeline;
    uiTheme: UiTheme;
    readOnly: boolean;
    controlsHost?: HTMLDivElement | null;
    visibleSpanMs: number;
    onVisibleSpanMsChange: React.Dispatch<React.SetStateAction<number>>;
    onOpenSettings: () => void;
    onSetScenarioTime?: (timestamp: number) => void;
    onSelectPhase?: (slideId: string) => void;
    onRenameSlide: (id: string, newName: string) => void;
    onOpenPhaseTimeEditor?: (slideId: string) => void;
    onAddTimelineEvent?: (event: Omit<TimelineEvent, 'id'> & { id?: string }) => string;
    onDeleteTimelineEvent?: (eventId: string) => void;
    onRecordCurrentStateAtTime?: () => number | void;
    onGenerateTimelineFromPhases?: () => void;
}

interface TimelineSettingsModalProps {
    draft: TimelineSettingsDraft;
    error: string | null;
    uiTheme: UiTheme;
    onChange: (updates: Partial<TimelineSettingsDraft>) => void;
    onApply: () => void;
    onClose: () => void;
}

const TimelineSettingsModal: React.FC<TimelineSettingsModalProps> = ({
    draft,
    error,
    uiTheme,
    onChange,
    onApply,
    onClose,
}) => {
    const modalBg = uiTheme === 'LIGHT' ? 'bg-white' : 'bg-[#1c1c1e]';
    const panelBorder = uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/10';
    const textColor = uiTheme === 'LIGHT' ? 'text-gray-900' : 'text-white';
    const textMuted = uiTheme === 'LIGHT' ? 'text-gray-500' : 'text-gray-400';
    const inputClass = uiTheme === 'LIGHT'
        ? 'bg-white border-gray-200 text-gray-900 focus:border-blue-500'
        : 'bg-black/30 border-white/10 text-white focus:border-blue-400';

    return (
        <div
            className="fixed inset-0 z-[10000] flex items-stretch justify-center bg-black/60 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="timeline-settings-title"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <form
                className={`flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-lg flex-col overflow-hidden rounded-lg border shadow-2xl sm:h-auto sm:max-h-[90vh] ${modalBg} ${panelBorder}`}
                onSubmit={(event) => {
                    event.preventDefault();
                    onApply();
                }}
            >
                <div className={`flex items-center justify-between border-b px-4 py-3 ${panelBorder}`}>
                    <div>
                        <h2 id="timeline-settings-title" className={`text-sm font-bold uppercase tracking-wider ${textColor}`}>
                            Time Settings
                        </h2>
                        <p className={`mt-0.5 text-[11px] ${textMuted}`}>
                            Configure the active time timeline.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className={`rounded p-1 transition-colors ${uiTheme === 'LIGHT' ? 'text-gray-500 hover:bg-gray-100 hover:text-gray-900' : 'text-gray-400 hover:bg-white/10 hover:text-white'}`}
                        aria-label="Close time settings"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 custom-scrollbar">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
                            <span className={textMuted}>Current time</span>
                            <input
                                type="datetime-local"
                                value={draft.currentTime}
                                onChange={(event) => onChange({ currentTime: event.target.value })}
                                className={`h-9 w-full rounded border px-2 text-xs outline-none ${inputClass}`}
                            />
                        </label>
                        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
                            <span className={textMuted}>Start time</span>
                            <input
                                type="datetime-local"
                                value={draft.startTime}
                                onChange={(event) => onChange({ startTime: event.target.value })}
                                className={`h-9 w-full rounded border px-2 text-xs outline-none ${inputClass}`}
                            />
                        </label>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
                            <span className={textMuted}>Visible range</span>
                            <select
                                value={draft.visibleSpanMs}
                                onChange={(event) => onChange({ visibleSpanMs: event.target.value })}
                                className={`h-9 w-full rounded border px-2 text-xs outline-none ${inputClass}`}
                            >
                                {TIMELINE_VISIBLE_RANGE_OPTIONS.map(option => (
                                    <option key={option.value} value={option.value}>{option.label}</option>
                                ))}
                            </select>
                        </label>
                        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
                            <span className={textMuted}>Snap increment</span>
                            <select
                                value={draft.snapMinutes}
                                onChange={(event) => onChange({ snapMinutes: event.target.value })}
                                className={`h-9 w-full rounded border px-2 text-xs outline-none ${inputClass}`}
                            >
                                {TIMELINE_SNAP_OPTIONS.map(option => (
                                    <option key={option} value={option}>{option} min</option>
                                ))}
                            </select>
                        </label>
                        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
                            <span className={textMuted}>Playback</span>
                            <select
                                value={draft.playbackSpeed}
                                onChange={(event) => onChange({ playbackSpeed: event.target.value })}
                                className={`h-9 w-full rounded border px-2 text-xs outline-none ${inputClass}`}
                            >
                                {TIMELINE_PLAYBACK_SPEED_OPTIONS.map(option => (
                                    <option key={option} value={option}>{option} min/sec</option>
                                ))}
                            </select>
                        </label>
                    </div>

                    <label className={`flex items-start gap-3 rounded-md border p-3 text-xs ${panelBorder} ${uiTheme === 'LIGHT' ? 'bg-gray-50' : 'bg-black/20'}`}>
                        <input
                            type="checkbox"
                            checked={draft.showMovementPaths}
                            onChange={(event) => onChange({ showMovementPaths: event.target.checked })}
                            className="mt-0.5 h-4 w-4 accent-blue-600"
                        />
                        <span className="space-y-0.5">
                            <span className={`block font-semibold uppercase tracking-wider ${textColor}`}>Show movement paths</span>
                            <span className={`block leading-snug ${textMuted}`}>Draw the preview arrow from the last recorded position to the next recorded event.</span>
                        </span>
                    </label>

                    <div className={`rounded-md border p-3 ${panelBorder} ${uiTheme === 'LIGHT' ? 'bg-gray-50' : 'bg-black/20'}`}>
                        <div className={`mb-2 text-[10px] font-bold uppercase tracking-wider ${textMuted}`}>Movement playback</div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => onChange({ movementPathMode: 'STRAIGHT' })}
                                className={`h-9 rounded border px-2 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-1.5 ${draft.movementPathMode === 'STRAIGHT' ? 'border-blue-500 bg-blue-500/20 text-blue-200' : uiTheme === 'LIGHT' ? 'border-gray-200 bg-white text-gray-600 hover:bg-gray-100' : 'border-white/10 bg-black/20 text-gray-300 hover:bg-white/10'}`}
                            >
                                <ArrowUpRight className="h-3.5 w-3.5" />
                                Straight
                            </button>
                            <button
                                type="button"
                                onClick={() => onChange({ movementPathMode: 'ROUTED' })}
                                className={`h-9 rounded border px-2 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-1.5 ${draft.movementPathMode === 'ROUTED' ? 'border-blue-500 bg-blue-500/20 text-blue-200' : uiTheme === 'LIGHT' ? 'border-gray-200 bg-white text-gray-600 hover:bg-gray-100' : 'border-white/10 bg-black/20 text-gray-300 hover:bg-white/10'}`}
                            >
                                <Route className="h-3.5 w-3.5" />
                                Route
                            </button>
                        </div>
                    </div>

                    {error && (
                        <p className="rounded border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-400" role="alert">
                            {error}
                        </p>
                    )}
                </div>

                <div className={`flex flex-col-reverse gap-2 border-t px-4 py-3 min-[420px]:flex-row min-[420px]:justify-end ${panelBorder}`}>
                    <button
                        type="button"
                        onClick={onClose}
                        className={`h-9 rounded border px-3 text-xs font-semibold uppercase tracking-wider ${uiTheme === 'LIGHT' ? 'border-gray-200 text-gray-600 hover:bg-gray-50' : 'border-white/10 text-gray-300 hover:bg-white/10'}`}
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        className="h-9 rounded border border-blue-500 bg-blue-600 px-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-blue-500"
                    >
                        Apply
                    </button>
                </div>
            </form>
        </div>
    );
};

interface PhaseTimeModalProps {
    phaseLabel: string;
    slideName?: string;
    value: string;
    error: string | null;
    uiTheme: UiTheme;
    onChange: (value: string) => void;
    onApply: () => void;
    onClose: () => void;
}

const PhaseTimeModal: React.FC<PhaseTimeModalProps> = ({
    phaseLabel,
    slideName,
    value,
    error,
    uiTheme,
    onChange,
    onApply,
    onClose,
}) => {
    const modalBg = uiTheme === 'LIGHT' ? 'bg-white' : 'bg-[#1c1c1e]';
    const panelBorder = uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/10';
    const textColor = uiTheme === 'LIGHT' ? 'text-gray-900' : 'text-white';
    const textMuted = uiTheme === 'LIGHT' ? 'text-gray-500' : 'text-gray-400';
    const inputClass = uiTheme === 'LIGHT'
        ? 'bg-white border-gray-200 text-gray-900 focus:border-blue-500'
        : 'bg-black/30 border-white/10 text-white focus:border-blue-400';

    return (
        <div
            className="fixed inset-0 z-[10000] flex items-stretch justify-center bg-black/60 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="phase-time-title"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <form
                className={`flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-sm flex-col overflow-hidden rounded-lg border shadow-2xl sm:h-auto sm:max-h-[90vh] ${modalBg} ${panelBorder}`}
                onSubmit={(event) => {
                    event.preventDefault();
                    onApply();
                }}
            >
                <div className={`border-b px-4 py-3 ${panelBorder}`}>
                    <h2 id="phase-time-title" className={`text-xs font-bold uppercase tracking-wider ${textColor}`}>
                        Set Phase Time
                    </h2>
                    <p className={`mt-1 truncate text-[11px] ${textMuted}`}>
                        {phaseLabel}{slideName ? ` - ${slideName}` : ''}
                    </p>
                </div>
                <div className="flex-1 space-y-3 overflow-y-auto p-4 custom-scrollbar">
                    <label className={`block text-[10px] font-semibold uppercase tracking-wider ${textMuted}`} htmlFor="phase-time-input">
                        Phase time
                    </label>
                    <input
                        id="phase-time-input"
                        type="datetime-local"
                        value={value}
                        onChange={(event) => onChange(event.target.value)}
                        className={`h-9 w-full rounded border px-2 text-xs outline-none ${inputClass}`}
                    />
                    {error && (
                        <div className="rounded border border-red-500/40 bg-red-500/10 px-2 py-1 text-[11px] text-red-300">
                            {error}
                        </div>
                    )}
                </div>
                <div className={`flex flex-col-reverse gap-2 border-t px-4 py-3 min-[420px]:flex-row min-[420px]:justify-end ${panelBorder}`}>
                    <button
                        type="button"
                        onClick={onClose}
                        className={`h-9 rounded border px-3 text-xs font-semibold uppercase tracking-wider ${uiTheme === 'LIGHT' ? 'border-gray-200 text-gray-600 hover:bg-gray-50' : 'border-white/10 text-gray-300 hover:bg-white/10'}`}
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        className="h-9 rounded border border-blue-500 bg-blue-600 px-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-blue-500"
                    >
                        Apply
                    </button>
                </div>
            </form>
        </div>
    );
};

const EventTimelineView: React.FC<EventTimelineViewProps> = ({
    slides,
    timeline,
    uiTheme,
    readOnly,
    controlsHost,
    visibleSpanMs,
    onVisibleSpanMsChange,
    onOpenSettings,
    onSetScenarioTime,
    onSelectPhase,
    onRenameSlide,
    onOpenPhaseTimeEditor,
    onAddTimelineEvent,
    onDeleteTimelineEvent,
    onRecordCurrentStateAtTime,
    onGenerateTimelineFromPhases,
}) => {
    const [isPlaying, setIsPlaying] = useState(false);
    const [playTargetTime, setPlayTargetTime] = useState<number | null>(null);
    const [eventMenu, setEventMenu] = useState<EventMenuState | null>(null);
    const [recordStatus, setRecordStatus] = useState<string | null>(null);
    const axisRef = useRef<HTMLDivElement | null>(null);
    const draggingRef = useRef(false);
    const scrubFrameRef = useRef<number | null>(null);
    const pendingScrubClientXRef = useRef<number | null>(null);
    const playbackTimeRef = useRef(timeline.clock.currentTime);
    const playTargetTimeRef = useRef<number | null>(null);
    const eventMenuRef = useRef<HTMLDivElement | null>(null);
    const recordStatusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // Depend on the parts deriveTimelineEventsFromSlides actually reads so
    // playback ticks (which only change clock.currentTime) reuse the result.
    const timelineEvents = useMemo(
        () => deriveTimelineEventsFromSlides(slides, timeline),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [slides, timeline.events, timeline.clock.startTime],
    );
    const sortedTimelineEvents = useMemo(
        () => [...timelineEvents].sort((left, right) => left.time - right.time),
        [timelineEvents],
    );
    const range = useMemo(
        () => getTimelineRange(timeline.clock.currentTime, visibleSpanMs),
        [timeline.clock.currentTime, visibleSpanMs],
    );
    const ticks = useMemo(() => buildTimelineTicks(range, 12), [range]);
    const visibleEvents = sortedTimelineEvents.filter(event => event.time >= range.start && event.time <= range.end);
    const visiblePhaseEvents = visibleEvents.filter(event => event.type === 'PHASE');
    const visibleSecondaryEvents = visibleEvents.filter(event => event.type !== 'PHASE');
    const positionedSecondaryEvents = useMemo(
        () => layoutSecondaryTimelineEvents(visibleSecondaryEvents, range),
        [range, visibleSecondaryEvents],
    );
    const selectedMenuEvent = eventMenu
        ? timelineEvents.find(event => event.id === eventMenu.eventId)
        : undefined;
    // Playback stops at the last recorded keyframe / real event, not at
    // auto-derived phase markers that may extend past the recorded content.
    const playbackEndTime = useMemo(
        () => getTimelinePlaybackEndTime(timeline, sortedTimelineEvents),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [sortedTimelineEvents, timeline.unitTracks, timeline.itemStates],
    );
    const scenarioTimeZone = timeline.clock.timeZone;
    const getPhaseMarkerDetails = useCallback((event: TimelineEvent) => {
        const slideId = event.relatedIds?.[0];
        const slideIndex = slideId ? slides.findIndex(slide => slide.id === slideId) : -1;
        const slide = slideIndex >= 0 ? slides[slideIndex] : undefined;
        const phaseLabel = slideIndex >= 0 ? `Phase ${slideIndex + 1}` : event.title;
        const customName = slide?.name?.trim();
        const hasCustomName = Boolean(customName && customName.toLowerCase() !== phaseLabel.toLowerCase());

        return {
            slideId,
            phaseLabel,
            customName: hasCustomName ? customName : undefined,
            timeLabel: formatTimelineTimeOfDayLabel(event.time, scenarioTimeZone),
        };
    }, [scenarioTimeZone, slides]);

    const bgSecondary = uiTheme === 'LIGHT' ? 'bg-gray-100' : 'bg-[#2c2c2e]';
    const borderColor = uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/5';
    const textMuted = uiTheme === 'LIGHT' ? 'text-gray-600' : 'text-gray-400';
    const buttonClass = uiTheme === 'LIGHT'
        ? 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
        : 'bg-[#1c1c1e] border-white/10 text-gray-300 hover:bg-white/10';
    const menuBg = uiTheme === 'LIGHT' ? 'bg-white border border-gray-200' : 'bg-[#1c1c1e] border border-white/10';
    const menuItemClass = uiTheme === 'LIGHT'
        ? 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
        : 'text-gray-300 hover:bg-blue-600 hover:text-white';
    const menuItemDisabledClass = uiTheme === 'LIGHT'
        ? 'text-gray-300 cursor-not-allowed'
        : 'text-gray-600 cursor-not-allowed';

    const setTimeFromClientX = useCallback((clientX: number) => {
        const axis = axisRef.current;
        if (!axis || !onSetScenarioTime || readOnly) return;
        const rect = axis.getBoundingClientRect();
        const localX = clientX - rect.left;
        onSetScenarioTime(localXToTime(localX, rect.width, range, timeline.clock.snapMinutes));
    }, [onSetScenarioTime, range, readOnly, timeline.clock.snapMinutes]);

    const cancelScheduledScrub = useCallback(() => {
        if (scrubFrameRef.current !== null) {
            window.cancelAnimationFrame(scrubFrameRef.current);
            scrubFrameRef.current = null;
        }
        pendingScrubClientXRef.current = null;
    }, []);

    const scheduleTimeFromClientX = useCallback((clientX: number) => {
        pendingScrubClientXRef.current = clientX;
        if (scrubFrameRef.current !== null) return;

        scrubFrameRef.current = window.requestAnimationFrame(() => {
            scrubFrameRef.current = null;
            const latestClientX = pendingScrubClientXRef.current;
            pendingScrubClientXRef.current = null;
            if (latestClientX !== null) {
                setTimeFromClientX(latestClientX);
            }
        });
    }, [setTimeFromClientX]);

    useEffect(() => cancelScheduledScrub, [cancelScheduledScrub]);

    useEffect(() => {
        const axis = axisRef.current;
        if (!axis) return undefined;

        const handleWheel = (event: WheelEvent) => {
            if (event.cancelable) {
                event.preventDefault();
            }

            onVisibleSpanMsChange(prev => {
                const next = event.deltaY > 0 ? prev * 1.25 : prev / 1.25;
                return clampTimelineVisibleSpanMs(next);
            });
        };

        axis.addEventListener('wheel', handleWheel, { passive: false });
        return () => axis.removeEventListener('wheel', handleWheel);
    }, [onVisibleSpanMsChange]);

    useEffect(() => {
        // While playing, the interval owns the ref; syncing from props here
        // would drag it back to the last rendered frame and slow playback.
        if (!isPlaying) {
            playbackTimeRef.current = timeline.clock.currentTime;
        }
    }, [isPlaying, timeline.clock.currentTime]);

    useEffect(() => {
        playTargetTimeRef.current = playTargetTime;
    }, [playTargetTime]);

    useEffect(() => {
        if (!isPlaying || readOnly || !onSetScenarioTime) return undefined;
        let lastTick = performance.now();
        const interval = setInterval(() => {
            const now = performance.now();
            const elapsedMs = now - lastTick;
            if (elapsedMs <= 0) return;
            lastTick = now;
            const targetTime = playTargetTimeRef.current;
            if (targetTime === null) {
                setIsPlaying(false);
                return;
            }
            const direction = targetTime >= playbackTimeRef.current ? 1 : -1;
            let nextTime = playbackTimeRef.current + direction * elapsedMs * timeline.clock.playbackSpeed * TIMELINE_TIME.MINUTE_MS / 1000;

            const reachedTarget = direction > 0 ? nextTime >= targetTime : nextTime <= targetTime;
            if (reachedTarget) {
                nextTime = targetTime;
                playTargetTimeRef.current = null;
                setPlayTargetTime(null);
                setIsPlaying(false);
            }

            playbackTimeRef.current = nextTime;
            onSetScenarioTime(nextTime);
        }, PLAYBACK_TICK_MS);
        return () => clearInterval(interval);
    }, [isPlaying, onSetScenarioTime, readOnly, timeline.clock.playbackSpeed]);

    useEffect(() => {
        if (!eventMenu) return undefined;

        const handlePointerDown = (event: MouseEvent) => {
            if (eventMenuRef.current?.contains(event.target as Node)) return;
            setEventMenu(null);
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setEventMenu(null);
        };

        document.addEventListener('mousedown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [eventMenu]);

    useEffect(() => {
        if (!eventMenu) return;
        if (readOnly || !timelineEvents.some(event => event.id === eventMenu.eventId)) {
            setEventMenu(null);
        }
    }, [eventMenu, readOnly, timelineEvents]);

    const getAdjacentEvent = useCallback((direction: -1 | 1): TimelineEvent | undefined => {
        const current = timeline.clock.currentTime;
        return direction > 0
            ? sortedTimelineEvents.find(event => event.time > current)
            : [...sortedTimelineEvents].reverse().find(event => event.time < current);
    }, [sortedTimelineEvents, timeline.clock.currentTime]);

    const jumpToAdjacentEvent = useCallback((direction: -1 | 1) => {
        if (!onSetScenarioTime || readOnly) return;
        const target = getAdjacentEvent(direction);
        if (target) onSetScenarioTime(target.time);
    }, [getAdjacentEvent, onSetScenarioTime, readOnly]);

    const playToAdjacentEvent = useCallback((direction: -1 | 1) => {
        if (!onSetScenarioTime || readOnly) return;
        const target = getAdjacentEvent(direction);
        if (!target) return;
        playbackTimeRef.current = timeline.clock.currentTime;
        playTargetTimeRef.current = target.time;
        setPlayTargetTime(target.time);
        setIsPlaying(true);
    }, [getAdjacentEvent, onSetScenarioTime, readOnly, timeline.clock.currentTime]);

    const toggleTimelinePlayback = useCallback(() => {
        if (readOnly) return;
        if (isPlaying) {
            setIsPlaying(false);
            setPlayTargetTime(null);
            playTargetTimeRef.current = null;
            return;
        }
        if (playbackEndTime === null || timeline.clock.currentTime >= playbackEndTime) {
            setIsPlaying(false);
            setPlayTargetTime(null);
            playTargetTimeRef.current = null;
            return;
        }

        playbackTimeRef.current = timeline.clock.currentTime;
        playTargetTimeRef.current = playbackEndTime;
        setPlayTargetTime(playbackEndTime);
        setIsPlaying(true);
    }, [isPlaying, playbackEndTime, readOnly, timeline.clock.currentTime]);

    const addNoteEvent = useCallback(() => {
        if (!onAddTimelineEvent || readOnly) return;
        const title = window.prompt('Timeline note title');
        if (!title?.trim()) return;
        onAddTimelineEvent({
            time: timeline.clock.currentTime,
            type: 'NOTE',
            title: title.trim(),
            source: 'USER',
            audienceVisible: true,
        });
    }, [onAddTimelineEvent, readOnly, timeline.clock.currentTime]);

    const handleRecordClick = useCallback(() => {
        if (!onRecordCurrentStateAtTime || readOnly) return;
        const recordedCount = onRecordCurrentStateAtTime();
        const message = typeof recordedCount === 'number'
            ? recordedCount === 1
                ? 'Recorded 1 unit'
                : `Recorded ${recordedCount} units`
            : 'Recorded state';

        setRecordStatus(message);
        if (recordStatusTimeoutRef.current) {
            clearTimeout(recordStatusTimeoutRef.current);
        }
        recordStatusTimeoutRef.current = setTimeout(() => setRecordStatus(null), 1800);
    }, [onRecordCurrentStateAtTime, readOnly]);

    const updateTimelineEvent = useCallback((event: TimelineEvent, updates: Partial<TimelineEvent>) => {
        if (!onAddTimelineEvent || readOnly || !isEditableTimelineEvent(event)) return;
        onAddTimelineEvent({
            ...event,
            ...updates,
            id: event.id,
        });
        setEventMenu(null);
    }, [onAddTimelineEvent, readOnly]);

    const renameTimelineEvent = useCallback((event: TimelineEvent) => {
        const nextTitle = window.prompt('Event title', event.title);
        if (nextTitle === null) return;
        const safeTitle = sanitizeTimelineText(nextTitle, 160).trim();
        if (!safeTitle) return;
        updateTimelineEvent(event, { title: safeTitle });
    }, [updateTimelineEvent]);

    const editTimelineEventDescription = useCallback((event: TimelineEvent) => {
        const nextDescription = window.prompt('Event description', event.description ?? '');
        if (nextDescription === null) return;
        updateTimelineEvent(event, {
            description: sanitizeTimelineText(nextDescription, 2000).trim() || undefined,
        });
    }, [updateTimelineEvent]);

    const editTimelineEventTime = useCallback((event: TimelineEvent) => {
        const nextTime = window.prompt('Event time (YYYY-MM-DD HH:mm)', formatTimelineInputTime(event.time));
        if (nextTime === null) return;
        const parsed = parseTimelineInputTime(nextTime);
        if (parsed === null) {
            window.alert?.('Use YYYY-MM-DD HH:mm for event time.');
            return;
        }
        updateTimelineEvent(event, { time: parsed });
    }, [updateTimelineEvent]);

    const deleteTimelineEvent = useCallback((event: TimelineEvent) => {
        if (!onDeleteTimelineEvent || readOnly || !isEditableTimelineEvent(event)) return;
        if (!safeConfirm(isRecordedTimelineEvent(event)
            ? 'Delete this recording? This removes the keyframe from the time timeline.'
            : 'Delete this timeline event?'
        )) return;
        onDeleteTimelineEvent(event.id);
        setEventMenu(null);
    }, [onDeleteTimelineEvent, readOnly]);

    const renamePhaseEvent = useCallback((event: TimelineEvent) => {
        const phaseId = event.relatedIds?.[0];
        if (!phaseId || readOnly) return;
        const nextTitle = window.prompt('Phase title', event.title);
        if (nextTitle === null) return;
        const safeTitle = sanitizeSlideName(nextTitle);
        if (!safeTitle) return;
        onRenameSlide(phaseId, safeTitle);
        setEventMenu(null);
    }, [onRenameSlide, readOnly]);

    const openPhaseEventTimeEditor = useCallback((event: TimelineEvent) => {
        const phaseId = event.relatedIds?.[0];
        if (!phaseId || readOnly || !onOpenPhaseTimeEditor) return;
        onOpenPhaseTimeEditor(phaseId);
        setEventMenu(null);
    }, [onOpenPhaseTimeEditor, readOnly]);

    useEffect(() => () => {
        if (recordStatusTimeoutRef.current) {
            clearTimeout(recordStatusTimeoutRef.current);
        }
    }, []);

    const eventTimelineControls = !readOnly ? (
        <div className="flex min-w-max items-center gap-1">
            <button type="button" onClick={() => jumpToAdjacentEvent(-1)} disabled={!onSetScenarioTime} className={`w-7 h-7 rounded border flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed ${buttonClass}`} title="Previous event">
                <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => playToAdjacentEvent(-1)} disabled={!onSetScenarioTime} className={`w-7 h-7 rounded border flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed ${buttonClass}`} title="Play to previous event">
                <Rewind className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={toggleTimelinePlayback} disabled={!onSetScenarioTime} className={`w-7 h-7 rounded border flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed ${buttonClass}`} title={isPlaying ? 'Pause timeline' : 'Play timeline'}>
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button type="button" onClick={() => playToAdjacentEvent(1)} disabled={!onSetScenarioTime} className={`w-7 h-7 rounded border flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed ${buttonClass}`} title="Play to next event">
                <FastForward className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => jumpToAdjacentEvent(1)} disabled={!onSetScenarioTime} className={`w-7 h-7 rounded border flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed ${buttonClass}`} title="Next event">
                <SkipForward className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={addNoteEvent} disabled={!onAddTimelineEvent} className={`h-7 px-2 rounded border flex items-center gap-1 text-[10px] font-semibold uppercase disabled:opacity-40 disabled:cursor-not-allowed ${buttonClass}`} title="Add note at current time">
                <Plus className="w-3 h-3" /> Note
            </button>
            <button type="button" onClick={handleRecordClick} disabled={!onRecordCurrentStateAtTime} className={`h-7 px-2 rounded border flex items-center gap-1 text-[10px] font-semibold uppercase disabled:opacity-40 disabled:cursor-not-allowed ${buttonClass}`} title="Record current unit positions at this time">
                <Radio className="w-3 h-3" /> Record
            </button>
            <button type="button" onClick={onOpenSettings} className={`w-7 h-7 rounded border flex items-center justify-center ${buttonClass}`} title="Timeline settings" aria-label="Timeline settings">
                <Settings className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={onGenerateTimelineFromPhases} disabled={!onGenerateTimelineFromPhases} className={`h-7 px-2 rounded border flex items-center gap-1 text-[10px] font-semibold uppercase disabled:opacity-40 disabled:cursor-not-allowed ${buttonClass}`} title="Build unit tracks from phase positions">
                <Wand2 className="w-3 h-3" /> From Phases
            </button>
        </div>
    ) : null;

    return (
        <div className="flex-1 min-h-0 flex flex-col px-3 sm:px-4 py-2 gap-2">
            {controlsHost && eventTimelineControls && typeof document !== 'undefined' && createPortal(
                eventTimelineControls,
                controlsHost,
            )}
            {recordStatus && (
                <div className={`text-[10px] font-semibold ${uiTheme === 'LIGHT' ? 'text-green-700' : 'text-green-300'}`} role="status">
                    {recordStatus}
                </div>
            )}

            <div
                ref={axisRef}
                role="slider"
                aria-label="Scenario time"
                aria-valuenow={timeline.clock.currentTime}
                className={`relative h-44 overflow-hidden rounded-md border cursor-crosshair sm:h-36 ${bgSecondary} ${borderColor}`}
                onPointerDown={(event) => {
                    if (readOnly || event.button !== 0) return;
                    cancelScheduledScrub();
                    draggingRef.current = true;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    setTimeFromClientX(event.clientX);
                }}
                onPointerMove={(event) => {
                    if (draggingRef.current) scheduleTimeFromClientX(event.clientX);
                }}
                onPointerUp={(event) => {
                    if (draggingRef.current) {
                        cancelScheduledScrub();
                        setTimeFromClientX(event.clientX);
                    }
                    draggingRef.current = false;
                    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                        event.currentTarget.releasePointerCapture(event.pointerId);
                    }
                }}
                onPointerCancel={() => {
                    cancelScheduledScrub();
                    draggingRef.current = false;
                }}
            >
                <div className="absolute inset-x-0 top-0 h-5 border-b border-white/10">
                    {ticks.map(tick => (
                        <div
                            key={tick.time}
                            className={`absolute top-0 bottom-0 border-l ${tick.major ? 'border-blue-400/60' : 'border-white/10'}`}
                            style={{ left: `${timeToPercent(tick.time, range)}%` }}
                        >
                            <span className={`absolute top-0 left-1 text-[9px] whitespace-nowrap ${textMuted}`}>{tick.label}</span>
                        </div>
                    ))}
                </div>

                <div className="absolute left-0 right-0 top-6 bottom-7">
                    <div className={`absolute left-2 top-0 text-[8px] font-bold uppercase tracking-wider ${textMuted}`}>Phases</div>
                    <div className={`absolute left-2 top-[3.95rem] text-[8px] font-bold uppercase tracking-wider ${textMuted}`}>Events</div>
                    <div className={`absolute left-0 right-0 top-[4.35rem] border-t ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/10'}`} />

                    {visiblePhaseEvents.map(event => {
                        const details = getPhaseMarkerDetails(event);
                        const ariaLabel = `${details.phaseLabel}${details.customName ? `, ${details.customName}` : ''}, ${details.timeLabel}`;

                        return (
                            <button
                                key={event.id}
                                type="button"
                                onClick={(clickEvent) => {
                                    clickEvent.stopPropagation();
                                    setEventMenu(null);
                                    if (!readOnly) {
                                        onSetScenarioTime?.(event.time);
                                        if (details.slideId) onSelectPhase?.(details.slideId);
                                    }
                                }}
                                onPointerDown={(pointerEvent) => pointerEvent.stopPropagation()}
                                onContextMenu={(contextMenuEvent) => {
                                    contextMenuEvent.preventDefault();
                                    contextMenuEvent.stopPropagation();
                                    if (readOnly) return;
                                    setEventMenu({
                                        eventId: event.id,
                                        ...clampMenuPosition(contextMenuEvent.clientX, contextMenuEvent.clientY),
                                    });
                                }}
                                aria-label={ariaLabel}
                                aria-haspopup="menu"
                                className="absolute top-3 flex h-12 min-w-[5.5rem] max-w-36 -translate-x-1/2 flex-col justify-center rounded-md border border-blue-200 bg-blue-600 px-2 text-left text-white shadow-lg shadow-blue-950/20 sm:min-w-24 sm:max-w-44 sm:px-3"
                                style={{ left: `${timeToPercent(event.time, range)}%` }}
                                title={`${ariaLabel} - ${formatScenarioClock(event.time, scenarioTimeZone)}`}
                            >
                                <span className="truncate text-[10px] font-bold uppercase tracking-wider">{details.phaseLabel}</span>
                                <span className="truncate text-[9px] text-blue-100">
                                    {details.customName ?? details.timeLabel}
                                </span>
                                {details.customName && (
                                    <span className="truncate text-[8px] font-mono text-blue-100/90">{details.timeLabel}</span>
                                )}
                            </button>
                        );
                    })}

                    {positionedSecondaryEvents.map(({ event, leftPercent, laneIndex, xOffsetPx }) => (
                        <button
                            key={event.id}
                            type="button"
                            onClick={(clickEvent) => {
                                clickEvent.stopPropagation();
                                setEventMenu(null);
                                if (!readOnly) onSetScenarioTime?.(event.time);
                            }}
                            onPointerDown={(pointerEvent) => pointerEvent.stopPropagation()}
                            onContextMenu={(contextMenuEvent) => {
                                contextMenuEvent.preventDefault();
                                contextMenuEvent.stopPropagation();
                                if (readOnly) return;
                                setEventMenu({
                                    eventId: event.id,
                                    ...clampMenuPosition(contextMenuEvent.clientX, contextMenuEvent.clientY),
                                });
                            }}
                            aria-haspopup="menu"
                            className={`absolute z-10 flex h-5 min-w-7 max-w-28 items-center rounded border px-2 text-[9px] font-semibold leading-none truncate shadow-sm sm:max-w-36 ${
                                event.type === 'DECISION'
                                    ? 'bg-amber-500 text-black border-amber-200'
                                    : event.type === 'ROE_CHANGE' || event.type === 'IHL_RISK'
                                        ? 'bg-red-500 text-white border-red-200'
                                        : event.type === 'MOVEMENT'
                                            ? 'bg-green-500 text-black border-green-200'
                                            : 'bg-purple-500 text-white border-purple-200'
                            }`}
                            style={{
                                left: `${leftPercent}%`,
                                top: getEventMarkerTop(laneIndex),
                                transform: `translateX(calc(-50% + ${xOffsetPx}px))`,
                                zIndex: 20 + laneIndex,
                            }}
                            title={`${event.title} - ${formatScenarioClock(event.time, scenarioTimeZone)}`}
                        >
                            {event.title}
                        </button>
                    ))}
                </div>

                <div
                    className="absolute top-0 bottom-0 w-0.5 bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.9)]"
                    style={{ left: `${timeToPercent(timeline.clock.currentTime, range)}%` }}
                >
                    <div className="absolute -top-1 -left-1.5 w-3 h-3 rotate-45 bg-red-500" />
                </div>

                <div className={`absolute left-3 right-3 bottom-2 flex items-center justify-between text-[9px] ${textMuted}`}>
                    <span>{formatScenarioClock(range.start, scenarioTimeZone)}</span>
                    <span>{formatScenarioClock(range.end, scenarioTimeZone)}</span>
                </div>
            </div>
            {selectedMenuEvent && typeof document !== 'undefined' && createPortal(
                <div
                    ref={eventMenuRef}
                    role="menu"
                    className={`fixed z-[9999] w-44 rounded-md shadow-2xl overflow-hidden py-1 ${menuBg}`}
                    style={{
                        left: eventMenu?.x ?? 0,
                        top: eventMenu?.y ?? 0,
                    }}
                    onClick={(event) => event.stopPropagation()}
                >
                    {isEditableTimelineEvent(selectedMenuEvent) ? (
                        <>
                            <button
                                type="button"
                                role="menuitem"
                                className={`w-full px-3 py-2 text-left text-xs flex items-center gap-2 ${menuItemClass}`}
                                onClick={() => renameTimelineEvent(selectedMenuEvent)}
                            >
                                <Pencil className="w-3.5 h-3.5" />
                                Rename Event
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                className={`w-full px-3 py-2 text-left text-xs flex items-center gap-2 ${menuItemClass}`}
                                onClick={() => editTimelineEventDescription(selectedMenuEvent)}
                            >
                                <MoreHorizontal className="w-3.5 h-3.5" />
                                Edit Description
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                className={`w-full px-3 py-2 text-left text-xs flex items-center gap-2 ${menuItemClass}`}
                                onClick={() => editTimelineEventTime(selectedMenuEvent)}
                            >
                                <Clock3 className="w-3.5 h-3.5" />
                                {isRecordedTimelineEvent(selectedMenuEvent) ? 'Move Recording' : 'Set Time'}
                            </button>
                            <div className={uiTheme === 'LIGHT' ? 'border-t border-gray-100 my-1' : 'border-t border-white/10 my-1'} />
                            <button
                                type="button"
                                role="menuitem"
                                disabled={!onDeleteTimelineEvent}
                                className={`w-full px-3 py-2 text-left text-xs flex items-center gap-2 ${onDeleteTimelineEvent ? 'text-red-500 hover:bg-red-500/10' : menuItemDisabledClass}`}
                                onClick={() => deleteTimelineEvent(selectedMenuEvent)}
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                {isRecordedTimelineEvent(selectedMenuEvent) ? 'Delete Recording' : 'Delete Event'}
                            </button>
                        </>
                    ) : selectedMenuEvent.source === 'PHASE' && selectedMenuEvent.relatedIds?.[0] ? (
                        <>
                            <button
                                type="button"
                                role="menuitem"
                                className={`w-full px-3 py-2 text-left text-xs flex items-center gap-2 ${menuItemClass}`}
                                onClick={() => renamePhaseEvent(selectedMenuEvent)}
                            >
                                <Pencil className="w-3.5 h-3.5" />
                                Rename Phase
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                disabled={!onOpenPhaseTimeEditor}
                                className={`w-full px-3 py-2 text-left text-xs flex items-center gap-2 ${onOpenPhaseTimeEditor ? menuItemClass : menuItemDisabledClass}`}
                                onClick={() => openPhaseEventTimeEditor(selectedMenuEvent)}
                            >
                                <Clock3 className="w-3.5 h-3.5" />
                                Set Phase Time
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                className={`w-full px-3 py-2 text-left text-xs flex items-center gap-2 ${menuItemClass}`}
                                onClick={() => {
                                    onSelectPhase?.(selectedMenuEvent.relatedIds?.[0] ?? '');
                                    setEventMenu(null);
                                }}
                            >
                                <MapPin className="w-3.5 h-3.5" />
                                Select Phase
                            </button>
                        </>
                    ) : (
                        <>
                            <div className={`px-3 py-2 text-[10px] leading-snug ${textMuted}`}>
                                This marker is generated from scenario data.
                            </div>
                        </>
                    )}
                </div>,
                document.body,
            )}
        </div>
    );
};

const Timeline: React.FC<TimelineProps> = ({
    slides,
    currentSlideIndex,
    setCurrentSlideIndex,
    scenarioTimeline = createDefaultScenarioTimeline(),
    onSetTimelineMode,
    onSetScenarioTime,
    onUpdateTimelineClock,
    onUpdateTimelineSettings,
    onAddTimelineEvent,
    onDeleteTimelineEvent,
    onRecordCurrentStateAtTime,
    onGenerateTimelineFromPhases,
    onAddSlide,
    onCopySlide,
    onDeleteSlide,
    onMoveSlide,
    onRenameSlide,
    onUpdateSlideNotes,
    onUpdateSlideTiming,
    uiTheme,
    readOnly = false,
    getCurrentMapView,
    onSetSlideCamera,
    followPhaseCamera = false,
    onToggleFollowPhaseCamera,
    isPresenting = false,
}) => {
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editValue, setEditValue] = useState('');
    const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
    const [notesValue, setNotesValue] = useState('');
    const [dropTarget, setDropTarget] = useState<DropTargetState | null>(null);
    const [actionMenu, setActionMenu] = useState<ActionMenuState | null>(null);
    const [eventControlsHost, setEventControlsHost] = useState<HTMLDivElement | null>(null);
    const [eventTimelineVisibleSpanMs, setEventTimelineVisibleSpanMs] = useState(() => getTimelineVisibleSpanMs(scenarioTimeline));
    const [isTimelineSettingsOpen, setIsTimelineSettingsOpen] = useState(false);
    const [timelineSettingsError, setTimelineSettingsError] = useState<string | null>(null);
    const [timelineSettingsDraft, setTimelineSettingsDraft] = useState(() => (
        createTimelineSettingsDraft(scenarioTimeline, getTimelineVisibleSpanMs(scenarioTimeline))
    ));
    const [phaseTimeEditor, setPhaseTimeEditor] = useState<PhaseTimeEditorState | null>(null);
    const dragItemIndex = useRef<number | null>(null);
    const suppressClickRef = useRef(false);
    const phaseScrollerRef = useRef<HTMLDivElement | null>(null);
    const slideRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const actionMenuRef = useRef<HTMLDivElement | null>(null);

    const bgMain = uiTheme === 'LIGHT' ? 'bg-white' : 'bg-[#1c1c1e]';
    const bgSecondary = uiTheme === 'LIGHT' ? 'bg-gray-100' : 'bg-[#2c2c2e]';
    const borderColor = uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/5';
    const textColor = uiTheme === 'LIGHT' ? 'text-gray-900' : 'text-gray-300';
    const textMuted = uiTheme === 'LIGHT' ? 'text-gray-600' : 'text-gray-400';
    const slideBg = uiTheme === 'LIGHT' ? 'bg-gray-50' : 'bg-[#2A2A2C]';
    const slideBgActive = uiTheme === 'LIGHT' ? 'bg-white ring-1 ring-blue-500 shadow-md' : 'bg-[#2A2A2C] border-gray-600 shadow-xl ring-1 ring-white/10';
    const slideBorder = uiTheme === 'LIGHT' ? 'border-gray-200 hover:border-blue-400' : 'border-transparent hover:border-white/10';
    const inputBg = uiTheme === 'LIGHT' ? 'bg-white border-blue-500 text-black' : 'bg-black/50 border-blue-500/50 text-white';
    const menuBg = uiTheme === 'LIGHT' ? 'bg-white border border-gray-200' : 'bg-[#1c1c1e] border border-white/10';
    const menuItemClass = uiTheme === 'LIGHT'
        ? 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
        : 'text-gray-300 hover:bg-blue-600 hover:text-white';
    const menuItemDisabledClass = uiTheme === 'LIGHT'
        ? 'text-gray-300 cursor-not-allowed'
        : 'text-gray-600 cursor-not-allowed';
    const slideCount = slides.length;
    const safeCurrentSlideIndex = normalizeSlideIndex(currentSlideIndex, slideCount);
    const isEventTimeline = scenarioTimeline.clock.mode === 'EVENT_TIMELINE';
    const configuredVisibleSpanMs = scenarioTimeline.settings?.visibleSpanMs;
    const phaseTimeBySlideId = useMemo(() => new Map(
        derivePhaseTimelineEntries(slides, scenarioTimeline.clock.startTime)
            .map(entry => [entry.slideId, entry.time] as const)
    ), [scenarioTimeline.clock.startTime, slides]);
    const modeButtonClass = (isActive: boolean) => `h-6 px-2 rounded flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider transition-colors ${
        isActive
            ? 'bg-blue-600 text-white shadow-sm'
            : `${textMuted} ${uiTheme === 'LIGHT' ? 'hover:bg-gray-100 hover:text-gray-900' : 'hover:bg-white/10 hover:text-white'}`
    }`;

    useEffect(() => {
        setEventTimelineVisibleSpanMs(clampTimelineVisibleSpanMs(configuredVisibleSpanMs ?? DEFAULT_TIMELINE_VISIBLE_SPAN_MS));
    }, [configuredVisibleSpanMs]);

    const openTimelineSettings = useCallback(() => {
        if (readOnly) return;
        setTimelineSettingsDraft(createTimelineSettingsDraft(scenarioTimeline, eventTimelineVisibleSpanMs));
        setTimelineSettingsError(null);
        setIsTimelineSettingsOpen(true);
    }, [eventTimelineVisibleSpanMs, readOnly, scenarioTimeline]);

    const updateTimelineSettingsDraft = useCallback((updates: Partial<TimelineSettingsDraft>) => {
        setTimelineSettingsDraft(prev => ({ ...prev, ...updates }));
        setTimelineSettingsError(null);
    }, []);

    const applyTimelineSettings = useCallback(() => {
        const currentTime = parseTimelineInputTime(timelineSettingsDraft.currentTime);
        const startTime = parseTimelineInputTime(timelineSettingsDraft.startTime);
        const visibleSpanMs = clampTimelineVisibleSpanMs(Number(timelineSettingsDraft.visibleSpanMs));
        const snapMinutes = Number(timelineSettingsDraft.snapMinutes);
        const playbackSpeed = Number(timelineSettingsDraft.playbackSpeed);

        if (currentTime === null || startTime === null) {
            setTimelineSettingsError('Use a valid date and time.');
            return;
        }
        if (!Number.isFinite(visibleSpanMs) || !Number.isFinite(snapMinutes) || !Number.isFinite(playbackSpeed)) {
            setTimelineSettingsError('Use valid timeline settings.');
            return;
        }

        onUpdateTimelineClock?.({
            startTime,
            snapMinutes: Math.max(1, Math.min(1440, Math.floor(snapMinutes))),
            playbackSpeed: Math.max(1, Math.min(1440, Math.floor(playbackSpeed))),
        });
        onSetScenarioTime?.(currentTime);
        onUpdateTimelineSettings?.({
            visibleSpanMs,
            showMovementPaths: timelineSettingsDraft.showMovementPaths,
            movementPathMode: timelineSettingsDraft.movementPathMode,
        });
        setEventTimelineVisibleSpanMs(visibleSpanMs);
        setIsTimelineSettingsOpen(false);
    }, [onSetScenarioTime, onUpdateTimelineClock, onUpdateTimelineSettings, timelineSettingsDraft]);

    const openPhaseTimeEditor = useCallback((slideId: string) => {
        if (readOnly || !onUpdateSlideTiming) return;
        const slide = slides.find(item => item.id === slideId);
        if (!slide) return;
        const phaseTime = phaseTimeBySlideId.get(slideId) ?? scenarioTimeline.clock.currentTime;
        setActionMenu(null);
        setPhaseTimeEditor({
            slideId,
            value: formatTimelineDateTimeLocalValue(phaseTime),
            error: null,
        });
    }, [onUpdateSlideTiming, phaseTimeBySlideId, readOnly, scenarioTimeline.clock.currentTime, slides]);

    const updatePhaseTimeEditor = useCallback((value: string) => {
        setPhaseTimeEditor(prev => prev ? { ...prev, value, error: null } : prev);
    }, []);

    const applyPhaseTimeEditor = useCallback(() => {
        if (!phaseTimeEditor || !onUpdateSlideTiming) return;
        const parsed = parseTimelineInputTime(phaseTimeEditor.value);
        if (parsed === null) {
            setPhaseTimeEditor(prev => prev ? { ...prev, error: 'Use a valid date and time.' } : prev);
            return;
        }

        const slide = slides.find(item => item.id === phaseTimeEditor.slideId);
        if (!slide) {
            setPhaseTimeEditor(null);
            return;
        }

        onUpdateSlideTiming(slide.id, {
            ...(slide.timing ?? {}),
            startsAt: parsed,
        });
        setPhaseTimeEditor(null);
    }, [onUpdateSlideTiming, phaseTimeEditor, slides]);

    const clearDragState = useCallback(() => {
        dragItemIndex.current = null;
        setDropTarget(null);
    }, []);

    const selectSlideById = useCallback((slideId: string) => {
        const index = slides.findIndex(slide => slide.id === slideId);
        if (index >= 0) setCurrentSlideIndex(index);
    }, [setCurrentSlideIndex, slides]);

    const setCameraForSlide = useCallback((slideId: string) => {
        if (!getCurrentMapView || !onSetSlideCamera) return;
        const view = getCurrentMapView();
        if (view) {
            onSetSlideCamera(slideId, view);
        }
    }, [getCurrentMapView, onSetSlideCamera]);

    const toggleSlideCamera = useCallback((slide: Slide) => {
        if (!onSetSlideCamera) return;
        if (slide.camera) {
            onSetSlideCamera(slide.id, null);
            return;
        }
        if (!getCurrentMapView) return;
        const view = getCurrentMapView();
        if (view) {
            onSetSlideCamera(slide.id, view);
        }
    }, [getCurrentMapView, onSetSlideCamera]);

    const openActionMenuAt = useCallback((slideId: string, x: number, y: number) => {
        setActionMenu({ slideId, ...clampMenuPosition(x, y) });
    }, []);

    const openActionMenuForElement = useCallback((slideId: string, element: HTMLElement) => {
        const rect = element.getBoundingClientRect();
        openActionMenuAt(slideId, rect.right - ACTION_MENU_WIDTH, rect.bottom + 8);
    }, [openActionMenuAt]);

    const startEditing = useCallback((slide: Slide) => {
        if (readOnly) return;
        setActionMenu(null);
        setEditingId(slide.id);
        setEditValue(slide.name || '');
    }, [readOnly]);

    const saveEditing = useCallback((id: string) => {
        if (!readOnly) {
            onRenameSlide(id, sanitizeSlideName(editValue) || '');
        }
        setEditingId(null);
    }, [editValue, onRenameSlide, readOnly]);

    const getDropPosition = (event: React.DragEvent<HTMLDivElement>): DropPosition => {
        const rect = event.currentTarget.getBoundingClientRect();
        return event.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
    };

    const handleDragStart = (event: React.DragEvent<HTMLDivElement>, index: number) => {
        if (readOnly || index < 0 || index >= slideCount) return;
        setActionMenu(null);
        suppressClickRef.current = false;
        dragItemIndex.current = index;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData(SLIDE_DRAG_MIME, index.toString());
    };

    const handleDragOver = (event: React.DragEvent<HTMLDivElement>, index: number) => {
        if (readOnly) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';

        const fromIndex = dragItemIndex.current;
        if (fromIndex === null || fromIndex === index) {
            setDropTarget(null);
            return;
        }

        setDropTarget({ index, position: getDropPosition(event) });
    };

    const handleDrop = (event: React.DragEvent<HTMLDivElement>, index: number) => {
        if (readOnly) return;
        event.preventDefault();

        const fromIndex = dragItemIndex.current
            ?? parseDragIndex(event.dataTransfer.getData(SLIDE_DRAG_MIME), slideCount);
        const position = getDropPosition(event);
        clearDragState();

        if (fromIndex === null || fromIndex === index) {
            return;
        }

        const insertIndex = position === 'before' ? index : index + 1;
        const nextIndex = fromIndex < insertIndex ? insertIndex - 1 : insertIndex;

        if (nextIndex !== fromIndex && nextIndex >= 0 && nextIndex < slideCount) {
            suppressClickRef.current = true;
            onMoveSlide(fromIndex, nextIndex);
        }
    };

    const handleDragEnd = () => {
        clearDragState();
    };

    const handleCardClick = (index: number) => {
        if (readOnly) return;
        if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
        }
        if (index < 0 || index >= slideCount) return;
        setCurrentSlideIndex(index);
    };

    const handleCardKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, slide: Slide, index: number) => {
        if (readOnly) return;

        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            handleCardClick(index);
            return;
        }

        if (event.key === 'F2') {
            event.preventDefault();
            startEditing(slide);
            return;
        }

        if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
            event.preventDefault();
            openActionMenuForElement(slide.id, event.currentTarget);
        }
    };

    const handleSlideContextMenu = (event: React.MouseEvent<HTMLDivElement>, slideId: string) => {
        if (readOnly) return;
        event.preventDefault();
        event.stopPropagation();
        openActionMenuAt(slideId, event.clientX, event.clientY);
    };

    const handleMoveSlideRelative = (index: number, direction: -1 | 1) => {
        const nextIndex = index + direction;
        if (index < 0 || index >= slideCount || nextIndex < 0 || nextIndex >= slideCount) return;
        onMoveSlide(index, nextIndex);
        setActionMenu(null);
    };

    const handleDuplicateSlide = (index: number) => {
        if (index < 0 || index >= slideCount) return;
        onCopySlide(index);
        setActionMenu(null);
    };

    const handleDeleteSlideClick = (index: number) => {
        if (index < 0 || index >= slideCount || slideCount <= 1) return;
        if (safeConfirm('Delete this phase?')) {
            onDeleteSlide(index);
        }
        setActionMenu(null);
    };

    const handleToggleActionMenu = (slideId: string, element: HTMLElement) => {
        setActionMenu(prev => {
            if (prev?.slideId === slideId) {
                return null;
            }

            const rect = element.getBoundingClientRect();
            return { slideId, ...clampMenuPosition(rect.right - ACTION_MENU_WIDTH, rect.bottom + 8) };
        });
    };

    const actionMenuIndex = actionMenu ? slides.findIndex(slide => slide.id === actionMenu.slideId) : -1;
    const actionMenuSlide = actionMenuIndex >= 0 ? slides[actionMenuIndex] : null;
    const phaseTimeEditorIndex = phaseTimeEditor
        ? slides.findIndex(slide => slide.id === phaseTimeEditor.slideId)
        : -1;
    const phaseTimeEditorSlide = phaseTimeEditorIndex >= 0 ? slides[phaseTimeEditorIndex] : null;
    const phaseTimeEditorLabel = phaseTimeEditorIndex >= 0
        ? `Phase ${phaseTimeEditorIndex + 1}`
        : 'Phase';
    const phaseTimeEditorName = phaseTimeEditorSlide?.name
        && phaseTimeEditorSlide.name.toLowerCase() !== phaseTimeEditorLabel.toLowerCase()
        ? phaseTimeEditorSlide.name
        : undefined;

    useEffect(() => {
        const activeSlide = slides[safeCurrentSlideIndex];
        if (!activeSlide) return;
        const activeSlideNode = slideRefs.current[activeSlide.id];
        const scroller = phaseScrollerRef.current;
        if (!activeSlideNode || !scroller) return;

        const slideRect = activeSlideNode.getBoundingClientRect();
        const scrollerRect = scroller.getBoundingClientRect();
        const slideCenter = slideRect.left + slideRect.width / 2;
        const scrollerCenter = scrollerRect.left + scrollerRect.width / 2;
        const left = scroller.scrollLeft + slideCenter - scrollerCenter;

        scroller.scrollTo({
            left: Math.max(0, left),
            behavior: 'smooth',
        });
    }, [safeCurrentSlideIndex, slides]);

    useEffect(() => {
        const liveSlideIds = new Set(slides.map(slide => slide.id));
        Object.keys(slideRefs.current).forEach(slideId => {
            if (!liveSlideIds.has(slideId)) {
                delete slideRefs.current[slideId];
            }
        });
    }, [slides]);

    useEffect(() => {
        if (!actionMenu) return;

        const handlePointerDown = (event: MouseEvent) => {
            if (actionMenuRef.current?.contains(event.target as Node)) return;
            setActionMenu(null);
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                clearDragState();
                setActionMenu(null);
                setEditingId(null);
                setEditingNotesId(null);
            }
        };

        document.addEventListener('mousedown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [actionMenu, clearDragState]);

    useEffect(() => {
        if (!actionMenu) return;
        if (readOnly || !slides.some(slide => slide.id === actionMenu.slideId)) {
            setActionMenu(null);
        }
    }, [actionMenu, readOnly, slides]);

    useEffect(() => {
        if (!phaseTimeEditor) return;
        if (readOnly || !slides.some(slide => slide.id === phaseTimeEditor.slideId)) {
            setPhaseTimeEditor(null);
        }
    }, [phaseTimeEditor, readOnly, slides]);

    useEffect(() => {
        if (!isEventTimeline) return;
        clearDragState();
        setActionMenu(null);
        setEditingId(null);
        setEditingNotesId(null);
    }, [clearDragState, isEventTimeline]);

    useEffect(() => () => {
        dragItemIndex.current = null;
        suppressClickRef.current = false;
    }, []);

    return (
        <div className={`flex flex-col w-full h-full min-w-0 border-t select-none ${bgMain} ${borderColor}`}>
            <div className={`flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-1.5 border-b ${borderColor} ${bgSecondary}`}>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:gap-3">
                    <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse shadow-[0_0_6px_rgba(239,68,68,0.6)]"></div>
                    <span className={`text-[10px] font-bold tracking-widest uppercase select-none ${textColor}`}>Mission Timeline</span>
                    <div className={`flex shrink-0 items-center gap-0.5 rounded-md p-0.5 border ${bgMain} ${borderColor}`} role="group" aria-label="Timeline mode">
                        <button
                            type="button"
                            onClick={() => onSetTimelineMode?.('PHASE_DECK')}
                            disabled={readOnly || !onSetTimelineMode}
                            className={`${modeButtonClass(!isEventTimeline)} disabled:cursor-default`}
                            aria-pressed={!isEventTimeline}
                            title="Phase deck timeline"
                        >
                            <History className="w-3 h-3" />
                            Phases
                        </button>
                        <button
                            type="button"
                            onClick={() => onSetTimelineMode?.('EVENT_TIMELINE')}
                            disabled={readOnly || !onSetTimelineMode}
                            className={`${modeButtonClass(isEventTimeline)} disabled:cursor-default`}
                            aria-pressed={isEventTimeline}
                            title="Event timeline"
                        >
                            <Clock3 className="w-3 h-3" />
                            Time
                        </button>
                    </div>
                    {isEventTimeline && (
                        <button
                            type="button"
                            onClick={openTimelineSettings}
                            disabled={readOnly}
                            data-testid="timeline-header-time"
                            className={`hidden sm:flex flex-col leading-tight border-l pl-3 text-left transition-colors disabled:cursor-default ${borderColor} ${readOnly ? '' : (uiTheme === 'LIGHT' ? 'hover:text-blue-700' : 'hover:text-blue-300')}`}
                            title={readOnly ? 'Scenario time' : 'Edit scenario time'}
                            aria-label={readOnly ? 'Scenario time' : 'Edit timeline time'}
                        >
                            <span className={`text-[10px] font-mono ${textColor}`}>{formatScenarioClock(scenarioTimeline.clock.currentTime, scenarioTimeline.clock.timeZone)}</span>
                            <span className={`text-[9px] ${textMuted}`}>Start {formatScenarioClock(scenarioTimeline.clock.startTime, scenarioTimeline.clock.timeZone)}</span>
                        </button>
                    )}
                </div>

                <div ref={setEventControlsHost} data-testid="timeline-header-controls" className="flex min-w-0 max-w-full items-center gap-2 overflow-x-auto scrollbar-none">
                    {!isEventTimeline && (
                        <>
                            {!readOnly && onToggleFollowPhaseCamera && (
                                <button
                                    onClick={onToggleFollowPhaseCamera}
                                    className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold uppercase tracking-wider transition-colors border ${followPhaseCamera ? 'bg-blue-600 text-white border-blue-500' : `${bgMain} ${borderColor} ${textMuted} hover:text-white hover:bg-blue-500/70 hover:border-blue-400`}`}
                                    aria-pressed={followPhaseCamera}
                                    title="Snap to saved phase coordinates when enabled"
                                >
                                    <MapPin className="w-3 h-3" />
                                    Follow
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>

            {isEventTimeline ? (
                <EventTimelineView
                    slides={slides}
                    timeline={scenarioTimeline}
                    uiTheme={uiTheme}
                    readOnly={readOnly}
                    controlsHost={eventControlsHost}
                    visibleSpanMs={eventTimelineVisibleSpanMs}
                    onVisibleSpanMsChange={setEventTimelineVisibleSpanMs}
                    onOpenSettings={openTimelineSettings}
                    onSetScenarioTime={onSetScenarioTime}
                    onSelectPhase={selectSlideById}
                    onRenameSlide={onRenameSlide}
                    onOpenPhaseTimeEditor={openPhaseTimeEditor}
                    onAddTimelineEvent={onAddTimelineEvent}
                    onDeleteTimelineEvent={onDeleteTimelineEvent}
                    onRecordCurrentStateAtTime={onRecordCurrentStateAtTime}
                    onGenerateTimelineFromPhases={onGenerateTimelineFromPhases}
                />
            ) : (
            <div
                ref={phaseScrollerRef}
                data-testid="phase-timeline-scroller"
                className="flex-1 flex items-center gap-3 sm:gap-4 overflow-x-auto custom-scrollbar px-3 sm:px-6 py-3"
            >
                {slides.map((slide, idx) => {
                    const displayName = getSlideDisplayName(slide, idx);
                    const unitCount = getSlideUnitCount(slide);
                    const decisionPointCount = slide.state?.decisionPoints?.length ?? 0;
                    const injectCount = slide.state?.injects?.length ?? 0;
                    const hasNotes = Boolean(slide.notes);
                    const isActive = idx === safeCurrentSlideIndex;
                    const hasCamera = !!slide.camera;
                    const hasDropIndicator = dropTarget?.index === idx;
                    const isActionMenuOpen = actionMenu?.slideId === slide.id;

                    return (
                        <div
                            key={slide.id}
                            ref={(node) => {
                                slideRefs.current[slide.id] = node;
                            }}
                            onDragOver={(event) => !readOnly && handleDragOver(event, idx)}
                            onDrop={(event) => !readOnly && handleDrop(event, idx)}
                            onClick={() => handleCardClick(idx)}
                            onKeyDown={(event) => handleCardKeyDown(event, slide, idx)}
                            onContextMenu={(event) => handleSlideContextMenu(event, slide.id)}
                            tabIndex={readOnly ? -1 : 0}
                            role={readOnly ? undefined : 'button'}
                            aria-current={isActive ? 'step' : undefined}
                            aria-label={readOnly ? undefined : `${displayName}, phase ${idx + 1}`}
                            className={`relative flex-none group transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 rounded-xl ${
                                isActive
                                    ? 'w-52 h-24'
                                    : 'w-48 h-16 opacity-60 hover:opacity-90'
                            } ${readOnly ? 'cursor-default' : 'cursor-pointer'}`}
                        >
                            {hasDropIndicator && (
                                <div
                                    className={`absolute top-0 bottom-0 w-1 bg-blue-500 rounded-full shadow-[0_0_10px_rgba(59,130,246,0.8)] z-50 ${
                                        dropTarget?.position === 'before' ? '-left-3' : '-right-3'
                                    }`}
                                ></div>
                            )}

                            <div className={`w-full h-full rounded-xl flex overflow-hidden transition-all duration-300 relative border ${
                                isActive
                                    ? slideBgActive
                                    : `${slideBg} ${slideBorder}`
                            }`}>
                                {!readOnly && (
                                    <div
                                        draggable={editingId !== slide.id}
                                        onDragStart={(event) => handleDragStart(event, idx)}
                                        onDragEnd={handleDragEnd}
                                        onClick={(event) => event.stopPropagation()}
                                        onPointerDown={(event) => event.stopPropagation()}
                                        data-testid={`phase-drag-handle-${slide.id}`}
                                        className={`w-4 h-full flex items-center justify-center cursor-grab active:cursor-grabbing ${uiTheme === 'LIGHT' ? 'bg-gray-200' : 'bg-[#252527]'}`}
                                    >
                                        <GripVertical className="w-3 h-3 text-gray-500" />
                                    </div>
                                )}

                                <div className={`w-1 h-full ${isActive ? 'bg-blue-500' : 'bg-gray-500'}`}></div>

                                <div className="flex-1 p-3 flex flex-col justify-center min-w-0">
                                    {editingId === slide.id ? (
                                        <div className="flex items-center gap-1">
                                            <input
                                                autoFocus
                                                type="text"
                                                value={editValue}
                                                maxLength={TIMELINE_LIMITS.slideNameMaxLength}
                                                onChange={(event) => setEditValue(event.target.value)}
                                                onKeyDown={(event) => {
                                                    if (event.key === 'Enter') saveEditing(slide.id);
                                                    if (event.key === 'Escape') setEditingId(null);
                                                }}
                                                onBlur={() => saveEditing(slide.id)}
                                                onClick={(event) => event.stopPropagation()}
                                                className={`w-full border rounded px-1 py-0.5 text-[10px] focus:outline-none font-bold uppercase tracking-wider ${inputBg}`}
                                            />
                                            <button
                                                onMouseDown={(event) => {
                                                    event.preventDefault();
                                                    saveEditing(slide.id);
                                                }}
                                                className="text-green-500 hover:text-green-600"
                                                aria-label={`Save name for ${displayName}`}
                                            >
                                                <Check className="w-3 h-3" />
                                            </button>
                                        </div>
                                    ) : (
                                        <div
                                            onDoubleClick={(event) => {
                                                event.stopPropagation();
                                                startEditing(slide);
                                            }}
                                            title={readOnly ? undefined : "Double click to rename"}
                                            className={`text-[10px] font-bold uppercase tracking-wider mb-1 truncate select-none ${readOnly ? '' : 'cursor-text'} ${isActive ? (uiTheme === 'LIGHT' ? 'text-black' : 'text-white') : (uiTheme === 'LIGHT' ? 'text-gray-600' : 'text-gray-500')}`}
                                        >
                                            {displayName}
                                        </div>
                                    )}

                                    <div className={`flex items-center gap-1.5 whitespace-nowrap overflow-hidden text-[9px] font-mono select-none ${textMuted}`}>
                                        <span>{unitCount} Units</span>
                                        <span>&middot;</span>
                                        <span>{formatSlideTimeLabel(slide)}</span>
                                        {decisionPointCount > 0 && (
                                            <>
                                                <span>&middot;</span>
                                                <span className="flex items-center gap-0.5 text-amber-400" title={`${decisionPointCount} decision point(s)`}>
                                                    <AlertCircle className="w-2.5 h-2.5" />
                                                    {decisionPointCount}
                                                </span>
                                            </>
                                        )}
                                        {injectCount > 0 && (
                                            <>
                                                <span>&middot;</span>
                                                <span className="flex items-center gap-0.5 text-purple-400" title={`${injectCount} inject(s)`}>
                                                    <Zap className="w-2.5 h-2.5" />
                                                    {injectCount}
                                                </span>
                                            </>
                                        )}
                                        {hasNotes && (
                                            <>
                                                <span>&middot;</span>
                                                <span title="Has speaker notes">Notes</span>
                                            </>
                                        )}
                                    </div>

                                    {isActive && isPresenting && (
                                        <div className="mt-2 pt-2 border-t border-white/10">
                                            {editingNotesId === slide.id ? (
                                                <textarea
                                                    autoFocus
                                                    value={notesValue}
                                                    maxLength={TIMELINE_LIMITS.speakerNotesMaxLength}
                                                    onChange={(event) => setNotesValue(sanitizeTimelineText(event.target.value, TIMELINE_LIMITS.speakerNotesMaxLength))}
                                                    onBlur={() => {
                                                        onUpdateSlideNotes?.(slide.id, sanitizeTimelineText(notesValue, TIMELINE_LIMITS.speakerNotesMaxLength));
                                                        setEditingNotesId(null);
                                                    }}
                                                    onKeyDown={(event) => {
                                                        if (event.key === 'Escape') setEditingNotesId(null);
                                                    }}
                                                    onClick={(event) => event.stopPropagation()}
                                                    placeholder="Speaker notes..."
                                                    className={`w-full text-[9px] p-1 rounded resize-none h-12 ${inputBg}`}
                                                />
                                            ) : (
                                                <div
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        setNotesValue(slide.notes || '');
                                                        setEditingNotesId(slide.id);
                                                    }}
                                                    className={`text-[9px] ${slide.notes ? '' : 'italic opacity-50'} cursor-text line-clamp-2`}
                                                >
                                                    {slide.notes || 'Click to add notes...'}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {!readOnly && (
                                    <div className={`absolute top-1 right-1 flex gap-1 ${isActive || isActionMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} transition-opacity`}>
                                        {getCurrentMapView && onSetSlideCamera && (
                                            <button
                                                type="button"
                                                onPointerDown={(event) => event.stopPropagation()}
                                                onMouseDown={(event) => event.stopPropagation()}
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    toggleSlideCamera(slide);
                                                }}
                                                className={`p-1 rounded transition-colors ${
                                                    hasCamera
                                                        ? (uiTheme === 'LIGHT'
                                                            ? 'bg-green-100 text-green-700 border border-green-300'
                                                            : 'bg-green-900/40 text-green-200 border border-green-700/50')
                                                        : (uiTheme === 'LIGHT'
                                                            ? 'hover:bg-blue-50 text-blue-500'
                                                            : 'hover:bg-white/10 text-blue-300')
                                                }`}
                                                title={hasCamera ? 'Clear Phase Coordinates' : 'Set Phase Coordinates'}
                                                aria-pressed={hasCamera}
                                            >
                                                <MapPin className="w-3 h-3" />
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onPointerDown={(event) => event.stopPropagation()}
                                            onMouseDown={(event) => event.stopPropagation()}
                                            onClick={(event) => {
                                                event.stopPropagation();
                                                handleToggleActionMenu(slide.id, event.currentTarget);
                                            }}
                                            className={`p-1 rounded transition-colors ${uiTheme === 'LIGHT' ? 'hover:bg-gray-200 text-gray-500 hover:text-black' : 'hover:bg-white/10 text-gray-400 hover:text-white'}`}
                                            aria-label={`Open actions for ${displayName}`}
                                            aria-haspopup="menu"
                                            aria-expanded={isActionMenuOpen}
                                            title="Phase actions"
                                        >
                                            <MoreHorizontal className="w-3 h-3" />
                                        </button>
                                    </div>
                                )}
                            </div>

                            {idx < slideCount - 1 && !hasDropIndicator && (
                                <div className={`absolute top-1/2 -right-4 w-4 h-[1px] -z-10 transform -translate-y-1/2 ${uiTheme === 'LIGHT' ? 'bg-gray-300' : 'bg-gray-700'}`} />
                            )}
                        </div>
                    );
                })}

                {!readOnly && (
                    <button
                        type="button"
                        onClick={onAddSlide}
                        className={`flex-none w-12 h-12 rounded-full border flex items-center justify-center transition-all ml-2 shadow-lg ${uiTheme === 'LIGHT' ? 'bg-white hover:bg-gray-100 border-gray-200 text-gray-500 hover:text-blue-500' : 'bg-[#1c1c1e] hover:bg-[#2c2c2e] border-white/5 text-gray-500 hover:text-white'}`}
                        title="Add Phase"
                    >
                        <Plus className="w-5 h-5" />
                    </button>
                )}
            </div>
            )}

            {actionMenu && actionMenuSlide && typeof document !== 'undefined' && createPortal(
                <div
                    ref={actionMenuRef}
                    role="menu"
                    className={`fixed z-[2000] rounded-lg shadow-2xl py-1 min-w-[176px] ${menuBg}`}
                    style={{ top: actionMenu.y, left: actionMenu.x }}
                    onClick={(event) => event.stopPropagation()}
                    onContextMenu={(event) => event.preventDefault()}
                >
                    <button
                        type="button"
                        onClick={() => startEditing(actionMenuSlide)}
                        className={`w-full text-left px-4 py-2 text-xs flex items-center gap-2 ${menuItemClass}`}
                        role="menuitem"
                    >
                        <Pencil className="w-3 h-3" />
                        Rename Phase
                    </button>
                    <button
                        type="button"
                        onClick={() => actionMenuSlide && openPhaseTimeEditor(actionMenuSlide.id)}
                        disabled={!onUpdateSlideTiming}
                        className={`w-full text-left px-4 py-2 text-xs flex items-center gap-2 ${onUpdateSlideTiming ? menuItemClass : menuItemDisabledClass}`}
                        role="menuitem"
                    >
                        <Clock3 className="w-3 h-3" />
                        Set Phase Time
                    </button>
                    <button
                        type="button"
                        onClick={() => handleDuplicateSlide(actionMenuIndex)}
                        className={`w-full text-left px-4 py-2 text-xs flex items-center gap-2 ${menuItemClass}`}
                        role="menuitem"
                    >
                        <Copy className="w-3 h-3" />
                        Duplicate Phase
                    </button>
                    <button
                        type="button"
                        onClick={() => handleMoveSlideRelative(actionMenuIndex, -1)}
                        disabled={actionMenuIndex <= 0}
                        className={`w-full text-left px-4 py-2 text-xs flex items-center gap-2 ${
                            actionMenuIndex <= 0 ? menuItemDisabledClass : menuItemClass
                        }`}
                        role="menuitem"
                    >
                        <ChevronLeft className="w-3 h-3" />
                        Move Left
                    </button>
                    <button
                        type="button"
                        onClick={() => handleMoveSlideRelative(actionMenuIndex, 1)}
                        disabled={actionMenuIndex < 0 || actionMenuIndex >= slideCount - 1}
                        className={`w-full text-left px-4 py-2 text-xs flex items-center gap-2 ${
                            actionMenuIndex < 0 || actionMenuIndex >= slideCount - 1 ? menuItemDisabledClass : menuItemClass
                        }`}
                        role="menuitem"
                    >
                        <ChevronRight className="w-3 h-3" />
                        Move Right
                    </button>
                    {getCurrentMapView && onSetSlideCamera && (
                        <button
                            type="button"
                            onClick={() => {
                                if (actionMenuSlide.camera) {
                                    toggleSlideCamera(actionMenuSlide);
                                } else {
                                    setCameraForSlide(actionMenuSlide.id);
                                }
                                setActionMenu(null);
                            }}
                            className={`w-full text-left px-4 py-2 text-xs flex items-center gap-2 ${menuItemClass}`}
                            role="menuitem"
                        >
                            <MapPin className="w-3 h-3" />
                            {actionMenuSlide.camera ? 'Clear Saved Coordinates' : 'Set Saved Coordinates'}
                        </button>
                    )}
                    {slideCount > 1 && (
                        <button
                            type="button"
                            onClick={() => handleDeleteSlideClick(actionMenuIndex)}
                            className={`w-full text-left px-4 py-2 text-xs flex items-center gap-2 ${
                                uiTheme === 'LIGHT'
                                    ? 'text-red-600 hover:bg-red-50'
                                    : 'text-red-300 hover:bg-red-600 hover:text-white'
                            }`}
                            role="menuitem"
                        >
                            <Trash2 className="w-3 h-3" />
                            Delete Phase
                        </button>
                    )}
                </div>,
                document.body,
            )}
            {isTimelineSettingsOpen && typeof document !== 'undefined' && createPortal(
                <TimelineSettingsModal
                    draft={timelineSettingsDraft}
                    error={timelineSettingsError}
                    uiTheme={uiTheme}
                    onChange={updateTimelineSettingsDraft}
                    onApply={applyTimelineSettings}
                    onClose={() => setIsTimelineSettingsOpen(false)}
                />,
                document.body,
            )}
            {phaseTimeEditor && phaseTimeEditorSlide && typeof document !== 'undefined' && createPortal(
                <PhaseTimeModal
                    phaseLabel={phaseTimeEditorLabel}
                    slideName={phaseTimeEditorName}
                    value={phaseTimeEditor.value}
                    error={phaseTimeEditor.error}
                    uiTheme={uiTheme}
                    onChange={updatePhaseTimeEditor}
                    onApply={applyPhaseTimeEditor}
                    onClose={() => setPhaseTimeEditor(null)}
                />,
                document.body,
            )}
        </div>
    );
};

export default Timeline;
