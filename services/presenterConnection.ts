import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

/**
 * The live connection of a presentation. The names of its Realtime topics hold a secret token
 * that the database hands out, and the policies in
 * supabase/migrations/20261225100000_private_presenter_channels.sql decide who may do what:
 *
 *   live    host -> viewers. Only the host can send or show presence here.
 *   room    everybody. What viewers share with each other, and requests to the host.
 *   inbox   viewers -> host. Votes and private messages. Only the host can listen.
 *
 * So where something arrives says who sent it, whatever the message claims about itself.
 */

export type PresenterRole = 'host' | 'viewer';
type Part = 'live' | 'room' | 'inbox';

export type PresenterConnectionStatus =
    | 'SUBSCRIBED'
    | 'CHANNEL_ERROR'
    | 'TIMED_OUT'
    /** The token no longer opens the topics: ask for a new one. */
    | 'DENIED';

type EventHandler = (payload: unknown, fromHost: boolean) => void;
type PresenceEvent = 'sync' | 'join' | 'leave';
type PresenceHandler = (payload: unknown) => void;
type SendResult = Awaited<ReturnType<RealtimeChannel['send']>>;

/** What viewers may tell everybody. The host sends the same events on "live". */
const SHARED_EVENTS: ReadonlySet<string> = new Set([
    'viewer_annotation_add',
    'viewer_annotation_remove',
    'annotation_answer_add',
    'annotation_answer_remove',
    'viewer_chat_add',
    'viewer_chat_remove',
    'cursor_sync',
    'participant_location_sync',
]);

/** What only concerns the host, but that other viewers may as well see. */
const REQUEST_EVENTS: ReadonlySet<string> = new Set([
    'request_sync',
    'team_join_request',
    'viewer_edit',
    'viewer_edit_batch',
]);

/** What other viewers must not see. */
const PRIVATE_EVENTS: ReadonlySet<string> = new Set(['poll_vote']);

const INBOX_ATTEMPTS = 3;
const INBOX_RETRY_MS = 600;
const INBOX_TIMEOUT_MS = 10_000;
const TOKEN_PATTERN = /^[0-9a-f]{32}$/;

export function isPresenterToken(value: unknown): value is string {
    return typeof value === 'string' && TOKEN_PATTERN.test(value);
}

function isAccepted(role: PresenterRole, part: Part, event: string): boolean {
    if (part === 'live') return role === 'viewer';
    if (part === 'inbox') return SHARED_EVENTS.has(event) || PRIVATE_EVENTS.has(event);
    return SHARED_EVENTS.has(event) || (role === 'host' && REQUEST_EVENTS.has(event));
}

/** Nothing that comes from a viewer was made by the presenter. */
export function withoutPresenterMark(payload: unknown): unknown {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return payload;
    const record = { ...(payload as Record<string, unknown>) };
    if ('isPresenter' in record) record.isPresenter = false;
    if (record.answer) record.answer = withoutPresenterMark(record.answer);
    if (Array.isArray(record.answers)) record.answers = record.answers.map(withoutPresenterMark);
    return record;
}

interface PresenterConnectionOptions {
    client: SupabaseClient;
    role: PresenterRole;
    token: string;
    presenceKey: string;
}

export class PresenterConnection {
    readonly role: PresenterRole;
    readonly token: string;

    private readonly client: SupabaseClient;
    private readonly presenceKey: string;
    private readonly channels = new Map<Part, RealtimeChannel>();
    private readonly subscribed = new Set<Part>();
    private readonly eventHandlers = new Map<string, EventHandler>();
    private readonly presenceHandlers = new Map<PresenceEvent, PresenceHandler>();
    private ownPresence: Record<string, unknown> | null = null;
    private closed = false;

    constructor({ client, role, token, presenceKey }: PresenterConnectionOptions) {
        this.client = client;
        this.role = role;
        this.token = token;
        this.presenceKey = presenceKey;
    }

    on(event: string, handler: EventHandler): this {
        this.eventHandlers.set(event, handler);
        return this;
    }

    onPresence(event: PresenceEvent, handler: PresenceHandler): this {
        this.presenceHandlers.set(event, handler);
        return this;
    }

    /** Joins the topics. "SUBSCRIBED" is reported when all are open, also after a lost connection. */
    async open(onStatus: (status: PresenterConnectionStatus, error?: Error) => void): Promise<void> {
        // The topics open only for the right person, so the sign-in must be in place first.
        await this.client.realtime.setAuth();
        if (this.closed) return;

        const parts: Part[] = this.role === 'host' ? ['live', 'room', 'inbox'] : ['live', 'room'];
        for (const part of parts) {
            this.channels.set(part, this.createChannel(part));
        }

        let isDown = false;
        for (const [part, channel] of this.channels) {
            channel.subscribe((status, error) => {
                if (this.closed) return;
                if (status === 'SUBSCRIBED') {
                    this.subscribed.add(part);
                    if (this.subscribed.size !== parts.length) return;
                    isDown = false;
                    if (this.ownPresence) void this.track(this.ownPresence);
                    onStatus('SUBSCRIBED');
                    return;
                }

                this.subscribed.delete(part);
                if (status === 'CLOSED' || /unauthorized/i.test(error?.message ?? '')) {
                    onStatus('DENIED', error);
                } else if (!isDown) {
                    // Every topic reports a lost connection, at every attempt. Once is enough.
                    isDown = true;
                    onStatus(status, error);
                }
            });
        }
    }

    private createChannel(part: Part): RealtimeChannel {
        const channel = this.client.channel(`presenter:${this.token}:${part}`, {
            config: { private: true, presence: { key: this.presenceKey } },
        });

        channel.on('broadcast', { event: '*' }, ({ event, payload }) => {
            if (this.closed || !isAccepted(this.role, part, event)) return;
            const fromHost = part === 'live';
            this.eventHandlers.get(event)?.(fromHost ? payload : withoutPresenterMark(payload), fromHost);
        });

        if (part !== 'inbox') {
            const relay = (event: PresenceEvent) => (payload: unknown) => {
                if (!this.closed) this.presenceHandlers.get(event)?.(payload);
            };
            channel
                .on('presence', { event: 'sync' }, relay('sync') as () => void)
                .on('presence', { event: 'join' }, relay('join'))
                .on('presence', { event: 'leave' }, relay('leave'));
        }
        return channel;
    }

    /**
     * Sends an event the way the sender's role allows. A viewer's private events go to the
     * host alone, as does anything sent with `onlyToHost`.
     */
    async send(event: string, payload: unknown, { onlyToHost = false } = {}): Promise<SendResult> {
        if (this.closed) return 'error';

        if (this.role === 'viewer' && (onlyToHost || PRIVATE_EVENTS.has(event))) {
            return this.sendToInbox(event, payload);
        }
        if (this.role === 'viewer' && !SHARED_EVENTS.has(event) && !REQUEST_EVENTS.has(event)) {
            return 'error';
        }

        const channel = this.channels.get(this.role === 'host' ? 'live' : 'room');
        return channel ? channel.send({ type: 'broadcast', event, payload }) : 'error';
    }

    /**
     * A topic one cannot listen to cannot be joined either, so this goes over HTTP. It uses the
     * batch address: channel.httpSend() needs a newer Realtime than many servers run.
     */
    private async sendToInbox(event: string, payload: unknown): Promise<SendResult> {
        const url = this.channels.get('live')?.broadcastEndpointURL;
        const { apiKey, accessTokenValue } = this.client.realtime;
        if (!url || !apiKey) return 'error';

        const body = JSON.stringify({
            messages: [{ topic: `presenter:${this.token}:inbox`, event, payload, private: true }],
        });

        for (let attempt = 1; attempt <= INBOX_ATTEMPTS && !this.closed; attempt += 1) {
            try {
                const response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        apikey: apiKey,
                        Authorization: `Bearer ${accessTokenValue ?? apiKey}`,
                    },
                    body,
                    signal: AbortSignal.timeout(INBOX_TIMEOUT_MS),
                });
                if (response.ok) return 'ok';
                if (response.status !== 429 && response.status < 500) return 'error';
            } catch {
                // No connection, or no answer in time.
            }
            // A whole class votes at once: spread the new attempts.
            if (attempt < INBOX_ATTEMPTS) {
                await new Promise((resolve) => setTimeout(resolve, INBOX_RETRY_MS * attempt * (1 + Math.random())));
            }
        }
        return 'error';
    }

    /** Shows this participant to the others, now and after every reconnection. */
    async track(presence: Record<string, unknown>): Promise<void> {
        this.ownPresence = presence;
        if (this.closed) return;
        await this.channels.get(this.role === 'host' ? 'live' : 'room')?.track(presence);
    }

    /** Whether everything sent now arrives. */
    isOpen(): boolean {
        return !this.closed && this.channels.size > 0 && this.subscribed.size === this.channels.size;
    }

    hasPresence(): boolean {
        return this.ownPresence !== null;
    }

    /** Everyone present. Who is the host follows from the topic, not from what they say. */
    presences(): Record<string, unknown>[] {
        const present = (part: Part, isHost: boolean) =>
            Object.values(this.channels.get(part)?.presenceState() ?? {})
                .flat()
                .map((presence) => ({ ...(presence as Record<string, unknown>), isHost }));
        return [...present('live', true), ...present('room', false)];
    }

    hasHost(): boolean {
        return Object.keys(this.channels.get('live')?.presenceState() ?? {}).length > 0;
    }

    async close(): Promise<void> {
        if (this.closed) return;
        this.closed = true;
        await Promise.allSettled([...this.channels.values()].map((channel) => this.client.removeChannel(channel)));
    }
}
