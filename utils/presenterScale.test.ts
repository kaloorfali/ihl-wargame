import { describe, expect, it } from 'vitest';
import {
    countScenarioElements,
    getAdaptiveCheckpointIntervalMs,
    getAdaptiveCursorBroadcastIntervalMs,
    getAdaptivePresenceSyncCoalesceMs,
    getAdaptivePresenterSyncDelayMs,
    getAdaptiveSyncRequestCoalesceMs,
    getAdaptiveViewerEditFlushMs,
    getMaxTrackedParticipantCursors,
    getMinSyncResponseIntervalMs,
    getPresenterRoomLoadTier,
    shouldUseDeltaSync,
} from './presenterScale';
import type { ScenarioState } from '../types';

function createScenarioState(overrides?: Partial<ScenarioState>): ScenarioState {
    return {
        units: [],
        arrows: [],
        annotations: [],
        rulers: [],
        drawings: [],
        mapImages: [],
        zones: [],
        environment: {
            time: '1200',
            weather: 'CLEAR',
            windSpeed: 0,
            visibility: 1000,
            civilianPattern: 'NORMAL',
            civilianDensity: 'SPARSE',
        } as ScenarioState['environment'],
        notes: '',
        ...overrides,
    };
}

describe('presenterScale', () => {
    it('counts the total number of syncable scenario elements', () => {
        const state = createScenarioState({
            units: [{ id: 'u-1' }, { id: 'u-2' }] as ScenarioState['units'],
            arrows: [{ id: 'a-1' }] as ScenarioState['arrows'],
            zones: [{ id: 'z-1' }] as ScenarioState['zones'],
            rulers: [{ id: 'r-1' }] as ScenarioState['rulers'],
        });

        expect(countScenarioElements(state)).toBe(5);
    });

    it('classifies room load tiers by viewer count', () => {
        expect(getPresenterRoomLoadTier(5)).toBe('small');
        expect(getPresenterRoomLoadTier(20)).toBe('medium');
        expect(getPresenterRoomLoadTier(50)).toBe('large');
        expect(getPresenterRoomLoadTier(125)).toBe('massive');
    });

    it('increases sync delay as room size and scenario complexity increase', () => {
        expect(getAdaptivePresenterSyncDelayMs(5, 10)).toBe(300);
        expect(getAdaptivePresenterSyncDelayMs(30, 100)).toBe(450);
        expect(getAdaptivePresenterSyncDelayMs(60, 320)).toBe(675);
        expect(getAdaptivePresenterSyncDelayMs(120, 700)).toBe(950);
    });

    it('widens cursor and edit batching intervals under load', () => {
        expect(getAdaptiveCursorBroadcastIntervalMs(5)).toBe(75);
        expect(getAdaptiveCursorBroadcastIntervalMs(40)).toBe(180);
        expect(getAdaptiveCursorBroadcastIntervalMs(60)).toBe(400);
        expect(getAdaptiveCursorBroadcastIntervalMs(120)).toBe(900);
        expect(getAdaptiveViewerEditFlushMs(5)).toBe(60);
        expect(getAdaptiveViewerEditFlushMs(100)).toBe(220);
        expect(getAdaptiveSyncRequestCoalesceMs(5)).toBe(40);
        expect(getAdaptiveSyncRequestCoalesceMs(100)).toBe(320);
        expect(getAdaptiveCheckpointIntervalMs(5)).toBe(30000);
        expect(getAdaptiveCheckpointIntervalMs(100)).toBe(60000);
    });

    it('caps tracked participant cursors as the room grows', () => {
        expect(getMaxTrackedParticipantCursors(5)).toBe(60);
        expect(getMaxTrackedParticipantCursors(30)).toBe(40);
        expect(getMaxTrackedParticipantCursors(60)).toBe(25);
        expect(getMaxTrackedParticipantCursors(120)).toBe(15);
    });

    it('coalesces presence sync processing in large rooms', () => {
        expect(getAdaptivePresenceSyncCoalesceMs(5)).toBe(0);
        expect(getAdaptivePresenceSyncCoalesceMs(15)).toBe(150);
        expect(getAdaptivePresenceSyncCoalesceMs(30)).toBe(300);
        expect(getAdaptivePresenceSyncCoalesceMs(60)).toBe(500);
        expect(getAdaptivePresenceSyncCoalesceMs(120)).toBe(800);
    });

    it('enforces a minimum gap between full-state sync responses at scale', () => {
        expect(getMinSyncResponseIntervalMs(5)).toBe(0);
        expect(getMinSyncResponseIntervalMs(15)).toBe(500);
        expect(getMinSyncResponseIntervalMs(30)).toBe(1000);
        expect(getMinSyncResponseIntervalMs(60)).toBe(1500);
        expect(getMinSyncResponseIntervalMs(120)).toBe(2500);
    });

    it('prefers delta sync more aggressively in large rooms', () => {
        expect(shouldUseDeltaSync({
            hasPreviousState: true,
            deltaCount: 4,
            deltaSize: 600,
            fullStateSize: 1000,
            includeSlides: false,
            includeSettings: false,
            viewerCount: 5,
            scenarioElementCount: 10,
        })).toBe(false);

        expect(shouldUseDeltaSync({
            hasPreviousState: true,
            deltaCount: 4,
            deltaSize: 600,
            fullStateSize: 1000,
            includeSlides: false,
            includeSettings: false,
            viewerCount: 60,
            scenarioElementCount: 10,
        })).toBe(true);
    });

    it('forces full sync when slides or presenter settings changed', () => {
        expect(shouldUseDeltaSync({
            hasPreviousState: true,
            deltaCount: 2,
            deltaSize: 50,
            fullStateSize: 500,
            includeSlides: true,
            includeSettings: false,
            viewerCount: 100,
            scenarioElementCount: 200,
        })).toBe(false);

        expect(shouldUseDeltaSync({
            hasPreviousState: true,
            deltaCount: 2,
            deltaSize: 50,
            fullStateSize: 500,
            includeSlides: false,
            includeSettings: true,
            viewerCount: 100,
            scenarioElementCount: 200,
        })).toBe(false);
    });
});
