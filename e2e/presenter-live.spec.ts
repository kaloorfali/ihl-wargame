import { expect, test, type Page } from '@playwright/test';
import { chooseNewScenario, hasE2EAuth, signIn } from './helpers/auth';
import { failOnPageErrors, ONLINE_SERVICES, unitsOnMap } from './helpers/sandbox';

const joinAs = async (page: Page, url: string, name: string, password: string) => {
    await page.route(ONLINE_SERVICES, (route) => route.abort());
    await page.goto(url);
    await page.getByPlaceholder('Your name').fill(name);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByPlaceholder('Enter password').fill(password);
    await page.getByRole('button', { name: 'Join Presentation' }).click();
    await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 30_000 });
};

test.describe('presentation with an audience', () => {
    test.skip(!hasE2EAuth, 'Requires E2E_AUTH_EMAIL and E2E_AUTH_PASSWORD.');

    test('shares the scenario, chat, teams and polls with a viewer until it ends', async ({ page, browser }) => {
        test.setTimeout(120_000);
        const errors = failOnPageErrors(page);
        await signIn(page);
        await chooseNewScenario(page);
        const library = page.getByRole('navigation', { name: 'Sandbox toolbar' });
        const place = async (x: number, y: number) => {
            await library.getByRole('option').filter({ hasText: /infantry/i }).first().click();
            await page.mouse.click(x, y);
        };
        await place(640, 300);
        await expect(unitsOnMap(page)).toHaveCount(1);

        await page.getByRole('button', { name: /start presentation mode/i }).click();
        const dialog = page.getByRole('dialog');
        await dialog.getByRole('button', { name: /generate (new )?code/i }).click();
        await dialog.getByRole('button', { name: 'Password Protection' }).click();
        await dialog.getByLabel('Presentation password').fill('training-room');
        await dialog.getByRole('button', { name: 'Save Password' }).click();
        await expect(dialog.getByText('Password saved successfully.')).toBeVisible();
        const link = await dialog.getByLabel('Audience share link').inputValue();
        await dialog.getByRole('tab', { name: /teams/i }).click();
        await dialog.getByText('Enable Teams').locator('..').getByRole('button').click();
        await dialog.getByText('Auto-assign viewers to teams').locator('..').getByRole('button').click();
        await dialog.getByRole('button', { name: 'Presets' }).click();
        await dialog.getByRole('button', { name: /alpha/i }).first().click();
        await dialog.getByRole('button', { name: 'Start Presentation' }).click();
        await dialog.getByRole('button', { name: 'Close presenter settings' }).click();

        const viewer = await (await browser.newContext()).newPage();
        const viewerErrors = failOnPageErrors(viewer);
        await joinAs(viewer, link, 'Viewer One', 'training-room');
        await expect(unitsOnMap(viewer)).toHaveCount(1);
        await viewer.getByRole('button', { name: /bravo/i }).click();

        await place(760, 380);
        await expect(unitsOnMap(viewer)).toHaveCount(2);

        await viewer.getByTitle('Chat').click();
        await viewer.getByLabel('Chat message').fill('Is the school in use?');
        await viewer.getByLabel('Send message').click();
        await page.getByRole('button', { name: 'Open presenter chat' }).click();
        await expect(page.getByText('Is the school in use?')).toBeVisible();
        await page.getByRole('button', { name: 'Close chat' }).click();
        await viewer.getByTitle('Chat').click();

        await page.getByRole('button', { name: /currently presenting/i }).click();
        await dialog.getByRole('tab', { name: /polls/i }).click();
        await dialog.getByRole('button', { name: 'Add Poll' }).click();
        await page.getByPlaceholder('Is this airstrike proportional under IHL?').fill('May this building be attacked?');
        await page.getByPlaceholder('Option 1').fill('Yes');
        await page.getByPlaceholder('Option 2').fill('No');
        await page.getByRole('button', { name: 'Add Poll' }).last().click();
        await dialog.getByTitle('Activate poll').click();
        await viewer.getByRole('button', { name: /No$/ }).click();
        await viewer.getByRole('button', { name: 'Submit Vote' }).click();
        await expect(viewer.getByText('Vote Submitted')).toBeVisible();
        await expect(dialog.getByText(/\b1 (vote|response)/).first()).toBeVisible();

        page.on('dialog', (confirm) => void confirm.accept());
        await dialog.getByRole('button', { name: 'End Presentation' }).click();
        await expect(viewer.getByRole('heading', { name: 'Presentation Ended' })).toBeVisible();
        expect([...errors, ...viewerErrors]).toEqual([]);
    });
});
