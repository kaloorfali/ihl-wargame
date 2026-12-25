import type { SupabaseClient } from '@supabase/supabase-js';

type Row = Record<string, unknown>;

export const TEST_USER = { id: '00000000-0000-4000-8000-000000000001', email_confirmed_at: '2026-01-01T00:00:00Z' };
export const TEST_PASSWORD = 'correct horse';

/** The parts of Supabase that the MCP server uses, in memory. Only for tests. */
export function createFakeSupabase() {
    const tables: Record<string, Row[]> = {};
    const calls: Array<{ name: string; input: unknown }> = [];
    const state = { user: TEST_USER as Row, requestCount: 1 };

    const from = (name: string) => {
        const rows = tables[name] ??= [];
        const filters: Array<(row: Row) => boolean> = [];
        let change: Row | undefined;
        const run = () => {
            const matches = rows.filter((row) => filters.every((filter) => filter(row)));
            if (change) matches.forEach((row) => Object.assign(row, change));
            return matches.map((row) => ({ ...row }));
        };
        const query = {
            select: () => query,
            update: (values: Row) => { change = values; return query; },
            eq: (column: string, value: unknown) => { filters.push((row) => row[column] === value); return query; },
            is: (column: string, value: unknown) => { filters.push((row) => (row[column] ?? null) === value); return query; },
            in: (column: string, values: unknown[]) => { filters.push((row) => values.includes(row[column])); return query; },
            maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
            then: (resolve: (result: unknown) => unknown) => Promise.resolve({ data: run(), error: null }).then(resolve),
            insert: async (row: Row) => { rows.push({ created_at: new Date().toISOString(), ...row }); return { error: null }; },
            upsert: async (row: Row, { onConflict }: { onConflict: string }) => {
                const existing = rows.find((candidate) => onConflict.split(',').every((key) => candidate[key] === row[key]));
                if (existing) Object.assign(existing, row);
                else rows.push({ created_at: new Date().toISOString(), ...row });
                return { error: null };
            },
        };
        return query;
    };

    const client = {
        from,
        rpc: async (name: string, input: unknown) => {
            calls.push({ name, input });
            return { data: state.requestCount, error: null };
        },
        auth: {
            admin: { getUserById: async () => ({ data: { user: state.user }, error: null }) },
            signInWithPassword: async ({ password }: { password: string }) => (password === TEST_PASSWORD
                ? { data: { user: state.user }, error: null }
                : { data: { user: null }, error: { status: 400, message: 'Invalid login credentials' } }),
            signOut: async (input: unknown) => { calls.push({ name: 'signOut', input }); return { error: null }; },
        },
    };
    return { client: client as unknown as SupabaseClient, tables, calls, state };
}
