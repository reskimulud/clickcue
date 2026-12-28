import path from 'node:path';
import { buildSync } from 'esbuild';

/** Bundles a file from this folder for a page. */
export const bundle = (name: string) =>
  buildSync({
    entryPoints: [path.resolve(__dirname, name)],
    bundle: true,
    write: false,
    outdir: 'out',
    external: ['https://*', '/icon.svg'],
    define: { 'process.env.NODE_ENV': '"production"' },
  }).outputFiles.map(({ text }) => text);
