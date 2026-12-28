import JoinRoom from '@/screens/live/JoinRoom';
import { pageMetadata } from '@/lib/siteMetadata';

export const metadata = pageMetadata('join');

export default function Page() {
  return <JoinRoom />;
}
