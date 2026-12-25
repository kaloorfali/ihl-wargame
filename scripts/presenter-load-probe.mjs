#!/usr/bin/env node
/**
 * Runs a presentation with many viewers against a server, and tells how long it takes for them to
 * see what the presenter does.
 *
 *   node scripts/presenter-load-probe.mjs http://localhost:6001 100
 */
const address = (process.argv[2] ?? 'http://localhost:6001').replace(/\/+$/, '');
const viewerCount = Number(process.argv[3] ?? 100);
const SECONDS = 20;
const MOVES_PER_SECOND = 10;

const post = async (path, body, headers = {}) => {
    const response = await fetch(`${address}/api/presentations${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
    });
    const answer = await response.json();
    if (!response.ok) throw new Error(`${response.status} ${answer.error}`);
    return answer;
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Listens, and resolves with the connection once the server has said hello. */
const listen = (code, token, session, onEvent) => new Promise((resolve, reject) => {
    void (async () => {
        const response = await fetch(`${address}/api/presentations/${code}`, {
            headers: { Authorization: `Bearer ${token}`, 'X-Session': session },
        });
        if (!response.ok) throw new Error(`${response.status} when connecting`);
        const decoder = new TextDecoder();
        let rest = '';
        for await (const chunk of response.body) {
            const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n');
            rest = lines.pop();
            for (const line of lines) {
                if (!line.trim()) continue;
                const message = JSON.parse(line);
                if (message.t === 'hello') resolve(message.connection);
                else if (message.t === 'event') onEvent(message);
            }
        }
    })().catch(reject);
});

const { code, hostKey } = await post('', {});
let votes = 0;
const host = await listen(code, hostKey, 'probe-host', ({ event }) => { if (event === 'poll_vote') votes += 1; });
const sendAsHost = (event, payload) => post(`/${code}`, { messages: [{ event, payload }] }, { 'X-Connection': host });

const delays = [];
let statesSeen = 0;
const joinStart = performance.now();
const viewers = await Promise.all(Array.from({ length: viewerCount }, async (_, index) => {
    await wait(index * 20);
    const { token } = await post(`/${code}`, { action: 'join' });
    return listen(code, token, `probe-viewer-${index}`, ({ event, payload }) => {
        if (event === 'camera_sync') delays.push(performance.now() - payload.sentAt);
        if (event === 'state_sync') statesSeen += 1;
    });
}));
console.log(`${viewers.length} viewers joined in ${((performance.now() - joinStart) / 1000).toFixed(1)} s`);

const state = { units: Array.from({ length: 1000 }, (_, id) => ({ id, position: { lat: 59.3, lng: 18.1 }, label: 'Unit in the probe' })) };
const stateStart = performance.now();
await sendAsHost('state_sync', state);
while (statesSeen < viewerCount && performance.now() - stateStart < 15_000) await wait(20);
console.log(`${statesSeen} of them got a scenario with 1000 units in ${Math.round(performance.now() - stateStart)} ms`);

const moves = SECONDS * MOVES_PER_SECOND;
await Promise.all([
    (async () => {
        for (let move = 0; move < moves; move += 1) {
            await Promise.all([sendAsHost('camera_sync', { sentAt: performance.now() }), wait(1000 / MOVES_PER_SECOND)]);
        }
    })(),
    // Everybody answers a poll within the same few seconds.
    ...viewers.map(async (connection) => {
        await wait(5000 + Math.random() * 3000);
        await post(`/${code}`, { messages: [{ event: 'poll_vote', payload: { optionId: 'a' } }] }, { 'X-Connection': connection });
    }),
]);
await wait(1000);
await post(`/${code}`, { action: 'close' }, { Authorization: `Bearer ${hostKey}` });

delays.sort((a, b) => a - b);
const percentile = (part) => Math.round(delays[Math.min(delays.length - 1, Math.floor(delays.length * part))]);
console.log(`Camera moves: ${delays.length} of ${moves * viewerCount} arrived. Half within ${percentile(0.5)} ms, 95 % within ${percentile(0.95)} ms, slowest ${percentile(1)} ms.`);
console.log(`Votes: ${votes} of ${viewerCount} arrived.`);
process.exit(delays.length === moves * viewerCount && votes === viewerCount && statesSeen === viewerCount ? 0 : 1);
