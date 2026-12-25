import { z } from 'zod';
import { MAX_MESSAGES_PER_POST, type ClientMessage } from '../../../services/presenterRelay/protocol';
import { RelayError, type PresenterRooms } from '../../../services/presenterRelay/rooms';
import { isOriginAllowed } from '../../../utils/cors';

export function answer(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** Runs the work of a route, and turns what goes wrong into an answer the browser understands. */
export async function handle(request: Request, work: () => Promise<Response> | Response): Promise<Response> {
  const origin = request.headers.get('origin');
  if (origin && !isOriginAllowed(origin, request)) return answer({ error: 'Origin not allowed' }, 403);
  try {
    return await work();
  } catch (error) {
    if (error instanceof RelayError) return answer({ error: error.message }, error.status);
    // A RangeError comes from data that is nested too deeply.
    if (error instanceof SyntaxError || error instanceof RangeError) return answer({ error: 'The request could not be read.' }, 400);
    console.error('[Presentations]', error);
    return answer({ error: 'The presentation server failed.' }, 500);
  }
}

/** Reads a request of at most `maxBytes`, and stops when it turns out to be larger. */
export async function readJson(request: Request, maxBytes: number): Promise<Record<string, unknown>> {
  const tooLarge = () => new RelayError(413, 'The message is too large.');
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) throw tooLarge();

  const reader = request.body?.getReader();
  if (!reader) return {};
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new RelayError(400, 'The request could not be read.');
  return parsed as Record<string, unknown>;
}

const ShortText = z.string().max(200);
/** Everybody who comes gets the presence of all others, so it holds nothing but this. */
const PresenceSchema = z.object({
  odUserId: ShortText,
  displayName: ShortText.optional(),
  teamId: ShortText.optional(),
  teamColor: ShortText.optional(),
});

const MessagesSchema = z.array(z.union([
  z.object({ event: z.string().max(64), payload: z.unknown(), onlyToHost: z.boolean().optional(), onlyTo: ShortText.optional() }),
  z.object({ presence: PresenceSchema }),
])).max(MAX_MESSAGES_PER_POST);

export function readMessages(messages: unknown): ClientMessage[] {
  const parsed = MessagesSchema.safeParse(messages);
  if (!parsed.success) throw new RelayError(400, 'The messages could not be read.');
  return parsed.data as ClientMessage[];
}

export function getBearer(request: Request): string {
  return request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
}

/** What a participant asks for besides the live connection: getting in, and for the host the password and the end. */
export async function act(rooms: PresenterRooms, code: string, request: Request, address: string): Promise<Response> {
  const { action, password } = await readJson(request, 4096);
  switch (action) {
    case 'join':
      return answer(rooms.join(code, password, address));
    case 'password':
      rooms.setPassword(code, getBearer(request), password);
      return answer({ ok: true });
    case 'close':
      rooms.close(code, getBearer(request));
      return answer({ ok: true });
    default:
      throw new RelayError(400, 'Unknown action.');
  }
}
