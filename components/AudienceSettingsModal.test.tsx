import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    loadAudienceSettings,
    saveAudienceSettings,
} from './AudienceSettingsModal';

describe('AudienceSettingsModal storage helpers', () => {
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

    it('loads previously saved audience settings', () => {
        const settings = {
            uiTheme: 'LIGHT' as const,
            uiScale: 110,
            colorMode: 'HIGH_CONTRAST' as const,
        };

        saveAudienceSettings(settings);

        expect(loadAudienceSettings()).toEqual(settings);
    });

    it('returns null for invalid persisted audience settings JSON', () => {
        window.localStorage.setItem('ihl_audience_settings', '{bad');

        expect(loadAudienceSettings()).toBeNull();
    });
});
