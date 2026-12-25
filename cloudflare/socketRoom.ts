import { RelayError, PresenterRooms, ROOM_LIMITS } from '../services/presenterRelay/rooms';
import { MAX_POST_BYTES, SERVER_PING_MS, SOCKET_REFUSED, type ServerMessage } from '../services/presenterRelay/protocol';
import { readMessages } from '../app/api/presentations/_shared';

/** The part of a WebSocket that is used here. */
export interface Socket {
    send(data: Uint8Array): void;
    close(code?: number, reason?: string): void;
}

/** A Worker has 128 MB in all, which the waiting and the kept data have to fit in. */
export const SOCKET_LIMITS = {
    maxWaitingBytes: 16 * 1024 * 1024,
    maxWaitingBytesTogether: 48 * 1024 * 1024,
    /** How long someone who connects has to say who they are. */
    introductionMs: 10_000,
};
ROOM_LIMITS.maxKeptBytes = 24 * 1024 * 1024;

const encoder = new TextEncoder();

/**
 * Presentations over WebSockets, by the same rules as over HTTP. The browser first says who it is
 * (`token`, `session`). Then each `messages` it sends has an `id`, and gets a `done` back.
 */
export class SocketRoom {
    readonly rooms = new PresenterRooms();
    /** What has been sent to all participants and they have not said that they got. */
    private waitingBytes = 0;
    private openSockets = 0;
    /**
     * Runs only while somebody is connected. Cloudflare keeps a room with a running timer in memory
     * for good, and counts all that time as use.
     */
    private timer: ReturnType<typeof setInterval> | undefined;

    /** Takes over a new connection. The caller passes on what happens to it. */
    accept(code: string, socket: Socket): { hear: (data: unknown) => void; leave: () => void } {
        let member: ReturnType<PresenterRooms['attach']> | null = null;
        let sent = 0;
        let got = 0;
        let isClosed = false;
        this.openSockets += 1;
        this.timer ??= setInterval(() => this.rooms.tidy(), SERVER_PING_MS);

        const close = (closeCode = 1000, reason = '') => {
            if (isClosed) return;
            isClosed = true;
            clearTimeout(introduction);
            this.waitingBytes -= sent - got;
            this.openSockets -= 1;
            if (this.openSockets === 0) {
                clearInterval(this.timer);
                this.timer = undefined;
            }
            try {
                socket.close(closeCode, reason);
            } catch {
                // The browser has already left.
            }
        };
        const leave = () => {
            close();
            member?.leave();
        };
        const refuse = (error: unknown) => {
            if (!(error instanceof RelayError)) console.error('[Presentations]', error);
            const { status, message } = error instanceof RelayError ? error : { status: 500, message: 'The presentation server failed.' };
            close(SOCKET_REFUSED + status, message);
            member?.leave();
        };
        const introduction = setTimeout(() => close(SOCKET_REFUSED + 408, 'Nobody said who this is.'), SOCKET_LIMITS.introductionMs);

        const write = (bytes: Uint8Array): boolean => {
            if (isClosed) return false;
            // A socket does not tell how much still waits, so the browser says what it has got.
            const isTooMuch = sent - got + bytes.byteLength > SOCKET_LIMITS.maxWaitingBytes
                || this.waitingBytes + bytes.byteLength > SOCKET_LIMITS.maxWaitingBytesTogether;
            try {
                if (isTooMuch) throw new Error('too slow');
                socket.send(bytes);
            } catch {
                close(1013, 'The connection was too slow.');
                return false;
            }
            sent += bytes.byteLength;
            this.waitingBytes += bytes.byteLength;
            return true;
        };
        const say = (message: ServerMessage) => {
            if (!write(encoder.encode(JSON.stringify(message)))) member?.leave();
        };

        const hear = (data: unknown): void => {
            if (isClosed) return;
            try {
                const maxLength = member ? MAX_POST_BYTES[member.role] : 4096;
                if (typeof data !== 'string') throw new RelayError(400, 'The message could not be read.');
                if (data.length > maxLength) throw new RelayError(413, 'The message is too large.');
                const said = parse(data);

                if (!member) {
                    member = this.rooms.attach(code, String(said.token ?? ''), String(said.session ?? ''), { write, stop: () => close() });
                    clearTimeout(introduction);
                    // It did not even have room for what everybody gets at the start.
                    if (isClosed) member.leave();
                } else if (typeof said.got === 'number') {
                    const now = Math.min(sent, Math.max(got, said.got));
                    this.waitingBytes -= now - got;
                    got = now;
                } else {
                    say({ t: 'done', id: Number(said.id), status: this.receive(code, member.connection, said.messages) });
                }
            } catch (error) {
                refuse(error);
            }
        };
        return { hear, leave };
    }

    private receive(code: string, connection: string, messages: unknown): number {
        try {
            this.rooms.receive(code, connection, readMessages(messages));
            return 200;
        } catch (error) {
            if (error instanceof RelayError) return error.status;
            // A RangeError comes from data that is nested too deeply.
            if (error instanceof RangeError) return 400;
            throw error;
        }
    }
}

function parse(data: string): Record<string, unknown> {
    try {
        const said: unknown = JSON.parse(data);
        if (said && typeof said === 'object') return said as Record<string, unknown>;
    } catch {
        // Answered below.
    }
    throw new RelayError(400, 'The message could not be read.');
}
