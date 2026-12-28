import HelpPage from '@/screens/common/HelpPage';
import { pageMetadata } from '@/lib/siteMetadata';

export const metadata = pageMetadata('help');

export default function Page() {
  return <HelpPage />;
}
