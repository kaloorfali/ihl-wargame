#!/usr/bin/env node

/**
 * Security Script: Check for Hardcoded Secrets
 *
 * Scans source files for potential hardcoded secrets that should not be committed.
 * Run this before committing code or as part of the CI pipeline.
 *
 * Usage: node scripts/check-secrets.js
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Patterns to detect potential secrets
const SECRET_PATTERNS = [
    { name: 'Google API Key', regex: /['"]AIza[A-Za-z0-9_-]{35}['"]/ },
    { name: 'JWT Token', regex: /['"]eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+['"]/ },
    { name: 'OpenAI API Key', regex: /(?:^|[^A-Za-z0-9_-])sk-[A-Za-z0-9]{32,}/ },
    { name: 'OpenRouter API Key', regex: /(?:^|[^A-Za-z0-9_-])sk-or-v1-[A-Za-z0-9._-]+/ },
    { name: 'Anthropic API Key', regex: /['"]sk-ant-[A-Za-z0-9-]+['"]/ },
    { name: 'Resend API Key', regex: /['"]re_[A-Za-z0-9_-]{24,}['"]/ },
    { name: 'Private Key Header', regex: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
    { name: 'AWS Access Key', regex: /['"]AKIA[0-9A-Z]{16}['"]/ },
    { name: 'Generic Secret Assignment', regex: /(?:password|secret|token|apikey|api_key)\s*[:=]\s*['"][^'"]{16,}['"]/ },
    { name: 'Supabase Anon Key in Code', regex: /supabaseAnonKey\s*[:=]\s*['"]eyJ[^'"]+['"]/ },
    { name: 'Hardcoded Bearer Token', regex: /['"]Bearer\s+[A-Za-z0-9._-]+['"]/ },
];

// Directories to scan
const SCAN_DIRS = [
    '.github',
    'app',
    'components',
    'config',
    'contexts',
    'hooks',
    'lib',
    'scripts',
    'services',
    'supabase/functions',
    'supabase/migrations',
    'utils',
];

// File extensions to scan
const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.sql', '.yml', '.yaml'];

// Files to explicitly check in root
const ROOT_FILES = ['.env.example', 'next.config.js', 'Dockerfile', 'nixpacks.toml'];

// Files/patterns to ignore
const IGNORE_PATTERNS = [
    /node_modules/,
    /\.test\./,
    /\.spec\./,
    /check-secrets\.js$/,
    /supabase[\\/]functions[\\/]_shared[\\/]fixtures/,
    /validation\.ts$/,  // Allow schemas with regex patterns
];

let issues = [];

function redactSecretContent(content) {
    return content
        .replace(/sk-or-v1-[A-Za-z0-9._-]+/g, '[REDACTED_OPENROUTER_KEY]')
        .replace(/sk-[A-Za-z0-9]{32,}/g, '[REDACTED_OPENAI_KEY]')
        .replace(/sk-ant-[A-Za-z0-9-]+/g, '[REDACTED_ANTHROPIC_KEY]')
        .replace(/re_[A-Za-z0-9_-]{24,}/g, '[REDACTED_RESEND_KEY]')
        .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
        .replace(/eyJ[A-Za-z0-9._-]{80,}/g, '[REDACTED_TOKEN]');
}

function shouldIgnore(filePath) {
    return IGNORE_PATTERNS.some(pattern => pattern.test(filePath));
}

function scanFile(filePath) {
    if (shouldIgnore(filePath)) return;

    let content;
    try {
        content = fs.readFileSync(filePath, 'utf8');
    } catch {
        return; // Skip unreadable files
    }

    const lines = content.split('\n');
    const relativePath = path.relative(ROOT_DIR, filePath);

    lines.forEach((line, idx) => {
        // Skip comment lines
        const trimmedLine = line.trim();
        if (
            trimmedLine.startsWith('//') ||
            trimmedLine.startsWith('*') ||
            trimmedLine.startsWith('#') ||
            trimmedLine.startsWith('--')
        ) return;

        SECRET_PATTERNS.forEach(({ name, regex }) => {
            if (regex.test(line)) {
                // Exclude false positives in test files and type definitions
                if (line.includes('expect(') || line.includes('.test(')) return;

                issues.push({
                    file: relativePath,
                    line: idx + 1,
                    type: name,
                    content: redactSecretContent(line.trim()).substring(0, 100),
                });
            }
        });
    });
}

function scanDirectory(dirPath) {
    if (!fs.existsSync(dirPath)) return;

    const entries = fs.readdirSync(dirPath, { withFileTypes: true });

    for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);

        if (shouldIgnore(fullPath)) continue;

        if (entry.isDirectory()) {
            scanDirectory(fullPath);
        } else if (entry.isFile() && EXTENSIONS.some(ext => entry.name.endsWith(ext))) {
            scanFile(fullPath);
        }
    }
}

// Main execution
console.log('\n  Scanning for hardcoded secrets...\n');

// Scan directories
SCAN_DIRS.forEach(dir => {
    const fullPath = path.join(ROOT_DIR, dir);
    scanDirectory(fullPath);
});

// Scan root files
ROOT_FILES.forEach(file => {
    const fullPath = path.join(ROOT_DIR, file);
    if (fs.existsSync(fullPath)) {
        scanFile(fullPath);
    }
});

// Report results
if (issues.length > 0) {
    console.error('  SECURITY ISSUES FOUND:\n');
    issues.forEach(({ file, line, type, content }) => {
        console.error(`  [${type}]`);
        console.error(`    File: ${file}:${line}`);
        console.error(`    Content: ${content}...\n`);
    });
    console.error(`\n  Total: ${issues.length} potential secret(s) detected.\n`);
    console.error('  Please remove hardcoded secrets and use environment variables instead.\n');
    process.exit(1);
} else {
    console.log('  No hardcoded secrets detected.\n');
    process.exit(0);
}
