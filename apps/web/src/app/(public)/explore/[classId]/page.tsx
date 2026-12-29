import CommunityGroup from '@/screens/community/CommunityGroup';
import { pageMetadata } from '@/lib/siteMetadata';

export const metadata = pageMetadata('group');

export default function Page() {
  return <CommunityGroup />;
}
