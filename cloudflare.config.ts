import { bindings, defineConfig, defineWorker, exports } from 'cf/config';

const address = process.env.NEXT_PUBLIC_APP_URL ?? '';
/** The address on workers.dev goes around the protection of your own domain, so it is on only without one. */
const hasOwnDomain = address !== '' && !new URL(address).hostname.endsWith('.workers.dev');
/** Files that anyone may have as they are. They are sent without starting the Worker, which has a daily limit. */
const PLAIN_FILES = ['png', 'svg', 'ico', 'geojson'];

export default defineConfig({
    worker: defineWorker({
        name: 'ihl-wargame',
        entrypoint: './cloudflare/worker.ts',
        compatibilityDate: '2026-12-01',
        workersDev: !hasOwnDomain,
        assets: {
            htmlHandling: 'none',
            notFoundHandling: 'none',
            runWorkerFirst: ['/*', '!/_next/static/*', '!/*/_next/static/*', ...PLAIN_FILES.map((type) => `!/*.${type}` as const)],
        },
        env: {
            ASSETS: bindings.assets(),
            /** How many presentations one address can start. A whole school can share one. */
            NEW_PRESENTATIONS: bindings.rateLimit({ namespace: '1001', simple: { limit: 60, period: 60 } }),
        },
        exports: { PresentationRoom: exports.durableObject({ storage: 'sqlite' }) },
    }),
});
