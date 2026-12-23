import { NextRequest } from 'next/server';
import {
  CloudSaveRouteError,
  deleteSlot,
  errorResponse,
  getAuthenticatedCloudContext,
  getSlot,
  jsonResponse,
  optionsResponse,
  readJsonBody,
  RenameCloudSaveBodySchema,
  renameSlot,
  SlotIdSchema,
  updateSlot,
  UpdateCloudSaveBodySchema,
} from '../_shared';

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

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const slotId = await getSlotId(context);
    const { userId, supabase } = await getAuthenticatedCloudContext(request);
    const slot = await getSlot(supabase, userId, slotId);
    return jsonResponse(request, { slot });
  } catch (error) {
    return errorResponse(request, error);
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const slotId = await getSlotId(context);
    const { userId, supabase } = await getAuthenticatedCloudContext(request);
    const body = await readJsonBody(request, UpdateCloudSaveBodySchema);
    const slot = await updateSlot(supabase, userId, slotId, body.payload, body.expectedUpdatedAt);
    return jsonResponse(request, { slot });
  } catch (error) {
    return errorResponse(request, error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const slotId = await getSlotId(context);
    const { userId, supabase } = await getAuthenticatedCloudContext(request);
    const body = await readJsonBody(request, RenameCloudSaveBodySchema);
    const slot = await renameSlot(supabase, userId, slotId, body.slotName);
    return jsonResponse(request, { slot });
  } catch (error) {
    return errorResponse(request, error);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const slotId = await getSlotId(context);
    const { userId, supabase } = await getAuthenticatedCloudContext(request);
    const deleted = await deleteSlot(supabase, userId, slotId);
    return jsonResponse(request, { deleted });
  } catch (error) {
    return errorResponse(request, error);
  }
}
