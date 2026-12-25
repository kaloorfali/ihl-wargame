/** Public Overpass servers with the whole world, in the order they are asked. */
export const OVERPASS_SERVERS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
] as const;

/** The next server is asked when the one before has failed or has been silent this long. */
export const OVERPASS_HEDGE_MS = 5_000;

/** Answers larger than this are cut off. A dense city within the largest search is well below it. */
export const MAX_OVERPASS_RESPONSE_BYTES = 16 * 1024 * 1024;

export class OverpassError extends Error {
    constructor(message: string, readonly status: number) {
        super(message);
        this.name = 'OverpassError';
    }
}

/**
 * Overpass answers "200 OK" with an empty or cut list and a remark when it has given up.
 * Such an answer must never be read as "nothing is there".
 */
export function getOverpassRemarkError(body: unknown): string | null {
    const remark = body && typeof body === 'object' ? (body as { remark?: unknown }).remark : undefined;
    return typeof remark === 'string' && /error|timed out|out of memory/i.test(remark) ? remark : null;
}

/** Reads the body and gives up as soon as it is larger than allowed, whatever its headers say. */
async function readLimitedText(response: Response, maxBytes: number): Promise<string> {
    const tooLarge = () => new OverpassError('Too many map objects in this area. Search a smaller area.', 413);
    if (Number(response.headers.get('content-length')) > maxBytes) {
        await response.body?.cancel();
        throw tooLarge();
    }
    if (!response.body) return '';

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let received = 0;
    let text = '';
    for (;;) {
        const { done, value } = await reader.read();
        if (done) return text + decoder.decode();
        received += value.byteLength;
        if (received > maxBytes) {
            await reader.cancel();
            throw tooLarge();
        }
        text += decoder.decode(value, { stream: true });
    }
}

function parseJson(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

async function askServer(server: string, query: string, signal: AbortSignal): Promise<{ elements: unknown[] }> {
    const response = await fetch(server, {
        method: 'POST',
        body: query,
        headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            // Overpass turns away clients that do not say what they are.
            'User-Agent': 'IHL-Wargame/1.0 protected-site-training-lookup',
        },
        signal,
    });
    if (!response.ok) {
        throw new OverpassError(`Overpass API error: ${response.status}`, response.status);
    }
    const body = parseJson(await readLimitedText(response, MAX_OVERPASS_RESPONSE_BYTES));
    if (!body || typeof body !== 'object' || !Array.isArray((body as { elements?: unknown }).elements)) {
        throw new OverpassError('Overpass did not answer with data.', 502);
    }
    if (getOverpassRemarkError(body)) {
        throw new OverpassError('Overpass could not finish the search.', 502);
    }
    return body as { elements: unknown[] };
}

/** Returns the first complete answer. Throws when no server has one. For use on the server. */
export async function queryOverpass(query: string, signal: AbortSignal): Promise<{ elements: unknown[] }> {
    const others = new AbortController();
    const anySignal = AbortSignal.any([signal, others.signal]);
    const timers: ReturnType<typeof setTimeout>[] = [];

    try {
        let previousFailed: Promise<unknown> = Promise.resolve();
        const attempts = OVERPASS_SERVERS.map((server, index) => {
            const silence = new Promise<void>((resolve) => {
                timers.push(setTimeout(resolve, index * OVERPASS_HEDGE_MS));
            });
            const attempt = Promise.race([previousFailed, silence]).then(() => askServer(server, query, anySignal));
            previousFailed = new Promise<void>((resolve) => { attempt.catch(() => resolve()); });
            return attempt;
        });
        return await Promise.any(attempts);
    } catch (error) {
        if (signal.aborted) throw signal.reason;
        const errors: unknown[] = error instanceof AggregateError ? error.errors : [error];
        // A query that is faulty or asks for too much on one server does so everywhere.
        throw errors.find((item) => item instanceof OverpassError && (item.status === 400 || item.status === 413))
            ?? new OverpassError('No Overpass server could answer.', 502);
    } finally {
        timers.forEach(clearTimeout);
        others.abort();
    }
}
