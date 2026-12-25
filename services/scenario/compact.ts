import {
    DEFAULT_CIVILIAN_TEMPLATE,
    DEFAULT_MILITARY_TEMPLATE,
    DEFAULT_UNIT_DEFINITIONS,
} from '../../constants';
import { stableSerialize } from '../../utils/stableSerialize';
import type { ScenarioState } from '../../types';
import { UnitCategorySchema, UnitDefinitionSchema } from '../../utils/validation';
import { normalizeScenarioLayerStack } from './layers';

/**
 * Makes a scenario small before it is saved. Units and categories that are the app's own
 * defaults are saved as a name instead of a full copy, layers nobody has changed are left out,
 * and coordinates get seven decimals (about a centimetre). Opening the file puts it all back.
 */

type Json = Record<string, unknown>;

const DEFAULT_CATEGORIES: Record<string, unknown> = {
    MILITARY: DEFAULT_MILITARY_TEMPLATE.categories,
    CIVILIAN: DEFAULT_CIVILIAN_TEMPLATE.categories,
};
const defaultUnits = new Map(DEFAULT_UNIT_DEFINITIONS.map((unit) => [unit.id, unit]));
// The check of an opened file drops or fills in some fields, so a default unit has two forms.
const defaultUnitTexts = new Map(DEFAULT_UNIT_DEFINITIONS.map((unit) => [
    unit.id,
    [stableSerialize(unit), stableSerialize(UnitDefinitionSchema.parse(unit))],
]));
const defaultCategoryText = new Map(Object.entries(DEFAULT_CATEGORIES).flatMap(([name, categories]) => [
    [stableSerialize(categories), name],
    [stableSerialize(UnitCategorySchema.array().parse(categories)), name],
]));

const isRecord = (value: unknown): value is Json => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const compactUnits = (units: unknown): unknown => (Array.isArray(units)
    ? units.map((unit) => (
        isRecord(unit) && typeof unit.id === 'string' && defaultUnitTexts.get(unit.id)?.includes(stableSerialize(unit)) ? unit.id : unit
    ))
    : units);

const expandUnits = (units: unknown): unknown => (Array.isArray(units)
    ? units.flatMap((unit) => {
        if (typeof unit !== 'string') return [unit];
        const known = defaultUnits.get(unit);
        return known ? [structuredClone(known)] : [];
    })
    : units);

const compactCategories = (categories: unknown): unknown => defaultCategoryText.get(stableSerialize(categories)) ?? categories;

const expandCategories = (categories: unknown): unknown => (
    typeof categories === 'string' ? structuredClone(DEFAULT_CATEGORIES[categories] ?? []) : categories
);

function roundNumbers(value: unknown): unknown {
    if (typeof value === 'number') return Number.isInteger(value) ? value : Math.round(value * 1e7) / 1e7;
    if (Array.isArray(value)) return value.map(roundNumbers);
    if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, roundNumbers(entry)]));
    return value;
}

/** The app builds the list of layers from the content, so it is only saved when somebody has changed it. */
function withoutDefaultLayers(slide: unknown): unknown {
    if (!isRecord(slide) || !isRecord(slide.state) || !Array.isArray(slide.state.layerStack)) return slide;
    const { layerStack, ...state } = slide.state;
    const rebuilt = normalizeScenarioLayerStack(state as unknown as ScenarioState);
    return stableSerialize(rebuilt) === stableSerialize(layerStack) ? { ...slide, state } : slide;
}

function mapLibraries(file: Json, units: (value: unknown) => unknown, categories: (value: unknown) => unknown): Json {
    const next: Json = { ...file };
    if (Array.isArray(file.unitDefinitions)) next.unitDefinitions = units(file.unitDefinitions);
    if (Array.isArray(file.factions)) {
        next.factions = file.factions.map((faction) => (isRecord(faction) && isRecord(faction.unitLibrary)
            ? {
                ...faction,
                unitLibrary: {
                    ...faction.unitLibrary,
                    units: units(faction.unitLibrary.units),
                    categories: categories(faction.unitLibrary.categories),
                },
            }
            : faction));
    }
    return next;
}

export function compactScenarioFile<T>(file: T): T {
    if (!isRecord(file)) return file;
    const next = mapLibraries(file, compactUnits, compactCategories);
    if (Array.isArray(file.slides)) next.slides = roundNumbers(file.slides.map(withoutDefaultLayers));
    return next as T;
}

export function expandScenarioFile<T>(file: T): T {
    return isRecord(file) ? mapLibraries(file, expandUnits, expandCategories) as T : file;
}
