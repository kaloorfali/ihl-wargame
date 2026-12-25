// Flat ESLint config for Next.js + TypeScript
import nextConfig from 'eslint-config-next';
import tsPlugin from '@typescript-eslint/eslint-plugin';

export default [
  {
    ignores: [
      '.next/**',
      '.cloudflare/**',
      '.vinext/**',
      'coverage/**',
      'dist/**',
      '**/dist/**',
      'node_modules/**',
      'out/**',
    ],
  },
  ...nextConfig,
  {
    plugins: {
      '@typescript-eslint': tsPlugin,
    },
    rules: {
      '@typescript-eslint/no-unused-vars': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
      'react/no-unescaped-entities': 'off',
      'react/no-unstable-nested-components': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/static-components': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
      'react/display-name': 'off',
    },
  },
];
