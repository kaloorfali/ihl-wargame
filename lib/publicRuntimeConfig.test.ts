import { describe, expect, it } from 'vitest';
import {
  getServerPublicRuntimeConfig,
  isPublicSupabaseConfigured,
  normalizeConfigValue,
  resolvePublicSupabaseConfig,
  serializePublicRuntimeConfig,
} from './publicRuntimeConfig';

describe('public runtime config', () => {
  it('uses runtime Supabase config when build-time public env is empty', () => {
    const config = resolvePublicSupabaseConfig({
      buildConfig: {
        supabaseUrl: '',
        supabaseAnonKey: '',
      },
      runtimeConfig: {
        supabaseUrl: 'https://supabase.example.org',
        supabaseAnonKey: 'anon-key',
      },
    });

    expect(config).toEqual({
      supabaseUrl: 'https://supabase.example.org',
      supabaseAnonKey: 'anon-key',
    });
    expect(isPublicSupabaseConfigured(config)).toBe(true);
  });

  it('falls back to build-time config when runtime values are blank', () => {
    const config = resolvePublicSupabaseConfig({
      buildConfig: {
        supabaseUrl: 'https://project.supabase.co',
        supabaseAnonKey: 'anon-key',
      },
      runtimeConfig: {
        supabaseUrl: '  ',
        supabaseAnonKey: '',
      },
    });

    expect(config).toEqual({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'anon-key',
    });
  });

  it('reads public Supabase values from dynamic server env access', () => {
    const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const previousAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://supabase.example.org';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';

    try {
      expect(getServerPublicRuntimeConfig()).toEqual({
        supabaseUrl: 'https://supabase.example.org',
        supabaseAnonKey: 'anon-key',
      });
    } finally {
      if (previousUrl === undefined) {
        delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      } else {
        process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
      }
      if (previousAnonKey === undefined) {
        delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      } else {
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = previousAnonKey;
      }
    }
  });

  it('escapes serialized config for an inline script context', () => {
    const serialized = serializePublicRuntimeConfig({
      supabaseUrl: 'https://example.com/<script>',
      supabaseAnonKey: 'a&b',
    });

    expect(serialized).toContain('\\u003cscript\\u003e');
    expect(serialized).toContain('a\\u0026b');
  });

  it('normalizes quoted environment values', () => {
    expect(normalizeConfigValue(' "https://supabase.example.org" ')).toBe(
      'https://supabase.example.org'
    );
    expect(normalizeConfigValue(" 'anon-key' ")).toBe('anon-key');
  });
});
