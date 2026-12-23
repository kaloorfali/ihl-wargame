import { describe, expect, it } from 'vitest';
import type { ScenarioState } from '../types';
import {
    normalizeChatMessage,
    normalizeParticipantLocation,
    normalizePollPayload,
    normalizeCameraState,
    normalizePresenterStatePayload,
    normalizeStateDeltas,
    PRESENTER_EVENT_LIMITS,
} from './presenterEventValidation';

const baseState: ScenarioState = {
    units: [],
    arrows: [],
    annotations: [],
    rulers: [],
    drawings: [],
    mapImages: [],
    zones: [],
    environment: {
        time: '1200',
        weather: 'CLEAR',
        windSpeed: 0,
        visibility: 1000,
        civilianPattern: 'NORMAL',
        civilianDensity: 'SPARSE',
    },
    notes: '',
};

describe('presenterEventValidation', () => {
    it('normalizes full camera payloads for realtime presenter sync', () => {
        expect(normalizeCameraState({
            center: { lat: 51.5, lng: -0.12 },
            zoom: 28,
            bearing: 35,
            pitch: 62,
        })).toEqual({
            center: { lat: 51.5, lng: -0.12 },
            zoom: 24,
            bearing: 35,
            pitch: 62,
        });
    });

    it('escapes and caps chat payloads from realtime events', () => {
        const message = normalizeChatMessage({
            id: 'chat-1',
            viewerId: 'viewer-1',
            viewerName: '<b>Alpha</b>',
            message: `<script>${'x'.repeat(PRESENTER_EVENT_LIMITS.maxChatMessageLength + 20)}</script>`,
            timestamp: Date.now() + 1_000_000,
            visible: 'everyone',
            isPresenter: true,
        });

        expect(message).not.toBeNull();
        expect(message?.viewerName).toBe('&lt;b&gt;Alpha&lt;/b&gt;');
        expect(message?.message).toHaveLength(PRESENTER_EVENT_LIMITS.maxChatMessageLength);
        expect(message?.message).toContain('&lt;script&gt;');
        expect(message?.visible).toBe('all');
        expect(message?.isPresenter).toBe(true);
        expect(message?.timestamp).toBeLessThanOrEqual(Date.now() + 60_000);
    });

    it('rejects invalid deltas and strips unknown update fields', () => {
        const deltas = normalizeStateDeltas([
            {
                type: 'ADD',
                target: 'arrow',
                id: 'bad-arrow',
                data: {
                    id: 'bad-arrow',
                    from: { lat: 0, lng: 0 },
                    to: { lat: 0, lng: 0 },
                    color: '#ffffff',
                },
            },
            {
                type: 'UPDATE',
                target: 'unit',
                id: 'unit-1',
                data: {
                    position: { lat: 1, lng: 2 },
                    rangePurpose: 'HARM_RADIUS',
                    unexpected: 'drop-me',
                },
            },
            {
                type: 'UPDATE',
                target: 'arrow',
                id: 'arrow-1',
                data: {
                    strokeWidth: -1,
                },
            },
        ]);

        expect(deltas).toHaveLength(1);
        expect(deltas[0]).toMatchObject({
            type: 'UPDATE',
            target: 'unit',
            id: 'unit-1',
            data: {
                position: { lat: 1, lng: 2 },
                rangePurpose: 'HARM_RADIUS',
            },
        });
        expect(deltas[0].data).not.toHaveProperty('unexpected');
    });

    it('normalizes polls and rejects underspecified poll payloads', () => {
        expect(normalizePollPayload({
            id: 'poll-1',
            question: 'One option is not enough',
            options: [{ id: 'a', text: 'A' }],
        })).toBeNull();

        const poll = normalizePollPayload({
            id: 'poll-2',
            question: 'Choose',
            status: 'active',
            options: Array.from({ length: PRESENTER_EVENT_LIMITS.maxPollOptions + 3 }, (_, index) => ({
                id: `option-${index}`,
                text: `Option ${index}`,
            })),
        });

        expect(poll).not.toBeNull();
        expect(poll?.options).toHaveLength(PRESENTER_EVENT_LIMITS.maxPollOptions);
        expect(poll?.status).toBe('active');
    });

    it('normalizes presenter state payloads and caps high-volume arrays', () => {
        const payload = normalizePresenterStatePayload({
            state: baseState,
            currentSlideIndex: 10,
            slides: [{ id: 'slide-1', state: baseState }],
            camera: {
                center: { lat: 51.5, lng: -0.12 },
                zoom: 14,
                bearing: 35,
                pitch: 62,
            },
            chatMessages: Array.from({ length: PRESENTER_EVENT_LIMITS.maxChatMessages + 5 }, (_, index) => ({
                id: `chat-${index}`,
                viewerId: 'viewer-1',
                viewerName: 'Alpha',
                message: `Message ${index}`,
                timestamp: Date.now(),
                visible: 'all',
            })),
        });

        expect(payload).not.toBeNull();
        expect(payload?.currentSlideIndex).toBe(0);
        expect(payload?.camera).toEqual({
            center: { lat: 51.5, lng: -0.12 },
            zoom: 14,
            bearing: 35,
            pitch: 62,
        });
        expect(payload?.chatMessages).toHaveLength(PRESENTER_EVENT_LIMITS.maxChatMessages);
        expect(payload?.chatMessages?.[0].id).toBe('chat-5');
    });

    it('normalizes participant location payloads without leaking invalid coordinates', () => {
        const sharing = normalizeParticipantLocation({
            odUserId: 'viewer-1',
            displayName: '<b>Alpha</b>',
            teamId: 'alpha',
            teamColor: '#ff0000',
            position: { lat: 51.5, lng: -0.1 },
            accuracyMeters: 20,
            status: 'sharing',
            visible: true,
            timestamp: Date.now(),
        });

        expect(sharing).toMatchObject({
            odUserId: 'viewer-1',
            displayName: '&lt;b&gt;Alpha&lt;/b&gt;',
            position: { lat: 51.5, lng: -0.1 },
            accuracyMeters: 20,
            status: 'sharing',
            visible: true,
        });

        const invalid = normalizeParticipantLocation({
            odUserId: 'viewer-2',
            position: { lat: 200, lng: 0 },
            accuracyMeters: 100000,
            status: 'sharing',
            visible: true,
            errorMessage: 'x'.repeat(PRESENTER_EVENT_LIMITS.maxLocationErrorLength + 50),
        });

        expect(invalid).toMatchObject({
            odUserId: 'viewer-2',
            status: 'sharing',
            visible: false,
        });
        expect(invalid?.position).toBeUndefined();
        expect(invalid?.errorMessage).toHaveLength(PRESENTER_EVENT_LIMITS.maxLocationErrorLength);
    });
});
