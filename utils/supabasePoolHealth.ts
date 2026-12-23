import { safeSessionStorage } from './browserGuards';

export const SUPABASE_POOL_BACKOFF_MS = 60_000;
export const SUPABASE_POOL_SATURATED_MESSAGE =
    'Cloud saves are temporarily unavailable because the database connection pool is saturated. Try again in a minute.';

const STORAGE_KEY = 'ihl_supabase_pool_retry_after';

let memoryRetryAfter = 0;

function readStoredRetryAfter(): number {
    const rawValue = safeSessionStorage.getItem(STORAGE_KEY);
    if (!rawValue) return 0;

    const parsed = Number(rawValue);
    return Number.isFinite(parsed) ? parsed : 0;
}

function writeStoredRetryAfter(retryAfter: number): void {
    safeSessionStorage.setItem(STORAGE_KEY, String(retryAfter));
}

export function isSupabasePoolTimeout(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    const maybeError = error as { code?: unknown; message?: unknown };
    const message = typeof maybeError.message === 'string' ? maybeError.message.toLowerCase() : '';
    return maybeError.code === 'PGRST003' || message.includes('connection pool');
}

export function noteSupabasePoolTimeout(now: number = Date.now()): number {
    const retryAfter = now + SUPABASE_POOL_BACKOFF_MS;
    memoryRetryAfter = Math.max(memoryRetryAfter, retryAfter);
    writeStoredRetryAfter(memoryRetryAfter);
    return memoryRetryAfter;
}

export function clearSupabasePoolBackoff(): void {
    memoryRetryAfter = 0;
    safeSessionStorage.removeItem(STORAGE_KEY);
}

export function getSupabasePoolRetryAfter(now: number = Date.now()): number {
    memoryRetryAfter = Math.max(memoryRetryAfter, readStoredRetryAfter());
    if (memoryRetryAfter <= now) {
        clearSupabasePoolBackoff();
        return 0;
    }
    return memoryRetryAfter;
}

export function isSupabasePoolBackoffActive(now: number = Date.now()): boolean {
    return getSupabasePoolRetryAfter(now) > now;
}
