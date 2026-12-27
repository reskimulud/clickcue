import { existsSync } from 'node:fs';

// npm writes this file when an install finishes.
if (!existsSync('node_modules/.package-lock.json')) {
  console.error('Dependencies are not installed. Run `npm ci` from the repository root first.');
  process.exitCode = 1;
}
