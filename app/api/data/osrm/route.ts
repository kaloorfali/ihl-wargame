import { NextRequest, NextResponse } from 'next/server';
import { getCorsHeaders, isOriginAllowed } from '../../../../utils/cors';
import { createRateLimiter, getClientAddress } from '../../../../utils/requestRateLimit';
import type { Position } from '../../../../types';

export const runtime = 'nodejs';

const DEFAULT_OSRM_BASE_URL = 'https://router.project-osrm.org';
const MAX_REQUEST_BYTES = 16 * 1024;
const MAX_ROUTE_POINTS = 25;
const CACHE_TTL_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 25_000;
const CONTENT_LENGTH_PATTERN = /^\d+$/;

const cache = new Map<string, { expiresAt: number; body: unknown }>();
/** Only routes that are not in the cache count. A whole class may share one address. */
const rateLimiter = createRateLimiter(120, 60_000);

function getOsrmBaseUrl(): string {
  return (process.env.OSRM_ROUTE_BASE_URL || DEFAULT_OSRM_BASE_URL).replace(/\/+$/, '');
}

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

function isFinitePosition(value: unknown): value is Position {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Position;
  return Number.isFinite(candidate.lat)
    && Number.isFinite(candidate.lng)
    && candidate.lat >= -90
    && candidate.lat <= 90
    && candidate.lng >= -180
    && candidate.lng <= 180;
}

function normalizePoints(value: unknown): Position[] | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > MAX_ROUTE_POINTS) {
    return null;
  }

  const points = value
    .filter(isFinitePosition)
    .map(point => ({ lat: point.lat, lng: point.lng }));

  return points.length === value.length ? points : null;
}

function buildRouteUrl(points: readonly Position[]): string {
  const coordinates = points.map(point => `${point.lng},${point.lat}`).join(';');
  return `${getOsrmBaseUrl()}/route/v1/driving/${coordinates}?overview=full&geometries=geojson&steps=false`;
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
    if (Number.parseInt(contentLength, 10) > MAX_REQUEST_BYTES) {
      return jsonResponse(request, { error: 'OSRM route request is too large.' }, 413);
    }
  }

  const rawBody = await request.text();
  if (getUtf8ByteLength(rawBody) > MAX_REQUEST_BYTES) {
    return jsonResponse(request, { error: 'OSRM route request is too large.' }, 413);
  }

  let body: { points?: unknown };
  try {
    body = JSON.parse(rawBody) as { points?: unknown };
  } catch {
    return jsonResponse(request, { error: 'OSRM route request must be valid JSON.' }, 400);
  }

  const points = normalizePoints(body.points);
  if (!points) {
    return jsonResponse(request, { error: `OSRM route request requires 2-${MAX_ROUTE_POINTS} valid points.` }, 400);
  }

  const routeUrl = buildRouteUrl(points);
  const now = Date.now();
  const cached = cache.get(routeUrl);
  if (cached && cached.expiresAt > now) {
    return jsonResponse(request, cached.body);
  }
  if (cached) {
    cache.delete(routeUrl);
  }

  const waitSeconds = rateLimiter.check(getClientAddress(request), now);
  if (waitSeconds > 0) {
    const response = jsonResponse(request, { error: 'Too many route searches. Wait a moment and try again.' }, 429);
    response.headers.set('Retry-After', String(waitSeconds));
    return response;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(routeUrl, {
      headers: {
        'User-Agent': 'IHL-Wargame/1.0 route-planning-training',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return jsonResponse(request, { error: `OSRM API error: ${response.status}` }, response.status);
    }

    const routeBody = await response.json();
    cache.set(routeUrl, { expiresAt: now + CACHE_TTL_MS, body: routeBody });
    if (cache.size > 200) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) cache.delete(oldestKey);
    }
    return jsonResponse(request, routeBody);
  } catch (error) {
    const message = error instanceof Error && error.name === 'AbortError'
      ? 'OSRM request timed out.'
      : 'OSRM request failed.';
    return jsonResponse(request, { error: message }, 502);
  } finally {
    clearTimeout(timeout);
  }
}
