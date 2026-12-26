import { globSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';

// Keep limits in sync with docs/testing.md.
function limit(file) {
  const name = basename(file);
  if (/\.(test|spec)\.ts$/.test(name)) return 450;
  if (name.endsWith('.css')) return 350;
  if (['layout.tsx', 'page.tsx'].includes(name)) return 250;
  if (name.endsWith('.tsx')) return 300;
  if (name.endsWith('.service.ts') || name === 'audio.ts') return 400;
  return 250;
}

const files = globSync('apps/*/{src,tests,e2e}/**/*.{css,ts,tsx}', {
  exclude: ['**/*.d.ts'],
});
let violations = 0;
for (const file of files.sort()) {
  const lines = readFileSync(file, 'utf8').trimEnd().split('\n').length;
  const max = limit(file);
  if (lines <= max) continue;
  violations++;
  const prefix = process.env.GITHUB_ACTIONS ? `::error file=${file}::` : 'Error: ';
  console.error(`${prefix}${file} has ${lines} lines (limit: ${max}).`);
}
console.log(`Checked ${files.length} files, ${violations} size violations.`);
if (violations) process.exitCode = 1;
