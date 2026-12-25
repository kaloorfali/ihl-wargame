/**
 * State Diff Utility for Delta Sync
 *
 * Computes differences between scenario states to enable
 * bandwidth-efficient synchronization (Feature 4).
 */

import type {
    ScenarioState,
    StateDelta,
    DeltaTarget,
    MapUnit,
    MapArrow,
    MapZone,
    MapAnnotation,
    MapRuler,
    MapDrawing,
    MapOverlay,
    MapBuildingClassification,
} from '../types';

type MapElement = MapUnit | MapArrow | MapZone | MapAnnotation | MapRuler | MapDrawing | MapOverlay | MapBuildingClassification;

/**
 * Compute differences between two scenario states
 */
export function computeStateDiff(
    previous: ScenarioState | null,
    current: ScenarioState
): StateDelta[] {
    if (!previous) {
        // No previous state - return full state as ADDs
        return createFullStateDeltas(current);
    }

    const deltas: StateDelta[] = [];
    const timestamp = Date.now();

    // Compare each element type
    deltas.push(...diffArray(previous.units, current.units, 'unit', timestamp));
    deltas.push(...diffArray(previous.arrows, current.arrows, 'arrow', timestamp));
    deltas.push(...diffArray(previous.zones, current.zones, 'zone', timestamp));
    deltas.push(...diffArray(previous.annotations, current.annotations, 'annotation', timestamp));
    deltas.push(...diffArray(previous.rulers, current.rulers, 'ruler', timestamp));
    deltas.push(...diffArray(previous.drawings, current.drawings, 'drawing', timestamp));
    deltas.push(...diffArray(previous.mapImages, current.mapImages, 'overlay', timestamp));
    deltas.push(...diffArray(previous.buildingClassifications ?? [], current.buildingClassifications ?? [], 'building', timestamp));

    return deltas;
}

/**
 * Compare two arrays of elements and return deltas
 */
function diffArray<T extends MapElement>(
    previous: T[],
    current: T[],
    target: DeltaTarget,
    timestamp: number
): StateDelta[] {
    const deltas: StateDelta[] = [];

    const prevMap = new Map(previous.map(item => [item.id, item]));
    const currMap = new Map(current.map(item => [item.id, item]));

    // Find additions and updates
    for (const [id, currItem] of currMap) {
        const prevItem = prevMap.get(id);

        if (!prevItem) {
            // New item - ADD
            deltas.push({
                type: 'ADD',
                target,
                id,
                data: currItem,
                timestamp,
            });
        } else if (hasLostField(prevItem, currItem)) {
            // JSON cannot say that a field is gone, so the whole item is sent and takes the place of the old one.
            deltas.push({ type: 'ADD', target, id, data: currItem, timestamp });
        } else if (!deepEqual(prevItem, currItem)) {
            // Changed item - UPDATE (send only changed fields)
            const changes = getChangedFields(prevItem, currItem);
            if (Object.keys(changes).length > 0) {
                deltas.push({
                    type: 'UPDATE',
                    target,
                    id,
                    data: changes,
                    timestamp,
                });
            }
        }
    }

    // Find deletions
    for (const [id] of prevMap) {
        if (!currMap.has(id)) {
            deltas.push({
                type: 'DELETE',
                target,
                id,
                timestamp,
            });
        }
    }

    return deltas;
}

function hasLostField<T extends MapElement>(prev: T, curr: T): boolean {
    return (Object.keys(prev) as (keyof T)[]).some(key => prev[key] !== undefined && curr[key] === undefined);
}

/**
 * Get only the fields that changed between two objects
 */
function getChangedFields<T extends MapElement>(prev: T, curr: T): Partial<T> {
    const changes: Partial<T> = {};

    for (const key of Object.keys(curr) as (keyof T)[]) {
        if (!deepEqual(prev[key], curr[key])) {
            changes[key] = curr[key];
        }
    }

    return changes;
}

/**
 * Deep equality check
 */
function deepEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (a === null || b === null) return false;
    if (typeof a !== typeof b) return false;

    if (typeof a === 'object') {
        if (Array.isArray(a) && Array.isArray(b)) {
            if (a.length !== b.length) return false;
            return a.every((item, index) => deepEqual(item, b[index]));
        }

        const aKeys = Object.keys(a as object);
        const bKeys = Object.keys(b as object);

        if (aKeys.length !== bKeys.length) return false;

        return aKeys.every(key =>
            deepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])
        );
    }

    return false;
}

/**
 * Create deltas for full state (initial sync)
 */
function createFullStateDeltas(state: ScenarioState): StateDelta[] {
    const deltas: StateDelta[] = [];
    const timestamp = Date.now();

    for (const unit of state.units) {
        deltas.push({ type: 'ADD', target: 'unit', id: unit.id, data: unit, timestamp });
    }
    for (const arrow of state.arrows) {
        deltas.push({ type: 'ADD', target: 'arrow', id: arrow.id, data: arrow, timestamp });
    }
    for (const zone of state.zones) {
        deltas.push({ type: 'ADD', target: 'zone', id: zone.id, data: zone, timestamp });
    }
    for (const annotation of state.annotations) {
        deltas.push({ type: 'ADD', target: 'annotation', id: annotation.id, data: annotation, timestamp });
    }
    for (const ruler of state.rulers) {
        deltas.push({ type: 'ADD', target: 'ruler', id: ruler.id, data: ruler, timestamp });
    }
    for (const drawing of state.drawings) {
        deltas.push({ type: 'ADD', target: 'drawing', id: drawing.id, data: drawing, timestamp });
    }
    for (const overlay of state.mapImages) {
        deltas.push({ type: 'ADD', target: 'overlay', id: overlay.id, data: overlay, timestamp });
    }
    for (const building of state.buildingClassifications ?? []) {
        deltas.push({ type: 'ADD', target: 'building', id: building.id, data: building, timestamp });
    }

    return deltas;
}

/**
 * Apply deltas to a scenario state
 */
export function applyDeltas(
    state: ScenarioState,
    deltas: StateDelta[]
): ScenarioState {
    const newState = { ...state };

    for (const delta of deltas) {
        switch (delta.target) {
            case 'unit':
                newState.units = applyDeltaToArray(newState.units, delta);
                break;
            case 'arrow':
                newState.arrows = applyDeltaToArray(newState.arrows, delta);
                break;
            case 'zone':
                newState.zones = applyDeltaToArray(newState.zones, delta);
                break;
            case 'annotation':
                newState.annotations = applyDeltaToArray(newState.annotations, delta);
                break;
            case 'ruler':
                newState.rulers = applyDeltaToArray(newState.rulers, delta);
                break;
            case 'drawing':
                newState.drawings = applyDeltaToArray(newState.drawings, delta);
                break;
            case 'overlay':
                newState.mapImages = applyDeltaToArray(newState.mapImages, delta);
                break;
            case 'building':
                newState.buildingClassifications = applyDeltaToArray(newState.buildingClassifications ?? [], delta);
                break;
        }
    }

    return newState;
}

/**
 * Apply a single delta to an array of elements
 */
function applyDeltaToArray<T extends MapElement>(
    array: T[],
    delta: StateDelta
): T[] {
    switch (delta.type) {
        case 'ADD':
            return array.some(item => item.id === delta.id)
                ? array.map(item => (item.id === delta.id ? delta.data as T : item))
                : [...array, delta.data as T];

        case 'UPDATE':
            return array.map(item =>
                item.id === delta.id
                    ? { ...item, ...delta.data }
                    : item
            );

        case 'DELETE':
            return array.filter(item => item.id !== delta.id);

        default:
            return array;
    }
}

/**
 * Estimate the byte size of deltas (for debugging/monitoring)
 */
export function estimateDeltaSize(deltas: StateDelta[]): number {
    return JSON.stringify(deltas).length;
}

/**
 * Estimate the byte size of full state (for comparison)
 */
export function estimateStateSize(state: ScenarioState): number {
    return JSON.stringify(state).length;
}
