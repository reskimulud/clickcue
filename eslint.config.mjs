import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import prettier from 'eslint-config-prettier/flat';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores([
    '**/.next/**',
    '**/dist/**',
    '**/next-env.d.ts',
    '**/coverage/**',
    '**/playwright-report/**',
    '**/test-results/**',
  ]),
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    extends: nextVitals,
    settings: { next: { rootDir: 'apps/web/' } },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: tseslint.configs.recommended,
    rules: {
      complexity: ['warn', 25],
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    files: ['apps/*/src/**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  },
  // Report existing hydration and compiler diagnostics until the UI is split.
  // All other components use the strict Next.js defaults.
  {
    files: [
      'apps/web/src/app/page.tsx',
      'apps/web/src/components/StudioClient.tsx',
      'apps/web/src/components/tutorial/TutorialShell.tsx',
    ],
    rules: { 'react-hooks/set-state-in-effect': 'warn' },
  },
  {
    files: ['apps/web/src/components/StudioClient.tsx'],
    rules: { 'react-hooks/preserve-manual-memoization': 'warn' },
  },
  prettier,
);
