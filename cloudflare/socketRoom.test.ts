// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PresenterConnection } from '../services/presenterConnection';
import { MAX_POST_BYTES, SERVER_PING_MS, SOCKET_REFUSED, SOCKET_REPORT_BYTES } from '../services/presenterRelay/protocol';
import { RelayError } from '../services/presenterRelay/rooms';
import { SocketRoom, SOCKET_LIMITS } from './socketRoom';

// The browser side against the room, with sockets that have no network between them.
let room: SocketRoom;
let isNetworkDown = false;
/** What the browsers have sent, as text. */
let said: string[] = [];
let addresses: string[] = [];
const connections: PresenterConnection[] = [];

class FakeSocket {
    static readonly OPEN = 1;
    readyState = 0;
    onopen: () => void = () => {};
    onmessage: (event: { data: ArrayBuffer }) => void = () => {};
    onclose: (event: { code: number }) => void = () => {};
    private server: ReturnType<SocketRoom['accept']> | null = null;

    constructor(address: URL) {
        addresses.push(address.href);
        setTimeout(() => {
            if (isNetworkDown) return this.end(1006);
            this.server = room.accept(address.pathname.split('/')[3], {
                send: (data) => { const { buffer } = new Uint8Array(data); setTimeout(() => this.onmessage({ data: buffer })); },
                close: (code = 1000) => { setTimeout(() => this.end(code)); },
            });
            this.readyState = FakeSocket.OPEN;
            this.onopen();
        });
    }

    send(data: string) {
        said.push(data);
        setTimeout(() => this.server?.hear(data));
    }

    close() {
        this.end(1000);
    }

    private end(code: number) {
        if (this.readyState === 3) return;
        this.readyState = 3;
        this.server?.leave();
        this.onclose({ code });
    }
}

beforeEach(() => {
    room = new SocketRoom();
    isNetworkDown = false;
    said = [];
    addresses = [];
    vi.stubGlobal('WebSocket', FakeSocket);
});

afterEach(() => {
    connections.splice(0).forEach((connection) => connection.close());
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

function connect(role: 'host' | 'viewer', code: string, token: string) {
    const connection = new PresenterConnection({ code, role, token, overSocket: true });
    connections.push(connection);
    const statuses: string[] = [];
    const heard: [string, unknown, boolean][] = [];
    for (const event of ['state_sync', 'last_state', 'poll_vote']) {
        connection.on(event, (payload, fromHost) => heard.push([event, payload, fromHost]));
    }
    connection.open((status) => statuses.push(status));
    return { connection, statuses, heard };
}

async function start() {
    const opened = room.rooms.open({ address: 'a' });
    const host = connect('host', opened.code, opened.hostKey);
    const viewer = connect('viewer', opened.code, room.rooms.join(opened.code, null, 'b').token);
    await vi.waitFor(() => expect([host.statuses, viewer.statuses]).toEqual([['SUBSCRIBED'], ['SUBSCRIBED']]));
    return { ...opened, host, viewer };
}

describe('a presentation over WebSockets', () => {
    it('carries events both ways, and shows at once that somebody leaves', async () => {
        const { host, viewer } = await start();
        await Promise.all([host.connection.track({ odUserId: 'h' }), viewer.connection.track({ odUserId: 'v' })]);
        await vi.waitFor(() => expect(host.connection.presences()).toHaveLength(2));

        expect(await host.connection.send('state_sync', { n: 1 })).toBe('ok');
        expect(await viewer.connection.send('poll_vote', { id: 'a' })).toBe('ok');
        await vi.waitFor(() => expect(viewer.heard).toEqual([['state_sync', { n: 1 }, true]]));
        await vi.waitFor(() => expect(host.heard).toEqual([['poll_vote', { id: 'a' }, false]]));

        viewer.connection.close();
        await vi.waitFor(() => expect(host.connection.presences()).toHaveLength(1));
    });

    it('gives the state to those who come later', async () => {
        const { code, host } = await start();
        await host.connection.send('state_sync', { n: 1 });
        const late = connect('viewer', code, room.rooms.join(code, null, 'c').token);
        await vi.waitFor(() => expect(late.heard).toEqual([['last_state', { n: 1 }, true]]));
    });

    it('says why somebody is not let in', async () => {
        const { code, hostKey, viewer } = await start();
        const stranger = connect('viewer', code, 'wrong');
        await vi.waitFor(() => expect(stranger.statuses).toEqual(['DENIED']));
        const lost = connect('viewer', '0'.repeat(24), 'x');
        await vi.waitFor(() => expect(lost.statuses).toEqual(['UNKNOWN']));

        room.rooms.close(code, hostKey);
        await vi.waitFor(() => expect(viewer.statuses).toEqual(['SUBSCRIBED', 'CLOSED']));
        const tooLate = connect('viewer', code, 'x');
        await vi.waitFor(() => expect(tooLate.statuses).toEqual(['CLOSED']));
    });

    it('connects again and sends what waited when the network comes back', async () => {
        const { host, viewer } = await start();
        isNetworkDown = true;
        room.rooms.disconnectAll();
        await vi.waitFor(() => expect(host.statuses).toEqual(['SUBSCRIBED', 'LOST']));
        const sending = host.connection.send('state_sync', { n: 2 });
        isNetworkDown = false;
        expect(await sending).toBe('ok');
        await vi.waitFor(() => expect(viewer.heard.at(-1)?.[1]).toEqual({ n: 2 }));
    });

    it('says no to a scenario that is too large, and stays connected', async () => {
        const { host, viewer } = await start();
        expect(await host.connection.send('state_sync', { drawing: 'x'.repeat(MAX_POST_BYTES.host) })).toBe('error');
        expect(await host.connection.send('state_sync', { n: 1 })).toBe('ok');
        await vi.waitFor(() => expect(viewer.heard).toEqual([['state_sync', { n: 1 }, true]]));
        expect(host.statuses).toEqual(['SUBSCRIBED']);
    });

    it('keeps tokens out of the address', async () => {
        const { hostKey } = await start();
        expect(addresses.length).toBeGreaterThan(0);
        expect(addresses.some((address) => address.includes(hostKey))).toBe(false);
        expect(said.some((text) => JSON.parse(text).token === hostKey)).toBe(true);
    });

    it('reports what it has got, so that much can be sent without anyone being cut off', async () => {
        const { host, viewer } = await start();
        const drawing = 'x'.repeat(SOCKET_REPORT_BYTES);
        for (let n = 0; n < 3; n += 1) await host.connection.send('state_sync', { n, drawing });
        await vi.waitFor(() => expect(viewer.heard).toHaveLength(3));
        expect(said.filter((text) => 'got' in JSON.parse(text)).length).toBeGreaterThanOrEqual(3);
        expect(viewer.statuses).toEqual(['SUBSCRIBED']);
    });
});

describe('SocketRoom', () => {
    const open = () => {
        const opened = room.rooms.open({ address: 'a' });
        const link = () => {
            const socket = { send: vi.fn(), close: vi.fn() };
            return { socket, ...room.accept(opened.code, socket) };
        };
        const host = link();
        host.hear(JSON.stringify({ token: opened.hostKey, session: 'host-session' }));
        const viewer = link();
        viewer.hear(JSON.stringify({ token: room.rooms.join(opened.code, null, 'b').token, session: 'viewer-session' }));
        return { ...opened, link, host, viewer };
    };
    const send = (payload: unknown, event = 'state_sync') => JSON.stringify({ id: 1, messages: [{ event, payload }] });
    const lastOf = (socket: { send: ReturnType<typeof vi.fn> }) => JSON.parse(new TextDecoder().decode(socket.send.mock.lastCall?.[0]));

    it('drops a viewer who does not keep up, and nobody else', () => {
        const { host, viewer } = open();
        const drawing = 'x'.repeat(6 * 1024 * 1024);
        const rounds = Math.ceil(SOCKET_LIMITS.maxWaitingBytes / drawing.length);
        for (let n = 0; n < rounds; n += 1) host.hear(send({ drawing }));
        expect(viewer.socket.close).toHaveBeenCalledWith(1013, expect.any(String));
        expect(host.socket.close).not.toHaveBeenCalled();
        expect(lastOf(host.socket)).toEqual({ t: 'done', id: 1, status: 200 });
    });

    it('does not believe that somebody has got more than was sent', () => {
        const { host, viewer } = open();
        viewer.hear(JSON.stringify({ got: 1e12 }));
        const drawing = 'x'.repeat(6 * 1024 * 1024);
        for (let n = 0; n < 3; n += 1) host.hear(send({ drawing }));
        expect(viewer.socket.close).toHaveBeenCalled();
    });

    it('refuses what is too large or cannot be read', () => {
        const { viewer, link } = open();
        viewer.hear(send('x'.repeat(600 * 1024), 'poll_vote'));
        expect(viewer.socket.close).toHaveBeenCalledWith(SOCKET_REFUSED + 413, expect.any(String));
        const garbled = link();
        garbled.hear('{');
        expect(garbled.socket.close).toHaveBeenCalledWith(SOCKET_REFUSED + 400, expect.any(String));
    });

    it('answers a bad message without closing', () => {
        const { viewer } = open();
        viewer.hear(JSON.stringify({ id: 7, messages: [{ nothing: true }] }));
        expect(lastOf(viewer.socket)).toEqual({ t: 'done', id: 7, status: 400 });
        expect(viewer.socket.close).not.toHaveBeenCalled();
    });

    it('closes on those who never say who they are', () => {
        vi.useFakeTimers();
        const { link } = open();
        const silent = link();
        vi.advanceTimersByTime(SOCKET_LIMITS.introductionMs);
        expect(silent.socket.close).toHaveBeenCalledWith(SOCKET_REFUSED + 408, expect.any(String));
        expect(() => room.rooms.join('0'.repeat(24), null, 'c')).toThrow(RelayError);
    });

    it('has no clock running when nobody is connected, which Cloudflare would count as use', () => {
        vi.useFakeTimers();
        const { host, viewer, link } = open();
        const silent = link();
        expect(vi.getTimerCount()).toBeGreaterThan(0);
        host.leave();
        viewer.leave();
        viewer.leave();
        expect(vi.getTimerCount()).toBeGreaterThan(0);
        vi.advanceTimersByTime(SOCKET_LIMITS.introductionMs);
        expect(silent.socket.close).toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);

        open();
        const tidy = vi.spyOn(room.rooms, 'tidy');
        vi.advanceTimersByTime(SERVER_PING_MS);
        expect(tidy).toHaveBeenCalled();
    });
});
