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
      title: 'Tài liệu Aquora',
      description:
        'Aquora, nền tảng quiz cho lớp học của HCMUS: giới thiệu sản phẩm và toàn bộ tài liệu hệ thống (nghiệp vụ, kiến trúc, backend, vận hành, kiểm thử).',
      // Logo thuyền gấp phẳng và favicon bản nhỏ, chép từ apps/web/public/brand (DESIGN.md §3d).
      logo: { src: './src/assets/logo-boat.svg', alt: 'Aquora' },
      favicon: '/favicon.svg',
      head: [
        {
          tag: 'meta',
          attrs: { name: 'theme-color', content: '#0B5471' },
        },
      ],
      // Landing: dải biển có sóng và thuyền thay hero mặc định.
      components: { Hero: './src/components/Hero.astro' },
      defaultLocale: 'root',
      locales: { root: { label: 'Tiếng Việt', lang: 'vi' } },
      social: [{ icon: 'github', label: 'GitHub', href: REPO_URL }],
      customCss: [
        '@fontsource/be-vietnam-pro/400.css',
        '@fontsource/be-vietnam-pro/400-italic.css',
        '@fontsource/be-vietnam-pro/500.css',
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
          dir('Ứng dụng', 'apps'),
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
