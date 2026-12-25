// @vitest-environment node
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_POST_BYTES, type ServerMessage } from './protocol';
import { PresenterRooms, ROOM_LIMITS } from './rooms';

const ADDRESS = '192.0.2.1';
let rooms: PresenterRooms;

beforeEach(() => { rooms = new PresenterRooms(); });
afterEach(() => { vi.useRealTimers(); });

/** Connects, and gives back what has arrived so far each time it is asked. */
async function connect(code: string, token: string, session = Math.random().toString(16).slice(2).padEnd(12, '0')) {
    const reader = rooms.connect(code, token, session).getReader();
    const messages: ServerMessage[] = [];
    let ended = false;
    void (async () => {
        const decoder = new TextDecoder();
        let rest = '';
        for (;;) {
            const { done, value } = await reader.read();
            if (done) { ended = true; return; }
            const lines = (rest + decoder.decode(value, { stream: true })).split('\n');
            rest = lines.pop()!;
            messages.push(...lines.filter((line) => line.trim()).map((line) => JSON.parse(line) as ServerMessage));
        }
    })().catch(() => { ended = true; });
    const read = async () => {
        for (let turn = 0; turn < 50; turn += 1) await Promise.resolve();
        return messages.splice(0);
    };
    const [hello] = await read() as [Extract<ServerMessage, { t: 'hello' }>];
    return { connection: hello.connection, people: hello.people, read, hasEnded: () => ended, leave: () => reader.cancel() };
}

async function present(password?: string) {
    const opened = rooms.open({ password, address: ADDRESS });
    const host = await connect(opened.code, opened.hostKey);
    const join = async (given: unknown = password) => connect(opened.code, rooms.join(opened.code, given, ADDRESS).token);
    return { ...opened, host, join };
}

const event = (name: string, payload: unknown = {}) => ({ event: name, payload });

describe('PresenterRooms', () => {
    it('tells the audience what the host does, and the host what a viewer sends to it', async () => {
        const { code, host, join } = await present();
        const [anna, bo] = [await join(), await join()];

        rooms.receive(code, host.connection, [event('state_sync', { n: 1 })]);
        expect(await anna.read()).toEqual([{ t: 'event', event: 'state_sync', payload: { n: 1 }, fromHost: true }]);
        await bo.read();

        rooms.receive(code, anna.connection, [event('poll_vote', 'b'), event('viewer_chat_add', { id: 'm', isPresenter: true })]);
        expect((await host.read()).map((message) => 'event' in message && message.event)).toEqual(['poll_vote', 'viewer_chat_add']);
        expect(await bo.read()).toEqual([
            { t: 'event', event: 'viewer_chat_add', payload: { id: 'm', isPresenter: false }, fromHost: false },
        ]);
        rooms.receive(code, anna.connection, [{ ...event('viewer_chat_add', { id: 'secret' }), onlyToHost: true }]);
        expect(await host.read()).toHaveLength(1);
        expect(await bo.read()).toEqual([]);
    });

    it('does not let a viewer act as the host', async () => {
        const { code, host, join } = await present();
        const [anna, bo] = [await join(), await join()];
        rooms.receive(code, anna.connection, [event('state_sync'), event('poll_start'), { presence: { odUserId: 'a', isHost: true } }]);
        const here = { t: 'here', connection: anna.connection.slice(0, 12), presence: { odUserId: 'a', isHost: false } };
        expect(await bo.read()).toEqual([here]);
        expect(await host.read()).toEqual([here]);
        expect(() => rooms.close(code, 'f'.repeat(32))).toThrow('Only the presenter');
        expect(() => rooms.setPassword(code, undefined, 'x')).toThrow('Only the presenter');
    });

    it('shows who is there, without what would let others send in their name', async () => {
        const { code, host, join } = await present();
        rooms.receive(code, host.connection, [{ presence: { odUserId: 'h' } }]);
        const anna = await join();
        expect(anna.people).toEqual({ [host.connection.slice(0, 12)]: { odUserId: 'h', isHost: true } });
        expect(() => rooms.receive(code, Object.keys(anna.people)[0], [event('state_sync')])).toThrow('connection was lost');

        await host.leave();
        expect(await anna.read()).toEqual([{ t: 'gone', connection: host.connection.slice(0, 12) }]);
    });

    it('gives those who come later the state, what changed since, and the settings', async () => {
        const { code, host, join } = await present();
        rooms.receive(code, host.connection, [event('settings_sync', 's'), event('state_sync', 'old'), event('delta_sync', 'gone')]);
        rooms.receive(code, host.connection, [event('state_sync', 'new'), event('delta_sync', 'd')]);
        await host.leave();
        const opened = rooms.connect(code, rooms.join(code, null, ADDRESS).token, 'late-viewer').getReader();
        const decoder = new TextDecoder();
        let text = '';
        for (let chunk = 0; chunk < 5; chunk += 1) text += decoder.decode((await opened.read()).value);
        const kept = text.trim().split('\n').map((line) => JSON.parse(line)).slice(1);
        expect(kept.map(({ event: name, payload }) => [name, payload])).toEqual([['last_state', 'new'], ['last_deltas', 'd'], ['last_settings', 's']]);
        expect(await join()).toBeTruthy();
    });

    it('asks for the password, and again when it is changed', async () => {
        const { code, hostKey, host, join } = await present('bridge');
        expect(() => rooms.join(code, null, ADDRESS)).toThrow('Password required');
        expect(() => rooms.join(code, 'tunnel', ADDRESS)).toThrow('Invalid password');
        const anna = await join();
        const oldToken = rooms.join(code, 'bridge', ADDRESS).token;

        rooms.setPassword(code, hostKey, 'river');
        expect((await anna.read()).at(-1)).toEqual({ t: 'end', reason: 'password' });
        expect(anna.hasEnded()).toBe(true);
        expect(host.hasEnded()).toBe(false);
        expect(() => rooms.connect(code, oldToken, 'old-viewer')).toThrow('no longer valid');
        expect(rooms.join(code, ' river ', ADDRESS).token).toMatch(/^[0-9a-f]{32}$/);
    });

    it('stops someone who guesses the password, but nobody else', () => {
        const { code } = rooms.open({ password: 'bridge', address: ADDRESS });
        for (let attempt = 0; attempt < ROOM_LIMITS.wrongPasswordsPerAddress; attempt += 1) {
            expect(() => rooms.join(code, 'x', ADDRESS)).toThrow('Invalid password');
        }
        expect(() => rooms.join(code, 'bridge', ADDRESS)).toThrow('Too many attempts');
        expect(rooms.join(code, 'bridge', '192.0.2.2').token).toBeTruthy();
    });

    it('opens the same code after a restart, for the one who has the key', () => {
        const { code, hostKey } = rooms.open({ address: ADDRESS });
        rooms = new PresenterRooms();
        expect(() => rooms.join(code, null, ADDRESS)).toThrow('No presentation was found');
        expect(rooms.open({ hostKey, address: ADDRESS }).code).toBe(code);
        expect(rooms.join(code, null, ADDRESS).token).toBeTruthy();
        expect(() => rooms.open({ hostKey: 'mine', address: ADDRESS })).toThrow('could not be opened');
    });

    it('ends for everybody, also for those who come back later', async () => {
        const { code, hostKey, join } = await present();
        const anna = await join();
        rooms.close(code, hostKey);
        expect(await anna.read()).toEqual([{ t: 'end', reason: 'closed' }]);
        expect(() => rooms.join(code, null, ADDRESS)).toThrow('has ended');
        expect(() => rooms.open({ hostKey, address: ADDRESS })).toThrow('has ended');
    });

    it('has one host at a time, and gives a browser that returns its own place', async () => {
        const { code, hostKey, host, join } = await present();
        const again = await connect(code, hostKey);
        expect((await host.read()).at(-1)).toEqual({ t: 'end', reason: 'replaced' });
        rooms.receive(code, again.connection, [event('state_sync')]);

        const { token } = rooms.join(code, null, ADDRESS);
        const first = await connect(code, token, 'same-browser');
        const second = await connect(code, token, 'same-browser');
        expect(first.hasEnded()).toBe(true);
        expect((await second.read()).some((message) => message.t === 'end')).toBe(false);
        expect(await join()).toBeTruthy();
    });

    it('slows down a viewer who sends too much, and never the host', async () => {
        const { code, host, join } = await present();
        const anna = await join();
        const flood = Array.from({ length: ROOM_LIMITS.viewerMessageBurst }, () => event('cursor_sync'));
        rooms.receive(code, anna.connection, flood);
        expect(() => rooms.receive(code, anna.connection, flood)).toThrow('Slow down');
        rooms.receive(code, host.connection, [...flood, ...flood]);
    });

    it('lets go of those who went silent, and ends when the host has been away for long', async () => {
        vi.useFakeTimers();
        const { code, join } = await present();
        const anna = await join();
        const start = Date.now();
        rooms.tidy(start + 60_000);
        expect(anna.hasEnded()).toBe(false);
        rooms.tidy(start + 10 * 60_000);
        await anna.read();
        expect(anna.hasEnded()).toBe(true);
        expect(rooms.join(code, null, ADDRESS).token).toBeTruthy();
        rooms.tidy(start + 60 * 60_000);
        expect(() => rooms.join(code, null, ADDRESS)).toThrow('No presentation');
    });

    it('takes in nothing that cannot be passed on', async () => {
        const { code, join } = await present();
        const anna = await join();
        let nested: unknown = 'x';
        for (let depth = 0; depth < 20_000; depth += 1) nested = [nested];
        expect(() => rooms.receive(code, anna.connection, [{ presence: { odUserId: 'a', x: nested } }])).toThrow(RangeError);
        expect((await join()).people).toEqual({});
    });

    it('limits how much one viewer can send, but not the host', async () => {
        const { code, host, join } = await present();
        const anna = await join();
        const large = event('viewer_chat_add', 'x'.repeat(ROOM_LIMITS.viewerByteBurst * 0.6));
        rooms.receive(code, anna.connection, [large]);
        await host.read();
        expect(() => rooms.receive(code, anna.connection, [large])).toThrow('Slow down');
        expect(await host.read()).toEqual([]);
        rooms.receive(code, host.connection, [large, large]);
    });

    it('sends what is for one person to that person only', async () => {
        const { code, host, join } = await present();
        const [anna, bo] = [await join(), await join()];
        rooms.receive(code, anna.connection, [{ presence: { odUserId: 'anna' } }]);
        await anna.read();
        await bo.read();
        rooms.receive(code, host.connection, [{ ...event('annotation_answer_add', 'yes'), onlyTo: 'anna' }]);
        expect(await anna.read()).toHaveLength(1);
        expect(await bo.read()).toEqual([]);
        // Only the host can do this.
        rooms.receive(code, bo.connection, [{ ...event('viewer_chat_add', 'hi'), onlyTo: 'anna' }]);
        expect(await host.read()).toHaveLength(2);
    });

    it('keeps the phases when a later state leaves them out', async () => {
        const { code, host } = await present();
        const send = (payload: unknown) => rooms.receive(code, host.connection, [event('state_sync', payload)]);
        send({ n: 1, slides: ['a'], scenarioTimeline: 't' });
        send({ n: 2, slides: ['a', 'b'] });
        rooms.receive(code, host.connection, [event('delta_sync', 'gone')]);
        send({ n: 3 });
        send({ n: 4 });
        const readKept = async (count: number) => {
            const reader = rooms.connect(code, rooms.join(code, null, ADDRESS).token, 'late-viewer').getReader();
            let text = '';
            for (let chunk = 0; chunk < count + 2; chunk += 1) text += new TextDecoder().decode((await reader.read()).value);
            return text.trim().split('\n').slice(1).map((line) => JSON.parse(line).payload.n);
        };
        expect(await readKept(3)).toEqual([1, 2, 4]);
        send({ n: 5, slides: ['c'], scenarioTimeline: 'u' });
        expect(await readKept(1)).toEqual([5]);
    });

    it('does not keep settings that are too large', async () => {
        const { code, host } = await present();
        rooms.receive(code, host.connection, [event('settings_sync', 'x'.repeat(ROOM_LIMITS.maxKeptSettingsBytes))]);
        const reader = rooms.connect(code, rooms.join(code, null, ADDRESS).token, 'late-viewer').getReader();
        await reader.read();
        await reader.read();
        const nothing = Symbol('nothing');
        expect(await Promise.race([reader.read(), new Promise((resolve) => setTimeout(() => resolve(nothing), 20))])).toBe(nothing);
    });

    it('throws away what waits for a viewer who does not read', async () => {
        const { code, hostKey, host } = await present();
        const stalled = rooms.connect(code, rooms.join(code, null, ADDRESS).token, 'stalled-viewer');
        const large = event('camera_sync', 'x'.repeat(MAX_POST_BYTES.host));
        rooms.receive(code, host.connection, [large, large, large, large]);
        await expect(stalled.getReader().read()).rejects.toThrow('too slow');

        // Someone who has to leave can read why, but not for ever.
        vi.useFakeTimers();
        const [reads, waits] = ['viewer-one', 'viewer-two'].map((session) => rooms.connect(code, rooms.join(code, null, ADDRESS).token, session));
        rooms.close(code, hostKey);
        let text = '';
        const reader = reads.getReader();
        for (let result = await reader.read(); !result.done; result = await reader.read()) text += new TextDecoder().decode(result.value);
        expect(text).toContain('"reason":"closed"');
        vi.advanceTimersByTime(60_000);
        await expect(waits.getReader().read()).rejects.toThrow('too slow');
    });

    it('remembers a limited number of ended presentations', () => {
        const { code, hostKey } = rooms.open({ address: ADDRESS });
        rooms.close(code, hostKey);
        expect(() => rooms.join(code, null, ADDRESS)).toThrow('has ended');
        for (let key = 0; key < ROOM_LIMITS.maxClosedCodes; key += 1) {
            const invented = key.toString(16).padStart(32, '0');
            rooms.close(createHash('sha256').update(`presentation ${invented}`).digest('hex').slice(0, 24), invented);
        }
        expect(() => rooms.join(code, null, ADDRESS)).toThrow('No presentation');
    });

    it('limits how many presentations one address can have at once', () => {
        vi.useFakeTimers();
        const open = () => rooms.open({ address: ADDRESS });
        for (let room = 0; room < ROOM_LIMITS.maxRoomsPerAddress; room += 1) {
            if (room === ROOM_LIMITS.newRoomsPerAddress) vi.advanceTimersByTime(11 * 60_000);
            open();
        }
        vi.advanceTimersByTime(11 * 60_000);
        expect(open).toThrow('Too many presentations at once');
        expect(rooms.open({ address: '192.0.2.2' }).code).toBeTruthy();
    });

    it('limits how many presentations one address can open', () => {
        for (let room = 0; room < ROOM_LIMITS.newRoomsPerAddress; room += 1) rooms.open({ address: ADDRESS });
        expect(() => rooms.open({ address: ADDRESS })).toThrow('Too many new presentations');
        expect(rooms.open({ address: '192.0.2.2' }).code).toBeTruthy();
    });
});
