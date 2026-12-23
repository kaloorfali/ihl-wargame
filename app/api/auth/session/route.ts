import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isOriginAllowed } from '../../../../utils/cors';
import {
  getServerPublicRuntimeConfig,
  isPublicSupabaseConfigured,
} from '../../../../lib/publicRuntimeConfig';

/**
 * Persist Supabase session tokens into HttpOnly cookies for server-side use.
 * This reduces exposure of long-lived tokens to client-side scripts.
 */

const MAX_SESSION_BODY_BYTES = 8 * 1024;
const CONTENT_LENGTH_PATTERN = /^\d+$/;

interface SessionSyncPayload {
  access_token?: string;
  expires_in?: number;
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function getUtf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function createNoStoreResponse(body: object, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}

function isJsonRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseSessionSyncPayload(value: unknown): SessionSyncPayload | null {
  if (!isJsonRecord(value)) {
    return null;
  }

  const accessTokenValue = value.access_token;
  if (accessTokenValue !== undefined && typeof accessTokenValue !== 'string') {
    return null;
  }

  const expiresInValue = value.expires_in;
  if (
    expiresInValue !== undefined &&
    (typeof expiresInValue !== 'number' || !Number.isFinite(expiresInValue) || expiresInValue <= 0)
  ) {
    return null;
  }

  return {
    access_token: accessTokenValue?.trim(),
    expires_in: expiresInValue,
  };
}

function clearSessionCookies(response: NextResponse, secure: boolean): void {
  response.cookies.set('sb-access-token', '', {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  response.cookies.set('sb-refresh-token', '', {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin && !isOriginAllowed(origin, request)) {
    return createNoStoreResponse({ error: 'Origin not allowed' }, 403);
  }

  const contentType = request.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return createNoStoreResponse({ error: 'Unsupported content type' }, 415);
  }

  const contentLength = request.headers.get('content-length');
  const trimmedContentLength = contentLength?.trim();
  if (trimmedContentLength && !CONTENT_LENGTH_PATTERN.test(trimmedContentLength)) {
    return createNoStoreResponse({ error: 'Invalid Content-Length header' }, 400);
  }

  const declaredLength = trimmedContentLength ? Number.parseInt(trimmedContentLength, 10) : null;
  if (declaredLength !== null && (!Number.isFinite(declaredLength) || declaredLength < 0)) {
    return createNoStoreResponse({ error: 'Invalid Content-Length header' }, 400);
  }
  if (declaredLength !== null && declaredLength > MAX_SESSION_BODY_BYTES) {
    return createNoStoreResponse({ error: 'Request body too large' }, 413);
  }

  let body: SessionSyncPayload | null = null;
  try {
    const rawBody = await request.text();
    if (getUtf8ByteLength(rawBody) > MAX_SESSION_BODY_BYTES) {
      return createNoStoreResponse({ error: 'Request body too large' }, 413);
    }
    body = parseSessionSyncPayload(JSON.parse(rawBody));
  } catch {
    return createNoStoreResponse({ error: 'Invalid JSON' }, 400);
  }

  if (!body) {
    return createNoStoreResponse({ error: 'Invalid session payload' }, 400);
  }

  const { access_token, expires_in } = body;
  const response = createNoStoreResponse({ status: 'ok' }, 200);
  const isSecureCookie =
    request.nextUrl.protocol === 'https:' || process.env.NODE_ENV === 'production';

  // Clear cookies if tokens are missing (logout)
  if (!access_token) {
    clearSessionCookies(response, isSecureCookie);
    return response;
  }

  const supabaseConfig = getServerPublicRuntimeConfig();
  const { supabaseUrl, supabaseAnonKey } = supabaseConfig;

  if (!isPublicSupabaseConfigured(supabaseConfig) || !supabaseUrl || !supabaseAnonKey) {
    return createNoStoreResponse({ error: 'Auth service is not configured' }, 500);
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  let user: Awaited<ReturnType<typeof supabase.auth.getUser>>['data']['user'] = null;
  let error: Awaited<ReturnType<typeof supabase.auth.getUser>>['error'] = null;

  try {
    const result = await supabase.auth.getUser(access_token);
    user = result.data.user;
    error = result.error;
  } catch {
    return createNoStoreResponse({ error: 'Auth service unavailable' }, 503);
  }

  if (error || !user) {
    const invalidResponse = createNoStoreResponse({ error: 'Invalid session token' }, 401);
    clearSessionCookies(invalidResponse, isSecureCookie);
    return invalidResponse;
  }

  const maxAge = Math.max(60, Math.min(60 * 60, expires_in ?? 60 * 60)); // cap at 1h

  response.cookies.set('sb-access-token', access_token, {
    httpOnly: true,
    secure: isSecureCookie,
    sameSite: 'lax',
    path: '/',
    maxAge,
  });

  // The server only needs the short-lived access token. Clear the legacy refresh
  // token cookie so long-lived credentials are not persisted server-side.
  response.cookies.set('sb-refresh-token', '', {
    httpOnly: true,
    secure: isSecureCookie,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });

  return response;
}
