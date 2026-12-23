import type { ScenarioState } from '../types';

export type PresenterRoomLoadTier = 'small' | 'medium' | 'large' | 'massive';

export interface DeltaSyncDecisionInput {
    hasPreviousState: boolean;
    deltaCount: number;
    deltaSize: number;
    fullStateSize: number;
    includeSlides: boolean;
    includeSettings: boolean;
    viewerCount: number;
    scenarioElementCount: number;
}

function clampMs(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

export function countScenarioElements(state: ScenarioState): number {
    return (
        state.units.length
        + state.arrows.length
        + state.zones.length
        + state.annotations.length
        + state.rulers.length
        + state.drawings.length
        + state.mapImages.length
        + (state.buildingClassifications?.length ?? 0)
    );
}

export function getPresenterRoomLoadTier(viewerCount: number): PresenterRoomLoadTier {
    if (viewerCount >= 100) return 'massive';
    if (viewerCount >= 50) return 'large';
    if (viewerCount >= 20) return 'medium';
    return 'small';
}

export function getAdaptivePresenterSyncDelayMs(
    viewerCount: number,
    scenarioElementCount: number
): number {
    let delay = 300;

    if (viewerCount >= 100) {
        delay = 800;
    } else if (viewerCount >= 50) {
        delay = 600;
    } else if (viewerCount >= 25) {
        delay = 450;
    }

    if (scenarioElementCount >= 600) {
        delay += 150;
    } else if (scenarioElementCount >= 300) {
        delay += 75;
    }

    return clampMs(delay, 300, 1200);
}

export function getAdaptiveCursorBroadcastIntervalMs(viewerCount: number): number {
    // Cursor traffic is O(senders x subscribers); past ~50 viewers the channel
    // fan-out dominates, so the per-client send rate has to drop sharply.
    if (viewerCount >= 100) return 900;
    if (viewerCount >= 50) return 400;
    if (viewerCount >= 25) return 180;
    if (viewerCount >= 10) return 120;
    return 75;
}

export function getMaxTrackedParticipantCursors(viewerCount: number): number {
    if (viewerCount >= 100) return 15;
    if (viewerCount >= 50) return 25;
    if (viewerCount >= 25) return 40;
    return 60;
}

export function getAdaptivePresenceSyncCoalesceMs(participantCount: number): number {
    if (participantCount >= 100) return 800;
    if (participantCount >= 50) return 500;
    if (participantCount >= 25) return 300;
    if (participantCount >= 10) return 150;
    return 0;
}

export function getMinSyncResponseIntervalMs(viewerCount: number): number {
    if (viewerCount >= 100) return 2500;
    if (viewerCount >= 50) return 1500;
    if (viewerCount >= 25) return 1000;
    if (viewerCount >= 10) return 500;
    return 0;
}

export function getAdaptiveViewerEditFlushMs(viewerCount: number): number {
    if (viewerCount >= 100) return 220;
    if (viewerCount >= 50) return 160;
    if (viewerCount >= 25) return 120;
    if (viewerCount >= 10) return 90;
    return 60;
}

export function getAdaptiveSyncRequestCoalesceMs(viewerCount: number): number {
    if (viewerCount >= 100) return 320;
    if (viewerCount >= 50) return 220;
    if (viewerCount >= 25) return 140;
    if (viewerCount >= 10) return 80;
    return 40;
}

export function getAdaptiveCheckpointIntervalMs(viewerCount: number): number {
    if (viewerCount >= 100) return 60000;
    if (viewerCount >= 50) return 45000;
    if (viewerCount >= 25) return 40000;
    if (viewerCount >= 10) return 35000;
    return 30000;
}

export function shouldUseDeltaSync({
    hasPreviousState,
    deltaCount,
    deltaSize,
    fullStateSize,
    includeSlides,
    includeSettings,
    viewerCount,
    scenarioElementCount,
}: DeltaSyncDecisionInput): boolean {
    if (!hasPreviousState || deltaCount === 0 || includeSlides || includeSettings) {
        return false;
    }

    let threshold = 0.5;
    if (viewerCount >= 100 || scenarioElementCount >= 600) {
        threshold = 0.95;
    } else if (viewerCount >= 50 || scenarioElementCount >= 300) {
        threshold = 0.85;
    } else if (viewerCount >= 25) {
        threshold = 0.7;
    }

    return deltaSize <= fullStateSize * threshold;
}
