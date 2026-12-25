/** Only for the Cloudflare edition (`npm run cloudflare:build`). Everything else is built by Next.js. */
import { cloudflare } from '@cloudflare/vite-plugin';
import vinext from 'vinext';
import { defineConfig, type Plugin } from 'vite';
import { getContentFiles } from './lib/contentFiles';

// The browser then holds its presentation over a WebSocket, which is what cloudflare/ answers.
process.env.NEXT_PUBLIC_PRESENTER_SOCKET = '1';

/** There is no disk to read from on Cloudflare, so the texts become part of the program. */
const contentInBundle = (): Plugin => ({
    name: 'content-in-bundle',
    enforce: 'pre',
    load(id) {
        if (!/[\\/]lib[\\/]contentFiles\.ts$/.test(id)) return null;
        return `const files = ${JSON.stringify(getContentFiles())};\nexport const getContentFiles = () => files;`;
    },
});

export default defineConfig({
    plugins: [
        contentInBundle(),
        vinext(),
        cloudflare({ viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] } }),
    ],
});
