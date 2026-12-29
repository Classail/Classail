import type { Metadata } from 'next';
import type { PublicQuizDetail } from '@classail/contracts';
import { API_URL } from '@classail/web-core/api';
import { formatMessage } from '@classail/web-core/i18n';
import { pageTitles } from './i18n/messages/page-titles';
import { P } from '../routes';
import { pageMetadata, siteUrl } from './siteMetadata';

/** Chờ API tối đa bấy lâu rồi mở trang với thông tin chung: API có thể đang ngủ hoặc lỗi. */
export const QUIZ_PREVIEW_TIMEOUT_MS = 1500;

/** Slug (RB-152) hoặc id: chữ, số nối bằng gạch ngang. */
const QUIZ_REF_RE = /^(?=.{1,80}$)[a-z0-9]+(-[a-z0-9]+)*$/i;

/**
 * Next.js trong trình duyệt gọi lại trang này khi chuyển trang và khi tải trước mọi link đang hiện (trang Quiz công khai có
 * cả chục link quiz). Lúc đó không ai đọc thẻ xem trước, nên không gọi API. Trình đọc link không gửi `Sec-Fetch-Dest`;
 * mở thẳng link thì trình duyệt gửi `document`.
 */
export const isInAppRequest = (headers: Pick<Headers, 'get'>): boolean =>
  headers.get('sec-fetch-dest') === 'empty';

/**
 * Đọc quiz công khai từ máy chủ web, như một khách: không gửi token, nên quiz riêng tư, bị ẩn hay không tồn tại đều
 * nhận lỗi và trả null. Không lưu đệm: quiz vừa chuyển sang riêng tư thì lần đọc sau không còn thấy tên.
 */
async function readPublicQuiz(
  quizRef: string,
): Promise<PublicQuizDetail | null> {
  if (!QUIZ_REF_RE.test(quizRef)) return null;
  try {
    const res = await fetch(`${API_URL}/public-quizzes/${quizRef}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(QUIZ_PREVIEW_TIMEOUT_MS),
    });
    return res.ok ? ((await res.json()) as PublicQuizDetail) : null;
  } catch {
    return null;
  }
}

/**
 * Thẻ xem trước của link quiz công khai: tên quiz, số câu, ảnh bìa. `fallbackImages` là ảnh chung của Classail, dùng khi
 * quiz chưa có ảnh bìa; khai báo `openGraph` riêng thì Next.js không tự thêm ảnh đó. Ảnh bìa là URL ký có hạn (RB-101):
 * Messenger, Zalo tải ảnh về lúc gửi link nên hạn không ảnh hưởng tin đã gửi.
 */
export async function quizPreviewMetadata(
  quizRef: string,
  fallbackImages: NonNullable<Metadata['openGraph']>['images'],
): Promise<Metadata> {
  const quiz = await readPublicQuiz(quizRef);
  if (!quiz) return pageMetadata('practice');
  const description = formatMessage(
    pageTitles.vi.sharedQuiz,
    { count: quiz.questionCount },
    'vi',
  );
  const images = quiz.coverImageUrl
    ? [{ url: quiz.coverImageUrl, alt: quiz.title }]
    : fallbackImages;
  return {
    title: quiz.title,
    description,
    // Link cũ dạng id và link slug là một trang: báo địa chỉ chính cho máy tìm kiếm.
    alternates: {
      canonical: siteUrl() + P.practice(quiz.slug ?? quiz.id),
    },
    openGraph: {
      title: quiz.title,
      description,
      siteName: 'Classail',
      type: 'website',
      images,
    },
  };
}
