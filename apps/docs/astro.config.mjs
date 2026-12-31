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

// Mỗi nhóm cấp 1 của `sidebar` là một mục trên thanh mục trên cùng; trang chỉ
// thấy sidebar của mục chứa nó (src/routeData.ts). Thư mục rỗng thì bỏ qua.
const dir = (label, directory, collapsed = false) =>
  has(directory)
    ? [{ label, collapsed, items: [{ autogenerate: { directory } }] }]
    : [];
const auto = (directory) =>
  has(directory) ? [{ autogenerate: { directory } }] : [];

export default defineConfig({
  site: SITE,
  base: BASE || '/',
  trailingSlash: 'always',
  // Chỉ có ảnh SVG, không cần sharp để tối ưu ảnh.
  image: { service: passthroughImageService() },
  integrations: [
    mermaid({ theme: 'neutral', autoTheme: true }),
    starlight({
      title: 'Tài liệu Classail',
      description:
        'Classail, nền tảng quiz cho lớp học của HCMUS: giới thiệu sản phẩm và toàn bộ tài liệu hệ thống (nghiệp vụ, kiến trúc, backend, vận hành, kiểm thử).',
      // Logo buồm bốn ô và favicon bản nhỏ, chép từ apps/web/public/brand (DESIGN.md §3d).
      logo: { src: './src/assets/logo-boat.svg', alt: 'Classail' },
      favicon: '/favicon.svg',
      head: [
        {
          tag: 'meta',
          attrs: { name: 'theme-color', content: '#0B5471' },
        },
      ],
      // Landing: dải biển có sóng và thuyền thay hero mặc định.
      components: {
        Hero: './src/components/Hero.astro',
        Header: './src/components/Header.astro',
      },
      // Chia mục: lọc sidebar và trang trước/sau theo mục đang đọc.
      routeMiddleware: './src/routeData.ts',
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
        {
          label: 'Bắt đầu',
          items: [
            { label: 'Giới thiệu repo', slug: 'getting-started' },
            'process/onboarding',
            'process/docker',
            {
              label: 'Quy trình làm việc',
              items: [
                'process/git-workflow',
                'process/bug-workflow',
                'process/github-setup',
                'process/agents',
                'process/confluence',
              ],
            },
          ],
        },
        {
          label: 'Nghiệp vụ',
          items: [
            ...dir('BRD', 'brd'),
            ...dir('SRS', 'srs'),
            ...dir('Tính năng', 'features'),
            ...dir('Kế hoạch', 'plan'),
            ...dir('Nghiên cứu', 'research'),
          ],
        },
        {
          label: 'System Design',
          items: [...auto('backend'), ...dir('Design pattern', 'patterns')],
        },
        {
          label: 'Architecture',
          items: [
            'architecture',
            'architecture/ban-do-mo-dun',
            'architecture/review-realtime-2026-12-25',
            ...dir('Ứng dụng', 'apps'),
            ...dir('Quyết định kiến trúc (ADR)', 'adr'),
          ],
        },
        { label: 'Kiểm thử', items: auto('testing') },
        {
          label: 'Vận hành',
          items: [
            'process/staging',
            'process/production',
            ...auto('operations'),
          ],
        },
        { label: 'Giao diện', items: auto('design') },
        { label: 'Mobile', items: auto('mobile') },
      ],
    }),
  ],
});
