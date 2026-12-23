import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { createClientMock, getUserMock, rpcMock } = vi.hoisted(() => {
  const getUser = vi.fn();
  const rpc = vi.fn();
  return {
    getUserMock: getUser,
    rpcMock: rpc,
    createClientMock: vi.fn(() => ({
      auth: {
        getUser,
      },
      rpc,
    })),
  };
});

vi.mock('@supabase/supabase-js', () => ({
  createClient: createClientMock,
}));

import { POST } from './route';

const ENV_KEYS = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
] as const;

type EnvKey = (typeof ENV_KEYS)[number];

function createPresenterActionRequest(channelCode: string, body: object): NextRequest {
  return new NextRequest(`https://wargame.example.org/api/presenter-channels/${channelCode}`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer access-token',
      Origin: 'https://wargame.example.org',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

describe('/api/presenter-channels/[channelCode]', () => {
  let previousEnv: Record<EnvKey, string | undefined>;

  beforeEach(() => {
    previousEnv = {
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    };

    for (const key of ENV_KEYS) {
      delete process.env[key];
    }

    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://supabase.example.org';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    createClientMock.mockClear();
    getUserMock.mockReset();
    rpcMock.mockReset();
    getUserMock.mockResolvedValue({
      data: { user: { id: 'user-id' } },
      error: null,
    });
    rpcMock.mockResolvedValue({ data: true, error: null });
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      const value = previousEnv[key];
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  it('accepts current 24-character channel codes and passes lowercase codes to close RPC', async () => {
    const response = await POST(
      createPresenterActionRequest('E4394462BA92548CE537D608', { action: 'close' }),
      { params: { channelCode: 'E4394462BA92548CE537D608' } }
    );

    expect(response.status).toBe(200);
    expect(rpcMock).toHaveBeenCalledWith('close_channel_permanently', {
      p_channel_code: 'e4394462ba92548ce537d608',
    });
  });

  it('maps malformed channel codes to a 400 instead of a 500', async () => {
    const response = await POST(
      createPresenterActionRequest('alpha1', { action: 'close' }),
      { params: { channelCode: 'alpha1' } }
    );

    await expect(response.json()).resolves.toEqual({ error: 'Channel code is invalid.' });
    expect(response.status).toBe(400);
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('keeps legacy deactivate requests reconnectable by marking the channel idle', async () => {
    const response = await POST(
      createPresenterActionRequest('e4394462ba92548ce537d608', { action: 'deactivate' }),
      { params: { channelCode: 'e4394462ba92548ce537d608' } }
    );

    expect(response.status).toBe(200);
    expect(rpcMock).toHaveBeenCalledWith('mark_presenter_host_disconnected', {
      p_channel_code: 'e4394462ba92548ce537d608',
    });
    expect(rpcMock).toHaveBeenCalledWith('mark_channel_empty', {
      p_channel_code: 'e4394462ba92548ce537d608',
    });
  });
});
