import { ScenarioEnvironment } from '../../types';

const DEFAULTS = {
    time: '1200',
    weather: 'CLEAR',
    visibility: 10_000,
    civilianPattern: 'NORMAL',
};

/** Names that earlier versions wrote for weather the app has under another name. */
const RENAMED_WEATHER: Record<string, string> = {
    OVERCAST: 'CLOUDY',
    STORM: 'SANDSTORM',
};

/** Visibility was once a word. It is now metres. */
const VISIBILITY_METERS: Record<string, number> = {
    EXCELLENT: 10_000,
    GOOD: 5_000,
    MODERATE: 2_000,
    POOR: 500,
    VERY_POOR: 100,
};

function normalizeTime(value: unknown): string {
    if (typeof value === 'string' && value.trim()) return value;
    if (typeof value === 'number' && Number.isFinite(value)) {
        return Math.max(0, Math.floor(value)).toString().padStart(4, '0').slice(-4);
    }
    return DEFAULTS.time;
}

function normalizeWeather(value: unknown): string {
    const name = typeof value === 'string' ? value.trim().toUpperCase() : '';
    const weather = RENAMED_WEATHER[name] ?? name;
    return (ScenarioEnvironment.Weather as readonly string[]).includes(weather) ? weather : DEFAULTS.weather;
}

function normalizeVisibility(value: unknown): number {
    const text = typeof value === 'string' ? value.trim().toUpperCase() : '';
    if (Object.hasOwn(VISIBILITY_METERS, text)) return VISIBILITY_METERS[text];
    const meters = typeof value === 'number' ? value : text ? Number(text) : NaN;
    return Number.isFinite(meters) && meters >= 0 ? meters : DEFAULTS.visibility;
}

/** Fills in what an old scenario lacks and translates old names. Values that are valid today are kept. */
export function normalizeLegacyEnvironment(environment: unknown): Record<string, unknown> {
    const source = typeof environment === 'object' && environment !== null
        ? environment as Record<string, unknown>
        : {};
    const pattern = typeof source.civilianPattern === 'string' ? source.civilianPattern.trim() : '';
    return {
        ...source,
        time: normalizeTime(source.time),
        weather: normalizeWeather(source.weather),
        visibility: normalizeVisibility(source.visibility),
        civilianPattern: pattern || DEFAULTS.civilianPattern,
    };
}
