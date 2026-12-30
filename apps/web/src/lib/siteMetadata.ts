import type { Metadata, MetadataRoute } from 'next';
import type { MessageKey } from '@classail/web-core/i18n';
import { pageTitles } from './i18n/messages/page-titles';

/**
 * Thông tin máy chủ trả cho trình duyệt, máy tìm kiếm và phần xem trước khi chia sẻ link (SCRUM-445). Máy chủ chưa biết
 * ngôn ngữ người xem nên dùng tiếng Việt; lên trình duyệt thì DocumentTitle đổi theo ngôn ngữ đang chọn.
 */
export const pageMetadata = (
  key: Exclude<MessageKey<typeof pageTitles.vi>, 'site'>,
): Metadata => ({ title: pageTitles.vi[key] });

/** Trang công khai cố định, đưa vào sitemap. */
export const PUBLIC_PAGES = [
  '/',
  '/explore',
  '/explore/quizzes',
  '/join',
  '/help',
  '/login',
  '/register',
  '/privacy',
  '/terms',
];

/**
 * Khu làm việc và trang chỉ mở từ link riêng (kích hoạt, đặt lại mật khẩu, phòng live). robots.txt so theo đầu địa chỉ:
 * `/room` chặn luôn `/room-unavailable`.
 */
export const PRIVATE_PATHS = [
  '/activate',
  '/activities',
  '/auth',
  '/emails',
  '/forbidden',
  '/forgot-password',
  '/groups',
  '/host',
  '/invitations',
  '/learn',
  '/lti',
  '/notifications',
  '/org',
  '/play',
  '/quizzes',
  '/reset-password',
  '/room',
  '/teacher',
  '/tournaments',
  '/verify-email',
];

/** Trình đọc link của mạng xã hội, không phải máy tìm kiếm: ngoài production vẫn đọc được quiz công khai để thử xem trước. */
const PREVIEW_BOTS = [
  'facebookexternalhit',
  'Facebot',
  'Twitterbot',
  'TelegramBot',
  'Zalo',
];

/** Địa chỉ gốc của bản đang chạy; Vercel cấp tên miền chính lúc build, máy dev thì localhost. */
export const siteUrl = (
  host = process.env.VERCEL_PROJECT_PRODUCTION_URL,
): string => (host ? `https://${host}` : 'http://localhost:3000');

/** Chỉ production cho máy tìm kiếm vào trang công khai; staging, máy dev và nơi chưa đặt biến đều chặn. */
export function robotsFor(
  environment: string | undefined,
  site: string,
): MetadataRoute.Robots {
  if (environment?.trim() !== 'production')
    return {
      rules: [
        {
          userAgent: PREVIEW_BOTS,
          allow: ['/practice/', '/opengraph-image'],
          disallow: '/',
        },
        { userAgent: '*', disallow: '/' },
      ],
    };
  return {
    rules: { userAgent: '*', allow: '/', disallow: PRIVATE_PATHS },
    sitemap: `${site}/sitemap.xml`,
  };
}
