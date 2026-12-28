import { LoginPage } from '@/screens/common/AuthPages';
import { pageMetadata } from '@/lib/siteMetadata';

export const metadata = pageMetadata('login');

export default function Page() {
  return <LoginPage />;
}
