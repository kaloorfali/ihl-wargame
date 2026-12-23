import { describe, expect, it } from 'vitest';
import {
    TIMELINE_LIMITS,
    formatEnvironmentTimeLabel,
    formatScenarioClockLabel,
    normalizeSlideCamera,
    normalizeSlideIndex,
    normalizeSlides,
    sanitizeSlideName,
} from './timelineSafety';

describe('timelineSafety', () => {
    it('normalizes malformed slide fields used by the timeline', () => {
        const [slide] = normalizeSlides([
            {
                id: 'phase-1',
                name: `  Phase\u202e ${'A'.repeat(200)}  `,
                state: {
                    units: [],
                    arrows: [],
                    rulers: [],
                    environment: {
                        time: '2961',
                        windSpeed: Number.NaN,
                        visibility: Infinity,
                    },
                },
                camera: {
                    center: { lat: 120, lng: -250 },
                    zoom: 99,
                    pitch: 120,
                },
                notes: `briefing\u202e ${'x'.repeat(5000)}`,
            },
        ]);

        expect(slide.id).toBe('phase-1');
        expect(slide.name?.length).toBeLessThanOrEqual(TIMELINE_LIMITS.slideNameMaxLength);
        expect(slide.name).not.toContain('\u202e');
        expect(slide.state.annotations).toEqual([]);
        expect(slide.state.mapImages).toEqual([]);
        expect(formatEnvironmentTimeLabel(slide.state.environment.time)).toBe('1200 Hrs');
        expect(slide.state.environment.windSpeed).toBe(5);
        expect(slide.state.environment.visibility).toBe(10000);
        expect(slide.camera?.center).toEqual({ lat: 90, lng: -180 });
        expect(slide.camera?.zoom).toBe(18);
        expect(slide.camera?.pitch).toBe(85);
        expect(slide.notes).toHaveLength(TIMELINE_LIMITS.speakerNotesMaxLength);
    });

    it('repairs empty, duplicate, and excessive slide lists', () => {
        expect(normalizeSlides([])).toHaveLength(1);

        const slides = normalizeSlides(
            Array.from({ length: TIMELINE_LIMITS.maxSlides + 5 }, (_, index) => ({
                id: index < 2 ? 'duplicate' : `phase-${index}`,
                state: { units: [], arrows: [], rulers: [] },
            }))
        );

        expect(slides).toHaveLength(TIMELINE_LIMITS.maxSlides);
        expect(new Set(slides.map(slide => slide.id)).size).toBe(slides.length);
    });

    it('clamps slide indices and camera values', () => {
        expect(normalizeSlideIndex(-1, 3)).toBe(0);
        expect(normalizeSlideIndex(99, 3)).toBe(2);
        expect(normalizeSlideIndex(Number.NaN, 3)).toBe(0);

        expect(normalizeSlideCamera({ center: { lat: 'north', lng: 0 }, zoom: 10 })).toBeUndefined();
        expect(normalizeSlideCamera({ center: { lat: 1, lng: 2 }, zoom: 0 })?.zoom).toBe(2);
    });

    it('strips control characters from slide names', () => {
        expect(sanitizeSlideName(' Phase\u0000\u202e One ')).toBe('Phase One');
        expect(sanitizeSlideName('   ')).toBeUndefined();
    });

    it('formats scenario clocks in the scenario timezone', () => {
        const timestamp = Date.UTC(2026, 0, 1, 12, 0);
        const utcLabel = formatScenarioClockLabel(timestamp, 'UTC');

        expect(formatScenarioClockLabel(timestamp, 'Europe/Stockholm')).not.toBe(utcLabel);
        expect(formatScenarioClockLabel(timestamp, 'Invalid/Zone')).toBe(utcLabel);
    });
});
