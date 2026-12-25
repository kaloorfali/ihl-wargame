import type { FactionDefinition, UnitDefinition } from '../../../types';

type Schema = { type?: unknown; properties?: Record<string, unknown>; items?: unknown; additionalProperties?: unknown };

const isRecord = (value: unknown): value is Record<string, unknown> => (
    typeof value === 'object' && value !== null && !Array.isArray(value)
);

const editDistance = (left: string, right: string): number => {
    let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let row = 1; row <= left.length; row += 1) {
        const current = [row];
        for (let column = 1; column <= right.length; column += 1) {
            current[column] = Math.min(
                previous[column] + 1,
                current[column - 1] + 1,
                previous[column - 1] + (left[row - 1] === right[column - 1] ? 0 : 1),
            );
        }
        previous = current;
    }
    return previous[right.length];
};

const suggest = (name: string, known: string[]): string | undefined => {
    const wanted = name.toLowerCase();
    const [closest] = known
        .map((candidate) => ({ candidate, distance: editDistance(wanted, candidate.toLowerCase()) }))
        .sort((left, right) => left.distance - right.distance);
    if (closest?.distance <= 2) return closest.candidate;
    return known.find((candidate) => candidate.toLowerCase().startsWith(wanted));
};

const MAX_PROBLEMS = 8;
/** Comparing a longer name with the known ones takes time, and it is not a misspelling anyway. */
const MAX_NAME_LENGTH = 64;

/** Fields the tool would otherwise ignore in silence, described so that the agent can correct them. */
export function findUnknownFields(schema: unknown, value: unknown, nested = true): string[] {
    const problems: string[] = [];
    for (const problem of unknownFields(schema, value, '', nested)) {
        problems.push(problem);
        if (problems.length === MAX_PROBLEMS) break;
    }
    return problems;
}

function* unknownFields(schema: unknown, value: unknown, path: string, nested = true): Generator<string> {
    const { properties, items, additionalProperties } = (schema ?? {}) as Schema;
    if (Array.isArray(value)) {
        if (!items) return;
        for (const [index, entry] of value.entries()) yield* unknownFields(items, entry, `${path}${index}.`);
        return;
    }
    if (!properties || !isRecord(value)) return;

    const known = Object.keys(properties);
    const isClosed = path === '' || additionalProperties === false;
    for (const [key, entry] of Object.entries(value)) {
        if (Object.hasOwn(properties, key)) {
            if (nested) yield* unknownFields(properties[key], entry, `${path}${key}.`);
        } else if (isClosed) {
            const isLong = key.length > MAX_NAME_LENGTH;
            const suggestion = isLong ? undefined : suggest(key, known);
            const name = isLong ? `${key.slice(0, MAX_NAME_LENGTH)}...` : key;
            yield `${path}${name}: unknown field. ${suggestion ? `Did you mean "${suggestion}"?` : `Known fields: ${known.join(', ')}.`}`;
        }
    }
}

export const describeUnknownFields = (target: string, problems: string[]): string => (
    `Invalid arguments for ${target}:\n${problems.map((problem) => `- ${problem}`).join('\n')}`
);

/** Returns the unit with the exact ids the scenario uses, or explains which ones there are. */
export function resolveUnitIds<T extends { faction: string; type: string }>(
    unit: T,
    factions: FactionDefinition[] | undefined,
    unitDefinitions: UnitDefinition[] | undefined,
): T {
    const same = (left: string, right: string) => left.toLowerCase() === right.toLowerCase();
    const faction = factions?.find((candidate) => same(candidate.id, unit.faction));
    if (factions?.length && !faction) {
        throw new Error(`Unknown faction "${unit.faction}". Factions in this scenario: ${factions.map(({ id }) => id).join(', ')}. Add one with manage_faction.`);
    }
    const types = [...new Set([
        ...(faction?.unitLibrary?.units ?? []),
        ...(unitDefinitions ?? []),
    ].map(({ id }) => id))];
    const type = types.find((candidate) => same(candidate, unit.type));
    if (types.length && !type) {
        throw new Error(`Unknown unit type "${unit.type}". Types for ${faction?.id ?? 'this scenario'}: ${types.join(', ')}. Add one with manage_unit_template.`);
    }
    return { ...unit, faction: faction?.id ?? unit.faction, type: type ?? unit.type };
}
