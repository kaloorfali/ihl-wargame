import { describe, expect, it } from 'vitest';
import { ScenarioEnvironment } from '../../types';
import { normalizeLegacyEnvironment } from './legacyEnvironment';

describe('normalizeLegacyEnvironment', () => {
    it.each(ScenarioEnvironment.Weather)('keeps the valid weather %s', (weather) => {
        expect(normalizeLegacyEnvironment({ weather }).weather).toBe(weather);
    });

    it.each([0, 100, 300, 1_000, 25_000])('keeps a visibility of %i metres', (visibility) => {
        expect(normalizeLegacyEnvironment({ visibility }).visibility).toBe(visibility);
        expect(normalizeLegacyEnvironment({ visibility: String(visibility) }).visibility).toBe(visibility);
    });

    it('translates the names of earlier versions', () => {
        expect(normalizeLegacyEnvironment({ time: 930, weather: 'OVERCAST', visibility: 'VERY_POOR' })).toMatchObject({
            time: '0930', weather: 'CLOUDY', visibility: 100,
        });
        expect(normalizeLegacyEnvironment({ weather: 'STORM' }).weather).toBe('SANDSTORM');
    });

    it('fills in what is missing and keeps other fields', () => {
        expect(normalizeLegacyEnvironment(undefined)).toEqual({
            time: '1200', weather: 'CLEAR', visibility: 10_000, civilianPattern: 'NORMAL',
        });
        expect(normalizeLegacyEnvironment({ windSpeed: 12, civilianPattern: 'CURFEW' })).toMatchObject({
            windSpeed: 12, civilianPattern: 'CURFEW',
        });
    });
});
