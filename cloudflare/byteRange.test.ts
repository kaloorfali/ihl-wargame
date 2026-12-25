import { describe, expect, it } from 'vitest';
import { sendPart } from './byteRange';

const file = () => new Response('0123456789', { headers: { 'Content-Type': 'video/mp4' } });

describe('sendPart', () => {
    it.each([
        ['bytes=0-1', '01', 'bytes 0-1/10'],
        ['bytes=4-', '456789', 'bytes 4-9/10'],
        ['bytes=8-99', '89', 'bytes 8-9/10'],
        ['bytes=-3', '789', 'bytes 7-9/10'],
        ['bytes=-99', '0123456789', 'bytes 0-9/10'],
    ])('sends what %s asks for', async (range, body, contentRange) => {
        const answer = await sendPart(range, file());
        expect(answer.status).toBe(206);
        expect(await answer.text()).toBe(body);
        expect(answer.headers.get('Content-Range')).toBe(contentRange);
        expect(answer.headers.get('Content-Type')).toBe('video/mp4');
    });

    it.each([null, 'bytes=-', 'bytes=0-1,4-5', 'lines=1-2'])('sends the whole file for %s', async (range) => {
        const answer = await sendPart(range, file());
        expect(answer.status).toBe(200);
        expect(await answer.text()).toBe('0123456789');
    });

    it.each(['bytes=10-', 'bytes=5-2', 'bytes=-0'])('refuses %s, which is outside the file', async (range) => {
        const answer = await sendPart(range, file());
        expect(answer.status).toBe(416);
        expect(answer.headers.get('Content-Range')).toBe('bytes */10');
    });

    it('leaves a missing file as it is', async () => {
        expect((await sendPart('bytes=0-1', new Response(null, { status: 404 }))).status).toBe(404);
    });
});
