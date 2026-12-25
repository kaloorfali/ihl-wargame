# Host IHL Wargame

You only need this when others will use the app, for example to follow a presentation. The app is one program: no database, no accounts and no keys.

## Start it

Set the public address **before** you build, since it is built in:

```bash
docker build -t ihl-wargame --build-arg NEXT_PUBLIC_APP_URL=https://wargame.example.org .
docker run -p 3000:3000 ihl-wargame
```

Or without Docker:

```bash
npm ci
NEXT_PUBLIC_APP_URL=https://wargame.example.org npm run build
npm start
```

Both use port 3000, or the one in `PORT`. `.env.example` lists the other settings. All of them are optional.

## Put HTTPS in front

Use a reverse proxy such as Caddy, nginx or Traefik. It must:

- pass on the `Host` header, or set `X-Forwarded-Host`
- set `X-Forwarded-For`, so that limits count each visitor and not the proxy
- let requests stay open, and pass on answers as they come. Presenter mode depends on it.

With Caddy this is all it takes:

```
wargame.example.org {
    reverse_proxy localhost:3000
}
```

With nginx, add `proxy_buffering off;` and `proxy_read_timeout 1h;`.

## Presentations

Presentations are kept in the memory of the server. That means:

- Run **one** copy of the app. Services that start many short-lived copies, such as serverless hosting, cannot run presenter mode. Cloudflare can, with [its own build](cloudflare.md).
- After a restart, the browser of the presenter opens the presentation again under the same code, and the viewers come back by themselves.
- A presentation ends when the presenter ends it, or has been away for 30 minutes.

One presentation takes up to 500 participants. To see how your server copes, run this from another computer:

```bash
npm run test:presenter:load -- https://wargame.example.org 100
```

## Map services

The default maps are free public services with limits on how much they may be used. See [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
