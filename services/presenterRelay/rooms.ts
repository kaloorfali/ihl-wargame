/**
 * The live presentations of this server. They are kept in memory only: nothing is stored, and a
 * presentation is gone when it ends. After a restart the presenter's browser opens it again
 * under the same code.
 *
 * All participants must reach the same process, so run one instance of the app.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { normalizePresenterChannelCode } from '../../utils/presenterChannelCode';
import {
    CLIENT_PING_MS,
    HOST_ONLY_EVENTS,
    SERVER_PING_MS,
    SHARED_EVENTS,
    withoutPresenterMark,
    type ClientMessage,
    type EndReason,
    type Presence,
    type PresenterRole,
    type ServerMessage,
} from './protocol';

export const ROOM_LIMITS = {
    maxRooms: 500,
    maxMembers: 500,
    maxHostPostBytes: 8 * 1024 * 1024,
    maxViewerPostBytes: 512 * 1024,
    /** What a slow viewer may have waiting before it is cut off. It then connects again. */
    maxWaitingBytes: 24 * 1024 * 1024,
    /** What all presentations together may keep for those who come later. */
    maxKeptBytes: 256 * 1024 * 1024,
    maxPasswordLength: 128,
    newRoomsPerAddress: 60,
    wrongPasswordsPerAddress: 30,
    viewerMessagesPerSecond: 40,
    viewerMessageBurst: 300,
};

const HOST_AWAY_MS = 30 * 60 * 1000;
const CLOSED_CODE_MS = 60 * 60 * 1000;
const SILENT_MEMBER_MS = CLIENT_PING_MS * 5;
const NEW_ROOM_WINDOW_MS = 10 * 60 * 1000;
const PASSWORD_WINDOW_MS = 60 * 1000;
const HOST_KEY_PATTERN = /^[0-9a-f]{32}$/;
/** Some browsers hold back the first bytes of an answer until there are enough of them. */
const FIRST_BYTES = ' '.repeat(1024);

interface Member {
    connection: string;
    session: string;
    role: PresenterRole;
    presence: Presence | null;
    lastHeardAt: number;
    messagesLeft: number;
    refilledAt: number;
    write: (bytes: Uint8Array) => boolean;
    stop: () => void;
}

interface Room {
    code: string;
    hostKey: string;
    password: string | null;
    /** Lets viewers in. A new one is made when the password changes. */
    viewerToken: string;
    hostSeenAt: number;
    members: Map<string, Member>;
    /** The last whole state and what changed since, for those who come while the host is away. */
    kept: Uint8Array[];
    keptBytes: number;
    keptSettings: Uint8Array | null;
}

export class RelayError extends Error {
    constructor(readonly status: number, message: string) {
        super(message);
    }
}

const encoder = new TextEncoder();
const encode = (message: ServerMessage): Uint8Array => encoder.encode(`${JSON.stringify(message)}\n`);
const newSecret = (bytes = 16): string => randomBytes(bytes).toString('hex');

function isSame(a: string, b: string): boolean {
    const digest = (text: string) => createHash('sha256').update(text).digest();
    return timingSafeEqual(digest(a), digest(b));
}

/** The code follows from the key, so nobody else can take over a code the server has forgotten. */
function getCodeOf(hostKey: string): string {
    return createHash('sha256').update(`presentation ${hostKey}`).digest('hex').slice(0, 24);
}

function cleanPassword(value: unknown): string | null {
    if (typeof value !== 'string' || !value.trim()) return null;
    if (value.trim().length > ROOM_LIMITS.maxPasswordLength) throw new RelayError(400, 'The password is too long.');
    return value.trim();
}

/** Counts how often something happens per address within a window of time. */
class Counter {
    private readonly counts = new Map<string, { count: number; endsAt: number }>();
    constructor(private readonly limit: number, private readonly windowMs: number) {}

    isFull(key: string, now: number): boolean {
        const entry = this.counts.get(key);
        return Boolean(entry && entry.endsAt > now && entry.count >= this.limit);
    }

    add(key: string, now: number): void {
        const entry = this.counts.get(key);
        if (entry && entry.endsAt > now) entry.count += 1;
        else this.counts.set(key, { count: 1, endsAt: now + this.windowMs });
    }

    clean(now: number): void {
        for (const [key, entry] of this.counts) if (entry.endsAt <= now) this.counts.delete(key);
    }
}

export class PresenterRooms {
    private readonly rooms = new Map<string, Room>();
    /** Codes the presenter has ended, so that viewers who come back hear that it is over. */
    private readonly closed = new Map<string, number>();
    private readonly newRooms = new Counter(ROOM_LIMITS.newRoomsPerAddress, NEW_ROOM_WINDOW_MS);
    private readonly wrongPasswords = new Counter(ROOM_LIMITS.wrongPasswordsPerAddress, PASSWORD_WINDOW_MS);
    private keptBytes = 0;

    /** Opens a new presentation, or with `hostKey` the one it belongs to, also when the server has forgotten it. */
    open({ hostKey = newSecret(), password, address }: { hostKey?: unknown; password?: unknown; address: string }) {
        const now = Date.now();
        if (typeof hostKey !== 'string' || !HOST_KEY_PATTERN.test(hostKey)) throw new RelayError(400, 'The presentation could not be opened.');
        const code = getCodeOf(hostKey);

        const existing = this.rooms.get(code);
        if (existing) {
            existing.hostSeenAt = now;
            return { code, hostKey, password: existing.password };
        }
        if (this.closed.has(code)) throw new RelayError(410, 'This presentation has ended.');
        if (this.newRooms.isFull(address, now)) throw new RelayError(429, 'Too many new presentations. Try again in a few minutes.');
        if (this.rooms.size >= ROOM_LIMITS.maxRooms) throw new RelayError(503, 'The server has too many presentations right now.');
        this.newRooms.add(address, now);

        const room: Room = {
            code,
            hostKey,
            password: cleanPassword(password),
            viewerToken: newSecret(),
            hostSeenAt: now,
            members: new Map(),
            kept: [],
            keptBytes: 0,
            keptSettings: null,
        };
        this.rooms.set(code, room);
        return { code, hostKey, password: room.password };
    }

    /** Lets a viewer in. The token in the answer opens the connection. */
    join(code: string, password: unknown, address: string): { token: string } {
        const room = this.find(code);
        if (room.password) {
            if (typeof password !== 'string' || !password.trim()) throw new RelayError(401, 'Password required');
            const now = Date.now();
            const key = `${room.code} ${address}`;
            if (this.wrongPasswords.isFull(key, now)) throw new RelayError(429, 'Too many attempts. Wait a minute and try again.');
            if (!isSame(password.trim(), room.password)) {
                this.wrongPasswords.add(key, now);
                throw new RelayError(401, 'Invalid password');
            }
        }
        return { token: room.viewerToken };
    }

    /** With a new password, everybody in the audience has to give it. */
    setPassword(code: string, hostKey: unknown, password: unknown): void {
        const room = this.findAsHost(code, hostKey);
        const next = cleanPassword(password);
        if (next === room.password) return;
        room.password = next;
        if (next === null) return;
        room.viewerToken = newSecret();
        for (const member of [...room.members.values()]) {
            if (member.role === 'viewer') this.end(room, member, 'password');
        }
    }

    /** Ends a presentation for everybody. */
    close(code: string, hostKey: unknown): void {
        const normalizedCode = normalizePresenterChannelCode(code);
        if (typeof hostKey !== 'string' || normalizedCode !== getCodeOf(hostKey)) throw new RelayError(403, 'Only the presenter can do this.');
        const room = this.rooms.get(normalizedCode);
        if (room) this.closeRoom(room);
        this.closed.set(normalizedCode, Date.now() + CLOSED_CODE_MS);
    }

    /** Connects a participant. What the server has to say comes out of the stream. */
    connect(code: string, token: string, session: string): ReadableStream<Uint8Array> {
        const room = this.find(code);
        const role: PresenterRole | null = isSame(token, room.hostKey) ? 'host' : isSame(token, room.viewerToken) ? 'viewer' : null;
        if (!role) throw new RelayError(403, 'This connection is no longer valid.');
        if (!/^[\w-]{8,64}$/.test(session)) throw new RelayError(400, 'The connection has no valid name.');

        for (const other of [...room.members.values()]) {
            // The same browser that comes back takes its own place. There is one host at a time.
            if (other.role === role && other.session === session) this.leave(room, other);
            else if (role === 'host' && other.role === 'host') this.end(room, other, 'replaced');
        }
        if (role === 'viewer' && room.members.size >= ROOM_LIMITS.maxMembers) throw new RelayError(503, 'This presentation is full.');

        const now = Date.now();
        let member: Member;
        return new ReadableStream<Uint8Array>({
            start: (controller) => {
                member = {
                    connection: newSecret(),
                    session,
                    role,
                    presence: null,
                    lastHeardAt: now,
                    messagesLeft: ROOM_LIMITS.viewerMessageBurst,
                    refilledAt: now,
                    write: (bytes) => {
                        try {
                            controller.enqueue(bytes);
                            return (controller.desiredSize ?? 0) > 0;
                        } catch {
                            return false;
                        }
                    },
                    stop: () => {
                        try {
                            controller.close();
                        } catch {
                            // The browser has already left.
                        }
                    },
                };
                room.members.set(member.connection, member);
                if (role === 'host') room.hostSeenAt = now;

                member.write(encoder.encode(FIRST_BYTES));
                const people = [...room.members.values()].flatMap((other) => (other.presence ? [[publicId(other), other.presence]] : []));
                member.write(encode({ t: 'hello', connection: member.connection, people: Object.fromEntries(people) }));
                if (role === 'viewer') {
                    for (const bytes of room.kept) member.write(bytes);
                    if (room.keptSettings) member.write(room.keptSettings);
                }
            },
            cancel: () => this.leave(room, member),
        }, new ByteLengthQueuingStrategy({ highWaterMark: ROOM_LIMITS.maxWaitingBytes }));
    }

    getRole(code: string, connection: string): PresenterRole {
        return this.findMember(code, connection).member.role;
    }

    /** Passes on what a participant sends, to those who may see it. */
    receive(code: string, connection: string, messages: ClientMessage[]): void {
        const { room, member } = this.findMember(code, connection);
        const now = Date.now();
        member.lastHeardAt = now;
        if (member.role === 'host') room.hostSeenAt = now;
        else this.spend(member, messages.length, now);

        for (const message of messages) {
            if ('presence' in message) {
                member.presence = { ...message.presence, isHost: member.role === 'host' };
                this.send(room, encode({ t: 'here', connection: publicId(member), presence: member.presence }));
                continue;
            }
            const { event, payload, onlyToHost } = message;
            if (member.role === 'host') {
                this.keep(room, event, payload);
                this.send(room, encode({ t: 'event', event, payload, fromHost: true }), member);
                continue;
            }
            const isShared = SHARED_EVENTS.has(event);
            if (!isShared && !HOST_ONLY_EVENTS.has(event)) continue;
            const bytes = encode({ t: 'event', event, payload: withoutPresenterMark(payload), fromHost: false });
            this.send(room, bytes, member, !isShared || onlyToHost === true);
        }
    }

    /** Runs now and then: keeps connections alive, and clears away what is no longer used. */
    tidy(now = Date.now()): void {
        const ping = encoder.encode('\n');
        for (const room of [...this.rooms.values()]) {
            for (const member of [...room.members.values()]) {
                if (now - member.lastHeardAt > SILENT_MEMBER_MS) this.leave(room, member);
            }
            this.send(room, ping);
            const hasHost = [...room.members.values()].some((member) => member.role === 'host');
            if (hasHost) room.hostSeenAt = now;
            else if (now - room.hostSeenAt > HOST_AWAY_MS) this.closeRoom(room);
        }
        for (const [code, until] of this.closed) if (until <= now) this.closed.delete(code);
        this.newRooms.clean(now);
        this.wrongPasswords.clean(now);
    }

    /** Lets go of all connections, so that the server can stop. The browsers connect again. */
    disconnectAll(): void {
        for (const room of this.rooms.values()) {
            for (const member of [...room.members.values()]) this.leave(room, member);
        }
    }

    private find(code: string): Room {
        const normalizedCode = normalizePresenterChannelCode(code);
        if (!normalizedCode) throw new RelayError(400, 'Channel code is invalid.');
        const room = this.rooms.get(normalizedCode);
        if (room) return room;
        if (this.closed.has(normalizedCode)) throw new RelayError(410, 'This presentation has ended.');
        throw new RelayError(404, 'No presentation was found for this link.');
    }

    private findAsHost(code: string, hostKey: unknown): Room {
        const room = this.find(code);
        if (typeof hostKey !== 'string' || !isSame(hostKey, room.hostKey)) throw new RelayError(403, 'Only the presenter can do this.');
        return room;
    }

    private findMember(code: string, connection: string): { room: Room; member: Member } {
        const room = this.find(code);
        const member = room.members.get(connection);
        if (!member) throw new RelayError(409, 'The connection was lost.');
        return { room, member };
    }

    private spend(member: Member, count: number, now: number): void {
        const refill = ((now - member.refilledAt) / 1000) * ROOM_LIMITS.viewerMessagesPerSecond;
        member.messagesLeft = Math.min(ROOM_LIMITS.viewerMessageBurst, member.messagesLeft + refill);
        member.refilledAt = now;
        if (member.messagesLeft < count) throw new RelayError(429, 'Too many messages. Slow down.');
        member.messagesLeft -= count;
    }

    private send(room: Room, bytes: Uint8Array, except?: Member, onlyToHost = false): void {
        for (const member of [...room.members.values()]) {
            if (member === except || (onlyToHost && member.role !== 'host')) continue;
            if (!member.write(bytes)) this.leave(room, member);
        }
    }

    private keep(room: Room, event: string, payload: unknown): void {
        if (event === 'state_sync') {
            this.forgetState(room);
            this.addKept(room, encode({ t: 'event', event: 'last_state', payload, fromHost: true }));
        } else if (event === 'delta_sync' && room.kept.length > 0) {
            this.addKept(room, encode({ t: 'event', event: 'last_deltas', payload, fromHost: true }));
        } else if (event === 'settings_sync') {
            const bytes = encode({ t: 'event', event: 'last_settings', payload, fromHost: true });
            this.keptBytes += bytes.byteLength - (room.keptSettings?.byteLength ?? 0);
            room.keptSettings = bytes;
        }
    }

    private addKept(room: Room, bytes: Uint8Array): void {
        const isTooMuch = this.keptBytes + bytes.byteLength > ROOM_LIMITS.maxKeptBytes
            || room.keptBytes + bytes.byteLength > 2 * ROOM_LIMITS.maxHostPostBytes;
        // Half of it would show the wrong state. Those who come now wait for the host instead.
        if (isTooMuch) return this.forgetState(room);
        room.kept.push(bytes);
        room.keptBytes += bytes.byteLength;
        this.keptBytes += bytes.byteLength;
    }

    private forgetState(room: Room): void {
        this.keptBytes -= room.keptBytes;
        room.kept = [];
        room.keptBytes = 0;
    }

    private leave(room: Room, member: Member): void {
        if (!room.members.delete(member.connection)) return;
        member.stop();
        if (member.role === 'host') room.hostSeenAt = Date.now();
        if (member.presence) this.send(room, encode({ t: 'gone', connection: publicId(member) }));
    }

    private end(room: Room, member: Member, reason: EndReason): void {
        member.write(encode({ t: 'end', reason }));
        this.leave(room, member);
    }

    private closeRoom(room: Room): void {
        this.rooms.delete(room.code);
        for (const member of [...room.members.values()]) {
            member.presence = null;
            this.end(room, member, 'closed');
        }
        this.forgetState(room);
        this.keptBytes -= room.keptSettings?.byteLength ?? 0;
    }
}

/** What others see of a connection. The whole name lets its owner send. */
function publicId(member: Member): string {
    return member.connection.slice(0, 12);
}

const globalStore = globalThis as typeof globalThis & { ihlPresenterRooms?: PresenterRooms };

/** The one set of rooms of this process. Next.js can load this file more than once. */
export function getPresenterRooms(): PresenterRooms {
    if (!globalStore.ihlPresenterRooms) {
        const rooms = new PresenterRooms();
        globalStore.ihlPresenterRooms = rooms;
        setInterval(() => rooms.tidy(), SERVER_PING_MS).unref();
        for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => rooms.disconnectAll());
    }
    return globalStore.ihlPresenterRooms;
}
