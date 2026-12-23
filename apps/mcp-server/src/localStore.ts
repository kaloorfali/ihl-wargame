import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CloudSaveSlot, CloudSaveSlotSummary } from '../../../types';
import {
    CloudConflictError,
    normalizeCloudSaveSlotName,
    prepareCloudSavePayload,
    type SaveRepository,
} from './cloud';

const INDEX_FILE = '.ihl-index.json';

interface IndexEntry {
    file: string;
    slotName: string;
    createdAt: string;
}

type Index = Record<string, IndexEntry>;

const toFileStem = (name: string): string => (
    name
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        || 'scenario'
);

/**
 * Keeps scenarios as plain JSON files in one folder.
 *
 * Each file has the same format as the app's own export, so it can be opened
 * with File > Import, and an exported file dropped into the folder shows up as
 * a scenario. A small index gives every file a stable id. The file's modified
 * time doubles as its version, so changes made elsewhere are detected.
 */
export class LocalSaveRepository implements SaveRepository {
    private queue: Promise<unknown> = Promise.resolve();

    constructor(private readonly directory: string) {}

    listSlots(ownerId: string): Promise<CloudSaveSlotSummary[]> {
        void ownerId;
        return this.exclusive(() => this.readSummaries());
    }

    getSlot(ownerId: string, slotId: string): Promise<CloudSaveSlot | null> {
        return this.exclusive(async () => {
            const index = await this.readIndex();
            const entry = Object.hasOwn(index, slotId) ? index[slotId] : undefined;
            if (!entry) return null;
            const payload = JSON.parse(await readFile(this.resolve(entry), 'utf8')) as Record<string, unknown>;
            return { ...await this.summarize(slotId, entry), ownerId, payload };
        });
    }

    async resolveSlot(ownerId: string, input: { slotId?: string; slotName?: string }): Promise<CloudSaveSlot> {
        let slotId = input.slotId;
        if (!slotId && input.slotName) {
            const wanted = normalizeCloudSaveSlotName(input.slotName).toLocaleLowerCase();
            slotId = (await this.listSlots(ownerId)).find((slot) => slot.slotName.toLocaleLowerCase() === wanted)?.id;
        }
        const slot = slotId ? await this.getSlot(ownerId, slotId) : null;
        if (!slot) throw new Error('Scenario not found. Use list_cloud_saves to see the available scenarios.');
        return slot;
    }

    createSlot(ownerId: string, slotName: string, payload: Record<string, unknown>): Promise<CloudSaveSlotSummary> {
        void ownerId;
        return this.exclusive(async () => {
            const index = await this.readIndex();
            const name = this.requireFreeName(index, slotName);
            const files = new Set(Object.values(index).map((entry) => entry.file.toLowerCase()));
            const stem = toFileStem(name);
            let file = `${stem}.json`;
            for (let suffix = 2; files.has(file); suffix += 1) file = `${stem}-${suffix}.json`;

            const id = randomUUID();
            const entry: IndexEntry = { file, slotName: name, createdAt: new Date().toISOString() };
            await this.writePayload(entry, payload, new Date());
            await this.writeIndex({ ...index, [id]: entry });
            return this.summarize(id, entry);
        });
    }

    renameSlot(ownerId: string, slotId: string, slotName: string, expectedUpdatedAt?: string): Promise<CloudSaveSlotSummary> {
        void ownerId;
        return this.exclusive(async () => {
            const index = await this.readIndex();
            const entry = await this.requireCurrent(index, slotId, expectedUpdatedAt);
            const renamed = { ...entry, slotName: this.requireFreeName(index, slotName, slotId) };
            await this.writeIndex({ ...index, [slotId]: renamed });
            return this.summarize(slotId, renamed);
        });
    }

    deleteSlot(ownerId: string, slotId: string, expectedUpdatedAt?: string): Promise<CloudSaveSlotSummary> {
        void ownerId;
        return this.exclusive(async () => {
            const index = await this.readIndex();
            const entry = await this.requireCurrent(index, slotId, expectedUpdatedAt);
            const summary = await this.summarize(slotId, entry);
            await rm(this.resolve(entry));
            const { [slotId]: _removed, ...rest } = index;
            void _removed;
            await this.writeIndex(rest);
            return summary;
        });
    }

    updateSlotGuarded(input: {
        ownerId: string;
        slotId: string;
        payload: Record<string, unknown>;
        expectedUpdatedAt: string;
        updatedAt?: string;
    }): Promise<CloudSaveSlotSummary> {
        return this.exclusive(async () => {
            const entry = await this.requireCurrent(await this.readIndex(), input.slotId, input.expectedUpdatedAt);
            await this.writePayload(entry, input.payload, new Date(input.updatedAt ?? Date.now()));
            return this.summarize(input.slotId, entry);
        });
    }

    /** Runs one operation at a time, because clients may send calls in parallel. */
    private exclusive<T>(operation: () => Promise<T>): Promise<T> {
        const result = this.queue.then(operation);
        this.queue = result.catch(() => undefined);
        return result;
    }

    private resolve(entry: IndexEntry): string {
        return path.join(this.directory, path.basename(entry.file));
    }

    private async readSummaries(): Promise<CloudSaveSlotSummary[]> {
        const summaries = await Promise.all(
            Object.entries(await this.readIndex()).map(([id, entry]) => this.summarize(id, entry)),
        );
        return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }

    private async summarize(id: string, entry: IndexEntry): Promise<CloudSaveSlotSummary> {
        const { mtimeMs } = await stat(this.resolve(entry));
        return {
            id,
            slotName: entry.slotName,
            createdAt: entry.createdAt,
            updatedAt: new Date(Math.round(mtimeMs)).toISOString(),
            lastLoadedAt: null,
        };
    }

    /** Reads the index and brings it in line with the files that are actually there. */
    private async readIndex(): Promise<Index> {
        await mkdir(this.directory, { recursive: true });
        const stored = await readFile(path.join(this.directory, INDEX_FILE), 'utf8')
            .then((text) => JSON.parse(text) as Index)
            .catch(() => ({} as Index));
        const files = new Set(
            (await readdir(this.directory, { withFileTypes: true }))
                .filter((item) => item.isFile() && item.name.endsWith('.json') && !item.name.startsWith('.'))
                .map((item) => item.name),
        );

        const index: Index = {};
        for (const [id, entry] of Object.entries(stored)) {
            if (files.delete(entry.file)) index[id] = entry;
        }
        for (const file of files) {
            const stem = normalizeCloudSaveSlotName(path.basename(file, '.json')) || 'Scenario';
            const taken = new Set(Object.values(index).map((entry) => entry.slotName.toLocaleLowerCase()));
            let slotName = stem;
            for (let suffix = 2; taken.has(slotName.toLocaleLowerCase()); suffix += 1) slotName = `${stem} ${suffix}`;
            index[randomUUID()] = { file, slotName, createdAt: new Date().toISOString() };
        }
        if (files.size > 0 || Object.keys(index).length !== Object.keys(stored).length) {
            await this.writeIndex(index);
        }
        return index;
    }

    private requireFreeName(index: Index, slotName: string, ownId?: string): string {
        const name = normalizeCloudSaveSlotName(slotName);
        if (!name) throw new Error('Slot name is required.');
        const isTaken = Object.entries(index).some(([id, entry]) => (
            id !== ownId && entry.slotName.toLocaleLowerCase() === name.toLocaleLowerCase()
        ));
        if (isTaken) throw new Error(`A scenario named "${name}" already exists. Choose another name.`);
        return name;
    }

    private async requireCurrent(index: Index, slotId: string, expectedUpdatedAt?: string): Promise<IndexEntry> {
        const entry = Object.hasOwn(index, slotId) ? index[slotId] : undefined;
        if (!entry) throw new Error('Scenario not found.');
        if (expectedUpdatedAt && (await this.summarize(slotId, entry)).updatedAt !== expectedUpdatedAt) {
            throw new CloudConflictError('The scenario file was changed by something else. Read it again and retry with the latest updatedAt value.');
        }
        return entry;
    }

    private async writePayload(entry: IndexEntry, payload: Record<string, unknown>, modifiedAt: Date): Promise<void> {
        await this.writeAtomically(
            this.resolve(entry),
            JSON.stringify(prepareCloudSavePayload(payload), null, 2),
            modifiedAt,
        );
    }

    private writeIndex(index: Index): Promise<void> {
        return this.writeAtomically(path.join(this.directory, INDEX_FILE), JSON.stringify(index, null, 2));
    }

    /** A crash halfway through must never leave a broken scenario behind. */
    private async writeAtomically(target: string, content: string, modifiedAt?: Date): Promise<void> {
        const temporary = `${target}.${randomUUID()}.tmp`;
        try {
            await writeFile(temporary, content, 'utf8');
            if (modifiedAt) await utimes(temporary, modifiedAt, modifiedAt);
            await rename(temporary, target);
        } catch (error) {
            await rm(temporary, { force: true });
            throw error;
        }
    }
}
