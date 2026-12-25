import { NextRequest } from 'next/server';
import { MAX_POST_BYTES } from '../../../../services/presenterRelay/protocol';
import { getPresenterRooms } from '../../../../services/presenterRelay/rooms';
import { getClientAddress } from '../../../../utils/requestRateLimit';
import { act, answer, getBearer, handle, readJson, readMessages } from '../_shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ code: string }> };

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
    if (!connection) return act(rooms, code, request, getClientAddress(request));

    const { messages } = await readJson(request, MAX_POST_BYTES[rooms.getRole(code, connection)]);
    rooms.receive(code, connection, readMessages(messages));
    return answer({ ok: true });
  });
}
