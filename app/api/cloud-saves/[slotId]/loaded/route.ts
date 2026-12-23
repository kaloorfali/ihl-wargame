import { NextRequest } from 'next/server';
import {
  CloudSaveRouteError,
  errorResponse,
  getAuthenticatedCloudContext,
  jsonResponse,
  markSlotLoaded,
  optionsResponse,
  SlotIdSchema,
} from '../../_shared';

export const runtime = 'nodejs';

interface RouteContext {
  params: Promise<{ slotId: string }> | { slotId: string };
}

async function getSlotId(context: RouteContext): Promise<string> {
  const params = await context.params;
  const parsed = SlotIdSchema.safeParse(params.slotId);
  if (!parsed.success) {
    throw new CloudSaveRouteError(400, 'Slot id is invalid.', 'invalid_slot_id');
  }
  return parsed.data;
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const slotId = await getSlotId(context);
    const { userId, supabase } = await getAuthenticatedCloudContext(request);
    const slot = await markSlotLoaded(supabase, userId, slotId);
    return jsonResponse(request, { slot });
  } catch (error) {
    return errorResponse(request, error);
  }
}
