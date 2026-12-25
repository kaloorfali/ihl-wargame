import { NextRequest, NextResponse } from 'next/server';
import { isSupportedOverpassQuery, MAX_OVERPASS_QUERY_LENGTH } from '../../../../services/data/providers/osm/overpassQuery';
import { OverpassError, queryOverpass } from '../../../../services/data/providers/osm/overpassServers';
import { getCorsHeaders, isOriginAllowed } from '../../../../utils/cors';
import { createRateLimiter, getClientAddress } from '../../../../utils/requestRateLimit';

export const runtime = 'nodejs';

const MAX_QUERY_BYTES = MAX_OVERPASS_QUERY_LENGTH;
const CACHE_TTL_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 35_000;
const CONTENT_LENGTH_PATTERN = /^\d+$/;

/** Only searches that are not in the cache count. A whole class may share one address. */
const MAX_SEARCHES_PER_MINUTE = 60;
const MAX_SEARCHES_AT_ONCE = 12;
const MAX_CACHED_ANSWER_LENGTH = 2 * 1024 * 1024;
const MAX_CACHE_LENGTH = 32 * 1024 * 1024;

const cache = new Map<string, { expiresAt: number; body: string }>();
let cacheLength = 0;
let searchesUnderWay = 0;
const rateLimiter = createRateLimiter(MAX_SEARCHES_PER_MINUTE, 60_000);

function forget(query: string): void {
  const entry = cache.get(query);
  if (!entry) return;
  cacheLength -= entry.body.length;
  cache.delete(query);
}

function remember(query: string, body: string, expiresAt: number): void {
  if (body.length > MAX_CACHED_ANSWER_LENGTH) return;
  forget(query);
  cache.set(query, { expiresAt, body });
  cacheLength += body.length;
  for (const oldest of cache.keys()) {
    if (cacheLength <= MAX_CACHE_LENGTH && cache.size <= 200) break;
    forget(oldest);
  }
}

function getUtf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function jsonResponse(request: NextRequest, body: unknown, status = 200): NextResponse {
  return textResponse(request, JSON.stringify(body), status);
}

function textResponse(request: NextRequest, json: string, status = 200): NextResponse {
  const response = new NextResponse(json, { status, headers: { 'Content-Type': 'application/json' } });
  response.headers.set('Cache-Control', 'no-store');
  Object.entries(getCorsHeaders(request.headers.get('origin'), request)).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

function validateOrigin(request: NextRequest): NextResponse | null {
  const origin = request.headers.get('origin');
  if (origin && !isOriginAllowed(origin, request)) {
    return jsonResponse(request, { error: 'Origin not allowed' }, 403);
  }
  return null;
}

export function OPTIONS(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin && !isOriginAllowed(origin, request)) {
    return new NextResponse(null, { status: 403 });
  }
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(origin, request),
  });
}

export async function POST(request: NextRequest) {
  const originError = validateOrigin(request);
  if (originError) return originError;

  const contentLength = request.headers.get('content-length');
  if (contentLength) {
    if (!CONTENT_LENGTH_PATTERN.test(contentLength)) {
      return jsonResponse(request, { error: 'Invalid Content-Length header.' }, 400);
    }
    if (Number.parseInt(contentLength, 10) > MAX_QUERY_BYTES) {
      return jsonResponse(request, { error: 'Overpass query is too large.' }, 413);
    }
  }

  const query = await request.text();
  if (getUtf8ByteLength(query) > MAX_QUERY_BYTES) {
    return jsonResponse(request, { error: 'Overpass query is too large.' }, 413);
  }
  if (!query.trim()) {
    return jsonResponse(request, { error: 'Overpass query is required.' }, 400);
  }

  if (!isSupportedOverpassQuery(query)) {
    return jsonResponse(request, { error: 'This Overpass query is not supported.' }, 400);
  }

  const now = Date.now();
  const cached = cache.get(query);
  if (cached && cached.expiresAt > now) {
    return textResponse(request, cached.body);
  }
  forget(query);

  const waitSeconds = rateLimiter.check(getClientAddress(request), now) || (searchesUnderWay >= MAX_SEARCHES_AT_ONCE ? 5 : 0);
  if (waitSeconds > 0) {
    const response = jsonResponse(request, { error: 'Too many map searches. Wait a moment and try again.' }, 429);
    response.headers.set('Retry-After', String(waitSeconds));
    return response;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  searchesUnderWay += 1;
  try {
    const body = JSON.stringify(await queryOverpass(query, controller.signal));
    remember(query, body, now + CACHE_TTL_MS);
    return textResponse(request, body);
  } catch (error) {
    if (error instanceof OverpassError) {
      return jsonResponse(request, { error: error.message }, error.status);
    }
    const message = error instanceof Error && error.name === 'AbortError'
      ? 'Overpass request timed out.'
      : 'Overpass request failed.';
    return jsonResponse(request, { error: message }, 502);
  } finally {
    searchesUnderWay -= 1;
    clearTimeout(timeout);
  }
}
