const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export interface TimelineRange {
    start: number;
    end: number;
}

export interface TimelineTick {
    time: number;
    label: string;
    major: boolean;
}

const TICK_STEPS = [
    15 * MINUTE_MS,
    30 * MINUTE_MS,
    HOUR_MS,
    2 * HOUR_MS,
    3 * HOUR_MS,
    6 * HOUR_MS,
    12 * HOUR_MS,
    DAY_MS,
] as const;

export function roundToSnapMinutes(timestamp: number, snapMinutes: number): number {
    const snapMs = Math.max(1, Math.floor(snapMinutes)) * MINUTE_MS;
    return Math.round(timestamp / snapMs) * snapMs;
}

export function getTimelineRange(centerTime: number, visibleSpanMs: number): TimelineRange {
    const safeSpan = Math.max(HOUR_MS, visibleSpanMs);
    const half = safeSpan / 2;
    return {
        start: centerTime - half,
        end: centerTime + half,
    };
}

export function timeToPercent(timestamp: number, range: TimelineRange): number {
    if (range.end <= range.start) return 0;
    return ((timestamp - range.start) / (range.end - range.start)) * 100;
}

export function percentToTime(percent: number, range: TimelineRange): number {
    const clamped = Math.min(100, Math.max(0, percent));
    return range.start + ((range.end - range.start) * clamped) / 100;
}

export function localXToTime(localX: number, width: number, range: TimelineRange, snapMinutes: number): number {
    if (width <= 0) return roundToSnapMinutes(range.start, snapMinutes);
    return roundToSnapMinutes(percentToTime((localX / width) * 100, range), snapMinutes);
}

function chooseTickStep(spanMs: number, targetTickCount: number): number {
    const target = Math.max(2, targetTickCount);
    const ideal = spanMs / target;
    return TICK_STEPS.find(step => step >= ideal) ?? DAY_MS;
}

// Tick labels are rebuilt on every playback frame; reuse the formatters
// instead of constructing one per label.
let tickDateFormatter: Intl.DateTimeFormat | null = null;
let tickTimeFormatter: Intl.DateTimeFormat | null = null;

function formatTick(timestamp: number, stepMs: number): string {
    const date = new Date(timestamp);
    if (stepMs >= DAY_MS) {
        tickDateFormatter ??= new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
        return tickDateFormatter.format(date);
    }
    tickTimeFormatter ??= new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
    return tickTimeFormatter.format(date);
}

export function buildTimelineTicks(range: TimelineRange, targetTickCount = 10): TimelineTick[] {
    const span = Math.max(1, range.end - range.start);
    const step = chooseTickStep(span, targetTickCount);
    const first = Math.ceil(range.start / step) * step;
    const ticks: TimelineTick[] = [];

    for (let time = first; time <= range.end; time += step) {
        const date = new Date(time);
        const major = step >= DAY_MS || date.getUTCHours() === 0 || date.getUTCHours() === 12;
        ticks.push({
            time,
            major,
            label: formatTick(time, step),
        });
    }

    return ticks;
}

export const TIMELINE_TIME = {
    MINUTE_MS,
    HOUR_MS,
    DAY_MS,
} as const;
