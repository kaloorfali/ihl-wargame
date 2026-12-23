import { getSessionToken, isSupabaseConfigured } from '../lib/supabase';
import { normalizePresenterChannelCode } from '../utils/presenterChannelCode';

interface PresenterChannelResponse {
    channelCode: string;
}

async function presenterChannelRequest<T>(path: string, body: Record<string, unknown>): Promise<T> {
    if (!isSupabaseConfigured) {
        throw new Error('Cloud features not configured');
    }

    const token = await getSessionToken();
    if (!token) {
        throw new Error('Session expired. Please sign in again.');
    }

    const response = await fetch(path, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        credentials: 'include',
        body: JSON.stringify(body),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const message = typeof data.error === 'string' ? data.error : 'Presenter channel request failed.';
        throw new Error(message);
    }

    return data as T;
}

export async function createPresenterChannelServerSide(password?: string | null): Promise<string> {
    const data = await presenterChannelRequest<PresenterChannelResponse>('/api/presenter-channels', {
        password: password?.trim() || null,
    });
    const channelCode = normalizePresenterChannelCode(data.channelCode);
    if (!channelCode) {
        throw new Error('Presenter channel creation returned an invalid code.');
    }
    return channelCode;
}

export async function closePresenterChannelServerSide(channelCode: string): Promise<void> {
    const normalizedChannelCode = normalizePresenterChannelCode(channelCode);
    if (!normalizedChannelCode) {
        throw new Error('Channel code is invalid.');
    }
    await presenterChannelRequest(`/api/presenter-channels/${encodeURIComponent(normalizedChannelCode)}`, {
        action: 'close',
    });
}
