/**
 * Local MCP server: no account, no database, no network port.
 *
 * An MCP client starts this program and talks to it over stdin/stdout.
 * Scenarios are stored as JSON files in IHL_SCENARIO_DIR.
 */
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { LocalSaveRepository } from './localStore';
import { handleMcpJsonRpc } from './mcp';
import { MCP_SCOPES } from './oauth';

const directory = path.resolve(
    process.env.IHL_SCENARIO_DIR?.trim() || path.join(os.homedir(), 'ihl-wargame-scenarios'),
);

const context = {
    config: { appOrigin: process.env.IHL_APP_ORIGIN?.trim() || 'http://localhost:6001' },
    supabase: null,
    repository: new LocalSaveRepository(directory),
    session: {
        clientId: 'local',
        clientName: 'Local MCP client',
        userId: 'local',
        scopes: [...MCP_SCOPES],
    },
};

// stdout carries the protocol, so everything else must go to stderr.
console.log = console.error;
console.error(`IHL Wargame MCP server ready. Scenarios are stored in ${directory}`);

const send = (message: unknown) => process.stdout.write(`${JSON.stringify(message)}\n`);

const handleLine = async (line: string): Promise<void> => {
    if (!line.trim()) return;
    let message: unknown;
    try {
        message = JSON.parse(line);
    } catch {
        send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: each line must be one JSON message.' } });
        return;
    }
    try {
        const { body } = await handleMcpJsonRpc({ ...context, requestId: randomUUID() }, message);
        if (body !== undefined) send(body);
    } catch (error) {
        console.error(error);
        const id = (message as { id?: string | number } | null)?.id ?? null;
        send({ jsonrpc: '2.0', id, error: { code: -32603, message: error instanceof Error ? error.message : String(error) } });
    }
};

createInterface({ input: process.stdin }).on('line', (line) => {
    void handleLine(line);
});
