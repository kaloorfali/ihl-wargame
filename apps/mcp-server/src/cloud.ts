import { SupabaseClient } from '@supabase/supabase-js';
import { CloudSaveSlot, CloudSaveSlotSummary } from '../../../types';
import { compactScenarioFile } from '../../../services/scenario/compact';

export const MAX_CLOUD_SAVE_PAYLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_CLOUD_SAVE_SLOT_NAME_LENGTH = 48;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/g;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface CloudSaveSlotSummaryRow {
    id: string;
    slot_name: string;
    created_at: string;
    updated_at: string;
    last_loaded_at: string | null;
}

interface CloudSaveSlotRow extends CloudSaveSlotSummaryRow {
    owner_id: string;
    payload: Record<string, unknown>;
}

export class CloudConflictError extends Error {
    constructor(message = 'Save conflict. Project changed in another tab or device. Reload the slot before retrying.') {
        super(message);
        this.name = 'CloudConflictError';
    }
}

function assertUuid(value: string, label: string): void {
    if (!UUID_PATTERN.test(value)) {
        throw new Error(`${label} is invalid.`);
    }
}

function utf8ByteLength(value: string): number {
    return new TextEncoder().encode(value).length;
}

function firstRow<T>(data: T[] | T | null): T | null {
    if (!data) return null;
    return Array.isArray(data) ? data[0] ?? null : data;
}

function mapSummary(row: CloudSaveSlotSummaryRow): CloudSaveSlotSummary {
    return {
        id: row.id,
        slotName: row.slot_name,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        lastLoadedAt: row.last_loaded_at,
    };
}

function mapSlot(row: CloudSaveSlotRow): CloudSaveSlot {
    return {
        ...mapSummary(row),
        ownerId: row.owner_id,
        payload: row.payload,
    };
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

export function prepareCloudSavePayload(fullPayload: Record<string, unknown>): Record<string, unknown> {
    const payload = compactScenarioFile(fullPayload);
    const serialized = JSON.stringify(payload);
    const size = utf8ByteLength(serialized);
    if (size > MAX_CLOUD_SAVE_PAYLOAD_BYTES) {
        throw new Error('Cloud save payload exceeds the 5 MB limit.');
    }
    return payload;
}

/** What the MCP tools need from a place to keep scenarios. */
export interface SaveRepository {
    listSlots(ownerId: string): Promise<CloudSaveSlotSummary[]>;
    getSlot(ownerId: string, slotId: string): Promise<CloudSaveSlot | null>;
    resolveSlot(ownerId: string, input: { slotId?: string; slotName?: string }): Promise<CloudSaveSlot>;
    createSlot(ownerId: string, slotName: string, payload: Record<string, unknown>): Promise<CloudSaveSlotSummary>;
    renameSlot(ownerId: string, slotId: string, slotName: string, expectedUpdatedAt?: string): Promise<CloudSaveSlotSummary>;
    deleteSlot(ownerId: string, slotId: string, expectedUpdatedAt?: string): Promise<CloudSaveSlotSummary>;
    updateSlotGuarded(input: {
        ownerId: string;
        slotId: string;
        payload: Record<string, unknown>;
        expectedUpdatedAt: string;
        updatedAt?: string;
    }): Promise<CloudSaveSlotSummary>;
}

export class CloudSaveRepository implements SaveRepository {
    constructor(private readonly supabase: SupabaseClient) {}

    async listSlots(ownerId: string): Promise<CloudSaveSlotSummary[]> {
        assertUuid(ownerId, 'Owner id');
        const { data, error } = await this.supabase
            .from('cloud_save_slots')
            .select('id, slot_name, created_at, updated_at, last_loaded_at')
            .eq('owner_id', ownerId)
            .order('updated_at', { ascending: false });

        if (error) throw new Error(error.message || 'Failed to list cloud saves.');
        return ((data as CloudSaveSlotSummaryRow[] | null) ?? []).map(mapSummary);
    }

    async getSlot(ownerId: string, slotId: string): Promise<CloudSaveSlot | null> {
        assertUuid(ownerId, 'Owner id');
        assertUuid(slotId, 'Slot id');
        const { data, error } = await this.supabase
            .from('cloud_save_slots')
            .select('id, owner_id, slot_name, payload, created_at, updated_at, last_loaded_at')
            .eq('owner_id', ownerId)
            .eq('id', slotId)
            .maybeSingle();

        if (error) throw new Error(error.message || 'Failed to load cloud save.');
        return data ? mapSlot(data as CloudSaveSlotRow) : null;
    }

    async getSlotByName(ownerId: string, slotName: string): Promise<CloudSaveSlot | null> {
        assertUuid(ownerId, 'Owner id');
        const normalizedName = normalizeCloudSaveSlotName(slotName);
        const summaries = await this.listSlots(ownerId);
        const match = summaries.find(
            (slot) => normalizeCloudSaveSlotName(slot.slotName).toLocaleLowerCase()
                === normalizedName.toLocaleLowerCase(),
        );
        return match ? this.getSlot(ownerId, match.id) : null;
    }

    async resolveSlot(ownerId: string, input: { slotId?: string; slotName?: string }): Promise<CloudSaveSlot> {
        const slot = input.slotId
            ? await this.getSlot(ownerId, input.slotId)
            : input.slotName
                ? await this.getSlotByName(ownerId, input.slotName)
                : null;
        if (!slot) throw new Error('Cloud save slot not found.');
        return slot;
    }

    async createSlot(ownerId: string, slotName: string, payload: Record<string, unknown>): Promise<CloudSaveSlotSummary> {
        assertUuid(ownerId, 'Owner id');
        const normalizedName = normalizeCloudSaveSlotName(slotName);
        if (!normalizedName) throw new Error('Slot name is required.');
        const existingSlots = await this.listSlots(ownerId);
        if (existingSlots.length >= 10) {
            throw new Error('Slot limit reached (10).');
        }

        const { data, error } = await this.supabase
            .from('cloud_save_slots')
            .insert({
                owner_id: ownerId,
                slot_name: normalizedName,
                payload: prepareCloudSavePayload(payload),
            })
            .select('id, slot_name, created_at, updated_at, last_loaded_at')
            .maybeSingle();

        if (error) throw new Error(error.message || 'Failed to create cloud save.');
        const row = firstRow(data as CloudSaveSlotSummaryRow | null);
        if (!row) throw new Error('Cloud save create returned no data.');
        return mapSummary(row);
    }

    async renameSlot(ownerId: string, slotId: string, slotName: string, expectedUpdatedAt?: string): Promise<CloudSaveSlotSummary> {
        assertUuid(ownerId, 'Owner id');
        assertUuid(slotId, 'Slot id');
        const normalizedName = normalizeCloudSaveSlotName(slotName);
        if (!normalizedName) throw new Error('Slot name is required.');

        let query = this.supabase
            .from('cloud_save_slots')
            .update({
                slot_name: normalizedName,
                updated_at: new Date().toISOString(),
            })
            .eq('owner_id', ownerId)
            .eq('id', slotId);
        if (expectedUpdatedAt) {
            query = query.eq('updated_at', expectedUpdatedAt);
        }

        const { data, error } = await query
            .select('id, slot_name, created_at, updated_at, last_loaded_at')
            .maybeSingle();

        if (error) throw new Error(error.message || 'Failed to rename cloud save.');
        const row = firstRow(data as CloudSaveSlotSummaryRow | null);
        if (!row) {
            throw expectedUpdatedAt
                ? new CloudConflictError('Cloud save was changed by another client. Refresh the slot and retry with the latest updatedAt value.')
                : new Error('Cloud save slot not found.');
        }
        return mapSummary(row);
    }

    async deleteSlot(ownerId: string, slotId: string, expectedUpdatedAt?: string): Promise<CloudSaveSlotSummary> {
        assertUuid(ownerId, 'Owner id');
        assertUuid(slotId, 'Slot id');

        let query = this.supabase
            .from('cloud_save_slots')
            .delete()
            .eq('owner_id', ownerId)
            .eq('id', slotId);
        if (expectedUpdatedAt) {
            query = query.eq('updated_at', expectedUpdatedAt);
        }

        const { data, error } = await query
            .select('id, slot_name, created_at, updated_at, last_loaded_at')
            .maybeSingle();

        if (error) throw new Error(error.message || 'Failed to delete cloud save.');
        const row = firstRow(data as CloudSaveSlotSummaryRow | null);
        if (!row) {
            throw expectedUpdatedAt
                ? new CloudConflictError('Cloud save was changed by another client. Refresh the slot and retry with the latest updatedAt value.')
                : new Error('Cloud save slot not found.');
        }
        return mapSummary(row);
    }

    async updateSlotGuarded(input: {
        ownerId: string;
        slotId: string;
        payload: Record<string, unknown>;
        expectedUpdatedAt: string;
        updatedAt?: string;
    }): Promise<CloudSaveSlotSummary> {
        assertUuid(input.ownerId, 'Owner id');
        assertUuid(input.slotId, 'Slot id');

        const { data, error } = await this.supabase
            .from('cloud_save_slots')
            .update({
                payload: prepareCloudSavePayload(input.payload),
                updated_at: input.updatedAt ?? new Date().toISOString(),
            })
            .eq('owner_id', input.ownerId)
            .eq('id', input.slotId)
            .eq('updated_at', input.expectedUpdatedAt)
            .select('id, slot_name, created_at, updated_at, last_loaded_at')
            .maybeSingle();

        if (error) throw new Error(error.message || 'Failed to update cloud save.');
        const row = firstRow(data as CloudSaveSlotSummaryRow | null);
        if (!row) throw new CloudConflictError();
        return mapSummary(row);
    }
}
