#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '..');
const outputPath = resolve(projectRoot, 'public', 'build-info.json');

function nonEmpty(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function getEnvGitSha() {
    return (
        nonEmpty(process.env.NEXT_PUBLIC_BUILD_SHA) ||
        nonEmpty(process.env.BUILD_SHA) ||
        nonEmpty(process.env.GITHUB_SHA) ||
        nonEmpty(process.env.COMMIT_SHA) ||
        nonEmpty(process.env.SOURCE_COMMIT) ||
        nonEmpty(process.env.DOKPLOY_COMMIT_SHA)
    );
}

function normalizeGitSha(value) {
    const gitSha = nonEmpty(value);
    return gitSha && /^[0-9a-f]{12,40}$/i.test(gitSha) ? gitSha : null;
}

function safeGitRefPath(refPath) {
    const normalized = refPath.replace(/\\/g, '/').trim();
    if (!/^refs\/[A-Za-z0-9._/-]+$/.test(normalized) || normalized.includes('..')) {
        return null;
    }

    return normalized;
}

function readPackedRef(gitDir, refPath) {
    const packedRefsPath = resolve(gitDir, 'packed-refs');
    if (!existsSync(packedRefsPath)) {
        return null;
    }

    const packedRefs = readFileSync(packedRefsPath, 'utf8').split(/\r?\n/);
    for (const line of packedRefs) {
        if (!line || line.startsWith('#') || line.startsWith('^')) {
            continue;
        }

        const [sha, packedRefPath] = line.trim().split(/\s+/, 2);
        if (packedRefPath === refPath) {
            return normalizeGitSha(sha);
        }
    }

    return null;
}

function getGitMetadataSha() {
    const gitDir = resolve(projectRoot, '.git');
    const headPath = resolve(gitDir, 'HEAD');

    try {
        if (!existsSync(headPath)) {
            return null;
        }

        const head = readFileSync(headPath, 'utf8').trim();
        const detachedSha = normalizeGitSha(head);
        if (detachedSha) {
            return detachedSha;
        }

        const refMatch = /^ref:\s+(.+)$/.exec(head);
        if (!refMatch) {
            return null;
        }

        const refPath = safeGitRefPath(refMatch[1]);
        if (!refPath) {
            return null;
        }

        const looseRefPath = resolve(gitDir, ...refPath.split('/'));
        if (existsSync(looseRefPath)) {
            return normalizeGitSha(readFileSync(looseRefPath, 'utf8'));
        }

        return readPackedRef(gitDir, refPath);
    } catch {
        return null;
    }
}

function getLocalGitSha() {
    try {
        return execFileSync('git', ['rev-parse', 'HEAD'], {
            cwd: projectRoot,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
    } catch {
        return null;
    }
}

const gitSha = getEnvGitSha() || getGitMetadataSha() || getLocalGitSha();

const buildInfo = {
    gitSha,
    gitShaShort: gitSha ? gitSha.slice(0, 12) : null,
    buildTime: new Date().toISOString(),
};

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(`${outputPath}.tmp`, `${JSON.stringify(buildInfo, null, 2)}\n`);
renameSync(`${outputPath}.tmp`, outputPath);

if (gitSha) {
    console.log(`[write-build-info] Wrote build metadata for ${gitSha.slice(0, 12)}`);
} else {
    console.warn('[write-build-info] Wrote build metadata without a git SHA');
}
