import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readBuildInfo } from './buildInfo';

const tempDirs: string[] = [];

function tempFile(contents: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'ihl-build-info-'));
  tempDirs.push(dir);
  const filePath = join(dir, 'build-info.json');
  writeFileSync(filePath, contents);
  return filePath;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { force: true, recursive: true });
    }
  }
});

describe('readBuildInfo', () => {
  it('reads git metadata from the generated build info file', () => {
    const filePath = tempFile(JSON.stringify({
      gitSha: '52528f6e7128b58d58c53a29c5da24931a614c5a',
      buildTime: '2026-05-02T10:00:00.000Z',
    }));

    expect(readBuildInfo(filePath, {})).toEqual({
      gitSha: '52528f6e7128b58d58c53a29c5da24931a614c5a',
      gitShaShort: '52528f6e7128',
      buildTime: '2026-05-02T10:00:00.000Z',
      source: 'file',
    });
  });

  it('falls back to deployment environment metadata when the file is missing', () => {
    expect(readBuildInfo('missing.json', {
      GITHUB_SHA: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    })).toEqual({
      gitSha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      gitShaShort: 'aaaaaaaaaaaa',
      buildTime: null,
      source: 'env',
    });
  });
});
