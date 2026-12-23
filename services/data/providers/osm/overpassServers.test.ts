import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getOverpassRemarkError, OVERPASS_HEDGE_MS, OVERPASS_SERVERS, queryOverpass } from './overpassServers';

const [FIRST, SECOND] = OVERPASS_SERVERS;
const hospital = { elements: [{ id: 1, type: 'node' }] };
const gaveUp = { elements: [], remark: 'runtime error: Query timed out in "query" at line 3 after 11 seconds.' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('queryOverpass', () => {
    const fetchMock = vi.fn();
    const answers = (first: () => unknown, second: () => unknown) => {
        fetchMock.mockImplementation(async (url: string) => (url === FIRST ? first() : second()));
    };
    const ask = () => queryOverpass('query', new AbortController().signal);

    beforeEach(() => {
        vi.stubGlobal('fetch', fetchMock);
    });
    afterEach(() => {
        fetchMock.mockReset();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('only asks the first server when it answers', async () => {
        answers(() => json(hospital), () => json({ elements: [] }));
        await expect(ask()).resolves.toEqual(hospital);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['is overloaded', () => json({}, 502)],
        ['answers with a web page', () => new Response('<html>runtime error</html>')],
        ['gave up but says 200 OK', () => json(gaveUp)],
    ])('asks the second server at once when the first %s', async (_, first) => {
        answers(first, () => json(hospital));
        await expect(ask()).resolves.toEqual(hospital);
        expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([FIRST, SECOND]);
    });

    it('asks the second server when the first is silent', async () => {
        vi.useFakeTimers();
        answers(() => new Promise(() => undefined), () => json(hospital));
        const answer = ask();
        await vi.advanceTimersByTimeAsync(OVERPASS_HEDGE_MS - 1);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(1);
        await expect(answer).resolves.toEqual(hospital);
    });

    it('never turns two failures into an empty list', async () => {
        answers(() => json(gaveUp), () => json({}, 429));
        await expect(ask()).rejects.toMatchObject({ status: 502 });
    });

    it('accepts a complete empty answer', async () => {
        answers(() => json({ elements: [] }), () => json(hospital));
        await expect(ask()).resolves.toEqual({ elements: [] });
        expect(getOverpassRemarkError({ elements: [], remark: 'cached' })).toBeNull();
    });
});
