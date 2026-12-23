import { describe, expect, it } from 'vitest';
import { compressScenarioJson, decompressScenarioJson } from './compression';

const scenario = { slides: Array.from({ length: 4000 }, (_, id) => ({ id, name: `Phase ${id} åäö`, note: String(Math.sin(id)) })) };

describe('scenario files', () => {
    it('survive being compressed and opened again', async () => {
        const compressed = await compressScenarioJson(scenario);

        expect(compressed.startsWith('COMPRESSED:')).toBe(true);
        expect(compressed.length).toBeLessThan(JSON.stringify(scenario).length);
        expect(await decompressScenarioJson(compressed)).toEqual(scenario);
    });

    it('are refused when they expand beyond the limit', async () => {
        const compressed = await compressScenarioJson(scenario);

        await expect(decompressScenarioJson(compressed, 5000)).rejects.toThrow('maximum allowed size');
    });

    it('are refused when they are damaged', async () => {
        const compressed = await compressScenarioJson(scenario);

        await expect(decompressScenarioJson(compressed.slice(0, 2000))).rejects.toThrow('Failed to decompress');
    });
});
