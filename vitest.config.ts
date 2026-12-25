import path from 'path';
import { defineConfig } from 'vitest/config';

const fromRoot = (folder: string) => path.resolve(import.meta.dirname, folder);

export default defineConfig({
    test: {
        globals: true,
        // Slow computers need more than the default five seconds for the first render.
        testTimeout: 20_000,
        setupFiles: ['./test/setup.ts'],
        exclude: ['node_modules', '.next', '.cloudflare', '.vinext', 'e2e/**'],
        // Starting a simulated browser takes most of the time, so only component
        // tests get one. A .test.ts file that needs it says so on its first line:
        // @vitest-environment jsdom
        projects: [
            { extends: true, test: { name: 'logic', environment: 'node', include: ['**/*.test.ts'] } },
            { extends: true, test: { name: 'components', environment: 'jsdom', include: ['**/*.test.tsx'] } },
        ],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'json', 'html'],
            exclude: ['node_modules/', 'test/', '**/*.d.ts', '**/*.config.*', '**/index.tsx'],
        },
    },
    resolve: {
        alias: {
            '@': fromRoot('.'),
            '@components': fromRoot('./components'),
            '@hooks': fromRoot('./hooks'),
            '@contexts': fromRoot('./contexts'),
            '@services': fromRoot('./services'),
            '@utils': fromRoot('./utils'),
            '@config': fromRoot('./config'),
        },
    },
});
