import type { MarkPersistence, ScenarioState } from '../types';

export const TEMPORARY_MARK_LIFETIME_MS = 4000;
export const TEMPORARY_MAP_MARK_CLASS_NAME = 'temporary-map-mark';

type ExpiringMark = {
    expiresAt?: number;
};

export function getTemporaryMarkExpiresAt(markPersistence?: MarkPersistence): number | undefined {
    return markPersistence === 'TEMPORARY'
        ? Date.now() + TEMPORARY_MARK_LIFETIME_MS
        : undefined;
}

export function isTemporaryMapMark(mark: ExpiringMark): mark is ExpiringMark & { expiresAt: number } {
    return typeof mark.expiresAt === 'number' && Number.isFinite(mark.expiresAt);
}

export function removeExpiredTemporaryMarks(state: ScenarioState, now = Date.now()): ScenarioState {
    const drawings = state.drawings.filter((drawing) => !isTemporaryMapMark(drawing) || drawing.expiresAt > now);
    const rulers = state.rulers.filter((ruler) => !isTemporaryMapMark(ruler) || ruler.expiresAt > now);

    if (drawings.length === state.drawings.length && rulers.length === state.rulers.length) {
        return state;
    }

    return {
        ...state,
        drawings,
        rulers,
    };
}

export function getNextTemporaryMarkExpiry(state: ScenarioState): number | null {
    const expiries = [
        ...state.drawings.map((drawing) => drawing.expiresAt),
        ...state.rulers.map((ruler) => ruler.expiresAt),
    ].filter((expiresAt): expiresAt is number => (
        typeof expiresAt === 'number' && Number.isFinite(expiresAt)
    ));

    return expiries.length > 0 ? Math.min(...expiries) : null;
}
