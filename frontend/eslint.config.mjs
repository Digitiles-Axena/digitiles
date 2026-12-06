import { dirname } from 'path';
import { fileURLToPath } from 'url';
import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

export default [
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'public/mockServiceWorker.js',
      'design/**',
      'playwright-report/**',
      '.open-next/**',
      '.wrangler/**',
    ],
  },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    rules: {
      // Components must call the API through src/services only.
      'no-restricted-globals': [
        'error',
        {
          name: 'localStorage',
          message:
            'Never store tokens or personal data in localStorage. Use src/lib/storage.ts for demo-only state.',
        },
      ],
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  { files: ['src/lib/storage.ts', 'tests/**'], rules: { 'no-restricted-globals': 'off' } },
];
