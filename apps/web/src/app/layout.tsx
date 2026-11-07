import type { Metadata, Viewport } from 'next';
import { Baloo_2 } from 'next/font/google';
import { Providers } from '@/components/Providers';
import '@/styles/globals.css';

// Baloo 2 là họ chữ duy nhất, có đủ dấu tiếng Việt (DESIGN.md §3).
const baloo = Baloo_2({
  subsets: ['vietnamese', 'latin'],
  weight: ['500', '600', '700', '800'],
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
