import type {
    MapArrow,
    MapRuler,
    MapUnit,
    MapZone,
    ScenarioState,
    ViewerEdit,
    ViewerPermissions,
} from '../types';
import {
    MapArrowSchema,
    MapRulerSchema,
    MapUnitSchema,
    MapZoneSchema,
    ScenarioStateSchema,
} from './validation';
import { PRESENTER_EVENT_LIMITS } from './presenterEventValidation';
import { sanitizeText } from './sanitize';

interface ApplyViewerEditsOptions {
    permissions?: ViewerPermissions;
    allowFullStateReplacement?: boolean;
    maxBatchSize?: number;
}

function cleanViewerName(value: unknown): string {
    return sanitizeText(typeof value === 'string' ? value : 'Viewer', {
        maxLength: 40,
        allowHtml: false,
    }) || 'Viewer';
}

function cleanViewerId(value: unknown): string | null {
    const id = sanitizeText(typeof value === 'string' ? value : '', {
        maxLength: PRESENTER_EVENT_LIMITS.maxIdLength,
        allowHtml: false,
    });
    return id || null;
}

function canApplyEditType(type: ViewerEdit['type'], options: ApplyViewerEditsOptions): boolean {
    if (type === 'UPDATE_STATE') {
        return options.allowFullStateReplacement === true;
    }

    const { permissions } = options;
    if (!permissions) return false;

    switch (type) {
        case 'ADD_UNIT':
            return permissions.canPlaceUnits;
        case 'ADD_ARROW':
            return permissions.canDrawArrows;
        case 'ADD_ZONE':
            return permissions.canAddZones;
        case 'ADD_RULER':
            return permissions.canMeasure;
        default:
            return false;
    }
}

function withViewerOwnership<T extends { id: string }>(
    item: T,
    edit: Pick<ViewerEdit, 'viewerId' | 'viewerName'>
): T {
    return {
        ...item,
        createdByViewerId: edit.viewerId,
        createdByViewerName: edit.viewerName,
        isPresenterCreated: false,
        createdAt: Date.now(),
    };
}

function normalizeViewerEdit(
    edit: ViewerEdit,
    options: ApplyViewerEditsOptions
): ViewerEdit | null {
    const viewerId = cleanViewerId(edit.viewerId);
    if (!viewerId || !canApplyEditType(edit.type, options)) return null;

    const base = {
        viewerId,
        viewerName: cleanViewerName(edit.viewerName),
        type: edit.type,
    };

    switch (edit.type) {
        case 'ADD_UNIT': {
            const parsed = MapUnitSchema.safeParse(edit.payload);
            return parsed.success
                ? { ...base, type: 'ADD_UNIT', payload: withViewerOwnership(parsed.data, base) }
                : null;
        }
        case 'ADD_ARROW': {
            const parsed = MapArrowSchema.safeParse(edit.payload);
            return parsed.success
                ? { ...base, type: 'ADD_ARROW', payload: withViewerOwnership(parsed.data, base) }
                : null;
        }
        case 'ADD_ZONE': {
            const parsed = MapZoneSchema.safeParse(edit.payload);
            return parsed.success
                ? { ...base, type: 'ADD_ZONE', payload: withViewerOwnership(parsed.data, base) }
                : null;
        }
        case 'ADD_RULER': {
            const parsed = MapRulerSchema.safeParse(edit.payload);
            return parsed.success
                ? { ...base, type: 'ADD_RULER', payload: withViewerOwnership(parsed.data, base) }
                : null;
        }
        case 'UPDATE_STATE': {
            if (!options.allowFullStateReplacement) return null;
            const parsed = ScenarioStateSchema.safeParse(edit.payload);
            return parsed.success ? { ...base, type: 'UPDATE_STATE', payload: parsed.data } : null;
        }
        default:
            return null;
    }
}

export function applyViewerEditsToState(
    state: ScenarioState,
    edits: ViewerEdit[],
    options: ApplyViewerEditsOptions = {}
): ScenarioState {
    if (edits.length === 0) return state;

    const normalizedEdits = edits
        .slice(0, options.maxBatchSize ?? PRESENTER_EVENT_LIMITS.maxViewerEditBatchSize)
        .map(edit => normalizeViewerEdit(edit, options))
        .filter((edit): edit is ViewerEdit => edit !== null);

    if (normalizedEdits.length === 0) return state;

    const unitIds = new Set(state.units.map(unit => unit.id));
    const arrowIds = new Set(state.arrows.map(arrow => arrow.id));
    const zoneIds = new Set(state.zones.map(zone => zone.id));
    const rulerIds = new Set(state.rulers.map(ruler => ruler.id));

    let nextUnits = state.units;
    let nextArrows = state.arrows;
    let nextZones = state.zones;
    let nextRulers = state.rulers;
    let didChange = false;

    for (const edit of normalizedEdits) {
        switch (edit.type) {
            case 'ADD_UNIT': {
                const unit = edit.payload as MapUnit;
                if (!unit || unitIds.has(unit.id)) break;
                unitIds.add(unit.id);
                nextUnits = [...nextUnits, unit];
                didChange = true;
                break;
            }
            case 'ADD_ARROW': {
                const arrow = edit.payload as MapArrow;
                if (!arrow || arrowIds.has(arrow.id)) break;
                arrowIds.add(arrow.id);
                nextArrows = [...nextArrows, arrow];
                didChange = true;
                break;
            }
            case 'ADD_ZONE': {
                const zone = edit.payload as MapZone;
                if (!zone || zoneIds.has(zone.id)) break;
                zoneIds.add(zone.id);
                nextZones = [...nextZones, zone];
                didChange = true;
                break;
            }
            case 'ADD_RULER': {
                const ruler = edit.payload as MapRuler;
                if (!ruler || rulerIds.has(ruler.id)) break;
                rulerIds.add(ruler.id);
                nextRulers = [...nextRulers, ruler];
                didChange = true;
                break;
            }
            case 'UPDATE_STATE': {
                if (options.allowFullStateReplacement && ScenarioStateSchema.safeParse(edit.payload).success) {
                    return edit.payload as ScenarioState;
                }
                break;
            }
        }
    }

    if (!didChange) {
        return state;
    }

    return {
        ...state,
        units: nextUnits,
        arrows: nextArrows,
        zones: nextZones,
        rulers: nextRulers,
    };
}
