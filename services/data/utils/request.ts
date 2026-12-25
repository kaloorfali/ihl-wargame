import type { Position } from '@/types';

const DEFAULT_FETCH_TIMEOUT_MS = 15000;
const DEFAULT_RADIUS_METERS = 2000;
export const MAX_RADIUS_METERS = 50000;

export interface DataRequestOptions {
    signal?: AbortSignal;
    timeoutMs?: number;
}

export function isAbortError(error: unknown): boolean {
    return (
        (error instanceof DOMException && error.name === 'AbortError') ||
        (error instanceof Error && error.name === 'AbortError')
    );
}

export function normalizeSearchCenter(center: Position): Position | null {
    if (
        !Number.isFinite(center.lat) ||
        !Number.isFinite(center.lng) ||
        center.lat < -90 ||
        center.lat > 90 ||
        center.lng < -180 ||
        center.lng > 180
    ) {
        return null;
    }

    return {
        lat: center.lat,
        lng: center.lng,
    };
}

export function clampSearchRadiusMeters(
    radiusMeters: number | undefined,
    fallback: number = DEFAULT_RADIUS_METERS
): number {
    const radius = Number.isFinite(radiusMeters) ? radiusMeters as number : fallback;
    return Math.max(1, Math.min(MAX_RADIUS_METERS, Math.floor(radius)));
}

export async function fetchWithTimeout(
    input: RequestInfo | URL,
    init: RequestInit = {},
    options: DataRequestOptions = {}
): Promise<Response> {
    const timeoutMs = Math.max(1000, options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS);
    const controller = new AbortController();
    const upstreamSignal = options.signal ?? init.signal;
    const abort = () => controller.abort();

    if (upstreamSignal?.aborted) {
        controller.abort();
    } else {
        upstreamSignal?.addEventListener('abort', abort, { once: true });
    }

    let timedOut = false;
    const timeoutId = globalThis.setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, timeoutMs);

    try {
        const restInit = { ...init };
        delete restInit.signal;
        return await fetch(input, {
            ...restInit,
            signal: controller.signal,
        });
    } catch (error) {
        // Not an AbortError: those mean that the caller no longer wants the answer.
        if (timedOut && !upstreamSignal?.aborted) {
            throw new Error(`Request timeout after ${timeoutMs} ms`, { cause: error });
        }
        throw error;
    } finally {
        globalThis.clearTimeout(timeoutId);
        upstreamSignal?.removeEventListener('abort', abort);
    }
}
