import { describe, expect, it } from 'vitest';
import { GET } from './public-runtime-config.js/route';

describe('public runtime config route', () => {
  it('serves runtime Supabase config as a no-store script', async () => {
    const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const previousAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const previousServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://supabase.example.org';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'server-only-service-role-secret';

    try {
      const response = GET();
      const body = await response.text();

      expect(response.headers.get('Cache-Control')).toBe('no-store, max-age=0');
      expect(response.headers.get('Content-Type')).toBe('application/javascript; charset=utf-8');
      expect(body).toContain('window.__IHL_PUBLIC_CONFIG__=');
      expect(body).toContain('https://supabase.example.org');
      expect(body).toContain('anon-key');
      expect(body).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
      expect(body).not.toContain('server-only-service-role-secret');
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
      if (previousServiceRoleKey === undefined) {
        delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      } else {
        process.env.SUPABASE_SERVICE_ROLE_KEY = previousServiceRoleKey;
      }
    }
  });
});
