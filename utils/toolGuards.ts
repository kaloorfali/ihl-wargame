import { ToolMode, type ArrowType, type FactionDefinition, type UnitDefinition, type ZoneShape } from '../types';

export const UNIT_DRAG_MIME = 'application/x-ihl-unit';
export const LEGACY_UNIT_DRAG_MIME = 'application/json';

export const TOOL_LABEL_MAX_LENGTH = 80;
export const TOOL_NAME_MAX_LENGTH = 64;
export const TOOL_CONTEXT_MAX_LENGTH = 1200;
export const TOOL_SEARCH_MAX_LENGTH = 120;

const MAX_TOOL_ID_LENGTH = 160;
const MAX_UNIT_DRAG_PAYLOAD_LENGTH = 512;

export interface UnitDragPayload {
    typeId: string;
    faction: string;
}

export const ALL_TOOL_MODES = [
    ToolMode.SELECT,
    ToolMode.PLACE_UNIT,
    ToolMode.DRAW_ARROW,
    ToolMode.MEASURE,
    ToolMode.PLACE_ZONE,
    ToolMode.CLASSIFY_BUILDING,
    ToolMode.ERASE,
    ToolMode.PEN,
] as const satisfies readonly ToolMode[];

export const DEFAULT_READ_ONLY_TOOL_MODES = [
    ToolMode.SELECT,
] as const satisfies readonly ToolMode[];

const ZONE_SHAPES = new Set<ZoneShape>(['CIRCLE', 'RECTANGLE', 'TRIANGLE']);

const isPlainRecord = (value: unknown): value is Record<string, unknown> => (
    typeof value === 'object' && value !== null && !Array.isArray(value)
);

const readBoundedString = (value: unknown, maxLength = MAX_TOOL_ID_LENGTH): string | null => {
    if (typeof value !== 'string') {
        return null;
    }

    const trimmed = value.trim();
    if (!trimmed || trimmed.length > maxLength) {
        return null;
    }

    return trimmed;
};

export function createUnitDragPayload(typeId: string, faction: string): string {
    return JSON.stringify({ typeId, faction } satisfies UnitDragPayload);
}

export function parseUnitDragPayload(raw: string | null): UnitDragPayload | null {
    if (!raw || raw.length > MAX_UNIT_DRAG_PAYLOAD_LENGTH) {
        return null;
    }

    try {
        const parsed: unknown = JSON.parse(raw);
        if (!isPlainRecord(parsed)) {
            return null;
        }

        const typeId = readBoundedString(parsed.typeId);
        const faction = readBoundedString(parsed.faction);
        if (!typeId || !faction) {
            return null;
        }

        return { typeId, faction };
    } catch {
        return null;
    }
}

export function readUnitDragPayload(dataTransfer: DataTransfer): UnitDragPayload | null {
    return parseUnitDragPayload(dataTransfer.getData(UNIT_DRAG_MIME))
        ?? parseUnitDragPayload(dataTransfer.getData(LEGACY_UNIT_DRAG_MIME));
}

export function getFactionUnitDefinitions(
    factionId: unknown,
    factions: FactionDefinition[],
    fallbackUnitDefinitions: UnitDefinition[],
): UnitDefinition[] {
    const normalizedFactionId = readBoundedString(factionId);
    const factionLibrary = normalizedFactionId
        ? factions.find(faction => faction.id === normalizedFactionId)?.unitLibrary
        : undefined;

    return factionLibrary?.units?.length ? factionLibrary.units : fallbackUnitDefinitions;
}

export function findKnownFactionUnitDefinition(
    typeId: unknown,
    factionId: unknown,
    factions: FactionDefinition[],
    fallbackUnitDefinitions: UnitDefinition[],
): UnitDefinition | undefined {
    const normalizedTypeId = readBoundedString(typeId);
    if (!normalizedTypeId) {
        return undefined;
    }

    const factionUnitDefinition = getFactionUnitDefinitions(
        factionId,
        factions,
        fallbackUnitDefinitions,
    ).find(unitDefinition => unitDefinition.id === normalizedTypeId);

    return factionUnitDefinition
        ?? fallbackUnitDefinitions.find(unitDefinition => unitDefinition.id === normalizedTypeId);
}

export function resolveKnownFactionId(
    factionId: unknown,
    factions: FactionDefinition[],
): string | null {
    const normalizedFactionId = readBoundedString(factionId);
    if (!normalizedFactionId) {
        return null;
    }

    if (factions.length === 0 || factions.some(faction => faction.id === normalizedFactionId)) {
        return normalizedFactionId;
    }

    return null;
}

export function normalizeArrowType(value: unknown): ArrowType {
    return value === 'ATTACK' ? 'ATTACK' : 'MOVEMENT';
}

export function normalizeZoneShape(value: unknown): ZoneShape {
    return typeof value === 'string' && ZONE_SHAPES.has(value as ZoneShape)
        ? value as ZoneShape
        : 'CIRCLE';
}
