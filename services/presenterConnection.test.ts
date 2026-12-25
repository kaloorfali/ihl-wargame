import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isPresenterToken, PresenterConnection, withoutPresenterMark, type PresenterRole } from './presenterConnection';

const TOKEN = 'ab'.repeat(16);

function createFakeClient() {
    const channels = new Map<string, FakeChannel>();
    class FakeChannel {
        broadcastEndpointURL = 'http://db.test/realtime/v1/api/broadcast';
        sent: unknown[] = [];
        tracked: unknown[] = [];
        present: Record<string, unknown[]> = {};
        report: (status: string, error?: Error) => void = () => {};
        receive: (message: { event: string; payload: unknown }) => void = () => {};
        constructor(readonly config: unknown) {}
        on(type: string, _filter: unknown, handler: never) {
            if (type === 'broadcast') this.receive = handler;
            return this;
        }
        subscribe(callback: never) { this.report = callback; return this; }
        async send(message: unknown) { this.sent.push(message); return 'ok'; }
        async track(presence: unknown) { this.tracked.push(presence); }
        presenceState() { return this.present; }
    }
    const removeChannel = vi.fn(async () => 'ok');
    const client = {
        realtime: { setAuth: vi.fn(async () => {}), apiKey: 'anon', accessTokenValue: null },
        channel: (topic: string, options: unknown) => {
            const channel = new FakeChannel(options);
            channels.set(topic.split(':')[2], channel);
            return channel;
        },
        removeChannel,
    } as unknown as SupabaseClient;
    return { client, channels, removeChannel };
}

async function connect(role: PresenterRole) {
    const fake = createFakeClient();
    const connection = new PresenterConnection({ client: fake.client, role, token: TOKEN, presenceKey: 'me' });
    const statuses: string[] = [];
    const heard: [string, unknown, boolean][] = [];
    for (const event of ['state_sync', 'viewer_chat_add', 'viewer_edit', 'poll_vote', 'poll_start']) {
        connection.on(event, (payload, fromHost) => heard.push([event, payload, fromHost]));
    }
    await connection.open((status) => statuses.push(status));
    const reportAll = (status: string, error?: Error) => fake.channels.forEach((channel) => channel.report(status, error));
    return { ...fake, connection, statuses, heard, reportAll };
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('PresenterConnection', () => {
    it('opens private topics, and gives the inbox to the host alone', async () => {
        const host = await connect('host');
        const viewer = await connect('viewer');
        expect([...host.channels.keys()]).toEqual(['live', 'room', 'inbox']);
        expect([...viewer.channels.keys()]).toEqual(['live', 'room']);
        expect(viewer.channels.get('live')!.config).toMatchObject({ config: { private: true } });
    });

    it('is connected when every topic is, and reports a lost connection once', async () => {
        const { channels, statuses, reportAll, connection } = await connect('viewer');
        channels.get('live')!.report('SUBSCRIBED');
        expect(statuses).toEqual([]);
        channels.get('room')!.report('SUBSCRIBED');
        await connection.track({ odUserId: 'me' });
        reportAll('CHANNEL_ERROR');
        reportAll('CHANNEL_ERROR');
        reportAll('SUBSCRIBED');
        expect(statuses).toEqual(['SUBSCRIBED', 'CHANNEL_ERROR', 'SUBSCRIBED']);
        expect(channels.get('room')!.tracked).toHaveLength(2);
        expect(channels.get('live')!.tracked).toHaveLength(0);
    });

    it('says so when the token no longer opens the topics', async () => {
        const { channels, statuses } = await connect('viewer');
        channels.get('live')!.report('CHANNEL_ERROR', new Error('Unauthorized: You do not have permissions to read'));
        expect(statuses).toEqual(['DENIED']);
    });

    it('does not let a viewer act as the host', async () => {
        const { channels, heard } = await connect('viewer');
        channels.get('room')!.receive({ event: 'state_sync', payload: {} });
        channels.get('room')!.receive({ event: 'poll_start', payload: {} });
        channels.get('room')!.receive({ event: 'viewer_edit', payload: {} });
        channels.get('room')!.receive({ event: 'viewer_chat_add', payload: { id: 'm', isPresenter: true } });
        channels.get('live')!.receive({ event: 'viewer_chat_add', payload: { id: 'n', isPresenter: true } });
        expect(heard).toEqual([
            ['viewer_chat_add', { id: 'm', isPresenter: false }, false],
            ['viewer_chat_add', { id: 'n', isPresenter: true }, true],
        ]);
    });

    it('sends as the host on "live" and as a viewer in the room, but never what only a host may send', async () => {
        const host = await connect('host');
        const viewer = await connect('viewer');
        expect(await host.connection.send('state_sync', 1)).toBe('ok');
        expect(host.channels.get('live')!.sent).toHaveLength(1);
        expect(await viewer.connection.send('viewer_edit', 1)).toBe('ok');
        expect(await viewer.connection.send('state_sync', 1)).toBe('error');
        expect(viewer.channels.get('room')!.sent).toHaveLength(1);
        expect(viewer.channels.get('live')!.sent).toHaveLength(0);
    });

    it('sends votes and private messages to the inbox, never to the room', async () => {
        const fetchMock = vi.fn(async (...sent: [string, RequestInit]) => sent && new Response(null, { status: 202 }));
        vi.stubGlobal('fetch', fetchMock);
        const { connection, channels } = await connect('viewer');
        expect(await connection.send('poll_vote', { id: 'v' })).toBe('ok');
        expect(await connection.send('viewer_chat_add', { id: 'm' }, { onlyToHost: true })).toBe('ok');
        expect(channels.get('room')!.sent).toHaveLength(0);
        expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
            messages: [{ topic: `presenter:${TOKEN}:inbox`, event: 'poll_vote', payload: { id: 'v' }, private: true }],
        });
    });

    it('tries a vote again when the server is busy, and gives up when it is refused', async () => {
        vi.useFakeTimers();
        const answers = [429, 503, 202, 400];
        const fetchMock = vi.fn(async () => new Response(null, { status: answers.shift()! }));
        vi.stubGlobal('fetch', fetchMock);
        const { connection } = await connect('viewer');
        const first = connection.send('poll_vote', {});
        await vi.runAllTimersAsync();
        expect(await first).toBe('ok');
        expect(await connection.send('poll_vote', {})).toBe('error');
        expect(fetchMock).toHaveBeenCalledTimes(4);
    });

    it('takes the word of the topic for who is host', async () => {
        const { connection, channels } = await connect('viewer');
        channels.get('room')!.present = { a: [{ odUserId: 'a', isHost: true }] };
        expect(connection.hasHost()).toBe(false);
        expect(connection.presences()).toEqual([{ odUserId: 'a', isHost: false }]);
        channels.get('live')!.present = { h: [{ odUserId: 'h' }] };
        expect(connection.hasHost()).toBe(true);
    });

    it('is silent after closing', async () => {
        const { connection, channels, heard, statuses, removeChannel, reportAll } = await connect('viewer');
        await connection.close();
        channels.get('live')!.receive({ event: 'state_sync', payload: {} });
        reportAll('CLOSED');
        expect(heard).toEqual([]);
        expect(statuses).toEqual([]);
        expect(removeChannel).toHaveBeenCalledTimes(2);
        expect(await connection.send('request_sync', {})).toBe('error');
    });
});

describe('helpers', () => {
    it('takes the mark of the presenter from nested answers too', () => {
        expect(withoutPresenterMark({ isPresenter: true, answers: [{ isPresenter: true }], answer: { isPresenter: true } }))
            .toEqual({ isPresenter: false, answers: [{ isPresenter: false }], answer: { isPresenter: false } });
        expect(withoutPresenterMark('id')).toBe('id');
    });

    it('knows a token', () => {
        expect(isPresenterToken(TOKEN)).toBe(true);
        expect(isPresenterToken('ABCD-1234')).toBe(false);
        expect(isPresenterToken(null)).toBe(false);
    });
});
