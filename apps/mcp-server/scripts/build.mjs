import * as esbuild from 'esbuild';

await esbuild.build({
  entryPoints: ['apps/mcp-server/src/local.ts'],
  outdir: 'apps/mcp-server/dist',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  legalComments: 'none',
  logLevel: 'info',
});
