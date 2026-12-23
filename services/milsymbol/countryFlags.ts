/**
 * Country flag artwork for military symbols.
 *
 * The artwork is large and only a few symbols use it, so it is fetched the
 * first time a flag is drawn. The symbol is drawn without its flag until then;
 * subscribers are told when to draw it again.
 */
import { useSyncExternalStore } from 'react';

export type FlagDrawInstruction = Record<string, unknown>;
type FlagLibrary = Record<string, FlagDrawInstruction[] | undefined>;

let library: FlagLibrary | null = null;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

export const normalizeCountryFlagCode = (value: unknown): string => {
    const code = String(value || '').trim().toUpperCase();
    return code && code !== '00' && code !== 'NOT APPLICABLE' ? code : '';
};

export const loadCountryFlags = (): Promise<void> => {
    if (library) return Promise.resolve();
    pending ??= import('../countryFlagSymbols.json')
        .then((module) => {
            library = (module.default ?? module) as unknown as FlagLibrary;
            listeners.forEach((listener) => listener());
        })
        .catch((error: unknown) => {
            // Allow another attempt, for example after being offline.
            pending = null;
            console.warn('Country flags could not be loaded:', error);
        });
    return pending;
};

export const getCountryFlagDraw = (value: unknown): FlagDrawInstruction[] | undefined => {
    const code = normalizeCountryFlagCode(value);
    if (!code) return undefined;
    if (!library) {
        void loadCountryFlags();
        return undefined;
    }
    return library[code];
};

export const areCountryFlagsLoaded = (): boolean => library !== null;

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

/** Re-renders the caller once the flags have arrived. */
export const useCountryFlagsLoaded = (): boolean => useSyncExternalStore(subscribe, areCountryFlagsLoaded, () => false);
