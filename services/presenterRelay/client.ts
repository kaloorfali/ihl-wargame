/** What the browser asks the presentation server for, besides the live connection itself. */

export class PresentationError extends Error {
    /** `status` is the HTTP status, or 0 when the server could not be reached. */
    constructor(readonly status: number, message: string) {
        super(message);
    }
}

const REQUEST_TIMEOUT_MS = 15_000;

export const getPresentationUrl = (code: string): string => `/api/presentations/${encodeURIComponent(code)}`;

export async function postToPresentation<T>(
    url: string,
    body: unknown,
    headers: Record<string, string> = {}
): Promise<T> {
    let response: Response;
    try {
        response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
    } catch {
        throw new PresentationError(0, 'The presentation server could not be reached. Check your connection.');
    }
    const data = await response.json().catch(() => ({})) as { error?: unknown };
    if (!response.ok) {
        throw new PresentationError(response.status, typeof data.error === 'string' ? data.error : 'The presentation server did not answer as expected.');
    }
    return data as T;
}

export interface OpenedPresentation {
    code: string;
    /** Proves who the presenter is. Never shown, and never part of the link. */
    hostKey: string;
    password: string | null;
}

/** Starts a presentation, or continues the one that `hostKey` belongs to. */
export function openPresentation(options: { hostKey?: string; password?: string | null } = {}): Promise<OpenedPresentation> {
    return postToPresentation('/api/presentations', options);
}

const asHost = (hostKey: string) => ({ Authorization: `Bearer ${hostKey}` });

export function setPresentationPassword(code: string, hostKey: string, password: string | null): Promise<unknown> {
    return postToPresentation(getPresentationUrl(code), { action: 'password', password }, asHost(hostKey));
}

export function closePresentation(code: string, hostKey: string): Promise<unknown> {
    return postToPresentation(getPresentationUrl(code), { action: 'close' }, asHost(hostKey));
}

/** Asks to be let in as a viewer. The token in the answer opens the connection. */
export function joinPresentation(code: string, password: string | null): Promise<{ token: string }> {
    return postToPresentation(getPresentationUrl(code), { action: 'join', password });
}
