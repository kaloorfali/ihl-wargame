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

See the [hosting guide](../../docs/self-hosting.md) for the settings. Endpoints: `POST /mcp`, `GET /health`, OAuth under `/oauth/*` and metadata under `/.well-known/*`.

## A typical session

1. `list_scenarios` shows the ready-made exercises, `list_cloud_saves` the saved ones.
2. `create_cloud_save_from_scenario` or `create_cloud_save` starts a new scenario.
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

The tools are in `src/scenarioTools.ts`, the protocol in `src/mcp.ts`, and storage in `src/cloud.ts` (Supabase) and `src/localStore.ts` (files). Test with `npx vitest run apps/mcp-server`.
