import type { ScenarioViewSettings } from '../types';
import { safeLocalStorage } from './browserGuards';

export interface PanelVisibilityState {
    leftOpen: boolean;
    rightOpen: boolean;
    bottomOpen: boolean;
}

// The sandbox has three chrome-heavy panels. Treat tablet and narrow laptop
// widths as compact so those panels behave as drawers instead of squeezing the
// map and bottom timeline into unusable columns.
export const MOBILE_BREAKPOINT = 1100;
export const PANEL_VISIBILITY_STORAGE_KEY = 'ihl_panel_visibility_v1';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isBoolean(value: unknown): value is boolean {
    return typeof value === 'boolean';
}

export function createClosedPanelVisibility(): PanelVisibilityState {
    return {
        leftOpen: false,
        rightOpen: false,
        bottomOpen: false,
    };
}

export function getDefaultPanelVisibility(isMobile: boolean): PanelVisibilityState {
    if (isMobile) {
        return createClosedPanelVisibility();
    }

    return {
        leftOpen: true,
        rightOpen: true,
        bottomOpen: true,
    };
}

export function mergePanelVisibility(
    base: PanelVisibilityState,
    override?: Partial<ScenarioViewSettings> | Partial<PanelVisibilityState> | null,
): PanelVisibilityState {
    if (!override || !isRecord(override)) {
        return base;
    }

    const panelStateLike = override as Record<string, unknown>;
    const leftOverride = panelStateLike.leftOpen ?? panelStateLike.leftPanelOpen;
    const rightOverride = panelStateLike.rightOpen ?? panelStateLike.rightPanelOpen;
    const bottomOverride = panelStateLike.bottomOpen ?? panelStateLike.bottomPanelOpen;

    return {
        leftOpen: isBoolean(leftOverride) ? leftOverride : base.leftOpen,
        rightOpen: isBoolean(rightOverride) ? rightOverride : base.rightOpen,
        bottomOpen: isBoolean(bottomOverride) ? bottomOverride : base.bottomOpen,
    };
}

export function clampPanelVisibilityForMobile(
    state: PanelVisibilityState,
    isMobile: boolean,
): PanelVisibilityState {
    if (!isMobile) {
        return state;
    }

    if (state.leftOpen) {
        return { leftOpen: true, rightOpen: false, bottomOpen: false };
    }

    if (state.rightOpen) {
        return { leftOpen: false, rightOpen: true, bottomOpen: false };
    }

    if (state.bottomOpen) {
        return { leftOpen: false, rightOpen: false, bottomOpen: true };
    }

    return createClosedPanelVisibility();
}

export function readStoredPanelVisibility(): PanelVisibilityState | null {
    const raw = safeLocalStorage.getItem(PANEL_VISIBILITY_STORAGE_KEY);
    if (!raw) {
        return null;
    }

    try {
        const parsed = JSON.parse(raw) as unknown;
        if (!isRecord(parsed)) {
            return null;
        }

        const next = mergePanelVisibility(createClosedPanelVisibility(), parsed);
        return next;
    } catch {
        return null;
    }
}

export function persistPanelVisibility(state: PanelVisibilityState): void {
    safeLocalStorage.setJSON(PANEL_VISIBILITY_STORAGE_KEY, state);
}

interface ResolvePanelVisibilityOptions {
    isMobile: boolean;
    viewSettings?: Partial<ScenarioViewSettings> | null;
    storedState?: Partial<PanelVisibilityState> | null;
}

export function resolvePanelVisibility({
    isMobile,
    viewSettings,
    storedState,
}: ResolvePanelVisibilityOptions): PanelVisibilityState {
    const defaultState = getDefaultPanelVisibility(isMobile);
    const storedResolved = mergePanelVisibility(defaultState, storedState);
    const scenarioResolved = mergePanelVisibility(storedResolved, viewSettings);
    return clampPanelVisibilityForMobile(scenarioResolved, isMobile);
}
