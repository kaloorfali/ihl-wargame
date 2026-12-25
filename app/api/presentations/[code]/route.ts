import { NextRequest } from 'next/server';
import { z } from 'zod';
import { MAX_MESSAGES_PER_POST, type ClientMessage } from '../../../../services/presenterRelay/protocol';
import { getPresenterRooms, RelayError, ROOM_LIMITS } from '../../../../services/presenterRelay/rooms';
import { getClientAddress } from '../../../../utils/requestRateLimit';
import { answer, handle, readJson } from '../_shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ code: string }> };

const MessagesSchema = z.array(z.union([
  z.object({ event: z.string().max(64), payload: z.unknown(), onlyToHost: z.boolean().optional() }),
  z.object({ presence: z.record(z.string(), z.unknown()) }),
])).max(MAX_MESSAGES_PER_POST);

function getBearer(request: NextRequest): string {
  return request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
}

/** What happens in the presentation, one JSON message per line, for as long as the browser listens. */
export async function GET(request: NextRequest, { params }: Context) {
  return handle(request, async () => {
    const { code } = await params;
    const stream = getPresenterRooms().connect(code, getBearer(request), request.headers.get('x-session') ?? '');
    return new Response(stream, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        // Compression and buffering on the way would hold messages back.
        'Cache-Control': 'no-store, no-transform',
        'X-Accel-Buffering': 'no',
      },
    });
  });
}

/** Everything a participant does: getting in, sending, and for the host the password and the end. */
export async function POST(request: NextRequest, { params }: Context) {
  return handle(request, async () => {
    const { code } = await params;
    const rooms = getPresenterRooms();

    const connection = request.headers.get('x-connection');
    if (connection) {
      const isHost = rooms.getRole(code, connection) === 'host';
      const { messages } = await readJson(request, isHost ? ROOM_LIMITS.maxHostPostBytes : ROOM_LIMITS.maxViewerPostBytes);
      const parsed = MessagesSchema.safeParse(messages);
      if (!parsed.success) throw new RelayError(400, 'The messages could not be read.');
      rooms.receive(code, connection, parsed.data as ClientMessage[]);
      return answer({ ok: true });
    }

    const { action, password } = await readJson(request, 4096);
    switch (action) {
      case 'join':
        return answer(rooms.join(code, password, getClientAddress(request)));
      case 'password':
        rooms.setPassword(code, getBearer(request), password);
        return answer({ ok: true });
      case 'close':
        rooms.close(code, getBearer(request));
        return answer({ ok: true });
      default:
        throw new RelayError(400, 'Unknown action.');
    }
  });
}
