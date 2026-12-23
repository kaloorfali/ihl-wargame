import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import {
  getServerPublicRuntimeConfig,
  isPublicSupabaseConfigured,
} from '../../../../lib/publicRuntimeConfig';
import { getCorsHeaders, isOriginAllowed } from '../../../../utils/cors';
import { normalizePresenterChannelCode } from '../../../../utils/presenterChannelCode';

export const runtime = 'nodejs';

const ChannelActionSchema = z.object({
  action: z.enum(['deactivate', 'close']),
}).strict();

class PresenterChannelRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

interface RouteContext {
  params: Promise<{ channelCode: string }> | { channelCode: string };
}

function jsonResponse(request: NextRequest, body: unknown, status = 200): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set('Cache-Control', 'no-store');
  Object.entries(getCorsHeaders(request.headers.get('origin'), request)).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

function errorResponse(request: NextRequest, error: unknown, status = 500): NextResponse {
  const message = error instanceof Error ? error.message : 'Presenter channel request failed.';
  return jsonResponse(request, { error: message }, status);
}

async function getChannelCode(context: RouteContext): Promise<string> {
  const params = await context.params;
  const code = normalizePresenterChannelCode(params.channelCode);
  if (!code) {
    throw new PresenterChannelRequestError('Channel code is invalid.', 400);
  }
  return code;
}

async function getSupabaseForRequest(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin && !isOriginAllowed(origin, request)) {
    throw new PresenterChannelRequestError('Origin not allowed', 403);
  }

  const cookieToken = request.cookies.get('sb-access-token')?.value;
  const authHeader = request.headers.get('authorization') || (cookieToken ? `Bearer ${cookieToken}` : null);
  if (!authHeader) {
    throw new PresenterChannelRequestError('Session expired. Please sign in again.', 401);
  }

  const supabaseConfig = getServerPublicRuntimeConfig();
  const { supabaseUrl, supabaseAnonKey } = supabaseConfig;
  if (!isPublicSupabaseConfigured(supabaseConfig) || !supabaseUrl || !supabaseAnonKey) {
    throw new PresenterChannelRequestError('Cloud features not configured', 503);
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authHeader } },
  });

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new PresenterChannelRequestError('Session expired. Please sign in again.', 401);
  }

  return supabase;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const channelCode = await getChannelCode(context);
    const supabase = await getSupabaseForRequest(request);
    const body = ChannelActionSchema.parse(await request.json());

    if (body.action === 'deactivate') {
      const { error: hostError } = await supabase.rpc('mark_presenter_host_disconnected', { p_channel_code: channelCode });
      if (hostError) {
        return errorResponse(request, new Error(hostError.message || 'Failed to mark presenter disconnected'), 500);
      }

      const { error } = await supabase.rpc('mark_channel_empty', { p_channel_code: channelCode });
      if (error) {
        return errorResponse(request, new Error(error.message || 'Failed to mark channel idle'), 500);
      }
      return jsonResponse(request, { ok: true });
    }

    const { error } = await supabase.rpc('close_channel_permanently', { p_channel_code: channelCode });
    if (error) {
      return errorResponse(request, new Error(error.message || 'Failed to close channel'), 500);
    }
    return jsonResponse(request, { ok: true });
  } catch (error) {
    const status = error instanceof PresenterChannelRequestError
      ? error.status
      : error instanceof z.ZodError
        ? 400
        : 500;
    return errorResponse(request, error, status);
  }
}
