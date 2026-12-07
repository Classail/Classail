// @ts-check
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import starlight from '@astrojs/starlight';
import { defineConfig, passthroughImageService } from 'astro/config';
import mermaid from 'astro-mermaid';
import { BASE, REPO_URL, SITE } from './site.config.mjs';

const contentDir = fileURLToPath(
  new URL('./src/content/docs/', import.meta.url),
);
const has = (dir) => existsSync(contentDir + dir);

// Chỉ hiện nhóm có nội dung (scripts/sync-docs.mjs chạy trước khi build).
const group = (label, items) => {
  const kept = items.filter((i) => has(i.items[0].autogenerate.directory));
  return kept.length ? [{ label, items: kept }] : [];
};
const dir = (label, directory, collapsed = false) => ({
  label,
  collapsed,
  items: [{ autogenerate: { directory } }],
});

export default defineConfig({
  site: SITE,
  base: BASE,
  trailingSlash: 'always',
  // Chỉ có ảnh SVG, không cần sharp để tối ưu ảnh.
  image: { service: passthroughImageService() },
  integrations: [
    mermaid({ theme: 'neutral', autoTheme: true }),
    starlight({
      title: 'Aquora Docs',
      description:
        'Tài liệu dự án Aquora (Intelligent Assessment Platform): yêu cầu, kiến trúc, thiết kế và quy trình.',
      defaultLocale: 'root',
      locales: { root: { label: 'Tiếng Việt', lang: 'vi' } },
      social: [{ icon: 'github', label: 'GitHub', href: REPO_URL }],
      customCss: [
        '@fontsource/be-vietnam-pro/400.css',
        '@fontsource/be-vietnam-pro/600.css',
        '@fontsource/be-vietnam-pro/700.css',
        './src/styles/custom.css',
      ],
      lastUpdated: false,
      sidebar: [
        { label: 'Bắt đầu', link: '/getting-started/' },
        ...group('Yêu cầu', [
          dir('BRD', 'brd'),
          dir('SRS', 'srs'),
          dir('Tính năng', 'features'),
        ]),
        ...group('Kỹ thuật', [
          dir('Kiến trúc', 'architecture'),
          dir('Design pattern', 'patterns'),
          dir('Backend', 'backend'),
          dir('ADR', 'adr', true),
          dir('Nghiên cứu', 'research'),
        ]),
        ...group('Thiết kế', [dir('Design', 'design')]),
        ...group('Kiểm thử', [dir('Kiểm thử', 'testing')]),
        ...group('Vận hành', [dir('Vận hành', 'operations')]),
        ...group('Quy trình', [dir('Quy trình', 'process')]),
      ],
    }),
  ],
});
