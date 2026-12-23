import {
  getServerPublicRuntimeConfig,
  serializePublicRuntimeConfig,
} from '../../lib/publicRuntimeConfig';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export function GET() {
  const config = getServerPublicRuntimeConfig();
  const body = `window.__IHL_PUBLIC_CONFIG__=${serializePublicRuntimeConfig(config)};`;

  return new Response(body, {
    headers: {
      'Cache-Control': 'no-store, max-age=0',
      'Content-Type': 'application/javascript; charset=utf-8',
    },
  });
}
