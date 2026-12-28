import type { Metadata, ResolvingMetadata } from 'next';
import PracticePage from '@/screens/common/Practice';
import { quizPreviewMetadata } from '@/lib/quizPreview';

export async function generateMetadata(
  { params }: { params: Promise<{ quizId: string }> },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const [{ quizId }, { openGraph }] = await Promise.all([params, parent]);
  return quizPreviewMetadata(quizId, openGraph?.images);
}

export default function Page() {
  return <PracticePage />;
}
