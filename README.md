# IHL Wargame

A map-based sandbox for teaching international humanitarian law (IHL). Build a fictional military scenario, let the participants make the decisions, and discuss distinction, proportionality and precautions with the situation in front of you.

It runs in the browser. AI agents can build and review scenarios through the included MCP server.

> **For training and education only.** The app is not a command-and-control system, and nothing in it is legal advice or a real targeting assessment.

![The sandbox with a scenario on the map](public/screenshots/sandbox.png)

## What you can do

- **Build scenarios** on a real map with units (simplified, MIL-STD-2525 or APP-6 symbols), movement and attack arrows, zones, buildings, drawings, text and measurements.
- **Set the frame**: phases on a timeline, rules of engagement, weather, visibility, civilian presence and documents.
- **See what is protected**: hospitals, schools and religious sites are fetched from OpenStreetMap, and attacks close to them give a warning.
- **Learn the law of war** with [30 exercises](docs/exercises.md), from who may be attacked to a besieged town. Each one ends with a real case. Decision points and events in your own scenarios become question cards with feedback too.
- **Teach a group**: share the map live with a code, use pointers, polls, quizzes, teams and chat. Nobody needs an account.
- **Connect your AI**: Claude, ChatGPT or another MCP client can create, change and quality-check scenarios. The app contains no AI of its own and needs no AI key.

## Run it on your computer

You need [Node.js 22](https://nodejs.org/) or later.

```bash
npm install
npm run dev
```

Open <http://localhost:6001/sandbox>. The scenario you work on is kept in the browser, and you save others as files. No account, database or key is needed.

Choose **Learn the Law of War** to try an exercise. The files are in [examples](examples), and the guide for instructors is in [docs/exercises.md](docs/exercises.md).

## Let an AI agent build scenarios

The MCP server runs on your computer without an account, and keeps scenarios as ordinary files in a folder. After `npm install`, build it once:

```bash
npm run mcp:build
```

Add it to your MCP client. For Claude Code:

```bash
claude mcp add ihl-wargame -- node /full/path/to/apps/mcp-server/dist/local.js
```

For Claude Desktop and most other clients:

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

Then ask, for example: *"Create a two-phase exercise about a military convoy near a hospital, with one decision point on precautions in each phase."* Open the resulting file in the app with **Import**.

More in the [MCP guide](apps/mcp-server/README.md).

## Host it for others

To present to people on other computers, the app must run where they can reach it. It is one container without a database. See the [hosting guide](docs/self-hosting.md), or [run it on Cloudflare](docs/cloudflare.md).

## Develop

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 6001 |
| `npm run test:run` | All unit tests |
| `npm run test:e2e` | Browser tests |
| `npm run lint` and `npm run typecheck` | Code checks |
| `npm run build` and `npm start` | Production build |

Built with Next.js, React, TypeScript, MapLibre GL and milsymbol. See [CONTRIBUTING.md](CONTRIBUTING.md) for where things are and how to take part.

## Licence and citation

The code is licensed under [Apache 2.0](LICENSE) and the learning content under CC BY 4.0. Maps and other material have their own terms, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

> Orfali, K. (2026). *IHL Wargame* (Version 1.0) [Computer software].

Report security problems as described in [SECURITY.md](SECURITY.md).
