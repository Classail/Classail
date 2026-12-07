import nx from '@nx/eslint-plugin';
import reactHooks from 'eslint-plugin-react-hooks';
import baseConfig from '../../../eslint.config.mjs';

// Cùng bộ luật với apps/web (thiếu luật riêng của Next.js vì lib không phải app Next).
export default [
  ...nx.configs['flat/react-typescript'],
  ...baseConfig,
  {
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    ignores: ['**/out-tsc'],
  },
];
