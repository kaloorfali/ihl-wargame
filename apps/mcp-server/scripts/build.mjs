import * as esbuild from 'esbuild';

await esbuild.build({
  // index: hosted service over HTTP. local: runs on your own computer over stdio.
  entryPoints: ['apps/mcp-server/src/index.ts', 'apps/mcp-server/src/local.ts'],
  outdir: 'apps/mcp-server/dist',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  legalComments: 'none',
  logLevel: 'info',
});
