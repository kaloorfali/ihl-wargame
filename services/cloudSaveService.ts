import { isSupabaseConfigured, getSessionToken } from '../lib/supabase';
import { CloudSaveSlot, CloudSaveSlotSummary } from '../types';
import {
    clearSupabasePoolBackoff,
    isSupabasePoolBackoffActive,
    isSupabasePoolTimeout,
    noteSupabasePoolTimeout,
    SUPABASE_POOL_SATURATED_MESSAGE,
} from '../utils/supabasePoolHealth';
import { compactScenarioFile } from './scenario/compact';

export const MAX_CLOUD_SAVE_PAYLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_CLOUD_SAVE_SLOT_NAME_LENGTH = 48;

export interface CreateCloudSaveSlotInput {
    ownerId: string;
    slotName: string;
    payload: Record<string, unknown>;
}

export interface UpdateCloudSaveSlotInput {
    ownerId: string;
    slotId: string;
    payload: Record<string, unknown>;
    expectedUpdatedAt?: string | null;
}

export interface RenameCloudSaveSlotInput {
    ownerId: string;
    slotId: string;
    slotName: string;
    expectedUpdatedAt?: string | null;
}

interface CloudSaveApiResponse<T> {
    data: T;
}

interface CloudSaveErrorBody {
    error?: string;
    code?: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/g;
const SLOT_NAME_CONFLICT_MESSAGE = 'Slot name already exists';

class CloudSaveHttpError extends Error {
    constructor(
        message: string,
        public readonly status: number,
        public readonly code?: string
    ) {
        super(message);
        this.name = 'CloudSaveHttpError';
    }
}

function ensureCloudConfigured(): void {
    if (!isSupabaseConfigured) {
        throw new Error('Cloud features are not configured.');
    }
}

function ensureSupabasePoolAvailable(): void {
    if (isSupabasePoolBackoffActive()) {
        throw new Error(SUPABASE_POOL_SATURATED_MESSAGE);
    }
}

function assertUuid(value: string, label: string): void {
    if (!UUID_PATTERN.test(value)) {
        throw new Error(`${label} is invalid.`);
    }
}

function formatBytes(bytes: number): string {
    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getUtf8ByteLength(value: string): number {
    return new TextEncoder().encode(value).length;
}

export function normalizeCloudSaveSlotName(slotName: string): string {
    const normalized = slotName
        .replace(CONTROL_CHAR_PATTERN, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    return normalized.length > MAX_CLOUD_SAVE_SLOT_NAME_LENGTH
        ? normalized.slice(0, MAX_CLOUD_SAVE_SLOT_NAME_LENGTH).trimEnd()
        : normalized;
}

function prepareCloudSaveSlotName(slotName: string): string {
    const normalized = normalizeCloudSaveSlotName(slotName);
    if (!normalized) {
        throw new Error('Slot name is required.');
    }
    return normalized;
}

function normalizeSlotNameKey(slotName: string): string {
    return normalizeCloudSaveSlotName(slotName).toLocaleLowerCase();
}

function withNumericSuffix(baseName: string, suffix: number): string {
    const suffixText = ` ${suffix}`;
    const maxBaseLength = Math.max(1, MAX_CLOUD_SAVE_SLOT_NAME_LENGTH - suffixText.length);
    return `${baseName.slice(0, maxBaseLength).trimEnd()}${suffixText}`;
}

export function buildUniqueCloudSaveSlotName(slotName: string, existingSlotNames: readonly string[]): string {
    const baseName = prepareCloudSaveSlotName(slotName);
    const existingKeys = new Set(existingSlotNames.map(normalizeSlotNameKey).filter(Boolean));

    if (!existingKeys.has(normalizeSlotNameKey(baseName))) {
        return baseName;
    }

    for (let suffix = 2; suffix <= 99; suffix += 1) {
        const candidate = withNumericSuffix(baseName, suffix);
        if (!existingKeys.has(normalizeSlotNameKey(candidate))) {
            return candidate;
        }
    }

    throw new Error('No available cloud save name. Delete or rename an existing cloud save and try again.');
}

export function isCloudSaveSlotNameConflictError(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    const maybeError = error as { code?: unknown; message?: unknown };
    const code = typeof maybeError.code === 'string' ? maybeError.code : '';
    const message = typeof maybeError.message === 'string' ? maybeError.message.toLowerCase() : '';
    return code === '23505'
        || code === 'slot_name_conflict'
        || message.includes(SLOT_NAME_CONFLICT_MESSAGE.toLowerCase());
}

export function getCloudSavePayloadSizeBytes(payload: Record<string, unknown>): number {
    let serialized: string;
    try {
        serialized = JSON.stringify(payload);
    } catch {
        throw new Error('Cloud save payload contains data that cannot be serialized.');
    }

    if (!serialized) {
        throw new Error('Cloud save payload could not be serialized.');
    }

    return getUtf8ByteLength(serialized);
}

function prepareCloudSavePayload(fullPayload: Record<string, unknown>): Record<string, unknown> {
    if (!fullPayload || typeof fullPayload !== 'object' || Array.isArray(fullPayload)) {
        throw new Error('Cloud save payload must be a scenario object.');
    }

    const payload = compactScenarioFile(fullPayload);
    const sizeBytes = getCloudSavePayloadSizeBytes(payload);
    if (sizeBytes > MAX_CLOUD_SAVE_PAYLOAD_BYTES) {
        throw new Error(
            `Cloud save payload is too large (${formatBytes(sizeBytes)}). ` +
            `Cloud saves are limited to ${formatBytes(MAX_CLOUD_SAVE_PAYLOAD_BYTES)}. ` +
            'Remove large image overlays or attachments, or export the scenario to a local file.'
        );
    }

    return payload;
}

function normalizeApiErrorBody(value: unknown): CloudSaveErrorBody {
    if (!value || typeof value !== 'object') return {};
    const record = value as Record<string, unknown>;
    return {
        error: typeof record.error === 'string' ? record.error : undefined,
        code: typeof record.code === 'string' ? record.code : undefined,
    };
}

async function getAuthHeader(): Promise<Record<string, string>> {
    const token = await getSessionToken();
    if (!token) {
        throw new Error('Session expired. Please sign in again.');
    }
    return { Authorization: `Bearer ${token}` };
}

async function cloudSaveRequest<T>(
    path: string,
    init: RequestInit & { json?: unknown } = {}
): Promise<CloudSaveApiResponse<T>> {
    ensureCloudConfigured();
    ensureSupabasePoolAvailable();

    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');
    Object.entries(await getAuthHeader()).forEach(([key, value]) => headers.set(key, value));

    let body = init.body;
    if ('json' in init) {
        headers.set('Content-Type', 'application/json');
        body = JSON.stringify(init.json);
    }

    const response = await fetch(path, {
        ...init,
        body,
        headers,
        credentials: 'include',
    });

    const text = await response.text();
    let parsed: unknown = null;
    if (text) {
        try {
            parsed = JSON.parse(text);
        } catch {
            parsed = null;
        }
    }

    if (!response.ok) {
        const errorBody = normalizeApiErrorBody(parsed);
        const message = errorBody.error || response.statusText || 'Cloud save request failed.';
        const transportError = { code: errorBody.code, message };
        if (response.status === 503 && isSupabasePoolTimeout(transportError)) {
            noteSupabasePoolTimeout();
            throw new CloudSaveHttpError(SUPABASE_POOL_SATURATED_MESSAGE, response.status, errorBody.code);
        }
        throw new CloudSaveHttpError(message, response.status, errorBody.code);
    }

    clearSupabasePoolBackoff();
    return { data: parsed as T };
}

export async function listCloudSaveSlots(ownerId: string): Promise<CloudSaveSlotSummary[]> {
    assertUuid(ownerId, 'Owner id');
    const { data } = await cloudSaveRequest<{ slots: CloudSaveSlotSummary[] }>('/api/cloud-saves');
    return data.slots;
}

export async function createCloudSaveSlot(input: CreateCloudSaveSlotInput): Promise<CloudSaveSlotSummary> {
    assertUuid(input.ownerId, 'Owner id');
    const slotName = prepareCloudSaveSlotName(input.slotName);
    const payload = prepareCloudSavePayload(input.payload);

    const { data } = await cloudSaveRequest<{ slot: CloudSaveSlotSummary }>('/api/cloud-saves', {
        method: 'POST',
        json: { slotName, payload },
    });

    return data.slot;
}

export async function updateCloudSaveSlot(input: UpdateCloudSaveSlotInput): Promise<CloudSaveSlotSummary> {
    assertUuid(input.ownerId, 'Owner id');
    assertUuid(input.slotId, 'Slot id');
    const payload = prepareCloudSavePayload(input.payload);

    const { data } = await cloudSaveRequest<{ slot: CloudSaveSlotSummary }>(
        `/api/cloud-saves/${encodeURIComponent(input.slotId)}`,
        {
            method: 'PUT',
            json: {
                payload,
                expectedUpdatedAt: input.expectedUpdatedAt ?? null,
            },
        }
    );

    return data.slot;
}

export async function renameCloudSaveSlot(input: RenameCloudSaveSlotInput): Promise<CloudSaveSlotSummary> {
    assertUuid(input.ownerId, 'Owner id');
    assertUuid(input.slotId, 'Slot id');
    const slotName = prepareCloudSaveSlotName(input.slotName);

    const { data } = await cloudSaveRequest<{ slot: CloudSaveSlotSummary }>(
        `/api/cloud-saves/${encodeURIComponent(input.slotId)}`,
        {
            method: 'PATCH',
            json: {
                slotName,
                expectedUpdatedAt: input.expectedUpdatedAt ?? null,
            },
        }
    );

    return data.slot;
}

export async function deleteCloudSaveSlot(ownerId: string, slotId: string): Promise<boolean> {
    assertUuid(ownerId, 'Owner id');
    assertUuid(slotId, 'Slot id');

    const { data } = await cloudSaveRequest<{ deleted: boolean }>(
        `/api/cloud-saves/${encodeURIComponent(slotId)}`,
        { method: 'DELETE' }
    );

    return data.deleted;
}

export async function getCloudSaveSlot(ownerId: string, slotId: string): Promise<CloudSaveSlot | null> {
    assertUuid(ownerId, 'Owner id');
    assertUuid(slotId, 'Slot id');

    const { data } = await cloudSaveRequest<{ slot: CloudSaveSlot | null }>(
        `/api/cloud-saves/${encodeURIComponent(slotId)}`
    );

    return data.slot;
}

export async function markCloudSaveSlotLoaded(ownerId: string, slotId: string): Promise<CloudSaveSlotSummary | null> {
    assertUuid(ownerId, 'Owner id');
    assertUuid(slotId, 'Slot id');

    const { data } = await cloudSaveRequest<{ slot: CloudSaveSlotSummary | null }>(
        `/api/cloud-saves/${encodeURIComponent(slotId)}/loaded`,
        { method: 'POST' }
    );

    return data.slot;
}
