import PublicQuizzesPage from '@/screens/common/PublicQuizzes';
import { pageMetadata } from '@/lib/siteMetadata';

export const metadata = pageMetadata('publicQuizzes');

export default function Page() {
  return <PublicQuizzesPage />;
}
