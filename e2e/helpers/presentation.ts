import { expect, type Browser, type BrowserContextOptions, type Locator, type Page } from '@playwright/test';
import { chooseNewScenario, signIn } from './auth';
import { failOnPageErrors, ONLINE_SERVICES } from './sandbox';

export interface Presentation {
    page: Page;
    dialog: Locator;
    link: string;
    errors: string[];
    openSettings: (tab?: RegExp) => Promise<void>;
    closeSettings: () => Promise<void>;
}

/** Signs in and starts a presentation. The settings stay open. */
export async function startPresentation(page: Page, password?: string): Promise<Presentation> {
    const errors = failOnPageErrors(page);
    await page.route(ONLINE_SERVICES, (route) => route.abort());
    await signIn(page);
    await chooseNewScenario(page);
    await page.getByRole('button', { name: /start presentation mode/i }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /generate (new )?code/i }).click();
    if (password) {
        await dialog.getByRole('button', { name: 'Password Protection' }).click();
        await dialog.getByLabel('Presentation password').fill(password);
        await dialog.getByRole('button', { name: 'Save Password' }).click();
        await expect(dialog.getByText('Password saved successfully.')).toBeVisible();
    }
    const link = await dialog.getByLabel('Audience share link').inputValue();
    await dialog.getByRole('button', { name: 'Start Presentation' }).click();

    return {
        page,
        dialog,
        link,
        errors,
        openSettings: async (tab) => {
            if (!await dialog.isVisible()) {
                await page.getByRole('button', { name: /currently presenting|waiting for viewers/i }).click();
            }
            if (tab) await dialog.getByRole('tab', { name: tab }).click();
        },
        closeSettings: () => dialog.getByRole('button', { name: 'Close presenter settings' }).click(),
    };
}

/** Opens the link in a browser of its own. */
export async function joinPresentation(
    browser: Browser,
    link: string,
    name: string,
    { password, ...options }: BrowserContextOptions & { password?: string } = {}
): Promise<Page> {
    const viewer = await (await browser.newContext(options)).newPage();
    await viewer.route(ONLINE_SERVICES, (route) => route.abort());
    await viewer.goto(link);
    await viewer.getByPlaceholder('Your name').fill(name);
    await viewer.getByRole('button', { name: 'Continue' }).click();
    if (password) {
        await viewer.getByPlaceholder('Enter password').fill(password);
        await viewer.getByRole('button', { name: 'Join Presentation' }).click();
    }
    await expect(viewer.locator('.maplibregl-canvas')).toBeVisible({ timeout: 30_000 });
    return viewer;
}

/** Closes the browsers of the audience, so that they don't slow down the next test. */
export async function closeOtherBrowsers(browser: Browser, page: Page): Promise<void> {
    await Promise.all(browser.contexts().filter((context) => context !== page.context()).map((context) => context.close()));
}
