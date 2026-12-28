import type { Metadata, Viewport } from 'next';
import { pageTitles } from '@/lib/i18n/messages/page-titles';
import { Providers } from '@/components/Providers';
import { SEASON_BOOT_SCRIPT } from '@classail/web-core/season';
import { THEME_BOOT_SCRIPT } from '@classail/web-core/theme';
// Be Vietnam Pro cho tiêu đề và nội dung; Bricolage Grotesque chỉ cho số lớn (PIN, timer, điểm, hạng) và chữ cái A–D
// (DESIGN.md §3). Font đóng gói qua Fontsource (có bộ chữ tiếng Việt) để build không cần tải Google Fonts.
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource-variable/bricolage-grotesque';
import '@/styles/globals.css';

// Máy chủ chưa biết ngôn ngữ người dùng: giữ tiếng Việt. DocumentTitle đổi theo ngôn ngữ khi trình duyệt đã gắn.
export const metadata: Metadata = {
  title: { default: pageTitles.vi.site, template: '%s · Classail' },
  description: pageTitles.vi.description,
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#FFFCF5',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // suppressHydrationWarning: script đầu trang đặt data-theme (RB-97, lib/theme.ts) và data-season (nền bốn mùa,
    // web-core/season.ts) trước khi React gắn.
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: THEME_BOOT_SCRIPT + SEASON_BOOT_SCRIPT,
          }}
        />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
