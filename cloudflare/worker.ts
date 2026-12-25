/**
 * The app on Cloudflare. A Worker has no lasting memory of its own, so each presentation lives in a
 * Durable Object, which all its participants are connected to. Nothing is stored there either.
 */
import { DurableObject } from 'cloudflare:workers';
import app from 'vinext/server/fetch-handler';
import { act, answer, handle, readJson } from '../app/api/presentations/_shared';
import { getCodeOf, newSecret, RelayError } from '../services/presenterRelay/rooms';
import { normalizePresenterChannelCode } from '../utils/presenterChannelCode';
import { getClientAddress } from '../utils/requestRateLimit';
import { sendPart } from './byteRange';
import { SocketRoom } from './socketRoom';

const ROOT = '/api/presentations';

/** One presentation. */
export class PresentationRoom extends DurableObject {
    private readonly room = new SocketRoom();

    async fetch(request: Request): Promise<Response> {
        return handle(request, async () => {
            const code = new URL(request.url).pathname.slice(ROOT.length + 1);
            if (request.method === 'POST') {
                return act(this.room.rooms, code, request, getClientAddress(request));
            }
            // Only the Worker below can ask for this: it does not pass on a PUT from outside.
            if (request.method === 'PUT') {
                const { hostKey, password } = await readJson(request, 4096);
                return answer(this.room.rooms.open({ hostKey, password, address: getClientAddress(request) }));
            }
            return this.openSocket(code);
        });
    }

    private openSocket(code: string): Response {
        const { 0: browser, 1: server } = new WebSocketPair();
        server.accept();
        const { hear, leave } = this.room.accept(code, server);
        server.addEventListener('message', ({ data }) => hear(data));
        server.addEventListener('close', leave);
        server.addEventListener('error', leave);
        return new Response(null, { status: 101, webSocket: browser });
    }
}

export default {
    async fetch(request, env, ctx): Promise<Response> {
        const url = new URL(request.url);
        if (url.pathname.endsWith('.mp4')) {
            return sendPart(request.headers.get('range'), await env.ASSETS.fetch(new Request(url, { method: request.method })));
        }
        if (url.pathname !== ROOT && !url.pathname.startsWith(`${ROOT}/`)) return app.fetch(request, env, ctx);

        return handle(request, async () => {
            const { PresentationRoom: rooms } = ctx.exports as unknown as { PresentationRoom: DurableObjectNamespace<PresentationRoom> };
            const roomOf = (code: string) => rooms.getByName(code);

            if (url.pathname === ROOT) {
                if (request.method !== 'POST') throw new RelayError(405, 'This cannot be done here.');
                const { success } = await env.NEW_PRESENTATIONS.limit({ key: getClientAddress(request) });
                if (!success) throw new RelayError(429, 'Too many new presentations. Try again in a minute.');
                const { hostKey = newSecret(), password } = await readJson(request, 4096);
                const code = getCodeOf(String(hostKey));
                const headers = new Headers(request.headers);
                headers.delete('content-length');
                return roomOf(code).fetch(new Request(new URL(`${ROOT}/${code}`, url), {
                    method: 'PUT',
                    headers,
                    body: JSON.stringify({ hostKey, password }),
                }));
            }

            const code = normalizePresenterChannelCode(decodeURIComponent(url.pathname.slice(ROOT.length + 1)));
            if (!code) throw new RelayError(400, 'Channel code is invalid.');
            const isSocket = request.method === 'GET' && request.headers.get('upgrade')?.toLowerCase() === 'websocket';
            if (request.method === 'GET' && !isSocket) throw new RelayError(426, 'Connect with a WebSocket.');
            if (request.method !== 'POST' && !isSocket) throw new RelayError(405, 'This cannot be done here.');
            return roomOf(code).fetch(new Request(new URL(`${ROOT}/${code}`, url), request));
        });
    },
} satisfies ExportedHandler<Env>;
