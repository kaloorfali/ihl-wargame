// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    deserializePresenterSettings,
    loadChannelFromLocal,
    saveChannelToLocal,
} from './presenterSettingsUtils';

const VALID_CHANNEL_CODE = 'e4394462ba92548ce537d608';

describe('presenterSettingsUtils', () => {
    beforeEach(() => {
        const store = new Map<string, string>();
        vi.mocked(window.localStorage.getItem).mockImplementation((key: string) => store.get(key) ?? null);
        vi.mocked(window.localStorage.setItem).mockImplementation((key: string, value: string) => {
            store.set(key, value);
        });
        vi.mocked(window.localStorage.removeItem).mockImplementation((key: string) => {
            store.delete(key);
        });
        vi.mocked(window.localStorage.clear).mockImplementation(() => {
            store.clear();
        });
        window.localStorage.clear();
    });

    it('migrates legacy cursor visibility values', () => {
        expect(deserializePresenterSettings({
            cursorSettings: {
                showCursors: true,
                cursorVisibility: 'all',
                maxVisibleCursors: 1000,
            },
        }).cursorSettings).toMatchObject({
            showCursors: true,
            cursorVisibility: 'everyone',
            maxVisibleCursors: 250,
        });

        expect(deserializePresenterSettings({
            cursorSettings: {
                showCursors: true,
                cursorVisibility: 'none',
            },
        }).cursorSettings).toMatchObject({
            showCursors: false,
            cursorVisibility: 'presenter_only',
        });
    });

    it('defaults and clamps live location settings', () => {
        const settings = deserializePresenterSettings({
            locationSettings: {
                enabled: true,
                requestActive: true,
                requestId: 'request-1',
                locationVisibility: 'everyone_except_presenter',
                staleAfterMs: 1000,
                maxVisibleLocations: 2,
            },
        });

        expect(settings.locationSettings).toMatchObject({
            enabled: true,
            requestActive: true,
            requestId: 'request-1',
            locationVisibility: 'everyone_except_presenter',
            staleAfterMs: 5000,
            maxVisibleLocations: 10,
            showLocationNames: true,
            showAccuracyRadius: true,
        });
    });

    it('persists presenter channel codes in the DB-compatible lowercase format', () => {
        saveChannelToLocal(VALID_CHANNEL_CODE.toUpperCase(), 'user-1');

        expect(loadChannelFromLocal('user-1')).toBe(VALID_CHANNEL_CODE);
    });

    it('does not load malformed persisted channel codes', () => {
        saveChannelToLocal('alpha1', 'user-1');

        expect(loadChannelFromLocal('user-1')).toBeNull();
    });
});
