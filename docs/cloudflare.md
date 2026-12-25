# Host IHL Wargame on Cloudflare

An alternative to [running the container](self-hosting.md). There is no server to look after, and still no database. It is newer than the container: [vinext](https://github.com/cloudflare/vinext), which runs Next.js on Cloudflare, is a beta.

## Try it on your computer

```bash
npm install
npm run cloudflare:build
npm run cloudflare:preview
```

Open <http://localhost:6110/sandbox>. This runs in the same kind of environment as at Cloudflare, but nothing leaves your computer.

## Publish it

Set the public address when you build, since it is built in. The first time, you are asked to sign in to Cloudflare.

```bash
NEXT_PUBLIC_APP_URL=https://wargame.example.org npm run cloudflare:deploy
```

The Worker gets the name in `cloudflare.config.ts`. Connect your own domain to it in the Cloudflare dashboard. When you build for a domain of your own, the address on `workers.dev` is turned off, since it goes around the protection of the domain.

## Presentations

Each presentation lives in a Durable Object of its own, and the participants are connected to it with WebSockets. Nothing is stored:

- A presentation that Cloudflare moves or restarts is opened again by the browser of the presenter, under the same code. The same happens each time you publish a new version.
- A presentation ends when the presenter ends it, or has been away for 30 minutes.
- One presentation takes up to 500 participants, but has 128 MB of memory in all. With large pictures in the scenario and many participants on slow connections, some are disconnected for a moment. The container has more room.

To see how it copes:

```bash
npm run test:presenter:load -- https://wargame.example.org 100
```

## Cost

A small site fits within the free plan, which has a daily limit. A presentation counts as active for as long as someone is connected to it. See the current prices for [Workers](https://developers.cloudflare.com/workers/platform/pricing/) and [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/).

## Protection

Robots use up the daily limit too. For a domain of your own, these settings in the Cloudflare dashboard are free:

- Bot Fight Mode.
- A rate limiting rule for each address. A whole class can share one address, so leave room: 500 requests in 10 seconds is enough for about a hundred participants who join at once.
- A custom rule that blocks `/api/presentations` unless the request comes from the site itself (the `Origin` header is your address, or `Sec-Fetch-Site` is `same-origin`).

Cloudflare's own setting against AI training can also stop search engines that do both. Use a custom rule with the names of the crawlers instead.

## How it differs in the code

| Part | Container | Cloudflare |
|---|---|---|
| Rules for presentations | `services/presenterRelay/rooms.ts` | the same |
| Connection | `app/api/presentations/` | `cloudflare/` |
| Texts in `content/` | read from disk | put into the program by `vite.config.ts` |
| Build | `next build` | `vite build` |

After a change to `cloudflare/`, run `npm run cloudflare:check`.
