import { createHash } from 'node:crypto';
import type { McpEditLogEntry, Slide } from '../../../types';

/**
 * What an edit replaced, stored with the edit so that it can be undone whatever
 * tool made it. Unchanged phases are kept as ids to save space.
 */
interface UndoState {
    /** Checksum of the scenario after the edit. Undo only runs if it still matches. */
    after: string;
    slides?: Array<Slide | string>;
    /** Earlier values of other parts of the file; null means the part was missing. */
    fields: Record<string, unknown>;
}

type ScenarioContent = { slides: Slide[]; mcpEditLog?: unknown; timestamp?: unknown };

const MAX_UNDO_STATES = 10;
const MAX_UNDO_STATE_LENGTH = 1_000_000;
const NOT_CONTENT = new Set(['slides', 'mcpEditLog', 'timestamp']);

const contentFields = (file: ScenarioContent): Record<string, unknown> => Object.fromEntries(
    Object.entries(file).filter(([key]) => !NOT_CONTENT.has(key)),
);

const checksum = (file: ScenarioContent): string => createHash('sha256')
    .update(JSON.stringify([file.slides, contentFields(file)]))
    .digest('base64url');

const isSame = (left: unknown, right: unknown): boolean => JSON.stringify(left) === JSON.stringify(right);

/** Both files must have been read through the same parser, so that their JSON can be compared. */
export function createUndoState(before: ScenarioContent, after: ScenarioContent): UndoState | undefined {
    const oldFields = contentFields(before);
    const newFields = contentFields(after);
    const fields: Record<string, unknown> = {};
    new Set([...Object.keys(oldFields), ...Object.keys(newFields)]).forEach((key) => {
        if (!isSame(oldFields[key], newFields[key])) fields[key] = oldFields[key] ?? null;
    });
    const kept = new Map(after.slides.map((slide) => [slide.id, slide]));
    const undoState: UndoState = {
        after: checksum(after),
        fields,
        ...(isSame(before.slides, after.slides)
            ? {}
            : { slides: before.slides.map((slide) => (isSame(kept.get(slide.id), slide) ? slide.id : slide)) }),
    };
    return JSON.stringify(undoState).length <= MAX_UNDO_STATE_LENGTH ? undoState : undefined;
}

/** Puts back what the edit replaced. Returns false if the scenario has changed since. */
export function restoreUndoState(file: ScenarioContent, stored: unknown): boolean {
    const undoState = stored as UndoState | undefined;
    if (!undoState || undoState.after !== checksum(file)) return false;

    if (undoState.slides) {
        const current = new Map(file.slides.map((slide) => [slide.id, slide]));
        const slides = undoState.slides.map((slide) => (typeof slide === 'string' ? current.get(slide) : slide));
        if (slides.some((slide) => !slide)) return false;
        file.slides = slides as Slide[];
    }
    const target = file as unknown as Record<string, unknown>;
    Object.entries(undoState.fields).forEach(([key, value]) => {
        if (value === null) delete target[key];
        else target[key] = value;
    });
    return true;
}

/** Old undo states would make the file grow without end. */
export function trimUndoStates(log: McpEditLogEntry[]): McpEditLogEntry[] {
    return log.map((entry, index) => (index < MAX_UNDO_STATES ? entry : withoutUndoState(entry)));
}

/** For reading: undo data is large and says nothing about the scenario as it is now. */
export function withoutUndoData<T extends { mcpEditLog?: McpEditLogEntry[] }>(file: T): T {
    return file.mcpEditLog ? { ...file, mcpEditLog: file.mcpEditLog.map(withoutUndoState) } : file;
}

export function withoutUndoState(entry: McpEditLogEntry): McpEditLogEntry {
    const { undoState, ...rest } = entry;
    return undoState === undefined ? entry : rest;
}
