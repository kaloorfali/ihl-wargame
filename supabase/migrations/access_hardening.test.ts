import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const read = (file: string) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), file), 'utf8');

const channels = read('20261225100000_private_presenter_channels.sql');
const aiKeys = read('20261225110000_remove_ai_key_storage.sql');
const access = read('20261225120000_close_direct_access.sql');

describe('access hardening migrations', () => {
  it('never lets clients read the realtime token from the table', () => {
    expect(channels).toContain('REVOKE ALL ON public.presenter_channels FROM PUBLIC, anon, authenticated');
    const readable = channels.match(/GRANT SELECT \(([^)]+)\)/)?.[1];
    expect(readable).toBeDefined();
    expect(readable).not.toMatch(/token|password/);
  });

  it('gives the token only to the host, or after the password', () => {
    expect(channels).toContain('REVOKE ALL ON FUNCTION public.get_presenter_realtime_token(TEXT) FROM PUBLIC, anon');
    const join = channels.slice(channels.indexOf('FUNCTION public.join_presenter_channel'));
    expect(join.indexOf("'Invalid password'")).toBeLessThan(join.indexOf('v_channel.realtime_token'));
  });

  it('fixes the search path of every security definer function', () => {
    for (const sql of [channels, access]) {
      const code = sql.replace(/--.*$/gm, '');
      for (const definition of code.split(/CREATE OR REPLACE FUNCTION|CREATE FUNCTION/).slice(1)) {
        const header = definition.split('$$')[0];
        if (/SECURITY DEFINER/.test(header)) expect(header).toMatch(/SET search_path/i);
      }
    }
  });

  it('can run again and on a database that has drifted', () => {
    for (const sql of [channels, aiKeys, access]) {
      const code = sql.replace(/--.*$/gm, '');
      expect(code).not.toMatch(/DROP (TABLE|POLICY|FUNCTION) (?!IF EXISTS|%)/);
      expect(code).not.toMatch(/ADD COLUMN (?!IF NOT EXISTS)/);
    }
  });

  it('closes direct writes to cloud saves and removes the log of guests', () => {
    expect(access).toContain('REVOKE ALL ON public.cloud_save_slots FROM PUBLIC, anon, authenticated');
    expect(access).toMatch(/DROP TABLE IF EXISTS public\.guest_usage/);
  });
});
