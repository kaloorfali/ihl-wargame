import { z } from 'zod';
import {
    DisplaySettingsSchema,
    FactionDefinitionSchemaV1,
    FactionDefinitionSchemaV2,
    McpEditLogEntrySchema,
    PresenterSettingsSchema,
    ScenarioTimelineSchema,
    SlideSchema,
    UnitDefinitionSchema,
    ViewSettingsSchema,
} from '../../utils/validation';
import { normalizeLongitude } from '../../utils/spatial';

/** What had to be left out or changed for a damaged scenario to open. */
export interface ScenarioRepair {
    /** Units, arrows, phases and other things that were left out. */
    removedItems: number;
    /** Single values that were left out or corrected, while the item itself was kept. */
    correctedValues: number;
}

type Path = PropertyKey[];
type Container = Record<PropertyKey, unknown>;

const MAX_PASSES = 25;
const REQUIRED_ITEM_LISTS = ['units', 'arrows', 'rulers'] as const;

const isRecord = (value: unknown): value is Record<string, unknown> => (
    typeof value === 'object' && value !== null && !Array.isArray(value)
);

const isContainer = (value: unknown): value is Container => typeof value === 'object' && value !== null;

const getAt = (root: unknown, path: Path): unknown => path.reduce<unknown>(
    (value, key) => (isContainer(value) ? value[key] : undefined),
    root,
);

/** Where the problem is. Of several alternatives, the one that came furthest was meant. */
function getProblemPath(issue: z.core.$ZodIssue): Path {
    if (issue.code !== 'invalid_union') return [...issue.path];
    const deepest = issue.errors.flat().map(getProblemPath)
        .reduce<Path>((longest, path) => (path.length > longest.length ? path : longest), []);
    return [...issue.path, ...deepest];
}

/** Items to the east of 180 degrees were saved with a longitude that no map has. */
function correctPositions(value: unknown, repair: ScenarioRepair): void {
    if (!isContainer(value)) return;
    if (typeof value.lng === 'number' && typeof value.lat === 'number' && Math.abs(value.lng) > 180) {
        value.lng = normalizeLongitude(value.lng);
        repair.correctedValues += 1;
    }
    Object.values(value).forEach((child) => correctPositions(child, repair));
}

/**
 * Makes `value` fit the schema by leaving out what doesn't: a single value when the item
 * can do without it, otherwise the item. Returns false when that isn't enough.
 */
function removeWhatDoesNotFit(schema: z.ZodType, value: unknown, repair: ScenarioRepair): boolean {
    for (let pass = 0; pass < MAX_PASSES; pass += 1) {
        const result = schema.safeParse(value);
        if (result.success) return true;

        const badItems = new Map<string, { list: unknown[]; index: number }>();
        let changed = false;
        for (const issue of result.error.issues) {
            const path = getProblemPath(issue);
            if (path.length === 0) return false;
            const key = path[path.length - 1];
            const owner = getAt(value, path.slice(0, -1));

            if (isRecord(owner) && (owner as Container)[key] !== undefined) {
                delete (owner as Container)[key];
                repair.correctedValues += 1;
                changed = true;
                continue;
            }

            // The value is required, or is itself the item: leave out the closest item around it.
            for (let length = path.length; length > 0; length -= 1) {
                const index = path[length - 1];
                const listPath = path.slice(0, length - 1);
                const list = getAt(value, listPath);
                if (Array.isArray(list) && typeof index === 'number' && index < list.length) {
                    badItems.set(path.slice(0, length).join('/'), { list, index });
                    break;
                }
            }
        }

        [...badItems.values()]
            .sort((a, b) => b.index - a.index)
            .forEach(({ list, index }) => {
                list.splice(index, 1);
                repair.removedItems += 1;
                changed = true;
            });
        if (!changed) return false;
    }
    return schema.safeParse(value).success;
}

function repairList(list: unknown, schemaFor: (item: unknown) => z.ZodType, repair: ScenarioRepair): unknown[] {
    if (!Array.isArray(list)) return [];
    return list.filter((item) => {
        const fits = removeWhatDoesNotFit(schemaFor(item), item, repair);
        if (!fits) repair.removedItems += 1;
        return fits;
    });
}

function repairPhase(phase: unknown, index: number, repair: ScenarioRepair): boolean {
    if (!isRecord(phase) || !isRecord(phase.state)) return false;
    if (typeof phase.id !== 'string') phase.id = `phase-${index + 1}`;
    for (const list of REQUIRED_ITEM_LISTS) {
        if (!Array.isArray(phase.state[list])) phase.state[list] = [];
    }
    return removeWhatDoesNotFit(SlideSchema, phase, repair);
}

/**
 * Leaves out or corrects the parts of a scenario file that don't fit the schema and keeps the rest,
 * so that one bad item cannot make a whole exercise impossible to open. Returns null when there is
 * no phase left to open.
 */
export function repairScenarioFile(data: unknown): { data: Record<string, unknown>; repair: ScenarioRepair } | null {
    if (!isRecord(data) || !Array.isArray(data.slides)) return null;

    const file = structuredClone(data) as Record<string, unknown>;
    const repair: ScenarioRepair = { removedItems: 0, correctedValues: 0 };

    correctPositions(file.slides, repair);
    correctPositions(file.scenarioTimeline, repair);

    const phases = file.slides as unknown[];
    file.slides = phases.filter((phase, index) => {
        const fits = repairPhase(phase, index, repair);
        if (!fits) repair.removedItems += 1;
        return fits;
    });
    if ((file.slides as unknown[]).length === 0) return null;

    if (file.factions !== undefined) {
        file.factions = repairList(
            file.factions,
            (item) => (isRecord(item) && item.unitLibrary ? FactionDefinitionSchemaV2 : FactionDefinitionSchemaV1),
            repair,
        );
    }
    if (file.unitDefinitions !== undefined) {
        file.unitDefinitions = repairList(file.unitDefinitions, () => UnitDefinitionSchema, repair);
    }
    if (file.mcpEditLog !== undefined) {
        file.mcpEditLog = repairList(file.mcpEditLog, () => McpEditLogEntrySchema, repair);
    }

    const parts: Array<[string, z.ZodType]> = [
        ['settings', DisplaySettingsSchema],
        ['viewSettings', ViewSettingsSchema],
        ['presenterSettings', PresenterSettingsSchema],
        ['scenarioTimeline', ScenarioTimelineSchema],
        ['scenarioName', z.string().optional()],
        ['timestamp', z.string().optional()],
        ['migrationHistory', z.array(z.unknown()).optional()],
    ];
    for (const [key, schema] of parts) {
        if (!removeWhatDoesNotFit(schema, file[key], repair)) {
            delete file[key];
            repair.correctedValues += 1;
        }
    }

    return { data: file, repair };
}

/** Tells the user what was lost, or null when nothing was. */
export function describeScenarioRepair(repair: ScenarioRepair | null): string | null {
    if (!repair) return null;
    const parts: string[] = [];
    if (repair.removedItems > 0) {
        parts.push(`${repair.removedItems} damaged ${repair.removedItems === 1 ? 'item was' : 'items were'} left out`);
    }
    if (repair.correctedValues > 0) {
        parts.push(`${repair.correctedValues} ${repair.correctedValues === 1 ? 'value was' : 'values were'} corrected`);
    }
    return parts.length > 0 ? `The scenario had errors: ${parts.join(' and ')}. The rest is unchanged.` : null;
}
