import { pageMetadata } from '@/lib/siteMetadata';

// Trang là client component nên không khai báo metadata được; đặt ở layout.
export const metadata = pageMetadata('terms');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
