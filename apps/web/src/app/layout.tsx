import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { Providers } from '@/components/Providers';
import '@/styles/globals.css';

// Baloo 2 là họ chữ duy nhất, có đủ dấu tiếng Việt (DESIGN.md §3).
// Đóng gói font để build CI không cần tải tài nguyên Google Fonts.
const baloo = localFont({
  src: './fonts/Baloo2-Variable.ttf',
  weight: '400 800',
  variable: '--font-baloo',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Aquora · Quiz cho lớp học',
  description:
    'Aquora: soạn quiz, tổ chức quiz trực tiếp có PIN và timer, hoặc giao bài cho lớp.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#FFF8E7',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={baloo.variable}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
