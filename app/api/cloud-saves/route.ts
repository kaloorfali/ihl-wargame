import { NextRequest } from 'next/server';
import {
  CreateCloudSaveBodySchema,
  createSlot,
  errorResponse,
  getAuthenticatedCloudContext,
  jsonResponse,
  listSlots,
  optionsResponse,
  readJsonBody,
} from './_shared';

export const runtime = 'nodejs';

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}

export async function GET(request: NextRequest) {
  try {
    const { userId, supabase } = await getAuthenticatedCloudContext(request);
    const slots = await listSlots(supabase, userId);
    return jsonResponse(request, { slots });
  } catch (error) {
    return errorResponse(request, error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { userId, supabase } = await getAuthenticatedCloudContext(request);
    const body = await readJsonBody(request, CreateCloudSaveBodySchema);
    const slot = await createSlot(supabase, userId, body.slotName, body.payload);
    return jsonResponse(request, { slot }, 201);
  } catch (error) {
    return errorResponse(request, error);
  }
}
