import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { createLargeScenario } from './helpers/largeScenario.mjs';
import { failOnPageErrors, importScenario, openSandbox, placeUnit, startNewScenario, unitsOnMap } from './helpers/sandbox';

const GUEST_COPY = 'ihl_guest_scenario_v1';

test.describe('nothing a user has made is lost', () => {
    test('opens the good parts of a damaged file', async ({ page }) => {
        const errors = failOnPageErrors(page);
        await openSandbox(page);
        const scenario = createLargeScenario();
        const [phase] = scenario.slides;
        phase.state.units = phase.state.units.slice(0, 5);
        (phase.state.units[2] as { position: unknown }).position = 'nowhere';
        await importScenario(page, scenario);

        await expect(unitsOnMap(page)).toHaveCount(4);
        await expect(page.getByText(/1 damaged item was left out/)).toBeVisible();
        expect(errors).toEqual([]);
    });

    test('keeps a saved copy that cannot be opened until it is downloaded', async ({ page }) => {
        await page.addInitScript(([key]) => {
            if (sessionStorage.getItem('damaged')) return;
            sessionStorage.setItem('damaged', 'yes');
            localStorage.setItem(key, '{"slides": [damaged');
        }, [GUEST_COPY]);
        await openSandbox(page);
        const question = page.getByRole('heading', { name: 'Your last session could not be opened' });
        await expect(question).toBeVisible();
        await page.getByRole('button', { name: 'Not Now' }).click();

        await page.reload();
        await expect(question).toBeVisible();
        const download = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Download', exact: true }).click();
        expect(await readFile(await (await download).path(), 'utf8')).toContain('[damaged');

        await page.reload();
        await expect(page.getByRole('heading', { name: 'Welcome to IHL Sandbox' })).toBeVisible();
        await expect(question).toBeHidden();
    });

    test('does not undo back into the scenario that was open before', async ({ page }) => {
        await startNewScenario(page);
        await placeUnit(page, 640, 320);
        await page.keyboard.press('Escape');
        await expect(unitsOnMap(page)).toHaveCount(1);
        const scenario = createLargeScenario();
        scenario.slides[0].state.units = scenario.slides[0].state.units.slice(0, 3);
        await importScenario(page, scenario);
        await page.getByRole('button', { name: 'Discard & Import' }).click();
        await expect(unitsOnMap(page)).toHaveCount(3);

        await page.keyboard.press('Control+z');
        await page.waitForTimeout(300);
        await expect(unitsOnMap(page)).toHaveCount(3);
    });

    test('moves a unit as far as the pointer, wherever it is grabbed', async ({ page }) => {
        await startNewScenario(page);
        await placeUnit(page, 640, 320);
        await page.keyboard.press('Escape');
        await page.keyboard.press('v');
        const unit = unitsOnMap(page).first();
        const before = (await unit.boundingBox())!;
        const grab = { x: before.x + before.width / 2 + 9, y: before.y + before.height / 2 + 5 };
        await page.mouse.move(grab.x, grab.y);
        await page.mouse.down();
        await page.mouse.move(grab.x + 60, grab.y + 40, { steps: 5 });
        await page.mouse.up();
        await page.waitForTimeout(400);

        const after = (await unit.boundingBox())!;
        expect(Math.abs(after.x - before.x - 60)).toBeLessThan(3);
        expect(Math.abs(after.y - before.y - 40)).toBeLessThan(3);
    });

    test('asks before unrecorded changes in the event timeline are dropped', async ({ page }) => {
        const errors = failOnPageErrors(page);
        await startNewScenario(page);
        await page.getByTitle('Event timeline').click();
        await placeUnit(page, 640, 300);
        await page.keyboard.press('Escape');
        await expect(unitsOnMap(page)).toHaveCount(1);

        await page.getByTitle('Phase deck timeline').click();
        const question = page.getByRole('heading', { name: 'Changes Not Recorded' });
        await expect(question).toBeVisible();
        await page.getByRole('button', { name: 'Cancel' }).click();
        await expect(unitsOnMap(page)).toHaveCount(1);

        await page.getByRole('button', { name: /record/i }).first().click();
        await page.getByTitle('Phase deck timeline').click();
        await expect(question).toBeHidden();
        expect(errors).toEqual([]);
    });

    test('offers to continue where the last visit ended', async ({ page }) => {
        await startNewScenario(page);
        await placeUnit(page, 640, 320);
        await page.keyboard.press('Escape');
        await expect(unitsOnMap(page)).toHaveCount(1);
        // Saved when the page is left, without waiting for the usual moment.
        await page.reload();
        await page.getByRole('button', { name: /^Continue/ }).click();
        await expect(unitsOnMap(page)).toHaveCount(1);

        await page.reload();
        await page.getByRole('button', { name: /new scenario/i }).click();
        await page.getByRole('button', { name: 'Cancel' }).click();
        await page.getByRole('button', { name: /new scenario/i }).click();
        await page.getByRole('button', { name: 'Discard & New' }).click();
        await expect(unitsOnMap(page)).toHaveCount(0);
        await page.reload();
        await expect(page.getByRole('button', { name: /new scenario/i })).toBeVisible();
        await expect(page.getByRole('button', { name: /^Continue/ })).toBeHidden();
    });
});
