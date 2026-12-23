import {
    callMcpTool,
    checkMcpRateLimit,
    getMcpPrompt,
    listMcpResources,
    listMcpTools,
    McpToolContext,
    MCP_PROMPTS,
    readMcpResource,
} from './scenarioTools';

type RpcId = string | number | null;

interface JsonRpcRequest {
    jsonrpc: '2.0';
    id?: RpcId;
    method?: string;
    params?: unknown;
}

interface JsonRpcSuccess {
    jsonrpc: '2.0';
    id: RpcId;
    result: unknown;
}

interface JsonRpcFailure {
    jsonrpc: '2.0';
    id: RpcId;
    error: {
        code: number;
        message: string;
        data?: unknown;
    };
}

type JsonRpcResponse = JsonRpcSuccess | JsonRpcFailure;

export type McpRequestContext = McpToolContext;

const PROTOCOL_VERSION = '2025-06-18';

const SERVER_INSTRUCTIONS = [
    'IHL Wargame is a training sandbox for teaching International Humanitarian Law. Keep every scenario and analysis educational and fictional.',
    'A scenario ("cloud save") contains phases. Each phase holds units, arrows, zones, decision points, injects and rules of engagement.',
    'Start with list_cloud_saves or list_scenarios, then get_scenario_summary. Use create_cloud_save_from_scenario for a ready-made exercise, or create_cloud_save followed by generate_complex_scenario for a new one.',
    'Put everything of one kind in a single add_units, add_arrows, add_zones or add_decision_points call. undo_last_mcp_edit reverts what was added last. Run scenario_quality_check when done.',
    'Frame legal reasoning around distinction, proportionality, precautions and protected status, and state assumptions and uncertainty.',
].join('\n');

export async function handleMcpJsonRpc(
    context: McpRequestContext,
    body: unknown,
): Promise<{ status: number; body?: unknown }> {
    await checkMcpRateLimit(context);

    if (Array.isArray(body)) {
        if (body.length === 0) {
            return { status: 400, body: rpcError(null, -32600, 'Batch request must not be empty.') };
        }
        const responses = (await Promise.all(body.map((item) => handleSingleRpc(context, item))))
            .filter((response): response is JsonRpcResponse => response !== null);
        return responses.length > 0
            ? { status: 200, body: responses }
            : { status: 202 };
    }

    const response = await handleSingleRpc(context, body);
    return response ? { status: 200, body: response } : { status: 202 };
}

async function handleSingleRpc(context: McpToolContext, raw: unknown): Promise<JsonRpcResponse | null> {
    const request = raw as JsonRpcRequest;
    const id = isValidId(request?.id) ? request.id ?? null : null;
    const isNotification = request && !Object.prototype.hasOwnProperty.call(request, 'id');

    try {
        if (!isRecord(request) || request.jsonrpc !== '2.0' || typeof request.method !== 'string') {
            if (isNotification) return null;
            return rpcError(id, -32600, 'Invalid JSON-RPC request.');
        }

        const result = await dispatchRpcMethod(context, request.method, request.params);
        if (isNotification) return null;
        return { jsonrpc: '2.0', id, result };
    } catch (error) {
        if (isNotification) return null;
        const message = error instanceof Error ? error.message : String(error);
        const code = message.includes('not found') || message.includes('Unknown MCP')
            ? -32601
            : message.includes('Invalid') || message.includes('required') || message.includes('out of range')
                ? -32602
                : -32603;
        return rpcError(id, code, message);
    }
}

async function dispatchRpcMethod(
    context: McpToolContext,
    method: string,
    params: unknown,
): Promise<unknown> {
    switch (method) {
        case 'initialize':
            return {
                protocolVersion: PROTOCOL_VERSION,
                capabilities: {
                    tools: {},
                    resources: {},
                    prompts: {},
                    logging: {},
                },
                serverInfo: {
                    name: 'ihl-wargame-mcp',
                    version: '1.0.0',
                },
                instructions: SERVER_INSTRUCTIONS,
            };
        case 'notifications/initialized':
            return {};
        case 'ping':
            return {};
        case 'tools/list':
            return { tools: listMcpTools(context) };
        case 'tools/call': {
            const input = parseToolCallParams(params);
            return callMcpTool(context, input.name, input.arguments ?? {});
        }
        case 'resources/list':
            return { resources: await listMcpResources(context) };
        case 'resources/read': {
            const uri = parseResourceReadParams(params);
            return { contents: await readMcpResource(context, uri) };
        }
        case 'prompts/list':
            return { prompts: MCP_PROMPTS };
        case 'prompts/get': {
            const input = parsePromptGetParams(params);
            return getMcpPrompt(input.name, input.arguments);
        }
        default:
            throw new Error(`Unknown MCP method: ${method}`);
    }
}

function parseToolCallParams(params: unknown): { name: string; arguments?: unknown } {
    if (!isRecord(params) || typeof params.name !== 'string') {
        throw new Error('Invalid tools/call params: name is required.');
    }
    return {
        name: params.name,
        arguments: params.arguments,
    };
}

function parseResourceReadParams(params: unknown): string {
    if (!isRecord(params) || typeof params.uri !== 'string') {
        throw new Error('Invalid resources/read params: uri is required.');
    }
    return params.uri;
}

function parsePromptGetParams(params: unknown): { name: string; arguments: Record<string, unknown> } {
    if (!isRecord(params) || typeof params.name !== 'string') {
        throw new Error('Invalid prompts/get params: name is required.');
    }
    return {
        name: params.name,
        arguments: isRecord(params.arguments) ? params.arguments : {},
    };
}

function rpcError(id: RpcId, code: number, message: string, data?: unknown): JsonRpcFailure {
    return {
        jsonrpc: '2.0',
        id,
        error: {
            code,
            message,
            ...(data !== undefined ? { data } : {}),
        },
    };
}

function isValidId(value: unknown): value is RpcId | undefined {
    return value === undefined || value === null || typeof value === 'string' || typeof value === 'number';
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}
