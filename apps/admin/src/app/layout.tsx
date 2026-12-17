import type { Metadata, Viewport } from 'next';
import { SEASON_BOOT_SCRIPT } from '@classail/web-core/season';
import { THEME_BOOT_SCRIPT } from '@classail/web-core/theme';
import { Providers } from '@/components/Providers';
// Cùng phông với apps/web (DESIGN.md §3): Be Vietnam Pro cho tiêu đề và nội dung, Bricolage Grotesque chỉ cho số lớn.
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource-variable/bricolage-grotesque';
import '@/styles/globals.css';

// Metadata tĩnh phía máy chủ, chưa biết ngôn ngữ người dùng: giữ tiếng Việt.
export const metadata: Metadata = {
  title: 'Classail · Quản trị', // i18n-ignore
  description:
    'Trang quản trị Classail: thành viên tổ chức, duyệt quiz công khai, nhật ký.', // i18n-ignore
  // Trang quản trị không cần xuất hiện trên công cụ tìm kiếm.
  robots: { index: false, follow: false },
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
    // suppressHydrationWarning: script đầu trang đặt data-theme (RB-97, web-core/theme.ts) và data-season (nền bốn mùa,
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
