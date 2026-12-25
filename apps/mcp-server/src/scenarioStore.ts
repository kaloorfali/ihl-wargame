import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { compactScenarioFile } from '../../../services/scenario/compact';

const MAX_PAYLOAD_BYTES = 5 * 1024 * 1024;
const MAX_NAME_LENGTH = 48;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g;

export interface ScenarioSummary {
    id: string;
    slotName: string;
    createdAt: string;
    updatedAt: string;
}

export interface SavedScenario extends ScenarioSummary {
    payload: Record<string, unknown>;
}

export class ScenarioConflictError extends Error {
    constructor(message = 'The scenario was changed by something else. Read it again and retry with the latest updatedAt value.') {
        super(message);
        this.name = 'ScenarioConflictError';
    }
}

const INDEX_FILE = '.ihl-index.json';

interface IndexEntry {
    file: string;
    slotName: string;
    createdAt: string;
}

type Index = Record<string, IndexEntry>;

/** Reads what is usable in the index. Files that it leaves out are found again in the folder. */
function parseIndex(text: string): Index {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') return {};
    return Object.fromEntries(Object.entries(parsed as Record<string, Partial<IndexEntry> | null>).filter(([, entry]) => (
        typeof entry?.file === 'string' && typeof entry.slotName === 'string' && typeof entry.createdAt === 'string'
    ))) as Index;
}

const toName = (name: string): string => (
    name.replace(CONTROL_CHARACTERS, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH).trimEnd()
);

const toFileStem = (name: string): string => (
    name
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        || 'scenario'
);

function toFileContent(payload: Record<string, unknown>): string {
    const content = JSON.stringify(compactScenarioFile(payload), null, 2);
    if (Buffer.byteLength(content) > MAX_PAYLOAD_BYTES) throw new Error('The scenario is larger than 5 MB.');
    return content;
}

/**
 * Keeps scenarios as plain JSON files in one folder.
 *
 * Each file has the same format as the app's own export, so it can be opened
 * with File > Import, and an exported file dropped into the folder shows up as
 * a scenario. A small index gives every file a stable id. The file's modified
 * time doubles as its version, so changes made elsewhere are detected.
 */
export class ScenarioStore {
    private queue: Promise<unknown> = Promise.resolve();

    constructor(private readonly directory: string) {}

    list(): Promise<ScenarioSummary[]> {
        return this.exclusive(() => this.readSummaries());
    }

    get(slotId: string): Promise<SavedScenario | null> {
        return this.exclusive(async () => {
            const index = await this.readIndex();
            const entry = Object.hasOwn(index, slotId) ? index[slotId] : undefined;
            if (!entry) return null;
            const payload = JSON.parse(await readFile(this.resolve(entry), 'utf8')) as Record<string, unknown>;
            return { ...await this.summarize(slotId, entry), payload };
        });
    }

    async find(input: { slotId?: string; slotName?: string }): Promise<SavedScenario> {
        let slotId = input.slotId;
        if (!slotId && input.slotName) {
            const wanted = toName(input.slotName).toLocaleLowerCase();
            slotId = (await this.list()).find((slot) => slot.slotName.toLocaleLowerCase() === wanted)?.id;
        }
        const slot = slotId ? await this.get(slotId) : null;
        if (!slot) throw new Error('Scenario not found. Use list_scenarios to see the available scenarios.');
        return slot;
    }

    create(slotName: string, payload: Record<string, unknown>): Promise<ScenarioSummary> {
        return this.exclusive(async () => {
            const index = await this.readIndex();
            const name = this.requireFreeName(index, slotName);
            const content = toFileContent(payload);
            const file = await this.reserveFile(toFileStem(name));

            const id = randomUUID();
            const entry: IndexEntry = { file, slotName: name, createdAt: new Date().toISOString() };
            try {
                await this.writeAtomically(this.resolve(entry), content, new Date());
            } catch (error) {
                await rm(this.resolve(entry), { force: true });
                throw error;
            }
            await this.writeIndex({ ...index, [id]: entry });
            return this.summarize(id, entry);
        });
    }

    rename(slotId: string, slotName: string, expectedUpdatedAt?: string): Promise<ScenarioSummary> {
        return this.exclusive(async () => {
            const index = await this.readIndex();
            const entry = await this.requireCurrent(index, slotId, expectedUpdatedAt);
            const renamed = { ...entry, slotName: this.requireFreeName(index, slotName, slotId) };
            await this.writeIndex({ ...index, [slotId]: renamed });
            return this.summarize(slotId, renamed);
        });
    }

    delete(slotId: string, expectedUpdatedAt?: string): Promise<ScenarioSummary> {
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

    update(input: {
        slotId: string;
        payload: Record<string, unknown>;
        expectedUpdatedAt: string;
        updatedAt?: string;
    }): Promise<ScenarioSummary> {
        return this.exclusive(async () => {
            const entry = await this.requireCurrent(await this.readIndex(), input.slotId, input.expectedUpdatedAt);
            await this.writeAtomically(this.resolve(entry), toFileContent(input.payload), new Date(input.updatedAt ?? Date.now()));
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

    private async readSummaries(): Promise<ScenarioSummary[]> {
        const summaries = await Promise.all(
            Object.entries(await this.readIndex()).map(([id, entry]) => this.summarize(id, entry)),
        );
        return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }

    private async summarize(id: string, entry: IndexEntry): Promise<ScenarioSummary> {
        const { mtimeMs } = await stat(this.resolve(entry));
        return {
            id,
            slotName: entry.slotName,
            createdAt: entry.createdAt,
            updatedAt: new Date(Math.round(mtimeMs)).toISOString(),
        };
    }

    /** Reads the index and brings it in line with the files that are actually there. */
    private async readIndex(): Promise<Index> {
        await mkdir(this.directory, { recursive: true });
        const stored = await readFile(path.join(this.directory, INDEX_FILE), 'utf8')
            .then(parseIndex)
            .catch(() => ({} as Index));
        const files = new Set(
            (await readdir(this.directory, { withFileTypes: true }))
                .filter((item) => item.isFile() && /\.json$/i.test(item.name) && !item.name.startsWith('.'))
                .map((item) => item.name),
        );

        const index: Index = {};
        for (const [id, entry] of Object.entries(stored)) {
            if (files.delete(entry.file)) index[id] = entry;
        }
        for (const file of files) {
            const stem = toName(path.parse(file).name) || 'Scenario';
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
        const name = toName(slotName);
        if (!name) throw new Error('A name is required.');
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
            throw new ScenarioConflictError();
        }
        return entry;
    }

    /** Makes an empty file under a name that nothing else has, also when another program does the same. */
    private async reserveFile(stem: string): Promise<string> {
        for (let suffix = 1; ; suffix += 1) {
            const file = suffix === 1 ? `${stem}.json` : `${stem}-${suffix}.json`;
            try {
                await writeFile(path.join(this.directory, file), '', { flag: 'wx' });
                return file;
            } catch (error) {
                if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
            }
        }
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
