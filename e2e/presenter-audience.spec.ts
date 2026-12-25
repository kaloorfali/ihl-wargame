import { expect, test, type Page } from '@playwright/test';
import { closeOtherBrowsers, joinPresentation, startPresentation, type Presentation } from './helpers/presentation';
import { failOnPageErrors, placeUnit, unitsOnMap } from './helpers/sandbox';

const turnOn = async ({ dialog }: Presentation, label: string) => {
    const toggle = dialog.getByRole('button', { name: label, exact: true });
    if (await toggle.getAttribute('aria-pressed') !== 'true') await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
};
const turnOff = async ({ dialog }: Presentation, label: string) => {
    const toggle = dialog.getByRole('button', { name: label, exact: true });
    if (await toggle.getAttribute('aria-pressed') === 'true') await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
};
// Arrows, rulers and areas are drawn as SVG over the map.
const shapesOnMap = (page: Page) => page.locator('[data-map-document-version] svg:not(.lucide) :is(path, line, circle, polygon, polyline, rect)');
const turnOffAgain = async (host: Presentation) => {
    await host.openSettings(/view/i);
    await turnOff(host, 'Add zones');
};
const marksOnMap = (page: Page, sign: string) => page.locator('div.cursor-pointer.rounded-full').filter({ hasText: new RegExp(`^${sign}$`) });

test.describe('what the audience sees and does', () => {
    test.setTimeout(110_000);
    test.afterEach(({ browser, page }) => closeOtherBrowsers(browser, page));

    test('a question gets an answer, and marks can be cleared', async ({ page, browser }) => {
        const host = await startPresentation(page);
        await host.openSettings(/annotations|marks/i);
        await turnOn(host, 'Enable Viewer Annotations');
        await host.dialog.getByRole('button', { name: 'Everyone', exact: true }).click();
        await host.closeSettings();
        const [ann, bo] = await Promise.all(['Ann', 'Bo'].map((name) => joinPresentation(browser, host.link, name)));

        await ann.getByTitle('Mark a question').click();
        await ann.mouse.click(500, 300);
        await ann.getByPlaceholder(/Type your question here/).fill('Is this a hospital?');
        await ann.getByRole('button', { name: 'Place Mark' }).click();
        await expect(marksOnMap(bo, '\\?')).toHaveCount(1);

        await marksOnMap(page, '\\?').click();
        await expect(page.getByText('Is this a hospital?').first()).toBeVisible();
        await page.getByPlaceholder('Type your answer...').fill('Yes, and it is marked.');
        await page.getByRole('button', { name: 'Submit', exact: true }).click();
        await marksOnMap(ann, '\\?').click();
        await expect(ann.getByText('Yes, and it is marked.')).toBeVisible();

        await bo.getByTitle('Mark a point').click();
        await bo.mouse.click(700, 420);
        await expect(marksOnMap(ann, 'M')).toHaveCount(1);
        await host.openSettings(/annotations|marks/i);
        await host.dialog.getByRole('button', { name: /Clear All Marks \(2\)/ }).click();
        await expect(marksOnMap(ann, 'M')).toHaveCount(0);
        await expect(marksOnMap(bo, '\\?')).toHaveCount(0);
        expect(host.errors).toEqual([]);
    });

    test('follows units, phases, the pointer and what the presenter shows', async ({ page, browser }) => {
        const host = await startPresentation(page);
        await host.openSettings(/pointer/i);
        await turnOn(host, 'Enable Mouse Pointer');
        await host.closeSettings();
        const viewer = await joinPresentation(browser, host.link, 'Ann');
        const errors = failOnPageErrors(viewer);

        await placeUnit(page, 640, 300);
        await page.keyboard.press('Escape');
        await expect(unitsOnMap(viewer)).toHaveCount(1);
        const before = (await unitsOnMap(viewer).first().boundingBox())!;
        await page.keyboard.press('v');
        await page.mouse.move(640, 300);
        await page.mouse.down();
        await page.mouse.move(720, 340, { steps: 5 });
        await page.mouse.up();
        await expect.poll(async () => (await unitsOnMap(viewer).first().boundingBox())!.x - before.x).toBeGreaterThan(20);
        await expect(viewer.locator('[data-presenter-pointer-style]')).toBeVisible();

        await page.getByRole('button', { name: 'Add Phase' }).click();
        await expect(unitsOnMap(viewer)).toHaveCount(0);
        await page.getByLabel(/, phase 1$/).click();
        await expect(unitsOnMap(viewer)).toHaveCount(1);
        await page.keyboard.press('Control+z');

        await host.openSettings(/view/i);
        await turnOn(host, 'Timeline');
        await expect(viewer.getByLabel(/(collapse|expand) timeline/i)).toBeVisible();
        await turnOff(host, 'Timeline');
        await expect(viewer.getByLabel(/(collapse|expand) timeline/i)).toBeHidden();
        await turnOff(host, 'Audience tools');
        await expect(viewer.getByTitle('Chat')).toBeHidden();
        await turnOn(host, 'Audience tools');
        await expect(viewer.getByTitle('Chat')).toBeVisible();
        expect([...host.errors, ...errors]).toEqual([]);
    });

    test('lets viewers place units only when that is allowed', async ({ page, browser }) => {
        const host = await startPresentation(page);
        const viewer = await joinPresentation(browser, host.link, 'Ann');
        await expect(viewer.getByRole('option').filter({ hasText: /infantry/i })).toHaveCount(0);

        await host.openSettings(/view/i);
        await turnOn(host, 'Toolbar');
        await turnOn(host, 'Place units');
        const expand = viewer.getByLabel('Expand sandbox panel');
        if (await expand.isVisible()) await expand.click();
        await viewer.getByRole('option').filter({ hasText: /infantry/i }).first().click();
        await viewer.mouse.click(700, 300);
        await expect(unitsOnMap(viewer)).toHaveCount(1);
        await expect(unitsOnMap(page)).toHaveCount(1);

        // The same goes for the drawing tools.
        for (const [permission, tool] of [['Draw arrows', 'Move'], ['Add zones', 'Area'], ['Measure distance', 'Measure']]) {
            const button = viewer.getByRole('button', { name: new RegExp(`^${tool} tool`) });
            await expect(button).toBeDisabled();
            await turnOn(host, permission);
            await expect(button).toBeEnabled();
        }
        await host.closeSettings();
        for (const [tool, y] of [['Move', 200], ['Measure', 300], ['Area', 400]] as const) {
            const [here, there] = [await shapesOnMap(viewer).count(), await shapesOnMap(page).count()];
            await viewer.getByRole('button', { name: new RegExp(`^${tool} tool`) }).click();
            await viewer.mouse.click(450, y);
            await viewer.mouse.click(520, y + 30);
            await expect.poll(() => shapesOnMap(viewer).count()).toBeGreaterThan(here);
            await expect.poll(() => shapesOnMap(page).count()).toBeGreaterThan(there);
        }

        await turnOffAgain(host);
        await expect(viewer.getByRole('button', { name: /^Area tool/ })).toBeDisabled();
    });

    test('shows who takes part and where they point', async ({ page, browser }) => {
        const host = await startPresentation(page);
        await host.openSettings(/pointer/i);
        await turnOn(host, 'Show participant cursors');
        await host.dialog.getByRole('button', { name: 'Everyone', exact: true }).first().click();
        await host.closeSettings();
        const [ann, bo] = await Promise.all(['Ann', 'Bo'].map((name) => joinPresentation(browser, host.link, name)));
        await expect(async () => {
            await ann.mouse.move(500 + Math.random() * 40, 300);
            await expect(page.locator('[data-participant-cursor]')).toHaveText('Ann', { timeout: 1_000 });
            await expect(bo.locator('[data-participant-cursor]')).toHaveText('Ann', { timeout: 1_000 });
        }).toPass({ timeout: 20_000 });

        await page.getByRole('button', { name: /Open connected viewers/ }).click();
        const list = page.getByRole('dialog', { name: 'Connected viewers' }).or(page.getByLabel('Connected viewers', { exact: true })).first();
        await expect(list.getByText('Ann')).toBeVisible();
        await expect(list.getByText('Bo')).toBeVisible();
        await bo.context().close();
        await expect(list.getByText('Bo')).toBeHidden();
    });

    test('keeps a message to the presenter from other viewers', async ({ page, browser }) => {
        const host = await startPresentation(page);
        await host.closeSettings();
        const [ann, bo] = await Promise.all(['Ann', 'Bo'].map((name) => joinPresentation(browser, host.link, name)));
        const say = async (from: Page, text: string) => {
            await from.getByLabel('Chat message', { exact: true }).fill(text);
            await from.getByLabel('Send message').click();
        };
        await ann.getByTitle('Chat').click();
        await bo.getByTitle('Chat').click();
        await page.getByRole('button', { name: /Open presenter chat/ }).click();

        await say(ann, 'Hello everyone');
        await expect(bo.getByText('Hello everyone')).toBeVisible();
        await say(page, 'Welcome');
        await expect(ann.getByText('Welcome')).toBeVisible();

        await ann.getByLabel('Visibility: All').click();
        await ann.getByRole('menuitem', { name: 'Presenter Only' }).click();
        await say(ann, 'Only for you');
        await expect(page.getByText('Only for you')).toBeVisible();
        await expect(ann.getByText('Only for you')).toBeVisible();
        await expect(bo.getByText('Only for you')).toHaveCount(0);

        await page.getByLabel('Clear all chat messages').click();
        const confirm = page.getByRole('button', { name: /^clear/i }).last();
        if (await confirm.isVisible()) await confirm.click();
        await expect(bo.getByText('Hello everyone')).toBeHidden();
    });

    test('shares a place only after the viewer agrees', async ({ page, browser }) => {
        const host = await startPresentation(page);
        const viewer = await joinPresentation(browser, host.link, 'Ann', {
            geolocation: { latitude: 0, longitude: 0 },
            permissions: ['geolocation'],
        });
        await host.openSettings(/pointer/i);
        await host.dialog.getByRole('button', { name: 'Request audience locations' }).click();
        await expect(page.locator('[data-participant-location]')).toHaveCount(0);
        await viewer.getByRole('button', { name: 'Share', exact: true }).click();
        await expect(host.dialog.getByText('1 sharing')).toBeVisible();
        await viewer.getByRole('button', { name: 'Stop', exact: true }).click();
        await expect(host.dialog.getByText('0 sharing')).toBeVisible();
    });
});

test.describe('getting in and staying in', () => {
    test.setTimeout(110_000);
    test.afterEach(({ browser, page }) => closeOtherBrowsers(browser, page));

    test('needs the right password, and a new one shuts out those with the old', async ({ page, browser }) => {
        const host = await startPresentation(page, 'training-room');
        const viewer = await joinPresentation(browser, host.link, 'Ann', { password: 'training-room' });
        await placeUnit(page, 640, 300).catch(() => undefined);

        const stranger = await (await browser.newContext()).newPage();
        await stranger.goto(host.link);
        await stranger.getByPlaceholder('Your name').fill('Eve');
        await stranger.getByRole('button', { name: 'Continue' }).click();
        await stranger.getByPlaceholder('Enter password').fill('wrong-guess');
        await stranger.getByRole('button', { name: 'Join Presentation' }).click();
        await expect(stranger.getByText(/(invalid|wrong|incorrect) password/i)).toBeVisible();

        await host.openSettings();
        await host.dialog.getByLabel('Presentation password').fill('another-room');
        await host.dialog.getByRole('button', { name: /(save|update) password/i }).click();
        await expect(viewer.getByPlaceholder('Enter password')).toBeVisible({ timeout: 20_000 });
        await viewer.getByPlaceholder('Enter password').fill('another-room');
        await viewer.getByRole('button', { name: 'Join Presentation' }).click();
        await expect(viewer.locator('.maplibregl-canvas')).toBeVisible();
    });

    test('starts by itself when the connection is slow', async ({ page, browser }) => {
        await page.route('**/api/presentations/*', async (route) => {
            if (route.request().method() === 'GET') await new Promise((resolve) => setTimeout(resolve, 5_000));
            await route.continue();
        });
        // The Cloudflare edition connects with a WebSocket instead.
        await page.routeWebSocket('**/api/presentations/*', async (socket) => {
            await new Promise((resolve) => setTimeout(resolve, 5_000));
            socket.connectToServer();
        });
        const host = await startPresentation(page);
        await expect(host.dialog.getByText('Starting...')).toBeVisible();
        await expect(host.dialog.getByRole('button', { name: 'End Presentation' })).toBeVisible({ timeout: 20_000 });
        await joinPresentation(browser, host.link, 'Ann');
        expect(host.errors).toEqual([]);
    });

    test('catches up after a lost connection and after the presenter reloads', async ({ page, browser }) => {
        const host = await startPresentation(page);
        await host.closeSettings();
        const viewer = await joinPresentation(browser, host.link, 'Ann');
        await placeUnit(page, 640, 300);
        await expect(unitsOnMap(viewer)).toHaveCount(1);

        await viewer.reload();
        await expect(unitsOnMap(viewer)).toHaveCount(1, { timeout: 30_000 });
        await placeUnit(page, 740, 340);
        await expect(unitsOnMap(viewer)).toHaveCount(2);

        await page.reload();
        await page.getByRole('button', { name: /^Continue/ }).click();
        await expect(unitsOnMap(page)).toHaveCount(2);
        await page.getByRole('button', { name: /start presentation mode/i }).click();
        await page.getByRole('button', { name: 'Reconnect to Previous Session' }).click();
        const start = page.getByRole('dialog').getByRole('button', { name: 'Start Presentation' });
        const end = page.getByRole('dialog').getByRole('button', { name: 'End Presentation' });
        await expect(start.or(end)).toBeVisible();
        if (await start.isVisible()) await start.click();
        await expect(end).toBeVisible();
        await page.getByRole('button', { name: 'Close presenter settings' }).click();
        await placeUnit(page, 600, 260);
        await expect(unitsOnMap(viewer)).toHaveCount(3, { timeout: 30_000 });
    });
});
