import { normalizeLegacyEnvironment } from '../../../services/scenario/legacyEnvironment';
import { parseAndMigrateScenario, CurrentScenarioFile } from '../../../services/scenario/schema';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isScenarioStateLike(value: unknown): value is Record<string, unknown> {
    if (!isRecord(value)) return false;
    return Array.isArray(value.units)
        || Array.isArray(value.arrows)
        || Array.isArray(value.rulers);
}

function isScenarioContainerLike(value: unknown): value is Record<string, unknown> {
    if (!isRecord(value)) return false;
    return Array.isArray(value.slides)
        || Array.isArray((value as { phases?: unknown }).phases);
}

function getNestedStateCandidate(input: Record<string, unknown>): unknown {
    if ('state' in input) return input.state;
    if ('statePayload' in input) return input.statePayload;
    if ('state_payload' in input) return input.state_payload;
    if ('scenarioState' in input) return input.scenarioState;
    if ('scenario_state' in input) return input.scenario_state;
    if ('scenarioData' in input) return input.scenarioData;
    if ('scenario_data' in input) return input.scenario_data;
    return undefined;
}

function normalizeLegacyState(value: unknown): Record<string, unknown> | null {
    if (!isScenarioStateLike(value)) return null;
    const state = value as Record<string, unknown>;
    return {
        ...state,
        units: Array.isArray(state.units) ? state.units : [],
        arrows: Array.isArray(state.arrows) ? state.arrows : [],
        rulers: Array.isArray(state.rulers) ? state.rulers : [],
        annotations: Array.isArray(state.annotations) ? state.annotations : [],
        drawings: Array.isArray(state.drawings) ? state.drawings : [],
        mapImages: Array.isArray(state.mapImages) ? state.mapImages : [],
        zones: Array.isArray(state.zones) ? state.zones : [],
        buildingClassifications: Array.isArray(state.buildingClassifications) ? state.buildingClassifications : [],
        environment: normalizeLegacyEnvironment(state.environment),
    };
}

function normalizeSlideLike(slide: unknown, index: number): unknown {
    if (!isRecord(slide)) return slide;
    const stateCandidate = getNestedStateCandidate(slide);
    const normalizedState = normalizeLegacyState(stateCandidate);
    if (normalizedState) {
        return {
            ...slide,
            id: typeof slide.id === 'string' ? slide.id : `cloud-save-legacy-slide-${index + 1}`,
            state: normalizedState,
        };
    }

    const slideAsState = normalizeLegacyState(slide);
    if (slideAsState) {
        return {
            id: `cloud-save-legacy-slide-${index + 1}`,
            state: slideAsState,
        };
    }

    return slide;
}

function buildScenarioFromLegacyState(
    container: Record<string, unknown>,
    state: Record<string, unknown>,
): Record<string, unknown> {
    return {
        scenarioName: typeof container.scenarioName === 'string' ? container.scenarioName : 'Cloud Save',
        version: typeof container.version === 'string' ? container.version : '2.0',
        slides: [{
            id: 'cloud-save-legacy-slide',
            state,
        }],
        settings: isRecord(container.settings) ? container.settings : {},
        viewSettings: isRecord(container.viewSettings) ? container.viewSettings : {},
        presenterSettings: isRecord(container.presenterSettings) ? container.presenterSettings : {},
        factions: Array.isArray(container.factions) ? container.factions : [],
        unitDefinitions: Array.isArray(container.unitDefinitions) ? container.unitDefinitions : [],
    };
}

function normalizeLegacyScenarioShape(candidate: unknown): unknown {
    if (!isRecord(candidate)) return candidate;

    const phases = (candidate as { phases?: unknown }).phases;
    const sourceSlides = Array.isArray(candidate.slides)
        ? candidate.slides
        : (Array.isArray(phases) ? phases : null);

    if (sourceSlides) {
        return {
            ...candidate,
            slides: sourceSlides.map((slide, index) => normalizeSlideLike(slide, index)),
        };
    }

    const normalizedNestedState = normalizeLegacyState(getNestedStateCandidate(candidate));
    if (normalizedNestedState) {
        return buildScenarioFromLegacyState(candidate, normalizedNestedState);
    }

    const normalizedDirectState = normalizeLegacyState(candidate);
    if (normalizedDirectState) {
        return buildScenarioFromLegacyState(candidate, normalizedDirectState);
    }

    return candidate;
}

export function normalizeCloudSlotPayload(payload: unknown): unknown {
    const seen = new Set<unknown>();
    const unwrapKeys = [
        'payload',
        'file',
        'scenario',
        'data',
        'scenarioData',
        'scenario_data',
        'snapshot',
        'snapshotData',
        'snapshot_data',
        'snapshotState',
        'snapshot_state',
        'content',
        'value',
        'document',
        'json',
        'statePayload',
        'state_payload',
        'stateData',
        'state_data',
        'scenarioState',
        'scenario_state',
        'snapshotPayload',
        'snapshot_payload',
        'scenarioPayload',
        'scenario_payload',
    ];

    const looksLoadable = (value: unknown): boolean => {
        if (!isRecord(value)) return false;
        return isScenarioContainerLike(value)
            || isScenarioStateLike(value)
            || isScenarioStateLike(getNestedStateCandidate(value));
    };

    const unwrap = (input: unknown, depth: number): unknown => {
        if (depth > 12) {
            return normalizeLegacyScenarioShape(input);
        }

        if (typeof input === 'string') {
            try {
                return unwrap(JSON.parse(input), depth + 1);
            } catch {
                return input;
            }
        }

        if (Array.isArray(input)) {
            if (input.length === 1) return unwrap(input[0], depth + 1);
            for (const item of input) {
                const candidate = unwrap(item, depth + 1);
                if (looksLoadable(candidate)) return normalizeLegacyScenarioShape(candidate);
            }
            return normalizeLegacyScenarioShape(input);
        }

        if (!isRecord(input)) return normalizeLegacyScenarioShape(input);
        if (seen.has(input)) return normalizeLegacyScenarioShape(input);
        seen.add(input);

        if (looksLoadable(input)) return normalizeLegacyScenarioShape(input);

        for (const key of unwrapKeys) {
            if (!(key in input)) continue;
            const candidate = unwrap(input[key], depth + 1);
            if (looksLoadable(candidate)) return normalizeLegacyScenarioShape(candidate);
        }

        for (const value of Object.values(input)) {
            const candidate = unwrap(value, depth + 1);
            if (looksLoadable(candidate)) return normalizeLegacyScenarioShape(candidate);
        }

        const keys = Object.keys(input);
        if (keys.length === 1) return unwrap(input[keys[0]], depth + 1);

        return normalizeLegacyScenarioShape(input);
    };

    return unwrap(payload, 0);
}

export function parseCloudScenarioPayload(payload: unknown): CurrentScenarioFile {
    return parseAndMigrateScenario(JSON.stringify(normalizeCloudSlotPayload(payload)));
}
