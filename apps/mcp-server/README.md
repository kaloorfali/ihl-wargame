# IHL Wargame MCP server

Lets an AI agent read, create, change and check IHL training scenarios. There are two ways to run it. The tools are the same, except those that control an app window that is open right now, which only the hosted server has.

| | Local | Hosted |
|---|---|---|
| Start | `node apps/mcp-server/dist/local.js` | `npm run mcp:start` |
| Connection | stdio, started by the client | Streamable HTTP at `/mcp` |
| Sign-in | None | OAuth with the user's IHL Wargame account |
| Scenarios | JSON files in a folder | Cloud saves in Supabase |

Build both with `npm run mcp:build`.

## Local

```json
{
  "mcpServers": {
    "ihl-wargame": {
      "command": "node",
      "args": ["/full/path/to/apps/mcp-server/dist/local.js"],
      "env": { "IHL_SCENARIO_DIR": "/full/path/to/a/folder" }
    }
  }
}
```

`IHL_SCENARIO_DIR` defaults to `ihl-wargame-scenarios` in your home folder. The files have the same format as the app's own export: open one with **Import** in the app, or put an exported file in the folder to let the agent work on it.

## Hosted

Run the migrations in `supabase/migrations`, then set these and start the server. The [hosting guide](../../docs/self-hosting.md) has the rest.

| Variable | Default | |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Required | The service role key is secret. Only this server may have it. |
| `MCP_PUBLIC_ORIGIN` | `http://localhost:7001` | The server's public address |
| `IHL_APP_ORIGIN` | `http://localhost:6001` | The app's public address |
| `MCP_TRUSTED_PROXY_HOPS` | `0` | How many proxies stand in front of the server, usually `1`. Needed to tell visitors apart. |
| `MCP_ACCESS_TOKEN_TTL_SECONDS` | 1 hour | |
| `MCP_REFRESH_TOKEN_TTL_SECONDS` | 30 days | A client that is not used for this long must sign in again |
| `MCP_SESSION_TTL_SECONDS` | 90 days | After this long every client must sign in again |
| `MCP_MAX_REQUEST_BODY_BYTES` | 6 MB | |

Endpoints: `POST /mcp`, `GET /health`, OAuth under `/oauth/*`, metadata under `/.well-known/*`, and `/connections`.

**Withdraw access.** Users sign in at `/connections` to see which AI clients have access to their account, and to disconnect them. It takes effect at once. Changing the password does not disconnect clients.

**Limits.** Each user gets 120 requests a minute, run one at a time. Each address gets 60 client registrations an hour, 100 sign-ins per 15 minutes and 300 other OAuth requests a minute. After 10 failed sign-ins an email is blocked for up to 15 minutes. These counts are kept in memory, so run one copy of the server.

**`MCP_TRUSTED_PROXY_HOPS`.** With `0`, the server ignores `X-Forwarded-For`, since anyone can send that header. Behind a proxy, everybody then shares one limit. Set it to the exact number of proxies: a number that is too high lets visitors choose their own address. The server passes the address on to Supabase when a user signs in. Whether Supabase uses it for its own limits depends on its setting `GOTRUE_RATE_LIMIT_HEADER`.

**Clean-up.** The server removes expired tokens, old counters, and clients that nobody approved within a week, when it starts and every hour. It logs only warnings and errors.

Messages are sent one at a time; JSON-RPC batches are refused.

## A typical session

1. `list_cloud_saves` shows the saved scenarios.
2. `create_cloud_save` starts a new one.
3. `generate_complex_scenario` writes several phases in one call. `add_units`, `add_arrows`, `add_zones` and `add_decision_points` add to a phase.
4. `scenario_quality_check` finds mistakes, such as ground units in water.
5. `start_learn_session` and `record_multiple_choice_answer` run the exercise with a learner.

Good to know:

- "Cloud save" means a saved scenario in both variants.
- Point to a scenario with `slotId` or `slotName`, and to a phase with `phaseId` or `phaseIndex` (from 0).
- Coordinates are `{ "lat": 59.86, "lng": 17.64 }`.
- `dryRun: true` shows what a large change would do without saving it.
- Send the `updatedAt` you last read as `expectedUpdatedAt`, and the server refuses to overwrite someone else's change.
- `undo_last_mcp_edit` takes back the latest change.

`get_schema_capabilities` returns the exact formats.

## Develop

The tools are in `src/scenarioTools.ts`, the protocol in `src/mcp.ts`, the HTTP server in `src/server.ts`, sign-in in `src/oauth.ts`, and storage in `src/cloud.ts` (Supabase) and `src/localStore.ts` (files). Test with `npx vitest run apps/mcp-server`.
