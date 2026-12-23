import { NextRequest, NextResponse } from 'next/server';
import { OverpassError, queryOverpass } from '../../../../services/data/providers/osm/overpassServers';
import { getCorsHeaders, isOriginAllowed } from '../../../../utils/cors';

export const runtime = 'nodejs';

const MAX_QUERY_BYTES = 96 * 1024;
const CACHE_TTL_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 35_000;
const CONTENT_LENGTH_PATTERN = /^\d+$/;

const cache = new Map<string, { expiresAt: number; body: unknown }>();

function getUtf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function jsonResponse(request: NextRequest, body: unknown, status = 200): NextResponse {
  const response = NextResponse.json(body, { status });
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

  const now = Date.now();
  const cached = cache.get(query);
  if (cached && cached.expiresAt > now) {
    return jsonResponse(request, cached.body);
  }
  if (cached) {
    cache.delete(query);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const body = await queryOverpass(query, controller.signal);
    cache.set(query, { expiresAt: now + CACHE_TTL_MS, body });
    if (cache.size > 200) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) cache.delete(oldestKey);
    }
    return jsonResponse(request, body);
  } catch (error) {
    if (error instanceof OverpassError) {
      return jsonResponse(request, { error: error.message }, error.status);
    }
    const message = error instanceof Error && error.name === 'AbortError'
      ? 'Overpass request timed out.'
      : 'Overpass request failed.';
    return jsonResponse(request, { error: message }, 502);
  } finally {
    clearTimeout(timeout);
  }
}
