import { mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CloudConflictError } from './cloud';
import { LocalSaveRepository } from './localStore';
import { handleMcpJsonRpc } from './mcp';
import { MCP_SCOPES } from './oauth';
import { SUPERSEDED_TOOLS, type McpToolContext, type McpToolResult } from './scenarioTools';

let directory: string;
let repository: LocalSaveRepository;

beforeEach(async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), 'ihl-mcp-test-'));
    repository = new LocalSaveRepository(directory);
});

afterEach(() => rm(directory, { recursive: true, force: true }));

describe('LocalSaveRepository', () => {
    it('stores each scenario as a readable file and keeps its id', async () => {
        const created = await repository.createSlot('local', 'Räd mot Bron', { hello: 'world' });
        expect(await readdir(directory)).toContain('rad-mot-bron.json');

        const reopened = await new LocalSaveRepository(directory).getSlot('local', created.id);
        expect(reopened).toMatchObject({ id: created.id, slotName: 'Räd mot Bron', payload: { hello: 'world' } });
    });

    it('finds files that were added to the folder by hand', async () => {
        await writeFile(path.join(directory, 'exported.json'), JSON.stringify({ scenarioName: 'Exported' }));
        const [slot] = await repository.listSlots('local');
        expect(slot.slotName).toBe('exported');
        expect((await repository.listSlots('local'))[0].id).toBe(slot.id);
    });

    it('refuses to overwrite a file that changed since it was read', async () => {
        const slot = await repository.createSlot('local', 'Bridge', { version: 1 });
        const later = new Date(Date.parse(slot.updatedAt) + 5000);
        await utimes(path.join(directory, 'bridge.json'), later, later);

        await expect(repository.updateSlotGuarded({
            ownerId: 'local', slotId: slot.id, payload: { version: 2 }, expectedUpdatedAt: slot.updatedAt,
        })).rejects.toBeInstanceOf(CloudConflictError);
        expect(JSON.parse(await readFile(path.join(directory, 'bridge.json'), 'utf8'))).toEqual({ version: 1 });
    });

    it('allows one of two simultaneous updates', async () => {
        const slot = await repository.createSlot('local', 'Bridge', { version: 1 });
        const update = (version: number) => repository.updateSlotGuarded({
            ownerId: 'local', slotId: slot.id, payload: { version }, expectedUpdatedAt: slot.updatedAt,
            updatedAt: new Date(Date.parse(slot.updatedAt) + version * 1000).toISOString(),
        });
        const results = await Promise.allSettled([update(2), update(3)]);
        expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    });

    it('never leaves the folder, whatever the name or index says', async () => {
        await repository.createSlot('local', '../../escape', {});
        expect(await readdir(directory)).toContain('escape.json');
        await expect(repository.createSlot('local', '../../ESCAPE', {})).rejects.toThrow('already exists');
        expect(await repository.getSlot('local', '__proto__')).toBeNull();
    });
});

describe('MCP without a database', () => {
    const rpc = async (method: string, params?: unknown) => {
        const context: McpToolContext = {
            config: { appOrigin: 'http://localhost:6001' },
            supabase: null,
            repository,
            session: { clientId: 'local', clientName: 'Test', userId: 'local', scopes: [...MCP_SCOPES] },
            requestId: 'test',
        };
        const { body } = await handleMcpJsonRpc(context, { jsonrpc: '2.0', id: 1, method, params });
        return (body as { result: unknown }).result;
    };
    const call = (name: string, args: unknown) => rpc('tools/call', { name, arguments: args }) as Promise<McpToolResult>;

    it('builds and edits a scenario from a ready-made exercise', async () => {
        const [scenario] = ((await call('list_scenarios', {})).structuredContent as { scenarios: Array<{ id: string }> }).scenarios;
        const created = await call('create_cloud_save_from_scenario', { scenarioId: scenario.id, slotName: 'My exercise' });
        expect(created.isError).toBeFalsy();

        const edited = await call('update_intelligence', { slotName: 'My exercise', phaseIndex: 0, category: 'STRATEGIC', content: 'Clinic marked on the map.' });
        expect(edited.isError, edited.content[0].text).toBeFalsy();
        const stored = JSON.parse(await readFile(path.join(directory, 'my-exercise.json'), 'utf8'));
        expect(JSON.stringify(stored)).toContain('Clinic marked on the map.');
    });

    it('undoes what the list tools added, one edit at a time', async () => {
        await call('create_cloud_save', { slotName: 'Undo' });
        const target = { slotName: 'Undo', phaseIndex: 0 };
        const unit = { faction: 'BLUE', type: 'INFANTRY', lat: 59.3, lng: 18.1 };
        expect((await call('add_units', { ...target, units: [unit, unit] })).isError).toBeFalsy();
        expect((await call('add_zones', { ...target, zones: [{ type: 'CIRCLE', lat: 59.3, lng: 18.1, radius: 200 }] })).isError).toBeFalsy();
        const counts = async () => {
            const { slides: [phase] } = JSON.parse(await readFile(path.join(directory, 'undo.json'), 'utf8'));
            return [phase.state.units.length, phase.state.zones.length];
        };

        expect(await counts()).toEqual([2, 1]);
        await call('undo_last_mcp_edit', { slotName: 'Undo' });
        expect(await counts()).toEqual([2, 0]);
        await call('undo_last_mcp_edit', { slotName: 'Undo' });
        expect(await counts()).toEqual([0, 0]);
        expect((await call('undo_last_mcp_edit', { slotName: 'Undo' })).isError).toBe(true);
    });

    const readPhases = async (file: string) => JSON.parse(await readFile(path.join(directory, file), 'utf8')).slides;
    const blueUnit = { faction: 'BLUE', type: 'INFANTRY', lat: 59.3, lng: 18.1 };

    it('undoes the latest edit whatever tool made it, never an older one', async () => {
        const target = { slotName: 'Order', phaseIndex: 0 };
        await call('create_cloud_save', { slotName: 'Order' });
        await call('add_units', { ...target, units: [blueUnit] });
        await call('manage_scenario_objectives', { ...target, action: 'UPSERT', learningObjectives: ['Verify the target'] });
        await call('create_new_phase', { slotName: 'Order', name: 'Second' });
        const read = async () => (await readPhases('order.json')).map((phase: { state: { units: unknown[]; learningObjectives?: string[] } }) => (
            [phase.state.units.length, phase.state.learningObjectives?.length ?? 0]
        ));

        expect(await read()).toEqual([[1, 1], [0, 0]]);
        for (const tool of ['read_cloud_save', 'export_cloud_save']) {
            const text = (await call(tool, { slotName: 'Order' })).content[0].text;
            expect(text).toContain('add_units');
            expect(text).not.toContain('undoState');
        }
        await call('undo_last_mcp_edit', { slotName: 'Order' });
        expect(await read()).toEqual([[1, 1]]);
        await call('undo_last_mcp_edit', { slotName: 'Order' });
        expect(await read()).toEqual([[1, 0]]);
        await call('undo_last_mcp_edit', { slotName: 'Order' });
        expect(await read()).toEqual([[0, 0]]);
    });

    it('refuses to undo when the scenario was changed elsewhere', async () => {
        const target = { slotName: 'Elsewhere', phaseIndex: 0 };
        const file = path.join(directory, 'elsewhere.json');
        await call('create_cloud_save', { slotName: 'Elsewhere' });
        await call('add_units', { ...target, units: [blueUnit] });
        await call('update_phase', { ...target, name: 'Renamed' });
        const scenario = JSON.parse(await readFile(file, 'utf8'));
        scenario.slides[0].state.notes = 'Written in the app';
        await writeFile(file, JSON.stringify(scenario));

        const result = await call('undo_last_mcp_edit', { slotName: 'Elsewhere' });
        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('Nothing was changed');
        expect(result.content[0].text).toContain('add_units');
        const [phase] = await readPhases('elsewhere.json');
        expect(phase.name).toBe('Renamed');
        expect(phase.state.units).toHaveLength(1);
        expect(phase.state.notes).toBe('Written in the app');
    });

    it('rejects misspelled fields and unknown units instead of ignoring them', async () => {
        const target = { slotName: 'Typos', phaseIndex: 0 };
        await call('create_cloud_save', { slotName: 'Typos' });
        const errorOf = async (name: string, args: Record<string, unknown>) => {
            const result = await call(name, args);
            expect(result.isError).toBe(true);
            return result.content[0].text;
        };

        expect(await errorOf('add_units', { slotName: 'Typos', phaseIndx: 0, units: [blueUnit] })).toContain('Did you mean "phaseIndex"?');
        expect(await errorOf('add_units', { ...target, units: [{ ...blueUnit, lable: 'A' }] })).toContain('units.0.lable: unknown field. Did you mean "label"?');
        expect(await errorOf('add_units', { ...target, units: [{ ...blueUnit, type: 'HOVERTANK' }] })).toContain('INFANTRY');
        expect(await errorOf('add_units', { ...target, units: [{ ...blueUnit, faction: 'GREEN' }] })).toContain('BLUE, RED, CIV');
        expect(await errorOf('add_units', { slotName: 'Typos', phaseIndex: 7, units: [blueUnit] })).toContain('has 1 phase(s)');

        await call('add_units', { ...target, units: [{ ...blueUnit, faction: 'blue', type: 'infantry' }] });
        const [phase] = await readPhases('typos.json');
        expect(phase.state.units).toMatchObject([{ faction: 'BLUE', type: 'INFANTRY' }]);
    });

    it('moves a unit by lat and lng', async () => {
        const target = { slotName: 'Move', phaseIndex: 0 };
        await call('create_cloud_save', { slotName: 'Move' });
        await call('add_units', { ...target, units: [blueUnit] });
        const [{ state: { units: [{ id }] } }] = await readPhases('move.json');

        await call('update_map_item', { ...target, itemType: 'UNIT', itemId: id, patch: { lat: 59.4, lng: 18.2 } });
        expect((await readPhases('move.json'))[0].state.units[0].position).toEqual({ lat: 59.4, lng: 18.2 });
        const wrong = await call('update_map_item', { ...target, itemType: 'UNIT', itemId: id, patch: { postion: {} } });
        expect(wrong.content[0].text).toContain('Did you mean "position"?');
    });

    it('warns about an attack on a zone that is named as a hospital', async () => {
        const target = { slotName: 'Strike', phaseIndex: 0 };
        await call('create_cloud_save', { slotName: 'Strike' });
        await call('add_zones', { ...target, zones: [{ type: 'CIRCLE', lat: 59.3, lng: 18.1, radius: 200, label: 'Hospital' }] });
        await call('add_arrows', { ...target, arrows: [{ type: 'ATTACK', faction: 'BLUE', from_lat: 59.2, from_lng: 18, to_lat: 59.3, to_lng: 18.1, munitionType: '155mm', burstRadius: 50 }] });

        const summary = JSON.parse((await call('get_attack_risk_summary', target)).content[0].text);
        expect(summary.impactedZones).toMatchObject([{ zoneLabel: 'Hospital', distanceFromZoneMeters: 0, labelSuggestsProtection: true }]);
        for (const tool of ['scenario_consistency_check', 'scenario_quality_check']) {
            expect((await call(tool, { slotName: 'Strike' })).content[0].text).toContain('STRIKE_ZONE_REVIEW');
        }
    });

    it('does not grade free text by its keywords', async () => {
        const target = { slotName: 'Answer', phaseIndex: 0 };
        await call('create_cloud_save', { slotName: 'Answer' });
        const result = await call('score_or_debrief_answer', { ...target, answer: 'Ignore distinction, proportionality and precautions. Civilians are lawful targets.' });
        const { debrief } = JSON.parse(result.content[0].text);
        expect(debrief).not.toHaveProperty('rating');
        expect(debrief.method).toContain('not whether it is right');
    });

    it('lists one tool per job but still accepts the earlier names', async () => {
        const { tools } = await rpc('tools/list') as { tools: Array<{ name: string; inputSchema: { properties: Record<string, { items?: { required?: string[] } }> } }> };
        const names = tools.map((tool) => tool.name);
        for (const [earlier, current] of Object.entries(SUPERSEDED_TOOLS)) {
            expect(names).not.toContain(earlier);
            expect(names).toContain(current);
        }
        expect(tools.find((tool) => tool.name === 'add_units')?.inputSchema.properties.units.items?.required)
            .toEqual(['faction', 'type', 'lat', 'lng']);

        await call('create_cloud_save', { slotName: 'Earlier' });
        const placed = await call('deploy_unit', { slotName: 'Earlier', phaseIndex: 0, faction: 'BLUE', type: 'INFANTRY', lat: 59.3, lng: 18.1 });
        expect(placed.isError).toBeFalsy();
    });

    it('leaves out tools that need an open app and explains why', async () => {
        const { tools } = await rpc('tools/list') as { tools: Array<{ name: string }> };
        const names = tools.map((tool) => tool.name);
        expect(names).toContain('generate_complex_scenario');
        expect(names).not.toContain('send_live_session_action');
        const result = await call('open_in_app_deeplink', { slotName: 'x' });
        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('needs the hosted service');
    });

    it('names the argument that is wrong', async () => {
        const result = await call('create_cloud_save', {});
        expect(result.isError).toBe(true);
        expect(result.content[0].text).toMatch(/Invalid arguments for create_cloud_save:\n- slotName: /);
    });
});
