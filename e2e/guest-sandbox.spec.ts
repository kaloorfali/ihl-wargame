import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { createLargeScenario } from './helpers/largeScenario.mjs';
import { failOnPageErrors, importScenario, openSandbox, placeUnit, startNewScenario, unitsOnMap } from './helpers/sandbox';

test.describe('sandbox without an account', () => {
    test('places, undoes, redoes and deletes a unit', async ({ page }) => {
        const errors = failOnPageErrors(page);
        await startNewScenario(page);

        await placeUnit(page, 640, 320);
        await expect(unitsOnMap(page)).toHaveCount(1);

        await page.keyboard.press('Escape');
        await page.keyboard.press('Control+z');
        await expect(unitsOnMap(page)).toHaveCount(0);
        await page.keyboard.press('Control+Shift+z');
        await expect(unitsOnMap(page)).toHaveCount(1);

        await unitsOnMap(page).first().click();
        await page.keyboard.press('Delete');
        await expect(unitsOnMap(page)).toHaveCount(0);
        expect(errors).toEqual([]);
    });

    test('keeps units on their place while the map is dragged', async ({ page }) => {
        await startNewScenario(page);
        await placeUnit(page, 640, 320);
        await page.keyboard.press('Escape');
        await page.keyboard.press('v');
        const before = await unitsOnMap(page).first().boundingBox();

        await page.mouse.move(700, 420);
        await page.mouse.down();
        await page.mouse.move(760, 450, { steps: 6 });
        await page.waitForTimeout(100);
        const during = await unitsOnMap(page).first().boundingBox();
        expect(during!.x - before!.x).toBeGreaterThan(40);
        await page.mouse.move(760, 450);
        await page.waitForTimeout(300);
        await page.mouse.up();
        await page.waitForTimeout(500);

        const after = await unitsOnMap(page).first().boundingBox();
        expect(after!.x).toBeCloseTo(during!.x, 0);
        expect(after!.y).toBeCloseTo(during!.y, 0);
    });

    test('draws, copies, moves and erases on the map', async ({ page }) => {
        const errors = failOnPageErrors(page);
        const savedCounts = () => page.evaluate(() => {
            const state = JSON.parse(localStorage.getItem('ihl_guest_scenario_v1') ?? '{}').slides?.[0]?.state ?? {};
            return ['arrows', 'rulers', 'zones', 'units'].map((kind) => state[kind]?.length ?? 0);
        });
        const useTool = (name: string) => page.getByRole('button', { name: new RegExp(`^${name} tool`) }).click();
        await startNewScenario(page);

        await useTool('Move');
        await page.mouse.click(450, 200);
        await page.mouse.click(560, 240);
        await expect.poll(savedCounts).toEqual([1, 0, 0, 0]);
        await useTool('Measure');
        await page.mouse.click(450, 300);
        await page.mouse.click(560, 330);
        await expect.poll(savedCounts).toEqual([1, 1, 0, 0]);
        await useTool('Area');
        await page.mouse.click(800, 200);
        await page.mouse.click(830, 220);
        await expect.poll(savedCounts).toEqual([1, 1, 1, 0]);

        await useTool('Select');
        await placeUnit(page, 520, 420);
        await useTool('Select');
        await unitsOnMap(page).first().click();
        await page.keyboard.press('Control+c');
        await page.keyboard.press('Control+v');
        await expect(unitsOnMap(page)).toHaveCount(2);

        // The copy lands to the right, so the unit being moved is always the leftmost one.
        const leftmost = async () => Math.min(...(await unitsOnMap(page).all().then((units) => (
            Promise.all(units.map((unit) => unit.boundingBox()))
        ))).map((box) => box!.x));
        const before = await leftmost();
        await page.mouse.move(520, 420);
        await page.mouse.down();
        await page.mouse.move(460, 400, { steps: 6 });
        await page.mouse.up();
        await expect.poll(async () => await leftmost() - before).toBeLessThan(-40);

        await useTool('Erase');
        await page.mouse.click(460, 400);
        await expect(unitsOnMap(page)).toHaveCount(1);
        await expect.poll(savedCounts).toEqual([1, 1, 1, 1]);
        expect(errors).toEqual([]);
    });

    test('restores the scenario after a reload', async ({ page }) => {
        await startNewScenario(page);
        await placeUnit(page, 640, 320);
        await expect(unitsOnMap(page)).toHaveCount(1);
        await expect.poll(() => page.evaluate(() => (
            JSON.parse(localStorage.getItem('ihl_guest_scenario_v1') ?? '{}').slides?.[0]?.state.units.length
        ))).toBe(1);

        await page.reload();
        await expect(unitsOnMap(page)).toHaveCount(1, { timeout: 60_000 });
    });

    test('saves on this device from the File menu, without copies of the default units', async ({ page }) => {
        await startNewScenario(page);
        await placeUnit(page, 640, 320);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'File menu' }).or(page.getByRole('button', { name: 'File', exact: true })).first().click();
        await page.getByRole('menuitem', { name: 'Save on This Device' }).click();
        await expect(page.getByText('Saved on this device.')).toBeVisible();

        const saved = await page.evaluate(() => localStorage.getItem('ihl_guest_scenario_v1') ?? '');
        expect(JSON.parse(saved).slides[0].state.units).toHaveLength(1);
        expect(saved.length).toBeLessThan(8_000);
        await page.reload();
        await expect(unitsOnMap(page)).toHaveCount(1, { timeout: 60_000 });
        await expect(page.getByRole('navigation', { name: 'Sandbox toolbar' }).getByRole('option').filter({ hasText: /infantry/i }).first()).toBeVisible();
    });

    test('exports a scenario that can be imported again', async ({ page, browser }) => {
        await startNewScenario(page);
        await placeUnit(page, 640, 320);
        await page.keyboard.press('Escape');

        await page.getByRole('button', { name: 'File menu' }).or(page.getByRole('button', { name: 'File', exact: true })).first().click();
        await page.getByRole('menuitem', { name: 'Export Scenario' }).click();
        const download = page.waitForEvent('download');
        await page.getByRole('dialog', { name: 'Export Scenario' }).getByRole('button', { name: 'Export', exact: true }).click();
        const file = await readFile(await (await download).path());
        expect(file.toString('utf8', 0, 11)).toBe('COMPRESSED:');

        // Someone else opens the file in their own browser.
        const other = await browser.newContext();
        const otherPage = await other.newPage();
        await openSandbox(otherPage);
        await importScenario(otherPage, file, 'scenario.wargame');
        await expect(unitsOnMap(otherPage)).toHaveCount(1);
        await other.close();
    });

    test('adds a phase and moves between phases', async ({ page }) => {
        await startNewScenario(page);
        await placeUnit(page, 640, 320);

        await page.getByRole('button', { name: 'Add Phase' }).click();
        await expect(page.getByLabel(/, phase 2$/)).toBeVisible();
        await page.getByLabel(/, phase 1$/).click();
        await expect(unitsOnMap(page)).toHaveCount(1);
    });

    test('opens a scenario with 500 units', async ({ page }) => {
        const errors = failOnPageErrors(page);
        await openSandbox(page);
        await importScenario(page, createLargeScenario());
        await expect(unitsOnMap(page)).toHaveCount(500);
        expect(errors).toEqual([]);
    });

    test('shows where a scenario without a saved view takes place', async ({ page }) => {
        await openSandbox(page);
        const scenario = createLargeScenario();
        const [phase] = scenario.slides;
        delete phase.camera;
        phase.state.units = phase.state.units.slice(0, 2);
        phase.state.units[0].position = { lat: 59.86, lng: 17.63 };
        phase.state.units[1].position = { lat: 59.86, lng: 17.65 };
        Object.assign(phase.state, { arrows: [], zones: [], buildingClassifications: [] });
        await importScenario(page, scenario);

        await expect(unitsOnMap(page)).toHaveCount(2);
        await expect.poll(async () => {
            const [left, right] = await Promise.all([0, 1].map((index) => unitsOnMap(page).nth(index).boundingBox()));
            return Math.abs(right!.x - left!.x);
        }).toBeGreaterThan(200);
    });

    test('opens the learn panel and the AI connection guide', async ({ page }) => {
        await startNewScenario(page);
        await page.getByRole('button', { name: 'Open IHL Advisor' }).click();
        await expect(page.getByRole('button', { name: 'Close IHL Advisor panel' })).toBeVisible();
        await page.getByRole('button', { name: /connect ai/i }).first().click();
        await expect(page.getByRole('dialog', { name: 'Connect AI Assistant' })).toBeVisible();
    });
});
