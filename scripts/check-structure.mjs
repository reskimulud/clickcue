import { globSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';

// Report long files before the component split. Content catalogs are data.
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
  exclude: ['**/content/**', '**/i18n.ts', '**/*.d.ts'],
});
let warnings = 0;
for (const file of files.sort()) {
  const lines = readFileSync(file, 'utf8').trimEnd().split('\n').length;
  const max = limit(file);
  if (lines <= max) continue;
  warnings++;
  const prefix = process.env.GITHUB_ACTIONS ? `::warning file=${file}::` : 'Review: ';
  console.warn(`${prefix}${file} has ${lines} lines (guideline: ${max}).`);
}
console.log(`Checked ${files.length} files, ${warnings} size warnings.`);
