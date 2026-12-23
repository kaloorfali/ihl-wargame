import { ScenarioMapItemType, Selection, SelectionGroups } from '../types';

export const SCENARIO_MAP_ITEM_TYPES: ScenarioMapItemType[] = [
    'UNIT',
    'ARROW',
    'RULER',
    'IMAGE',
    'ZONE',
    'BUILDING',
    'DRAWING',
    'ANNOTATION',
];

export function normalizeSelectionGroups(groups: SelectionGroups): Selection {
    const nextGroups = Object.fromEntries(
        Object.entries(groups)
            .map(([type, ids]) => [
                type,
                Array.from(new Set((ids ?? []).filter((id): id is string => typeof id === 'string' && id.length > 0))),
            ])
            .filter(([, ids]) => ids.length > 0),
    ) as SelectionGroups;

    return Object.keys(nextGroups).length > 0 ? { groups: nextGroups } : null;
}

export function setSingleSelection(type: ScenarioMapItemType, ids: string[]): Selection {
    return normalizeSelectionGroups({ [type]: ids });
}

export function getSelectedTypes(selection: Selection): ScenarioMapItemType[] {
    if (!selection) {
        return [];
    }

    return SCENARIO_MAP_ITEM_TYPES.filter((type) => (selection.groups[type]?.length ?? 0) > 0);
}

export function getSelectionIds(selection: Selection, type?: ScenarioMapItemType): string[] {
    if (!selection) {
        return [];
    }

    if (type) {
        return selection.groups[type] ?? [];
    }

    return getSelectedTypes(selection).flatMap((selectionType) => selection.groups[selectionType] ?? []);
}

export function getSelectionCount(selection: Selection): number {
    return getSelectionIds(selection).length;
}

export function getSelectionCountByType(selection: Selection, type: ScenarioMapItemType): number {
    return getSelectionIds(selection, type).length;
}

export function hasSelectionType(selection: Selection, type: ScenarioMapItemType): boolean {
    return getSelectionCountByType(selection, type) > 0;
}

export function isItemSelected(selection: Selection, type: ScenarioMapItemType, id: string): boolean {
    return getSelectionIds(selection, type).includes(id);
}

export function getSingleSelectedType(selection: Selection): ScenarioMapItemType | null {
    const selectedTypes = getSelectedTypes(selection);
    return selectedTypes.length === 1 ? selectedTypes[0] : null;
}

export function getSingleSelectedId(selection: Selection, type?: ScenarioMapItemType): string | null {
    const resolvedType = type ?? getSingleSelectedType(selection);
    if (!resolvedType) {
        return null;
    }

    const ids = getSelectionIds(selection, resolvedType);
    return ids.length === 1 ? ids[0] : null;
}

export function toggleSelectionItem(selection: Selection, type: ScenarioMapItemType, id: string): Selection {
    const currentIds = getSelectionIds(selection, type);
    const nextIds = currentIds.includes(id)
        ? currentIds.filter((existingId) => existingId !== id)
        : [...currentIds, id];

    return normalizeSelectionGroups({
        ...(selection?.groups ?? {}),
        [type]: nextIds,
    });
}

export function addSelectionIds(selection: Selection, type: ScenarioMapItemType, ids: string[]): Selection {
    return normalizeSelectionGroups({
        ...(selection?.groups ?? {}),
        [type]: [...getSelectionIds(selection, type), ...ids],
    });
}

export function removeSelectionGroups(
    selection: Selection,
    removals: Partial<Record<ScenarioMapItemType, Iterable<string>>>,
): Selection {
    if (!selection) {
        return null;
    }

    const nextGroups: SelectionGroups = { ...selection.groups };
    for (const type of SCENARIO_MAP_ITEM_TYPES) {
        const ids = removals[type];
        if (!ids) {
            continue;
        }

        const blocked = new Set(ids);
        nextGroups[type] = getSelectionIds(selection, type).filter((id) => !blocked.has(id));
    }

    return normalizeSelectionGroups(nextGroups);
}

export function getSelectionKey(selection: Selection): string {
    if (!selection) {
        return 'none';
    }

    return getSelectedTypes(selection)
        .map((type) => `${type}:${getSelectionIds(selection, type).join(',')}`)
        .join('|');
}
