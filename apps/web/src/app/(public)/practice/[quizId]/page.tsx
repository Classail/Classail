import type { Metadata, ResolvingMetadata } from 'next';
import { headers } from 'next/headers';
import PracticePage from '@/screens/common/Practice';
import { isInAppRequest, quizPreviewMetadata } from '@/lib/quizPreview';
import { pageMetadata } from '@/lib/siteMetadata';

export async function generateMetadata(
  { params }: { params: Promise<{ quizId: string }> },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  if (isInAppRequest(await headers())) return pageMetadata('practice');
  const [{ quizId }, { openGraph }] = await Promise.all([params, parent]);
  return quizPreviewMetadata(quizId, openGraph?.images);
}

export default function Page() {
  return <PracticePage />;
}
