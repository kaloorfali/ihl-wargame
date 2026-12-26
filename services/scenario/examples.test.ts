import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COURSE } from './exercises';
import { openScenario } from './schema';

const files = readdirSync('examples').filter((name) => name.endsWith('.json'));

describe('the example exercises', () => {
    it.each(files)('%s opens with its questions', (name) => {
        const file = JSON.parse(readFileSync(`examples/${name}`, 'utf8'));
        const { data: scenario, repair } = openScenario(JSON.stringify(file));
        expect(repair).toBeNull();
        expect(scenario.slides).toHaveLength(file.slides.length);
        scenario.slides.forEach((slide, index) => {
            expect(slide.state.units).toHaveLength(file.slides[index].state.units.length);
            expect(slide.state.decisionPoints).toEqual(file.slides[index].state.decisionPoints);
        });
    });
});

describe('the course', () => {
    const exercises = COURSE.flatMap((level) => level.exercises);

    it('has a file for every exercise, with the same title', async () => {
        for (const exercise of exercises) {
            expect(files).toContain(`${exercise.id}.json`);
            expect((await exercise.load()).default).toMatchObject({ scenarioName: exercise.title });
        }
    });

    it('never shares a phase id between exercises, since the answers are kept per phase', () => {
        const ids = exercises.flatMap(({ id }) => JSON.parse(readFileSync(`examples/${id}.json`, 'utf8')).slides.map((slide: { id: string }) => slide.id));
        expect(new Set(ids).size).toBe(ids.length);
    });

    it.each(exercises)('$title asks, brings news and asks again, and every quiz has an answer', ({ id }) => {
        const file = JSON.parse(readFileSync(`examples/${id}.json`, 'utf8'));
        const decisionIds = file.slides.flatMap(({ state }: { state: { decisionPoints: { id: string }[] } }) => state.decisionPoints.map((point) => point.id));
        for (const { state } of file.slides) {
            expect(state.decisionPoints.length).toBeGreaterThan(0);
            expect(state.operationalNotes).toBeTruthy();
            for (const point of state.decisionPoints) {
                expect(point.legalImplications).toBeTruthy();
                expect(point.options.some((option: { legalAssessment: string }) => /LAWFUL/.test(option.legalAssessment) && !/UNLAWFUL/.test(option.legalAssessment))).toBe(true);
            }
            for (const inject of state.injects) expect(decisionIds).toContain(inject.relatedDecisionPointId);
        }
        for (const poll of file.presenterSettings.polls) {
            expect(poll.options.length).toBeGreaterThan(1);
            expect(poll.options.length).toBeLessThanOrEqual(6);
            if (poll.type === 'quiz') expect(poll.options.some((option: { isCorrect?: boolean }) => option.isCorrect)).toBe(true);
        }
    });
});
