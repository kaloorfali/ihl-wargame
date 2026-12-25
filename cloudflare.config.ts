import { bindings, defineConfig, defineWorker, exports } from 'cf/config';

export default defineConfig({
    worker: defineWorker({
        name: 'ihl-wargame',
        entrypoint: './cloudflare/worker.ts',
        compatibilityDate: '2026-12-01',
        assets: {
            htmlHandling: 'none',
            notFoundHandling: 'none',
            runWorkerFirst: ['/*', '!/_next/static/*', '!/*/_next/static/*'],
        },
        env: {
            ASSETS: bindings.assets(),
            /** How many presentations one address can start. A whole school can share one. */
            NEW_PRESENTATIONS: bindings.rateLimit({ namespace: '1001', simple: { limit: 60, period: 60 } }),
        },
        exports: { PresentationRoom: exports.durableObject({ storage: 'sqlite' }) },
    }),
});
