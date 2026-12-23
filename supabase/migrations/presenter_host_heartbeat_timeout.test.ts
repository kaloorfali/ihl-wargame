import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const migrationPath = join(
  dirname(fileURLToPath(import.meta.url)),
  '20260509120000_presenter_host_heartbeat_timeout.sql'
);

const migrationSql = readFileSync(migrationPath, 'utf8');

describe('presenter host heartbeat timeout migration', () => {
  it('adds durable host timeout columns and closure reasons', () => {
    expect(migrationSql).toContain('host_last_seen_at TIMESTAMPTZ DEFAULT NOW()');
    expect(migrationSql).toContain('host_grace_started_at TIMESTAMPTZ DEFAULT NULL');
    expect(migrationSql).toContain('closed_reason TEXT DEFAULT NULL');
  });

  it('records host heartbeat and clears grace state', () => {
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.record_presenter_host_heartbeat');
    expect(migrationSql).toContain('host_last_seen_at = NOW()');
    expect(migrationSql).toContain('host_grace_started_at = NULL');
    expect(migrationSql).toContain("expires_at = NOW() + INTERVAL '7 days'");
  });

  it('lets viewers trigger only time-gated timeout expiry', () => {
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.expire_presenter_host_timeout');
    expect(migrationSql).toContain("COALESCE(host_last_seen_at, created_at) <= NOW() - INTERVAL '30 minutes'");
    expect(migrationSql).toContain('GRANT EXECUTE ON FUNCTION public.expire_presenter_host_timeout(TEXT) TO anon, authenticated');
  });
});
