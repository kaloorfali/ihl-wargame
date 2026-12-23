import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { ExtendedPresenterState, PresenterCheckpoint } from '../types';

function ensureCloudConfigured(): void {
    if (!isSupabaseConfigured) {
        throw new Error('Cloud features are not configured.');
    }
}

function firstRow<T>(data: T[] | T | null): T | null {
    if (!data) return null;
    return Array.isArray(data) ? data[0] ?? null : data;
}

export async function writePresenterCheckpoint(
    channelCode: string,
    payload: ExtendedPresenterState
): Promise<{ checkpointVersion: number; createdAt: string }> {
    ensureCloudConfigured();

    // @ts-expect-error - Legacy generated schema lacks relationship metadata required by supabase-js RPC overloads
    const { data, error } = await supabase.rpc('write_presenter_checkpoint', {
        p_channel_code: channelCode,
        p_payload: payload,
    });

    if (error) {
        throw new Error(error.message || 'Failed to write presenter checkpoint.');
    }

    const row = firstRow(data as Array<{
        checkpoint_version: number;
        created_at: string;
    }> | null);

    if (!row) {
        throw new Error('Checkpoint write returned no data.');
    }

    return {
        checkpointVersion: row.checkpoint_version,
        createdAt: row.created_at,
    };
}

export async function getLatestPresenterCheckpoint(
    channelCode: string,
    password?: string | null
): Promise<PresenterCheckpoint | null> {
    ensureCloudConfigured();

    // @ts-expect-error - Legacy generated schema lacks relationship metadata required by supabase-js RPC overloads
    const { data, error } = await supabase.rpc('get_latest_presenter_checkpoint', {
        p_channel_code: channelCode,
        p_password: password || null,
    });

    if (error) {
        throw new Error(error.message || 'Failed to load presenter checkpoint.');
    }

    const row = firstRow(data as Array<{
        checkpoint_version: number;
        state_payload: ExtendedPresenterState;
        created_at: string;
    }> | null);

    if (!row) return null;

    return {
        checkpointVersion: row.checkpoint_version,
        statePayload: row.state_payload,
        createdAt: row.created_at,
    };
}

export async function prunePresenterCheckpoints(
    channelCode: string,
    keepCount: number = 120
): Promise<number> {
    ensureCloudConfigured();

    // @ts-expect-error - Legacy generated schema lacks relationship metadata required by supabase-js RPC overloads
    const { data, error } = await supabase.rpc('prune_presenter_checkpoints', {
        p_channel_code: channelCode,
        p_keep_count: keepCount,
    });

    if (error) {
        throw new Error(error.message || 'Failed to prune presenter checkpoints.');
    }

    if (typeof data === 'number') return data;
    if (Array.isArray(data) && typeof data[0] === 'number') return data[0];
    return 0;
}
