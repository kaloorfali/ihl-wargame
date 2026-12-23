#!/usr/bin/env node
/**
 * Measures start-up size and how smoothly the map moves with a large scenario.
 *
 *   npm run build && npm start -- -p 6102
 *   node scripts/measure-map.mjs http://localhost:6102
 *
 * The numbers depend on the computer. Compare two versions on the same one.
 */
import { chromium } from '@playwright/test';
import { START_VIEW, createLargeScenario } from '../e2e/helpers/largeScenario.mjs';

const baseUrl = process.argv[2] ?? 'http://localhost:6102';
const units = Number(process.argv[3] ?? 500);

const browser = await chromium.launch({ executablePath: process.env.E2E_BROWSER_PATH, channel: process.env.E2E_BROWSER_PATH ? undefined : 'chromium', args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=default'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const scripts = new Map();
page.on('response', async (response) => {
    if (!response.url().startsWith(baseUrl) || !/\.js(\?|$)/.test(response.url())) return;
    const sizes = await response.request().sizes().catch(() => null);
    if (sizes) scripts.set(response.url(), sizes.responseBodySize);
});
// The same empty background every time, whatever the network does. LIVE_MAP=1 uses the real one.
if (!process.env.LIVE_MAP) {
    await page.route(/cartocdn|openstreetmap|arcgisonline|openfreemap|opentopomap|mapterhorn|elevation-tiles/, (route) => (
        route.request().url().includes('/styles/')
            ? route.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#111827' } }] } })
            : route.abort()
    ));
}
await page.addInitScript(() => localStorage.setItem('ihl-guest-mode', 'true'));

const openedAt = Date.now();
await page.goto(`${baseUrl}/sandbox`);
const newScenario = page.getByRole('button', { name: /new scenario/i }).first();
await newScenario.waitFor({ timeout: 60_000 });
const readyMs = Date.now() - openedAt;
await page.waitForTimeout(2000);
const startupKb = Math.round([...scripts.values()].reduce((sum, size) => sum + size, 0) / 1024);

await page.locator('input[type=file][accept*=".json"]').first().setInputFiles({
    name: 'large.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(createLargeScenario({ units, area: START_VIEW }))),
});
await newScenario.waitFor({ state: 'detached', timeout: 30_000 });
await page.waitForTimeout(3000);

const record = async (action) => {
    await page.evaluate(() => {
        const frames = [];
        let last = performance.now();
        const longTasks = [];
        const observer = new PerformanceObserver((entries) => longTasks.push(...entries.getEntries().map((entry) => entry.duration)));
        observer.observe({ entryTypes: ['longtask'] });
        const tick = (now) => {
            frames.push(now - last);
            last = now;
            window.__measure.handle = requestAnimationFrame(tick);
        };
        window.__measure = { frames, longTasks, observer, handle: requestAnimationFrame(tick) };
    });
    await action();
    return page.evaluate(() => {
        const { frames, longTasks, observer, handle } = window.__measure;
        cancelAnimationFrame(handle);
        observer.disconnect();
        const sorted = frames.slice(1).sort((a, b) => a - b);
        const total = sorted.reduce((sum, value) => sum + value, 0);
        return {
            fps: Math.round((sorted.length / total) * 1000),
            medianMs: Math.round(sorted[Math.floor(sorted.length / 2)]),
            p95Ms: Math.round(sorted[Math.floor(sorted.length * 0.95)]),
            blockedMs: Math.round(longTasks.reduce((sum, value) => sum + value, 0)),
        };
    });
};

const pan = await record(async () => {
    await page.mouse.move(720, 420);

    await page.mouse.down();
    for (let step = 0; step < 90; step += 1) {
        await page.mouse.move(720 + Math.sin(step / 9) * 250, 420 + Math.cos(step / 9) * 120);
        await page.waitForTimeout(16);
    }
    await page.mouse.up();
});
const zoom = await record(async () => {
    await page.mouse.move(720, 420);
    for (let step = 0; step < 40; step += 1) {
        await page.mouse.wheel(0, step < 20 ? -60 : 60);
        await page.waitForTimeout(40);
    }
});

if (process.env.SCREENSHOT) await page.screenshot({ path: process.env.SCREENSHOT });
console.log(JSON.stringify({ units, readyMs, startupKb, pan, zoom }, null, 2));
await browser.close();
