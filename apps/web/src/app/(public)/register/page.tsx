import { RegisterPage } from '@/screens/common/AuthPages';
import { pageMetadata } from '@/lib/siteMetadata';

export const metadata = pageMetadata('register');

export default function Page() {
  return <RegisterPage />;
}
