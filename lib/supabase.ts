import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { safeSessionStorage, safeLocalStorage } from '../utils/browserGuards';
import type { Database } from './database.types';
import {
  getBrowserPublicRuntimeConfig,
  getServerPublicRuntimeConfig,
  isPublicSupabaseConfigured,
  resolvePublicSupabaseConfig,
} from './publicRuntimeConfig';

/**
 * Supabase Client Configuration
 *
 * Uses NEXT_PUBLIC_ prefixed environment variables for client-side access,
 * with a runtime config script fallback for hosts where public
 * values may be available to the server after the client bundle is built.
 * These are safe to expose - Supabase anon key is designed to be public,
 * with Row Level Security (RLS) enforcing data access rules.
 *
 * Server-side operations (API routes) should use SUPABASE_SERVICE_ROLE_KEY
 * which is never exposed to the client.
 */

// Keep direct NEXT_PUBLIC_* access for normal Next.js builds, then prefer the
// runtime script value when it exists.
const buildSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const buildSupabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
const runtimeSupabaseConfig =
  typeof window !== 'undefined' ? getBrowserPublicRuntimeConfig() : getServerPublicRuntimeConfig();
const publicSupabaseConfig = resolvePublicSupabaseConfig({
  buildConfig: {
    supabaseUrl: buildSupabaseUrl,
    supabaseAnonKey: buildSupabaseAnonKey,
  },
  runtimeConfig: runtimeSupabaseConfig,
});
const { supabaseUrl, supabaseAnonKey } = publicSupabaseConfig;
// Storage preference key for "Keep me logged in" feature
const REMEMBER_ME_KEY = 'ihl-remember-me';

// Track whether Supabase is properly configured
export const isSupabaseConfigured = isPublicSupabaseConfigured(publicSupabaseConfig);

/**
 * Check if user previously chose "remember me"
 */
export const getRememberMePreference = (): boolean => {
  if (typeof window === 'undefined') return false;
  return safeLocalStorage.getItem(REMEMBER_ME_KEY) === 'true';
};

/**
 * Set the "remember me" preference
 */
export const setRememberMePreference = (remember: boolean): void => {
  if (typeof window === 'undefined') return;
  if (remember) {
    safeLocalStorage.setItem(REMEMBER_ME_KEY, 'true');
  } else {
    safeLocalStorage.removeItem(REMEMBER_ME_KEY);
  }
};

/**
 * Clear the "remember me" preference (called on sign out)
 */
export const clearRememberMePreference = (): void => {
  if (typeof window === 'undefined') return;
  safeLocalStorage.removeItem(REMEMBER_ME_KEY);
};

type StorageAdapter = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function getStoragePair(useLocalStorage?: boolean): { primary: StorageAdapter; secondary: StorageAdapter } {
  const shouldUseLocalStorage =
    typeof useLocalStorage === 'boolean' ? useLocalStorage : getRememberMePreference();

  return shouldUseLocalStorage
    ? { primary: safeLocalStorage, secondary: safeSessionStorage }
    : { primary: safeSessionStorage, secondary: safeLocalStorage };
}

/**
 * Create a storage adapter for Supabase auth persistence.
 *
 * When no explicit storage mode is provided, the adapter follows the current
 * remember-me preference at call time and mirrors removals across both browser
 * stores so the singleton client can safely handle either persistence mode.
 */
const createStorageAdapter = (useLocalStorage?: boolean) => {
  return {
    getItem: (key: string) => {
      const { primary, secondary } = getStoragePair(useLocalStorage);
      return primary.getItem(key) ?? secondary.getItem(key);
    },
    setItem: (key: string, value: string) => {
      const { primary, secondary } = getStoragePair(useLocalStorage);
      primary.setItem(key, value);
      secondary.removeItem(key);
    },
    removeItem: (key: string) => {
      safeLocalStorage.removeItem(key);
      safeSessionStorage.removeItem(key);
    },
  };
};

/**
 * Create a Supabase client.
 *
 * If `useLocalStorage` is omitted, auth persistence follows the current
 * remember-me preference through a single shared client instance.
 */
export const createSupabaseClient = (useLocalStorage?: boolean): SupabaseClient<Database> => {
  return createClient<Database>(
    supabaseUrl || 'https://placeholder.supabase.co',
    supabaseAnonKey || 'placeholder-anon-key',
    {
      auth: {
        autoRefreshToken: isSupabaseConfigured,
        persistSession: isSupabaseConfigured,
        detectSessionInUrl: isSupabaseConfigured,
        storageKey: 'ihl-wargame-auth',
        storage: typeof window !== 'undefined' ? createStorageAdapter(useLocalStorage) : undefined,
      },
      realtime: {
        // Version 2 needs a recent Realtime server, which a self-hosted Supabase may not have.
        vsn: '1.0.0',
        params: {
          // The presenter host streams pointer, camera, cursor, and state events
          // concurrently; 10/s throttles them into visible lag. Viewer sends are
          // already feature-throttled (cursor intervals, edit batching).
          eventsPerSecond: 30,
        },
        heartbeatIntervalMs: 15000,
        reconnectAfterMs: (tries: number) =>
          Math.min(1000 * Math.pow(2, tries), 30000),
      },
    }
  );
};

if (typeof window !== 'undefined') {
  if (!isSupabaseConfigured) {
    // Production: log as error for visibility
    const logLevel = process.env.NODE_ENV === 'production' ? console.error : console.warn;
    logLevel(
      '[Supabase] Environment variables not configured or invalid. ' +
        'Set NEXT_PUBLIC_SUPABASE_URL (must be a valid Supabase URL) and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local. ' +
        'Cloud features (save/load, sharing, auth) will be disabled.'
    );
  }
}

// Create Supabase client
// When not configured, create a minimal client that will fail gracefully
// The shared client follows the active remember-me preference at runtime.
export const supabase = createSupabaseClient();

/**
 * Get the current user's session token for API calls.
 * Returns null if not authenticated.
 */
export async function getSessionToken(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

// Re-export database types for use in the application
export type { Database } from './database.types';
