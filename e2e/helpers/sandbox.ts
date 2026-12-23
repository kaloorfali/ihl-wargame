import { expect, type Locator, type Page } from '@playwright/test';

/** Map services are never contacted, so results don't depend on the network. */
export const ONLINE_SERVICES = /cartocdn|openstreetmap|arcgisonline|openfreemap|opentopomap|mapterhorn|elevation-tiles|overpass|nominatim/;

export const failOnPageErrors = (page: Page): string[] => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    return errors;
};

export async function openSandbox(page: Page): Promise<void> {
    await page.route(ONLINE_SERVICES, (route) => route.abort());
    // With accounts turned on, only a visitor who has chosen to be a guest gets in directly.
    await page.addInitScript(() => localStorage.setItem('ihl-guest-mode', 'true'));
    await page.goto('/sandbox');
    await expect(page.getByRole('heading', { name: 'Welcome to IHL Sandbox' })).toBeVisible({ timeout: 60_000 });
}

export async function startNewScenario(page: Page): Promise<void> {
    await openSandbox(page);
    await page.getByRole('button', { name: /new scenario/i }).click();
    await expect(page.getByRole('heading', { name: 'Welcome to IHL Sandbox' })).toBeHidden();
    await expect(page.locator('[data-map-engine]')).toBeVisible();
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();
}

export const unitsOnMap = (page: Page): Locator => page.locator('div[data-drag-unit-id]');

export async function placeUnit(page: Page, x: number, y: number): Promise<void> {
    const library = page.getByRole('navigation', { name: 'Sandbox toolbar' });
    await library.getByRole('option').filter({ hasText: /infantry/i }).first().click();
    await page.mouse.click(x, y);
}

export async function importScenario(page: Page, scenario: unknown, name = 'scenario.json'): Promise<void> {
    await page.locator('input[type=file][accept*=".json"]').first().setInputFiles({
        name,
        mimeType: 'application/json',
        buffer: Buffer.isBuffer(scenario) ? scenario : Buffer.from(JSON.stringify(scenario)),
    });
    await expect(page.getByRole('heading', { name: 'Welcome to IHL Sandbox' })).toBeHidden();
}
