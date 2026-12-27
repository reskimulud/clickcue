import { existsSync, globSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Keep limits in sync with docs/testing.md.
function limit(file) {
  if (file === 'AGENTS.md') return 5000;
  return file.endsWith('SKILL.md') ? 3000 : Infinity;
}

const files = globSync([
  '*.md',
  'docs/**/*.md',
  'apps/*/*.md',
  '.agents/**/*.md',
  '.github/*.md',
]).sort();
const prose = (file) => readFileSync(file, 'utf8').replace(/^```[\s\S]*?^```/gm, '');
const anchors = (file) =>
  [...prose(file).matchAll(/^#+ (.+)$/gm)].map(([, title]) =>
    title
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/\s/g, '-'),
  );
const errors = [];
let links = 0;
for (const file of files) {
  const max = limit(file);
  const size = statSync(file).size;
  if (size > max) errors.push([file, `has ${size} bytes (limit: ${max})`]);
  for (const [, link] of prose(file).matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:/i.test(link)) continue;
    links++;
    const [path, anchor] = link.split('#');
    const target = path ? join(dirname(file), decodeURIComponent(path)) : file;
    if (!existsSync(target)) errors.push([file, `links to missing ${link}`]);
    else if (anchor && target.endsWith('.md') && !anchors(target).includes(anchor))
      errors.push([file, `links to missing heading ${link}`]);
  }
}
for (const [file, message] of errors) {
  const prefix = process.env.GITHUB_ACTIONS ? `::error file=${file}::` : 'Error: ';
  console.error(`${prefix}${file} ${message}.`);
}
console.log(`Checked ${files.length} guides and ${links} links, ${errors.length} problems.`);
if (errors.length) process.exitCode = 1;
