import baseConfig from '../../eslint.config.mjs';

export default [
  ...baseConfig,
  {
    // .astro/: kiểu do Astro sinh; src/content/docs/: nội dung sinh bởi scripts/sync-docs.mjs
    ignores: ['.astro/**', 'src/content/docs/**'],
  },
];
