/**
 * CORS Validation Utility
 *
 * Provides secure cross-origin resource sharing validation for API routes.
 * Allows the app's own origin plus the origins configured in the environment.
 */

import { NextRequest } from 'next/server';
import { getConfiguredOrigins } from '../config/site';

const DEV_LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function isDevLoopbackOrigin(origin: string): boolean {
    try {
        const url = new URL(origin);
        return (
            (url.protocol === 'http:' || url.protocol === 'https:') &&
            DEV_LOOPBACK_HOSTS.has(url.hostname)
        );
    } catch {
        return false;
    }
}

/**
 * True when the request comes from a page served by this same app.
 */
function isSameOrigin(origin: string, request: NextRequest): boolean {
    const host = request.headers.get('x-forwarded-host')?.split(',')[0].trim()
        || request.headers.get('host')
        || request.nextUrl.host;
    try {
        return new URL(origin).host === host;
    } catch {
        return false;
    }
}

/**
 * Validate if an origin is allowed. Pass the request so the app's own origin
 * is accepted without configuration.
 */
export function isOriginAllowed(origin: string | null, request?: NextRequest): boolean {
    if (!origin) return false;
    if (getConfiguredOrigins().includes(origin)) return true;
    if (request && isSameOrigin(origin, request)) return true;

    // Local development convenience: allow any localhost/loopback port.
    return process.env.NODE_ENV !== 'production' && isDevLoopbackOrigin(origin);
}

/**
 * Get CORS headers for a response
 * Only sets Access-Control-Allow-Origin if origin is allowed
 */
export function getCorsHeaders(origin: string | null, request?: NextRequest): Record<string, string> {
    const headers: Record<string, string> = {
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
        'Access-Control-Max-Age': '86400', // 24 hours
        'Access-Control-Allow-Credentials': 'true',
    };

    // Only set allowed origin if it's in our whitelist
    if (origin && isOriginAllowed(origin, request)) {
        headers['Access-Control-Allow-Origin'] = origin;
    }

    return headers;
}
