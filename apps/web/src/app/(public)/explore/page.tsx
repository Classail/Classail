import ExplorePage from '@/screens/common/PublicQuizzes';
import { pageMetadata } from '@/lib/siteMetadata';

export const metadata = pageMetadata('explore');

export default function Page() {
  return <ExplorePage />;
}
