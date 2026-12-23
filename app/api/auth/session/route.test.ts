import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { createClientMock, getUserMock } = vi.hoisted(() => {
  const getUser = vi.fn();
  return {
    getUserMock: getUser,
    createClientMock: vi.fn(() => ({
      auth: {
        getUser,
      },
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

function createSessionRequest(body: object): NextRequest {
  return new NextRequest('https://wargame.example.org/api/auth/session', {
    method: 'POST',
    headers: {
      Origin: 'https://wargame.example.org',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

function createRawSessionRequest(
  rawBody: string,
  headers: Record<string, string> = {}
): NextRequest {
  return new NextRequest('https://wargame.example.org/api/auth/session', {
    method: 'POST',
    headers: {
      Origin: 'https://wargame.example.org',
      'Content-Type': 'application/json',
      ...headers,
    },
    body: rawBody,
  });
}

describe('/api/auth/session', () => {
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

    createClientMock.mockClear();
    getUserMock.mockReset();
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

  it('refuses sign-ins when the installation has no Supabase address', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    const response = await POST(createSessionRequest({ access_token: 'access-token', expires_in: 120 }));

    expect(response.status).toBe(500);
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('checks the token against the configured Supabase address', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://supabase.example.org';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    getUserMock.mockResolvedValue({
      data: { user: { id: 'user-id' } },
      error: null,
    });

    const response = await POST(createSessionRequest({
      access_token: 'access-token',
      expires_in: 120,
    }));

    expect(response.status).toBe(200);
    expect(createClientMock).toHaveBeenCalledWith(
      'https://supabase.example.org',
      'anon-key',
      expect.objectContaining({
        auth: expect.objectContaining({
          autoRefreshToken: false,
          persistSession: false,
        }),
      })
    );
    expect(response.headers.get('set-cookie')).toContain('sb-access-token=access-token');
  });

  it('returns service unavailable instead of throwing a 500 when token validation fails unexpectedly', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://supabase.example.org';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    getUserMock.mockRejectedValue(new Error('fetch failed'));

    const response = await POST(createSessionRequest({
      access_token: 'access-token',
      expires_in: 120,
    }));

    await expect(response.json()).resolves.toEqual({ error: 'Auth service unavailable' });
    expect(response.status).toBe(503);
  });

  it('rejects malformed session payloads without contacting Supabase', async () => {
    const response = await POST(createRawSessionRequest('null'));

    await expect(response.json()).resolves.toEqual({ error: 'Invalid session payload' });
    expect(response.status).toBe(400);
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('rejects non-string access tokens without contacting Supabase', async () => {
    const response = await POST(createSessionRequest({
      access_token: 123,
      expires_in: 120,
    }));

    await expect(response.json()).resolves.toEqual({ error: 'Invalid session payload' });
    expect(response.status).toBe(400);
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('rejects invalid content length headers before reading the body', async () => {
    const response = await POST(createRawSessionRequest('{}', {
      'Content-Length': '12abc',
    }));

    await expect(response.json()).resolves.toEqual({ error: 'Invalid Content-Length header' });
    expect(response.status).toBe(400);
    expect(createClientMock).not.toHaveBeenCalled();
  });
});
