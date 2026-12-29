import type { Metadata, ResolvingMetadata } from 'next';
import { headers } from 'next/headers';
import PracticePage from '@/screens/common/Practice';
import { isInAppRequest, quizPreviewMetadata } from '@/lib/quizPreview';
import { pageMetadata } from '@/lib/siteMetadata';

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  if (isInAppRequest(await headers())) return pageMetadata('practice');
  const [{ slug }, { openGraph }] = await Promise.all([params, parent]);
  return quizPreviewMetadata(slug, openGraph?.images);
}

export default function Page() {
  return <PracticePage />;
}
