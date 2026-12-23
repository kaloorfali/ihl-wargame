import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import {
  getServerPublicRuntimeConfig,
  isPublicSupabaseConfigured,
} from '../../../lib/publicRuntimeConfig';
import { getCorsHeaders, isOriginAllowed } from '../../../utils/cors';
import { normalizePresenterChannelCode } from '../../../utils/presenterChannelCode';

export const runtime = 'nodejs';

const CreatePresenterChannelSchema = z.object({
  password: z.string().max(128).nullable().optional(),
}).strict();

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

async function getSupabaseForRequest(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin && !isOriginAllowed(origin, request)) {
    throw new Error('Origin not allowed');
  }

  const cookieToken = request.cookies.get('sb-access-token')?.value;
  const authHeader = request.headers.get('authorization') || (cookieToken ? `Bearer ${cookieToken}` : null);
  if (!authHeader) {
    throw new Error('Session expired. Please sign in again.');
  }

  const supabaseConfig = getServerPublicRuntimeConfig();
  const { supabaseUrl, supabaseAnonKey } = supabaseConfig;
  if (!isPublicSupabaseConfigured(supabaseConfig) || !supabaseUrl || !supabaseAnonKey) {
    throw new Error('Cloud features not configured');
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authHeader } },
  });

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error('Session expired. Please sign in again.');
  }

  return supabase;
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await getSupabaseForRequest(request);
    const body = CreatePresenterChannelSchema.parse(await request.json());
    const desiredPassword = body.password?.trim() || null;

    const createChannelRpc = supabase.rpc('create_presenter_channel', { p_scenario_id: null });
    const { data, error: dbError } = await createChannelRpc.single();
    if (dbError) {
      if (dbError.code === '42P01' || dbError.message?.includes('does not exist')) {
        return errorResponse(request, new Error('Presenter feature not configured. Please run the database migration.'), 503);
      }
      if (dbError.code === '42883' || dbError.code === 'PGRST202') {
        return errorResponse(request, new Error('Presenter channel creation is not configured. Please run the database migration.'), 503);
      }
      return errorResponse(request, new Error(dbError.message || 'Failed to create channel'), 500);
    }
    if (!data) {
      return errorResponse(request, new Error('Failed to create channel'), 500);
    }

    const channelCode = normalizePresenterChannelCode((data as { channel_code: string }).channel_code);
    if (!channelCode) {
      return errorResponse(request, new Error('Presenter channel creation returned an invalid code'), 500);
    }
    if (desiredPassword) {
      const { error: passwordError } = await supabase.rpc('set_channel_password', {
        p_channel_code: channelCode,
        p_password: desiredPassword,
      });
      if (passwordError) {
        return errorResponse(request, new Error(passwordError.message || 'Failed to set channel password'), 500);
      }
    }

    return jsonResponse(request, { channelCode });
  } catch (error) {
    return errorResponse(request, error, error instanceof z.ZodError ? 400 : 500);
  }
}
