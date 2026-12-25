# Host IHL Wargame

The app works without any of this in guest mode. Follow the guide when you want accounts, cloud saves, presenter mode or an MCP server that others can reach.

## 1. Database

Create a project at [supabase.com](https://supabase.com/) or host Supabase yourself. If you host it yourself, generate your own JWT secret and keys first, for example with `scripts/new-supabase-keys.sh`. The ones in Supabase's example configuration are public.

Run every file in `supabase/migrations` in name order, for example with the Supabase CLI:

```bash
npx supabase link --project-ref your-project
npx supabase db push
```

In Supabase, under Authentication → URL Configuration, set the site URL to the app's address and add `https://your-address/auth/callback` as a redirect URL.

## 2. The app

Copy `.env.example` to `.env.local` and fill in at least:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | The address of your Supabase project |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Its public (anon) key |
| `NEXT_PUBLIC_APP_URL` | The app's public address, such as `https://wargame.example.org` |

Variables that start with `NEXT_PUBLIC_` are built in, so set them **before** you build.

```bash
npm ci
npm run build
npm start
```

Or with Docker:

```bash
docker build -t ihl-wargame \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key \
  --build-arg NEXT_PUBLIC_APP_URL=https://wargame.example.org \
  .
docker run -p 3000:3000 ihl-wargame
```

Put a reverse proxy with HTTPS in front of it. The proxy must pass on the `Host` header, or set `X-Forwarded-Host`.

## 3. The MCP server (optional)

It lets people connect Claude, ChatGPT or another client to their cloud saves, after signing in with their account.

| Variable | Value |
|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | As above |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key. Only this server may have it. |
| `MCP_PUBLIC_ORIGIN` | The server's public address, such as `https://mcp.example.org` |
| `IHL_APP_ORIGIN` | The app's public address |
| `MCP_TRUSTED_PROXY_HOPS` | How many proxies stand in front of the server, usually `1`. The limits on sign-in attempts need it to tell visitors apart. |

```bash
npm run mcp:build
npm run mcp:start
```

It listens on port 7001 or `PORT`. Set `NEXT_PUBLIC_MCP_URL=https://mcp.example.org/mcp` when you build the app, so that **Connect AI** shows the right address.

People can see and disconnect their AI clients at `/connections` on the MCP server. Run one copy of the server only: its limits are kept in memory.

## Large audiences

Presenter mode sends live updates over Supabase Realtime. With around a hundred viewers or more you need to raise the project's limits for concurrent users and messages per second. On a self-hosted Supabase, run this in its Postgres:

```sql
UPDATE _realtime.tenants
SET max_concurrent_users = 500,
    max_events_per_second = 1000,
    max_bytes_per_second  = 5000000,
    max_joins_per_second  = 200;
```

A viewer joins two topics and the presenter three, so `max_joins_per_second` must be at least twice the number of viewers who join in the same second, plus three.

With `SEED_SELF_HOST: true`, Realtime goes back to its default limits every time it starts. Set it to `"false"` in the compose file of Supabase after the first start to keep yours. Set it to `true` for one start when you change `JWT_SECRET`.

## Keep Supabase small

The Supabase compose file starts a log service (`analytics` and `vector`) that never deletes anything. It can fill many gigabytes in a few months and uses about 2 GB of memory. The app does not need it: remove both services and every `depends_on` that names them. `storage`, `imgproxy`, `functions` and `supavisor` are not used by the app either and can be removed in the same way.

Docker also keeps container logs without a limit. Set one for each service:

```yaml
logging:
  driver: json-file
  options:
    max-size: 10m
    max-file: "3"
```

## Map services

The default maps are free public services with limits on how much they may be used. See [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
