import { getPresentationUrl, postToPresentation, PresentationError } from './presenterRelay/client';
import {
    CLIENT_PING_MS,
    HOST_ONLY_EVENTS,
    MAX_MESSAGES_PER_POST,
    MAX_POST_BYTES,
    SERVER_PING_MS,
    SHARED_EVENTS,
    SOCKET_REFUSED,
    SOCKET_REPORT_BYTES,
    type ClientMessage,
    type Presence,
    type PresenterRole,
    type ServerMessage,
} from './presenterRelay/protocol';

/**
 * The live connection of a participant in a presentation. It listens over one request that stays
 * open, sends over short ones, and connects again by itself when the network comes back. The
 * server decides who may send what, and says for each message whether the host sent it.
 *
 * The Cloudflare edition uses one WebSocket for both directions: a stream there does not tell the
 * server when a browser has left. Nothing else differs.
 */

export type { PresenterRole };

export type PresenterConnectionStatus =
    | 'SUBSCRIBED'
    /** The connection is down. It keeps trying. */
    | 'LOST'
    /** The token no longer lets this participant in: ask for a new one. */
    | 'DENIED'
    /** The server does not know the presentation, for example because it has restarted. */
    | 'UNKNOWN'
    /** The presenter has ended it. */
    | 'CLOSED'
    /** The presenter has opened it in another tab. */
    | 'REPLACED';

type EventHandler = (payload: unknown, fromHost: boolean) => void;
type SendResult = 'ok' | 'error';

/** Only the newest of these matters. An older one that still waits is left out. */
const NEWEST_ONLY_EVENTS: ReadonlySet<string> = new Set([
    'state_sync',
    'settings_sync',
    'camera_sync',
    'pointer_sync',
    'temp_shapes_sync',
    'cursor_sync',
    'participant_location_sync',
    'poll_results',
    'request_sync',
]);

/** How long something waits for the connection before the sender hears that it failed. */
const SEND_WITHIN_MS = 15_000;
const SEND_RETRY_MS = 600;
const SILENCE_MS = SERVER_PING_MS * 2.5;
const ANSWER_WITHIN_MS = 15_000;
const RETRY_DELAYS_MS = [300, 1000, 2000, 4000, 8000];

interface Waiting {
    message: ClientMessage;
    failsAt: number;
    resolve: (result: SendResult) => void;
}

interface PresenterConnectionOptions {
    code: string;
    role: PresenterRole;
    /** The key of the host, or what a viewer got when joining. */
    token: string;
    /** Decided when the app is built, by where it will run. */
    overSocket?: boolean;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class PresenterConnection {
    readonly role: PresenterRole;
    readonly token: string;

    private readonly url: string;
    private readonly overSocket: boolean;
    private readonly session = Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    private readonly eventHandlers = new Map<string, EventHandler>();
    private presenceHandler: () => void = () => {};
    private leaveHandler: (presence: Presence) => void = () => {};
    private onStatus: (status: PresenterConnectionStatus) => void = () => {};

    private readonly people = new Map<string, Presence>();
    private ownPresence: Record<string, unknown> | null = null;
    private connection: string | null = null;
    private queue: Waiting[] = [];
    private isSending = false;
    private pingTimer: ReturnType<typeof setInterval> | null = null;
    private request: AbortController | null = null;
    private socket: WebSocket | null = null;
    private lastId = 0;
    /** Who waits to hear what became of the messages with an id. */
    private readonly answers = new Map<number, (status: number) => void>();
    private skipDelay: () => void = () => {};
    private closed = false;

    constructor({ code, role, token, overSocket = process.env.NEXT_PUBLIC_PRESENTER_SOCKET === '1' }: PresenterConnectionOptions) {
        this.url = getPresentationUrl(code);
        this.overSocket = overSocket;
        this.role = role;
        this.token = token;
    }

    on(event: string, handler: EventHandler): this {
        this.eventHandlers.set(event, handler);
        return this;
    }

    /** Runs when someone comes, goes or changes name or team. */
    onPresence(handler: () => void): this {
        this.presenceHandler = handler;
        return this;
    }

    onLeave(handler: (presence: Presence) => void): this {
        this.leaveHandler = handler;
        return this;
    }

    /** Connects, and stays connected until it is closed or the server says no. */
    open(onStatus: (status: PresenterConnectionStatus) => void): void {
        this.onStatus = onStatus;
        window.addEventListener('online', this.retryNow);
        document.addEventListener('visibilitychange', this.retryNow);
        this.pingTimer = setInterval(() => {
            if (this.connection && !this.isSending && this.queue.length === 0) void this.post([]);
        }, CLIENT_PING_MS);
        void this.keepConnected();
    }

    /** Sends an event. Viewers can only send what their role allows. */
    send(event: string, payload: unknown, { onlyToHost = false, onlyTo }: { onlyToHost?: boolean; onlyTo?: string } = {}): Promise<SendResult> {
        if (this.role === 'viewer' && !SHARED_EVENTS.has(event) && !HOST_ONLY_EVENTS.has(event)) return Promise.resolve('error');
        return this.enqueue({ event, payload, ...(onlyToHost ? { onlyToHost } : {}), ...(onlyTo ? { onlyTo } : {}) });
    }

    /** Shows this participant to the others, now and after every reconnection. */
    async track(presence: Record<string, unknown>): Promise<void> {
        this.ownPresence = presence;
        if (this.connection) await this.enqueue({ presence });
    }

    isOpen(): boolean {
        return !this.closed && this.connection !== null;
    }

    hasPresence(): boolean {
        return this.ownPresence !== null;
    }

    /** Everyone present. The server says who the host is. */
    presences(): Presence[] {
        return [...this.people.values()];
    }

    hasHost(): boolean {
        return this.presences().some((presence) => presence.isHost);
    }

    close(): void {
        if (this.closed) return;
        this.closed = true;
        this.connection = null;
        if (this.pingTimer) clearInterval(this.pingTimer);
        window.removeEventListener('online', this.retryNow);
        document.removeEventListener('visibilitychange', this.retryNow);
        this.request?.abort();
        this.skipDelay();
        this.queue.splice(0).forEach(({ resolve }) => resolve('error'));
    }

    private readonly retryNow = (): void => {
        if (document.visibilityState !== 'hidden') this.skipDelay();
    };

    private finish(status: PresenterConnectionStatus): void {
        if (this.closed) return;
        const { onStatus } = this;
        this.close();
        onStatus(status);
    }

    private async keepConnected(): Promise<void> {
        for (let attempt = 0; !this.closed; attempt += 1) {
            const wasConnected = await (this.overSocket ? this.listenOnSocket() : this.listen());
            if (this.closed) return;
            if (wasConnected) attempt = 0;
            this.connection = null;
            this.onStatus('LOST');
            // Everybody loses the connection at the same time. They do not all come back at once.
            const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)] * (0.5 + Math.random());
            await Promise.race([wait(delay), new Promise<void>((resolve) => { this.skipDelay = resolve; })]);
        }
    }

    /** Listens until the connection ends. Returns whether there was one. */
    private async listen(): Promise<boolean> {
        const request = new AbortController();
        this.request = request;
        let silence = setTimeout(() => request.abort(), SILENCE_MS);
        let wasConnected = false;
        try {
            const response = await fetch(this.url, {
                headers: { Authorization: `Bearer ${this.token}`, 'X-Session': this.session },
                cache: 'no-store',
                signal: request.signal,
            });
            if (!response.ok || !response.body) {
                this.finishIfRefused(response.status);
                return false;
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let parts: string[] = [];
            for (;;) {
                const { done, value } = await reader.read();
                if (done || this.closed) return wasConnected;
                clearTimeout(silence);
                silence = setTimeout(() => request.abort(), SILENCE_MS);

                const lines = decoder.decode(value, { stream: true }).split('\n');
                if (lines.length === 1) {
                    parts.push(lines[0]);
                    continue;
                }
                lines[0] = parts.join('') + lines[0];
                parts = [lines.pop() ?? ''];
                for (const line of lines) {
                    if (!line.trim()) continue;
                    wasConnected = true;
                    this.receive(JSON.parse(line) as ServerMessage);
                    if (this.closed) return true;
                }
            }
        } catch {
            return wasConnected;
        } finally {
            clearTimeout(silence);
            request.abort();
        }
    }

    /** The same over a WebSocket. */
    private listenOnSocket(): Promise<boolean> {
        const request = new AbortController();
        this.request = request;
        const address = new URL(this.url, window.location.href);
        address.protocol = address.protocol === 'https:' ? 'wss:' : 'ws:';
        const socket = new WebSocket(address);
        socket.binaryType = 'arraybuffer';
        this.socket = socket;
        const decoder = new TextDecoder();
        let wasConnected = false;
        let got = 0;
        let reported = 0;

        return new Promise((resolve) => {
            let silence = setTimeout(() => request.abort(), SILENCE_MS);
            const end = () => {
                clearTimeout(silence);
                if (this.socket === socket) this.socket = null;
                this.answers.forEach((answer) => answer(0));
                socket.close();
                resolve(wasConnected);
            };
            // The socket itself can take long to notice that the network is gone.
            request.signal.addEventListener('abort', end);
            // Not in the address, since addresses end up in logs.
            socket.onopen = () => socket.send(JSON.stringify({ token: this.token, session: this.session }));
            socket.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
                if (this.closed || request.signal.aborted) return;
                clearTimeout(silence);
                silence = setTimeout(() => request.abort(), SILENCE_MS);
                got += data.byteLength;
                if (got - reported >= SOCKET_REPORT_BYTES) {
                    reported = got;
                    socket.send(JSON.stringify({ got }));
                }
                const text = decoder.decode(data);
                if (!text.trim()) return;
                wasConnected = true;
                this.receive(JSON.parse(text) as ServerMessage);
            };
            socket.onclose = ({ code }) => {
                if (request.signal.aborted) return;
                this.finishIfRefused(code - SOCKET_REFUSED);
                end();
            };
        });
    }

    private postOnSocket(messages: ClientMessage[]): Promise<void> {
        const { socket } = this;
        this.lastId += 1;
        const id = this.lastId;
        return new Promise((resolve, reject) => {
            const answer = (status: number) => {
                clearTimeout(timer);
                this.answers.delete(id);
                if (status === 200) resolve();
                else reject(new PresentationError(status, 'The message was not sent.'));
            };
            const timer = setTimeout(() => answer(0), ANSWER_WITHIN_MS);
            this.answers.set(id, answer);
            if (socket?.readyState !== WebSocket.OPEN) return answer(0);
            const text = JSON.stringify({ id, messages });
            // The server would close the connection, and it would all start over again.
            if (text.length > MAX_POST_BYTES[this.role]) return answer(413);
            socket.send(text);
        });
    }

    private finishIfRefused(status: number): void {
        if (status === 403) this.finish('DENIED');
        else if (status === 404) this.finish('UNKNOWN');
        else if (status === 410) this.finish('CLOSED');
    }

    private receive(message: ServerMessage): void {
        switch (message.t) {
            case 'hello':
                this.connection = message.connection;
                this.people.clear();
                Object.entries(message.people).forEach(([connection, presence]) => this.people.set(connection, presence));
                if (this.ownPresence) void this.enqueue({ presence: this.ownPresence });
                this.onStatus('SUBSCRIBED');
                this.presenceHandler();
                void this.sendWaiting();
                return;
            case 'here':
                this.people.set(message.connection, message.presence);
                this.presenceHandler();
                return;
            case 'gone': {
                const presence = this.people.get(message.connection);
                this.people.delete(message.connection);
                if (presence) this.leaveHandler(presence);
                this.presenceHandler();
                return;
            }
            case 'event':
                // One bad message must not cost the connection.
                try {
                    this.eventHandlers.get(message.event)?.(message.payload, message.fromHost);
                } catch (error) {
                    console.warn(`[Presentation] Could not use "${message.event}":`, error);
                }
                return;
            case 'done':
                this.answers.get(message.id)?.(message.status);
                return;
            case 'end':
                this.finish(message.reason === 'password' ? 'DENIED' : message.reason === 'replaced' ? 'REPLACED' : 'CLOSED');
        }
    }

    private enqueue(message: ClientMessage): Promise<SendResult> {
        if (this.closed) return Promise.resolve('error');
        return new Promise((resolve) => {
            const isOlder = ({ message: other }: Waiting) => ('presence' in message
                ? 'presence' in other
                : 'event' in other && other.event === message.event && NEWEST_ONLY_EVENTS.has(message.event));
            this.queue = this.queue.filter((waiting) => {
                if (!isOlder(waiting)) return true;
                waiting.resolve('ok');
                return false;
            });
            this.queue.push({ message, failsAt: Date.now() + SEND_WITHIN_MS, resolve });
            void this.sendWaiting();
        });
    }

    /** Sends what waits, in order and one request at a time. More can gather in the meantime. */
    private async sendWaiting(): Promise<void> {
        if (this.isSending) return;
        this.isSending = true;
        // Whatever is sent in the same moment goes together.
        await Promise.resolve();
        while (this.queue.length > 0 && !this.closed) {
            const batch = this.connection ? this.queue.splice(0, MAX_MESSAGES_PER_POST) : [];
            const result = batch.length > 0 ? await this.post(batch.map(({ message }) => message)) : 'retry';
            if (result !== 'retry') {
                batch.forEach(({ resolve }) => resolve(result));
                continue;
            }
            // `close` has emptied the queue by now, so these would never get an answer.
            if (this.closed) batch.forEach(({ resolve }) => resolve('error'));
            else this.queue.unshift(...batch);
            this.queue = this.queue.filter((waiting) => {
                if (Date.now() < waiting.failsAt) return true;
                waiting.resolve('error');
                return false;
            });
            // A whole class may be sending at once: spread the new attempts.
            await wait(SEND_RETRY_MS * (0.5 + Math.random()));
        }
        this.isSending = false;
    }

    private async post(messages: ClientMessage[]): Promise<SendResult | 'retry'> {
        const { connection } = this;
        if (!connection) return 'retry';
        try {
            if (this.overSocket) await this.postOnSocket(messages);
            else await postToPresentation(this.url, { messages }, { 'X-Connection': connection });
            return 'ok';
        } catch (error) {
            const status = error instanceof PresentationError ? error.status : 0;
            // The server has let go of this connection. Listening again gives a new one.
            if ((status === 409 || status === 404) && this.connection === connection) {
                this.connection = null;
                this.request?.abort();
            }
            return status === 400 || status === 413 ? 'error' : 'retry';
        }
    }
}
