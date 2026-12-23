import { NextRequest, NextResponse } from 'next/server';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import {
  getServerPublicRuntimeConfig,
  isPublicSupabaseConfigured,
} from '../../../lib/publicRuntimeConfig';
import { getCorsHeaders, isOriginAllowed } from '../../../utils/cors';
import {
  isSupabasePoolTimeout,
  SUPABASE_POOL_SATURATED_MESSAGE,
} from '../../../utils/supabasePoolHealth';
import { CloudSaveSlot, CloudSaveSlotSummary } from '../../../types';

const MAX_CLOUD_SAVE_PAYLOAD_BYTES = 5 * 1024 * 1024;
const MAX_CLOUD_SAVE_SLOT_NAME_LENGTH = 48;
const MAX_JSON_BODY_BYTES = MAX_CLOUD_SAVE_PAYLOAD_BYTES + 128 * 1024;
const CONTENT_LENGTH_PATTERN = /^\d+$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/g;
const GUARDED_UPDATE_RPC = 'update_cloud_save_slot_guarded';
const LEGACY_UPDATE_RPC = 'update_cloud_save_slot';
const SAVE_CONFLICT_MESSAGE = 'Save conflict. Project changed in another tab or device. Refresh or load the latest version before saving.';
const SLOT_NAME_CONFLICT_MESSAGE = 'Slot name already exists';

type SupabaseErrorLike = { code?: string; message?: string } | null | undefined;

interface CloudSaveSlotSummaryRow {
  id: string;
  slot_name: string;
  created_at: string;
  updated_at: string;
  last_loaded_at: string | null;
}

interface CloudSaveSlotRow extends CloudSaveSlotSummaryRow {
  owner_id: string;
  payload: Record<string, unknown>;
}

export class CloudSaveRouteError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code = 'cloud_save_error'
  ) {
    super(message);
    this.name = 'CloudSaveRouteError';
  }
}

export const SlotIdSchema = z.string().regex(UUID_PATTERN, 'Slot id is invalid.');

const JsonObjectSchema = z.custom<Record<string, unknown>>(
  value => Boolean(value) && typeof value === 'object' && !Array.isArray(value),
  'Cloud save payload must be a scenario object.'
);

export const CreateCloudSaveBodySchema = z.object({
  slotName: z.string().min(1).max(MAX_CLOUD_SAVE_SLOT_NAME_LENGTH),
  payload: JsonObjectSchema,
}).strict();

export const UpdateCloudSaveBodySchema = z.object({
  payload: JsonObjectSchema,
  expectedUpdatedAt: z.string().min(1).nullable().optional(),
}).strict();

export const RenameCloudSaveBodySchema = z.object({
  slotName: z.string().min(1).max(MAX_CLOUD_SAVE_SLOT_NAME_LENGTH),
  expectedUpdatedAt: z.string().min(1).nullable().optional(),
}).strict();

function getUtf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function normalizeCloudSaveSlotName(slotName: string): string {
  const normalized = slotName
    .replace(CONTROL_CHAR_PATTERN, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return normalized.length > MAX_CLOUD_SAVE_SLOT_NAME_LENGTH
    ? normalized.slice(0, MAX_CLOUD_SAVE_SLOT_NAME_LENGTH).trimEnd()
    : normalized;
}

function prepareCloudSaveSlotName(slotName: string): string {
  const normalized = normalizeCloudSaveSlotName(slotName);
  if (!normalized) {
    throw new CloudSaveRouteError(400, 'Slot name is required.', 'invalid_slot_name');
  }
  return normalized;
}

function validateCloudSavePayload(payload: Record<string, unknown>): Record<string, unknown> {
  let serialized: string;
  try {
    serialized = JSON.stringify(payload);
  } catch {
    throw new CloudSaveRouteError(400, 'Cloud save payload contains data that cannot be serialized.', 'invalid_payload');
  }

  if (!serialized) {
    throw new CloudSaveRouteError(400, 'Cloud save payload could not be serialized.', 'invalid_payload');
  }

  if (getUtf8ByteLength(serialized) > MAX_CLOUD_SAVE_PAYLOAD_BYTES) {
    throw new CloudSaveRouteError(
      413,
      'Cloud save payload is too large. Remove large image overlays or attachments, or export the scenario to a local file.',
      'payload_too_large'
    );
  }

  return payload;
}

function firstRow<T>(data: T[] | T | null): T | null {
  if (!data) return null;
  return Array.isArray(data) ? data[0] ?? null : data;
}

function mapSummary(row: CloudSaveSlotSummaryRow): CloudSaveSlotSummary {
  return {
    id: row.id,
    slotName: row.slot_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoadedAt: row.last_loaded_at,
  };
}

function mapSlot(row: CloudSaveSlotRow): CloudSaveSlot {
  return {
    id: row.id,
    ownerId: row.owner_id,
    slotName: row.slot_name,
    payload: row.payload,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoadedAt: row.last_loaded_at,
  };
}

function isMissingGuardedUpdateRpc(error: SupabaseErrorLike): boolean {
  const message = (error?.message ?? '').toLowerCase();
  return error?.code === 'PGRST202'
    || error?.code === '42883'
    || (
      message.includes(GUARDED_UPDATE_RPC)
      && (
        message.includes('could not find')
        || message.includes('does not exist')
        || message.includes('not exist')
        || message.includes('not found')
      )
    );
}

function timestampsMatch(left: string, right: string): boolean {
  const leftTime = Date.parse(left);
  const rightTime = Date.parse(right);
  if (Number.isFinite(leftTime) && Number.isFinite(rightTime)) {
    return leftTime === rightTime;
  }
  return left === right;
}

function throwSupabaseError(error: SupabaseErrorLike, fallback: string): never {
  if (isSupabasePoolTimeout(error)) {
    throw new CloudSaveRouteError(503, SUPABASE_POOL_SATURATED_MESSAGE, 'supabase_pool_saturated');
  }

  const message = error?.message || fallback;
  const lower = message.toLowerCase();
  if (error?.code === '23505' || lower.includes(SLOT_NAME_CONFLICT_MESSAGE.toLowerCase())) {
    throw new CloudSaveRouteError(409, SLOT_NAME_CONFLICT_MESSAGE, 'slot_name_conflict');
  }

  throw new CloudSaveRouteError(500, message, error?.code || 'supabase_error');
}

export function jsonResponse(
  request: NextRequest,
  body: unknown,
  status = 200
): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set('Cache-Control', 'no-store');
  Object.entries(getCorsHeaders(request.headers.get('origin'), request)).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

export function errorResponse(request: NextRequest, error: unknown): NextResponse {
  if (error instanceof CloudSaveRouteError) {
    return jsonResponse(request, { error: error.message, code: error.code }, error.status);
  }

  const message = error instanceof Error ? error.message : 'Cloud save request failed.';
  return jsonResponse(request, { error: message, code: 'cloud_save_error' }, 500);
}

export function validateOrigin(request: NextRequest): void {
  const origin = request.headers.get('origin');
  if (origin && !isOriginAllowed(origin, request)) {
    throw new CloudSaveRouteError(403, 'Origin not allowed', 'origin_not_allowed');
  }
}

export function optionsResponse(request: NextRequest): NextResponse {
  const origin = request.headers.get('origin');
  if (origin && !isOriginAllowed(origin, request)) {
    return new NextResponse(null, { status: 403 });
  }

  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(origin, request),
  });
}

export async function readJsonBody<T>(
  request: NextRequest,
  schema: z.ZodType<T>
): Promise<T> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new CloudSaveRouteError(415, 'Content-Type must be application/json.', 'invalid_content_type');
  }

  const contentLength = request.headers.get('content-length');
  if (contentLength) {
    if (!CONTENT_LENGTH_PATTERN.test(contentLength)) {
      throw new CloudSaveRouteError(400, 'Invalid Content-Length header.', 'invalid_content_length');
    }
    if (Number.parseInt(contentLength, 10) > MAX_JSON_BODY_BYTES) {
      throw new CloudSaveRouteError(413, 'Cloud save request body is too large.', 'request_too_large');
    }
  }

  const text = await request.text();
  if (getUtf8ByteLength(text) > MAX_JSON_BODY_BYTES) {
    throw new CloudSaveRouteError(413, 'Cloud save request body is too large.', 'request_too_large');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new CloudSaveRouteError(400, 'Request body must be valid JSON.', 'invalid_json');
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    throw new CloudSaveRouteError(400, 'Invalid cloud save request body.', 'invalid_body');
  }

  return result.data;
}

export async function getAuthenticatedCloudContext(request: NextRequest): Promise<{
  userId: string;
  supabase: SupabaseClient;
}> {
  validateOrigin(request);

  const cookieToken = request.cookies.get('sb-access-token')?.value;
  const authHeader = request.headers.get('authorization') || (cookieToken ? `Bearer ${cookieToken}` : null);
  if (!authHeader) {
    throw new CloudSaveRouteError(401, 'Session expired. Please sign in again.', 'not_authenticated');
  }

  const supabaseConfig = getServerPublicRuntimeConfig();
  const { supabaseUrl, supabaseAnonKey } = supabaseConfig;

  if (!isPublicSupabaseConfigured(supabaseConfig) || !supabaseUrl || !supabaseAnonKey) {
    throw new CloudSaveRouteError(500, 'Cloud features are not configured.', 'cloud_not_configured');
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: {
        Authorization: authHeader,
      },
    },
  });

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new CloudSaveRouteError(401, 'Session expired. Please sign in again.', 'not_authenticated');
  }

  return { userId: data.user.id, supabase };
}

export async function listSlots(supabase: SupabaseClient, ownerId: string): Promise<CloudSaveSlotSummary[]> {
  const { data, error } = await supabase.rpc('list_cloud_save_slots', {
    p_owner_id: ownerId,
  });

  if (error) throwSupabaseError(error, 'Failed to load cloud saves.');
  const rows = (data as CloudSaveSlotSummaryRow[] | null) ?? [];
  return rows.map(mapSummary);
}

export async function createSlot(
  supabase: SupabaseClient,
  ownerId: string,
  slotName: string,
  payload: Record<string, unknown>
): Promise<CloudSaveSlotSummary> {
  const { data, error } = await supabase.rpc('create_cloud_save_slot', {
    p_owner_id: ownerId,
    p_slot_name: prepareCloudSaveSlotName(slotName),
    p_payload: validateCloudSavePayload(payload),
  });

  if (error) throwSupabaseError(error, 'Failed to create cloud save slot.');
  const row = firstRow(data as CloudSaveSlotSummaryRow[] | null);
  if (!row) throw new CloudSaveRouteError(500, 'Cloud save create returned no data.', 'empty_response');
  return mapSummary(row);
}

export async function getSlot(
  supabase: SupabaseClient,
  ownerId: string,
  slotId: string
): Promise<CloudSaveSlot | null> {
  const { data, error } = await supabase.rpc('get_cloud_save_slot', {
    p_owner_id: ownerId,
    p_slot_id: slotId,
  });

  if (error) throwSupabaseError(error, 'Failed to load cloud save slot.');
  const row = firstRow(data as CloudSaveSlotRow[] | null);
  return row ? mapSlot(row) : null;
}

export async function updateSlot(
  supabase: SupabaseClient,
  ownerId: string,
  slotId: string,
  payload: Record<string, unknown>,
  expectedUpdatedAt?: string | null
): Promise<CloudSaveSlotSummary> {
  const guardedResponse = await supabase.rpc(GUARDED_UPDATE_RPC, {
    p_owner_id: ownerId,
    p_slot_id: slotId,
    p_payload: validateCloudSavePayload(payload),
    p_expected_updated_at: expectedUpdatedAt ?? null,
  });

  let data = guardedResponse.data;
  let error = guardedResponse.error;

  if (error && isMissingGuardedUpdateRpc(error)) {
    if (expectedUpdatedAt) {
      const currentSlot = await getSlot(supabase, ownerId, slotId);
      if (!currentSlot) {
        throw new CloudSaveRouteError(404, 'Cloud save slot not found.', 'not_found');
      }
      if (!timestampsMatch(currentSlot.updatedAt, expectedUpdatedAt)) {
        throw new CloudSaveRouteError(409, SAVE_CONFLICT_MESSAGE, 'save_conflict');
      }
    }

    const legacyResponse = await supabase.rpc(LEGACY_UPDATE_RPC, {
      p_owner_id: ownerId,
      p_slot_id: slotId,
      p_payload: validateCloudSavePayload(payload),
    });
    data = legacyResponse.data;
    error = legacyResponse.error;
  }

  if (error) throwSupabaseError(error, 'Failed to update cloud save slot.');
  const row = firstRow(data as CloudSaveSlotSummaryRow[] | null);
  if (!row) throw new CloudSaveRouteError(500, 'Cloud save update returned no data.', 'empty_response');
  return mapSummary(row);
}

export async function renameSlot(
  supabase: SupabaseClient,
  ownerId: string,
  slotId: string,
  slotName: string
): Promise<CloudSaveSlotSummary> {
  const { data, error } = await supabase.rpc('rename_cloud_save_slot', {
    p_owner_id: ownerId,
    p_slot_id: slotId,
    p_slot_name: prepareCloudSaveSlotName(slotName),
  });

  if (error) throwSupabaseError(error, 'Failed to rename cloud save slot.');
  const row = firstRow(data as CloudSaveSlotSummaryRow[] | null);
  if (!row) throw new CloudSaveRouteError(500, 'Cloud save rename returned no data.', 'empty_response');
  return mapSummary(row);
}

export async function deleteSlot(
  supabase: SupabaseClient,
  ownerId: string,
  slotId: string
): Promise<boolean> {
  const { data, error } = await supabase.rpc('delete_cloud_save_slot', {
    p_owner_id: ownerId,
    p_slot_id: slotId,
  });

  if (error) throwSupabaseError(error, 'Failed to delete cloud save slot.');
  const normalized = firstRow(data as boolean[] | boolean | Record<string, unknown> | null);
  if (typeof normalized === 'boolean') return normalized;
  if (normalized && typeof normalized === 'object' && 'deleted' in normalized) {
    return Boolean((normalized as { deleted?: unknown }).deleted);
  }
  return Boolean(normalized);
}

export async function markSlotLoaded(
  supabase: SupabaseClient,
  ownerId: string,
  slotId: string
): Promise<CloudSaveSlotSummary | null> {
  const { data, error } = await supabase.rpc('mark_cloud_save_slot_loaded', {
    p_owner_id: ownerId,
    p_slot_id: slotId,
  });

  if (error) throwSupabaseError(error, 'Failed to mark cloud save slot as loaded.');
  const row = firstRow(data as CloudSaveSlotSummaryRow[] | null);
  return row ? mapSummary(row) : null;
}
