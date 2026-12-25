# IHL Wargame MCP server

Lets an AI agent read, create, change and check IHL training scenarios. It runs on your own computer, needs no account, and keeps the scenarios as JSON files in a folder.

Build it once, in the folder of the project:

```bash
npm install
npm run mcp:build
```

Your MCP client then starts it by itself:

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

## A typical session

1. `list_scenarios` shows the saved scenarios.
2. `create_scenario` starts a new one.
3. `generate_complex_scenario` writes several phases in one call. `add_units`, `add_arrows`, `add_zones` and `add_decision_points` add to a phase.
4. `scenario_quality_check` finds mistakes, such as ground units in water.
5. `start_learn_session` and `record_multiple_choice_answer` run the exercise with a learner.

Good to know:

- Point to a scenario with `slotId` or `slotName`, and to a phase with `phaseId` or `phaseIndex` (from 0).
- Coordinates are `{ "lat": 59.86, "lng": 17.64 }`.
- `dryRun: true` shows what a large change would do without saving it.
- Send the `updatedAt` you last read as `expectedUpdatedAt`, and the server refuses to overwrite a change made elsewhere.
- `undo_last_mcp_edit` takes back the latest change.

`get_schema_capabilities` returns the exact formats.

## Develop

The tools are in `src/scenarioTools.ts`, the protocol in `src/mcp.ts` and the files in `src/scenarioStore.ts`. Test with `npx vitest run apps/mcp-server`.
