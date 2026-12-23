import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface BuildInfo {
  gitSha: string | null;
  gitShaShort: string | null;
  buildTime: string | null;
  source: 'file' | 'env' | 'none';
}

interface BuildInfoFile {
  gitSha?: unknown;
  buildTime?: unknown;
}

const BUILD_INFO_PATH = join(process.cwd(), 'public', 'build-info.json');

function asNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function getEnvGitSha(env: Partial<NodeJS.ProcessEnv>): string | null {
  return (
    asNonEmptyString(env.NEXT_PUBLIC_BUILD_SHA) ||
    asNonEmptyString(env.BUILD_SHA) ||
    asNonEmptyString(env.GITHUB_SHA) ||
    asNonEmptyString(env.COMMIT_SHA) ||
    asNonEmptyString(env.SOURCE_COMMIT) ||
    asNonEmptyString(env.DOKPLOY_COMMIT_SHA)
  );
}

export function readBuildInfo(
  filePath: string = BUILD_INFO_PATH,
  env: Partial<NodeJS.ProcessEnv> = process.env
): BuildInfo {
  let fileInfo: BuildInfoFile | null = null;

  try {
    if (existsSync(filePath)) {
      fileInfo = JSON.parse(readFileSync(filePath, 'utf8')) as BuildInfoFile;
    }
  } catch {
    fileInfo = null;
  }

  const fileGitSha = asNonEmptyString(fileInfo?.gitSha);
  const envGitSha = getEnvGitSha(env);
  const gitSha = fileGitSha || envGitSha;

  return {
    gitSha,
    gitShaShort: gitSha ? gitSha.slice(0, 12) : null,
    buildTime: asNonEmptyString(fileInfo?.buildTime),
    source: fileGitSha ? 'file' : envGitSha ? 'env' : 'none',
  };
}
