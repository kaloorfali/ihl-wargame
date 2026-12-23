import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

type SupportedLinkType = 'magiclink' | 'recovery';

interface LinkRequestBody {
    type?: SupportedLinkType;
    email?: string;
}

const MAX_LINK_REQUEST_BODY_BYTES = 8 * 1024;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function createNoStoreResponse(body: object, status: number): NextResponse {
    return NextResponse.json(body, {
        status,
        headers: {
            'Cache-Control': 'no-store',
        },
    });
}

function isSupportedLinkType(value: string | undefined): value is SupportedLinkType {
    return value === 'magiclink' || value === 'recovery';
}

function getUtf8ByteLength(value: string): number {
    return new TextEncoder().encode(value).length;
}

function isLoopbackRequest(request: NextRequest): boolean {
    return LOOPBACK_HOSTS.has(request.nextUrl.hostname);
}

function secretMatches(provided: string | undefined, expected: string): boolean {
    if (!provided) return false;

    const providedBuffer = Buffer.from(provided);
    const expectedBuffer = Buffer.from(expected);
    if (providedBuffer.length !== expectedBuffer.length) {
        return false;
    }

    return timingSafeEqual(providedBuffer, expectedBuffer);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
    if (
        process.env.NODE_ENV === 'production' ||
        process.env.E2E_AUTH_TEST_ROUTE_ENABLED !== 'true' ||
        !isLoopbackRequest(request)
    ) {
        return createNoStoreResponse({ error: 'Not found.' }, 404);
    }

    const expectedSecret = process.env.E2E_AUTH_TEST_SECRET?.trim();
    if (!expectedSecret) {
        return createNoStoreResponse({ error: 'Not found.' }, 404);
    }

    const providedSecret = request.headers.get('x-e2e-test-secret')?.trim();
    if (!secretMatches(providedSecret, expectedSecret)) {
        return createNoStoreResponse({ error: 'Forbidden.' }, 403);
    }

    const contentType = request.headers.get('content-type') || '';
    if (!contentType.toLowerCase().includes('application/json')) {
        return createNoStoreResponse({ error: 'Unsupported content type.' }, 415);
    }

    const contentLength = request.headers.get('content-length');
    const declaredLength = contentLength ? Number.parseInt(contentLength, 10) : null;
    if (declaredLength !== null && (!Number.isFinite(declaredLength) || declaredLength < 0)) {
        return createNoStoreResponse({ error: 'Invalid Content-Length header.' }, 400);
    }
    if (declaredLength !== null && declaredLength > MAX_LINK_REQUEST_BODY_BYTES) {
        return createNoStoreResponse({ error: 'Request body too large.' }, 413);
    }

    let body: LinkRequestBody = {};
    try {
        const rawBody = await request.text();
        if (getUtf8ByteLength(rawBody) > MAX_LINK_REQUEST_BODY_BYTES) {
            return createNoStoreResponse({ error: 'Request body too large.' }, 413);
        }
        body = JSON.parse(rawBody);
    } catch {
        return createNoStoreResponse({ error: 'Invalid JSON.' }, 400);
    }

    const type = body.type;
    const email = body.email?.trim();

    if (!email || email.length > 320 || !EMAIL_PATTERN.test(email) || !isSupportedLinkType(type)) {
        return createNoStoreResponse({ error: 'A valid email and link type are required.' }, 400);
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (!supabaseUrl || !serviceRoleKey) {
        return createNoStoreResponse({ error: 'Supabase admin env is not configured.' }, 500);
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
        auth: {
            autoRefreshToken: false,
            persistSession: false,
        },
    });

    const redirectTo = `${request.nextUrl.origin}/auth/callback`;
    const { data, error } = await supabaseAdmin.auth.admin.generateLink({
        type,
        email,
        options: {
            redirectTo,
        },
    });

    if (error || !data.properties?.action_link) {
        return createNoStoreResponse(
            { error: error?.message || 'Failed to generate auth link.' },
            500
        );
    }

    return createNoStoreResponse(
        {
            actionLink: data.properties.action_link,
            redirectTo,
            type,
        },
        200
    );
}
