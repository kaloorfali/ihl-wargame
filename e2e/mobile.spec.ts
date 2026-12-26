import { expect, test } from '@playwright/test';
import { failOnPageErrors, importScenario, openSandbox, unitsOnMap } from './helpers/sandbox';
import { createLargeScenario } from './helpers/largeScenario.mjs';

test.describe('sandbox on a phone', () => {
    test('fits the screen and shows an imported scenario', async ({ page }) => {
        const errors = failOnPageErrors(page);
        await openSandbox(page);
        await importScenario(page, createLargeScenario({ units: 30, arrows: 10, zones: 5, annotations: 5 }));
        await expect(unitsOnMap(page)).toHaveCount(30);

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
        expect(errors).toEqual([]);
    });

    for (const [device, width, height] of [
        ['phone', 390, 844],
        ['phone held sideways', 844, 390],
        ['tablet', 820, 1180],
        ['tablet held sideways', 1024, 768],
    ] as const) {
        test(`places a unit by touch on a ${device}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await openSandbox(page);

            await page.getByRole('button', { name: /New Scenario/ }).tap();
            await page.getByRole('button', { name: 'Expand sandbox panel' }).tap();
            await page.locator('.ihl-unit-library-item').first().tap();
            // The menu gets out of the way, and the map says what a tap does.
            await expect(page.getByRole('button', { name: 'Expand sandbox panel' })).toBeVisible();
            await expect(page.getByText('Infantry: tap the map')).toBeVisible();

            await page.touchscreen.tap(width * 0.45, height * 0.5);
            await expect(unitsOnMap(page)).toHaveCount(1);

            await page.getByRole('button', { name: 'Stop using the tool' }).tap();
            await page.touchscreen.tap(width * 0.6, height * 0.4);
            await expect(unitsOnMap(page)).toHaveCount(1);

            for (const panel of ['intelligence panel', 'timeline']) {
                await page.getByRole('button', { name: `Expand ${panel}` }).tap();
                await page.getByRole('button', { name: `Collapse ${panel}` }).tap();
            }
            expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
        });
    }

    test('a menu on its way out does not take a tap on the map', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await openSandbox(page);
        await page.getByRole('button', { name: /New Scenario/ }).tap();
        await page.getByRole('button', { name: 'Expand sandbox panel' }).tap();
        await page.locator('.ihl-unit-library-item').first().scrollIntoViewIfNeeded();
        await page.addStyleTag({ content: '#sandbox-panel { transition: none } div:has(> #sandbox-panel) { transition-duration: 20s !important }' });
        await page.locator('.ihl-unit-library-item').first().tap();
        await expect(page.getByText('Infantry: tap the map')).toBeVisible();

        await page.touchscreen.tap(175, 422);
        await expect(unitsOnMap(page)).toHaveCount(1);
    });

    test('shows the public pages without sideways scrolling', async ({ page }) => {
        for (const path of ['/learn', '/about', '/blog', '/auth', '/view']) {
            await page.goto(path);
            await expect(page.locator('body')).not.toBeEmpty();
            expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
        }
    });
});
