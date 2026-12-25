/**
 * What the browser and the server agree on in a live presentation. The server sends one JSON
 * message per line over a request that stays open, and the browser posts its messages.
 */

export type PresenterRole = 'host' | 'viewer';

/** What viewers may tell everybody. */
export const SHARED_EVENTS: ReadonlySet<string> = new Set([
    'viewer_annotation_add',
    'viewer_annotation_remove',
    'annotation_answer_add',
    'annotation_answer_remove',
    'viewer_chat_add',
    'viewer_chat_remove',
    'cursor_sync',
    'participant_location_sync',
]);

/** What viewers may tell the host. No one else sees it. */
export const HOST_ONLY_EVENTS: ReadonlySet<string> = new Set([
    'poll_vote',
    'request_sync',
    'team_join_request',
    'viewer_edit',
    'viewer_edit_batch',
]);

export type EndReason = 'closed' | 'password' | 'replaced';

export type Presence = Record<string, unknown> & { isHost: boolean };

export type ServerMessage =
    | { t: 'hello'; connection: string; people: Record<string, Presence> }
    | { t: 'here'; connection: string; presence: Presence }
    | { t: 'gone'; connection: string }
    | { t: 'event'; event: string; payload: unknown; fromHost: boolean }
    | { t: 'end'; reason: EndReason };

export type ClientMessage =
    | { event: string; payload: unknown; onlyToHost?: boolean }
    | { presence: Record<string, unknown> };

/** The server says something at least this often, so that a lost connection is noticed. */
export const SERVER_PING_MS = 15_000;
/** Browsers slow the timers of a hidden tab down to one a minute, which must be often enough. */
export const CLIENT_PING_MS = 30_000;

export const MAX_MESSAGES_PER_POST = 100;

/** Nothing that comes from a viewer was made by the presenter. */
export function withoutPresenterMark(payload: unknown): unknown {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return payload;
    const record = { ...(payload as Record<string, unknown>) };
    if ('isPresenter' in record) record.isPresenter = false;
    if (record.answer) record.answer = withoutPresenterMark(record.answer);
    if (Array.isArray(record.answers)) record.answers = record.answers.map(withoutPresenterMark);
    return record;
}
