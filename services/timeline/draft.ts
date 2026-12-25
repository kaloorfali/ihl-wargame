import type { ScenarioState, Slide } from '../../types';
import { stableSerialize } from '../../utils/stableSerialize';

const ITEM_LISTS = ['units', 'arrows', 'zones', 'annotations', 'rulers', 'drawings', 'mapImages'] as const;
type ItemList = typeof ITEM_LISTS[number];
type Item = { id: string } & Record<string, unknown>;

/** Map edits made in time mode: what the map showed before them, and what it shows now. */
export interface TimelineDraft {
    base: ScenarioState;
    state: ScenarioState;
}

const isSame = (left: unknown, right: unknown): boolean => (
    left === right || stableSerialize(left) === stableSerialize(right)
);

const getItems = (state: ScenarioState, list: ItemList): Item[] => (state[list] ?? []) as unknown as Item[];

const getChangedKeys = <T extends object>(before: T, after: T): Array<keyof T> => (
    [...new Set([...Object.keys(before), ...Object.keys(after)])] as Array<keyof T>
).filter((key) => !isSame(before[key], after[key]));

export const hasDraftChanges = ({ base, state }: TimelineDraft): boolean => !isSame(base, state);

/** Where a unit is, and in what condition, is kept per point in time and not in the phase. */
const isKeptInTrack = (list: ItemList, key: string, value: unknown): boolean => (
    list === 'units' && (key === 'position' || ((key === 'status' || key === 'label') && Boolean(value)))
);

/**
 * Writes to the phases what a recording on the timeline has no place for: new items, and
 * changed properties such as the weapon of an attack. The timeline shows an item as it is in
 * the first phase that has it, so that is where a change goes.
 */
export function applyDraftToSlides(slides: Slide[], { base, state }: TimelineDraft): Slide[] {
    const states = slides.map((slide) => ({ ...slide.state }));
    const firstState = states[0];
    if (!firstState) return slides;

    for (const list of ITEM_LISTS) {
        const itemsBefore = new Map(getItems(base, list).map((item) => [item.id, item]));
        for (const item of getItems(state, list)) {
            const owner = states.find((candidate) => getItems(candidate, list).some(({ id }) => id === item.id));
            if (!owner) {
                Object.assign(firstState, { [list]: [...getItems(firstState, list), item] });
                continue;
            }
            const before = itemsBefore.get(item.id);
            const changes = Object.fromEntries((before ? getChangedKeys(before, item) : [])
                .filter((key) => !isKeptInTrack(list, String(key), item[key]))
                .map((key) => [key, item[key]]));
            if (Object.keys(changes).length === 0) continue;
            Object.assign(owner, {
                [list]: getItems(owner, list).map((known) => (known.id === item.id ? { ...known, ...changes } : known)),
            });
        }
    }

    for (const key of getChangedKeys(base, state)) {
        if (!(ITEM_LISTS as readonly string[]).includes(key)) Object.assign(firstState, { [key]: state[key] });
    }
    return slides.map((slide, index) => ({ ...slide, state: states[index] }));
}
