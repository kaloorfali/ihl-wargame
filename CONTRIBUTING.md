# Contributing

Thank you for helping. Bug reports, corrections to the legal content, new exercises and code are all welcome.

## What the project is

IHL Wargame is a sandbox for **teaching** international humanitarian law with fictional scenarios. Changes that move it towards real targeting, intelligence or command and control will not be accepted.

## Get started

You need Node.js 22 or later.

```bash
npm install
npm run dev
```

Open <http://localhost:6001/sandbox>. No account or database is needed.

## Before you open a pull request

```bash
npm run lint
npm run typecheck
npm run test:run
npm run build
```

- Keep each pull request to one thing and explain why it is needed.
- Add a test when you fix a bug or change logic.
- Old scenario files must still open. Add a migration if you change the format.
- Never commit keys, passwords or personal data. `npm run security:check-secrets` looks for them.

## Legal content

Give a source for every statement of law, preferably the treaty article or the ICRC customary law rule. Say so when a question is disputed. Content is published under CC BY 4.0, code under Apache 2.0, and you agree to that by contributing.

## Where things are

| Folder | Contents |
|---|---|
| `app/` | Pages and API routes (Next.js) |
| `App.tsx`, `components/` | The sandbox and its panels |
| `components/map/` | Everything drawn on the map |
| `hooks/`, `contexts/` | State: scenario, history, saving, presenter mode |
| `services/` | Map engine, military symbols, routes, place data |
| `services/scenario/` | Scenario file format, validation and commands |
| `apps/mcp-server/` | The MCP server that lets AI agents work with scenarios |
| `services/presenterRelay/`, `app/api/presentations/` | The live connection in presenter mode |
| `cloudflare/`, `vite.config.ts` | The same app on Cloudflare |
| `e2e/` | Browser tests |
