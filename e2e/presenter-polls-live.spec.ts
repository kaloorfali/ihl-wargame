import { expect, test, type Page } from '@playwright/test';
import { hasE2EAuth } from './helpers/auth';
import { closeOtherBrowsers, joinPresentation, startPresentation, type Presentation } from './helpers/presentation';

interface PollForm {
    question: string;
    options: string[];
    right?: number[];
    several?: boolean;
    seconds?: number;
    show?: 'Immediately' | 'After Close' | 'Never';
    named?: boolean;
}

async function addPoll({ page, dialog }: Presentation, form: PollForm): Promise<void> {
    await dialog.getByRole('button', { name: 'Add Poll' }).click();
    await page.getByRole('button', { name: form.right ? 'Quiz' : 'Poll', exact: true }).click();
    await page.getByPlaceholder('Is this airstrike proportional under IHL?').fill(form.question);
    for (const [index, text] of form.options.entries()) {
        if (index >= 2) await page.getByRole('button', { name: 'Add Option' }).click();
        await page.getByPlaceholder(`Option ${index + 1}`).fill(text);
    }
    for (const index of form.right ?? []) await page.getByLabel(`Option ${index + 1} is right`).click();
    if (form.several) await page.getByLabel('Allow several answers').check();
    if (form.seconds) {
        await page.getByLabel('Time Limit', { exact: true }).check();
        await page.getByLabel('Time limit in seconds').fill(String(form.seconds));
    }
    if (form.show) await page.getByRole('button', { name: form.show, exact: true }).click();
    if (form.named) {
        await page.getByRole('button', { name: 'By Individuals' }).click();
        await page.getByRole('button', { name: 'Named Leaderboard' }).click();
    }
    await page.getByRole('button', { name: 'Add Poll' }).last().click();
    await expect(dialog.getByText(form.question)).toBeVisible();
}

const vote = async (viewer: Page, ...answers: string[]) => {
    for (const answer of answers) await viewer.getByRole('button', { name: new RegExp(`${answer}$`) }).click();
    await viewer.getByRole('button', { name: 'Submit Vote' }).click();
    await expect(viewer.getByText('Vote Submitted')).toBeVisible();
};
const resultsOf = (viewer: Page) => viewer.getByRole('dialog', { name: 'Poll results' });

test.describe('polls and quizzes', () => {
    test.skip(!hasE2EAuth, 'Requires E2E_AUTH_EMAIL and E2E_AUTH_PASSWORD.');
    test.setTimeout(110_000);
    test.afterEach(({ browser, page }) => closeOtherBrowsers(browser, page));

    test('a quiz keeps its answer until it is closed, and then shows who was right', async ({ page, browser }) => {
        const host = await startPresentation(page);
        const [ann, bo] = await Promise.all(['Ann', 'Bo'].map((name) => joinPresentation(browser, host.link, name)));
        await host.openSettings(/polls/i);
        await addPoll(host, { question: 'Is the clinic protected?', options: ['Always', 'Unless misused'], right: [1], named: true });
        await addPoll(host, { question: 'Any comments?', options: ['Many', 'None'], show: 'Never' });

        await host.dialog.getByTitle('Activate poll').first().click();
        await vote(ann, 'Unless misused');
        await vote(bo, 'Always');
        await expect(host.dialog.getByText('2 votes')).toBeVisible();
        await expect(ann.getByLabel('Right answer')).toHaveCount(0);

        await host.dialog.getByTitle('Close poll and show results').click();
        for (const viewer of [ann, bo]) {
            await expect(resultsOf(viewer).getByLabel('Right answer')).toHaveCount(1);
            await expect(resultsOf(viewer).getByRole('listitem').first()).toHaveText(/Ann.*1 of 1 right/);
            await resultsOf(viewer).getByRole('button', { name: 'Close results' }).click();
            await expect(resultsOf(viewer)).toBeHidden();
        }

        // A poll has no right answer, so it must not lower the score, and "Never" shows nothing.
        await host.dialog.getByTitle('Activate poll').last().click();
        await vote(ann, 'None');
        await expect(host.dialog.getByText('1 votes')).toBeVisible();
        await host.dialog.getByTitle('Close poll', { exact: true }).click();
        await expect(ann.getByText('Any comments?')).toBeHidden();
        await expect(resultsOf(ann)).toBeHidden();

        await host.dialog.getByRole('button', { name: 'View Results' }).click();
        await expect(page.getByText('1 / 1 correct')).toBeVisible();
        await expect(page.getByText('100%')).toBeVisible();
        await expect(page.getByText('0 / 1 correct')).toBeVisible();
        expect(host.errors).toEqual([]);
    });

    test('results follow the votes when they are shown immediately', async ({ page, browser }) => {
        const host = await startPresentation(page);
        const [ann, bo] = await Promise.all(['Ann', 'Bo'].map((name) => joinPresentation(browser, host.link, name)));
        await host.openSettings(/polls/i);
        await addPoll(host, { question: 'Attack now?', options: ['Yes', 'No'], show: 'Immediately' });
        await host.dialog.getByTitle('Activate poll').click();

        await vote(ann, 'No');
        await expect(ann.getByText('1 · 100%')).toBeVisible();
        // Someone who has not voted yet must not be led by the others.
        await expect(bo.getByText('1 · 100%')).toBeHidden();
        await vote(bo, 'Yes');
        await expect(ann.getByText('1 · 50%')).toHaveCount(2);
        await expect(bo.getByText('1 · 50%')).toHaveCount(2);
    });

    test('takes several answers and closes when the time is up', async ({ page, browser }) => {
        const host = await startPresentation(page);
        const [ann, bo] = await Promise.all(['Ann', 'Bo'].map((name) => joinPresentation(browser, host.link, name)));
        await host.openSettings(/polls/i);
        await addPoll(host, { question: 'Which are protected?', options: ['School', 'Tank', 'Hospital'], right: [0, 2], seconds: 12 });
        await host.dialog.getByTitle('Activate poll').click();
        await vote(ann, 'School', 'Hospital');
        // Chosen but never sent: it goes in by itself when the time is up.
        await bo.getByRole('button', { name: /Tank$/ }).click();

        for (const viewer of [ann, bo]) {
            await expect(resultsOf(viewer)).toBeVisible({ timeout: 25_000 });
            await expect(resultsOf(viewer).getByText('2 votes')).toBeVisible();
            await expect(resultsOf(viewer).getByLabel('Right answer')).toHaveCount(2);
        }
        await expect(host.dialog.getByText('Closed')).toBeVisible();
    });

    test('compares teams, and polls can be edited, stepped through and deleted', async ({ page, browser }) => {
        const host = await startPresentation(page);
        await host.openSettings(/teams/i);
        await host.dialog.getByText('Enable Teams').locator('..').getByRole('button').click();
        await host.dialog.getByText('Auto-assign viewers to teams').locator('..').getByRole('button').click();
        await host.dialog.getByRole('button', { name: 'Presets' }).click();
        await host.dialog.getByRole('button', { name: /alpha/i }).first().click();
        const [ann, bo] = await Promise.all(['Ann', 'Bo'].map((name) => joinPresentation(browser, host.link, name)));
        await ann.getByRole('button', { name: /alpha/i }).click();
        await bo.getByRole('button', { name: /bravo/i }).click();

        await host.openSettings(/polls/i);
        await addPoll(host, { question: 'First question?', options: ['Right', 'Wrong'], right: [0] });
        await addPoll(host, { question: 'Second question?', options: ['Left', 'Middle'] });
        await host.dialog.getByTitle('Next poll').click();
        await vote(ann, 'Right');
        await vote(bo, 'Wrong');
        await expect(host.dialog.getByText('2 votes')).toBeVisible();
        await host.dialog.getByTitle('Close poll and show results').click();
        await expect(resultsOf(ann).getByText('Alpha 100%')).toBeVisible();
        await expect(resultsOf(ann).getByText('Bravo 0%')).toBeVisible();

        await host.dialog.getByTitle('Edit poll').last().click();
        await page.getByPlaceholder('Is this airstrike proportional under IHL?').fill('Changed question?');
        await page.getByRole('button', { name: 'Save Changes' }).click();
        await host.dialog.getByTitle('Activate poll').last().click();
        await expect(ann.getByText('Changed question?')).toBeVisible();
        await expect(resultsOf(ann)).toBeHidden();
        page.once('dialog', (question) => void question.accept());
        await host.dialog.getByTitle('Delete poll').last().click();
        await expect(ann.getByText('Changed question?')).toBeHidden();
        await expect(host.dialog.getByText('1 poll created')).toBeVisible();
    });
});
