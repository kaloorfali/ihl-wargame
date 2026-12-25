// @vitest-environment jsdom
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '../app/api/presentations/[code]/route';
import { POST as OPEN } from '../app/api/presentations/route';
import { PresenterConnection } from './presenterConnection';
import { closePresentation, joinPresentation, openPresentation, setPresentationPassword } from './presenterRelay/client';
import { getPresenterRooms } from './presenterRelay/rooms';

// The browser side against the real routes, without a network between them.
let isNetworkDown = false;
let answers: number[] = [];
const connections: PresenterConnection[] = [];

beforeEach(() => {
    isNetworkDown = false;
    answers = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
        if (isNetworkDown) throw new TypeError('Failed to fetch');
        const { signal, ...rest } = init;
        if (rest.method === 'POST' && answers.length > 0) return new Response('{}', { status: answers.shift() });
        const request = new NextRequest(`http://localhost${url}`, rest as ConstructorParameters<typeof NextRequest>[1]);
        const code = url.split('/')[3];
        if (!code) return OPEN(request);
        const context = { params: Promise.resolve({ code }) };
        const response = await (rest.method === 'POST' ? POST(request, context) : GET(request, context));
        if (rest.method === 'POST' || !response.body) return response;
        const reader = response.body.getReader();
        const aborted = new Promise<never>((_, reject) => {
            signal?.addEventListener('abort', () => { void reader.cancel(); reject(new Error('aborted')); });
        });
        aborted.catch(() => undefined);
        const body = { getReader: () => ({ read: () => Promise.race([reader.read(), aborted]) }) };
        return { ok: response.ok, status: response.status, body } as unknown as Response;
    });
});

afterEach(() => {
    connections.splice(0).forEach((connection) => connection.close());
    vi.unstubAllGlobals();
});

function connect(role: 'host' | 'viewer', code: string, token: string) {
    const connection = new PresenterConnection({ code, role, token });
    connections.push(connection);
    const statuses: string[] = [];
    const heard: [string, unknown, boolean][] = [];
    for (const event of ['state_sync', 'viewer_chat_add', 'poll_vote', 'cursor_sync']) {
        connection.on(event, (payload, fromHost) => heard.push([event, payload, fromHost]));
    }
    connection.open((status) => statuses.push(status));
    return { connection, statuses, heard };
}

async function start(password?: string) {
    const opened = await openPresentation({ password });
    const host = connect('host', opened.code, opened.hostKey);
    const viewer = connect('viewer', opened.code, (await joinPresentation(opened.code, password ?? null)).token);
    await vi.waitFor(() => expect([host.statuses, viewer.statuses]).toEqual([['SUBSCRIBED'], ['SUBSCRIBED']]));
    return { ...opened, host, viewer };
}

describe('PresenterConnection', () => {
    it('carries events both ways, and says who the host is', async () => {
        const { host, viewer } = await start();
        await host.connection.track({ odUserId: 'h' });
        await viewer.connection.track({ odUserId: 'v' });
        await vi.waitFor(() => expect(host.connection.presences()).toHaveLength(2));
        expect(viewer.connection.hasHost()).toBe(true);

        expect(await host.connection.send('state_sync', { n: 1 })).toBe('ok');
        expect(await viewer.connection.send('poll_vote', { id: 'a' })).toBe('ok');
        await vi.waitFor(() => expect(viewer.heard).toEqual([['state_sync', { n: 1 }, true]]));
        await vi.waitFor(() => expect(host.heard).toEqual([['poll_vote', { id: 'a' }, false]]));
        expect(await viewer.connection.send('state_sync', {})).toBe('error');
    });

    it('stays connected when a message cannot be used', async () => {
        const { host, viewer } = await start();
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        host.connection.on('viewer_edit_batch', (payload) => { (payload as { id: string }[])[0].id.trim(); });
        await viewer.connection.send('viewer_edit_batch', [null]);
        await viewer.connection.send('poll_vote', 1);
        await vi.waitFor(() => expect(host.heard).toEqual([['poll_vote', 1, false]]));
        expect(warn).toHaveBeenCalledOnce();
        expect(host.statuses).toEqual(['SUBSCRIBED']);
    });

    it('refuses a presence that holds anything but a short name and team', async () => {
        const { code, viewer } = await start();
        const post = (presence: unknown) => fetch(`/api/presentations/${code}`, {
            method: 'POST',
            headers: { 'X-Connection': (viewer.connection as unknown as { connection: string }).connection },
            body: JSON.stringify({ messages: [{ presence }] }),
        });
        expect((await post({ odUserId: 'a', displayName: 'x'.repeat(500) })).status).toBe(400);
        expect((await post({ odUserId: 'a', displayName: 'Anna', extra: 'x'.repeat(9000) })).status).toBe(200);
        await vi.waitFor(() => expect(viewer.connection.presences()).toEqual([{ odUserId: 'a', displayName: 'Anna', isHost: false }]));
    });

    it('tells the others when someone leaves', async () => {
        const { host, viewer } = await start();
        const onLeave = vi.fn();
        host.connection.onLeave(onLeave);
        await viewer.connection.track({ odUserId: 'v' });
        await vi.waitFor(() => expect(host.connection.presences()).toHaveLength(1));
        viewer.connection.close();
        await vi.waitFor(() => expect(onLeave).toHaveBeenCalledWith({ odUserId: 'v', isHost: false }));
        expect(await viewer.connection.send('request_sync', {})).toBe('error');
    });

    it('comes back by itself, shows itself again and sends what waited', async () => {
        const { host, viewer } = await start();
        await viewer.connection.track({ odUserId: 'v' });
        isNetworkDown = true;
        getPresenterRooms().disconnectAll();
        await vi.waitFor(() => expect(viewer.statuses.at(-1)).toBe('LOST'));
        const vote = viewer.connection.send('poll_vote', { id: 'waiting' });
        isNetworkDown = false;
        expect(await vote).toBe('ok');
        expect(viewer.statuses.at(-1)).toBe('SUBSCRIBED');
        await vi.waitFor(() => expect(host.connection.presences()).toHaveLength(1));
    }, 15_000);

    it('tries again when the server is busy, and gives up when it is refused', async () => {
        const { viewer } = await start();
        answers = [429, 503];
        expect(await viewer.connection.send('poll_vote', {})).toBe('ok');
        answers = [413];
        expect(await viewer.connection.send('poll_vote', {})).toBe('error');
    });

    it('leaves out an older position that still waits', async () => {
        const { host, viewer } = await start();
        const sent = [1, 2, 3].map((n) => viewer.connection.send('cursor_sync', n));
        expect(await Promise.all(sent)).toEqual(['ok', 'ok', 'ok']);
        await vi.waitFor(() => expect(host.heard).toEqual([['cursor_sync', 3, false]]));
    });

    it('says why it was cut off', async () => {
        const { code, hostKey, viewer } = await start('bridge');
        await setPresentationPassword(code, hostKey, 'river');
        await vi.waitFor(() => expect(viewer.statuses.at(-1)).toBe('DENIED'));
        await expect(joinPresentation(code, 'bridge')).rejects.toMatchObject({ status: 401 });

        const other = connect('viewer', code, (await joinPresentation(code, 'river')).token);
        await vi.waitFor(() => expect(other.statuses).toEqual(['SUBSCRIBED']));
        const newTab = connect('host', code, hostKey);
        await vi.waitFor(() => expect(newTab.statuses).toEqual(['SUBSCRIBED']));
        await closePresentation(code, hostKey);
        await vi.waitFor(() => expect(other.statuses.at(-1)).toBe('CLOSED'));

        const late = connect('viewer', code, 'x');
        await vi.waitFor(() => expect(late.statuses).toEqual(['CLOSED']));
        const lost = connect('viewer', 'ab'.repeat(12), 'x');
        await vi.waitFor(() => expect(lost.statuses).toEqual(['UNKNOWN']));
    });

    it('refuses other sites, and messages that make no sense', async () => {
        const { code } = await openPresentation();
        const post = (body: string, headers: Record<string, string> = {}) => POST(
            new NextRequest(`http://localhost/api/presentations/${code}`, { method: 'POST', body, headers }),
            { params: Promise.resolve({ code }) },
        );
        expect((await post('{"action":"join"}')).status).toBe(200);
        expect((await post('{"action":"join"}', { origin: 'https://other.example' })).status).toBe(403);
        expect((await post('not json')).status).toBe(400);
        expect((await post('{"action":"fly"}')).status).toBe(400);
        expect((await post(JSON.stringify({ action: 'x'.repeat(5000) }))).status).toBe(413);
        expect((await post('{"messages":[]}', { 'x-connection': 'unknown' })).status).toBe(409);
    });
});
