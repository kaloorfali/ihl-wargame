import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAndMigrateScenario } from './schema';

describe('the example exercises', () => {
    it.each(readdirSync('examples'))('%s opens with its questions', (name) => {
        const file = JSON.parse(readFileSync(`examples/${name}`, 'utf8'));
        const scenario = parseAndMigrateScenario(JSON.stringify(file));
        expect(scenario.slides).toHaveLength(file.slides.length);
        scenario.slides.forEach((slide, index) => {
            expect(slide.state.units).toHaveLength(file.slides[index].state.units.length);
            expect(slide.state.decisionPoints).toEqual(file.slides[index].state.decisionPoints);
        });
    });
});
