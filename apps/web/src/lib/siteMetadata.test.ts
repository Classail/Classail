import { ROUTE_TITLES } from './pageTitle';
import {
  PRIVATE_PATHS,
  PUBLIC_PAGES,
  robotsFor,
  siteUrl,
} from './siteMetadata';

const SITE = 'https://classail.live';
const blocked = (path: string) => PRIVATE_PATHS.some((p) => path.startsWith(p));

describe('robots.txt theo môi trường (SCRUM-445)', () => {
  it('production: mở trang công khai, chặn khu làm việc, có sitemap', () => {
    expect(robotsFor('production', SITE)).toEqual({
      rules: { userAgent: '*', allow: '/', disallow: PRIVATE_PATHS },
      sitemap: `${SITE}/sitemap.xml`,
    });
  });

  it.each(['staging', '', undefined])(
    'môi trường %p: chặn toàn bộ máy tìm kiếm, không có sitemap',
    (environment) => {
      const { rules, sitemap } = robotsFor(environment, SITE);
      expect(rules).toContainEqual({ userAgent: '*', disallow: '/' });
      expect(sitemap).toBeUndefined();
    },
  );

  it('mỗi trang hoặc công khai, hoặc bị chặn; trang mới phải chọn một bên', () => {
    const open = Object.keys(ROUTE_TITLES).filter((r) => !blocked(r));
    expect(open.sort()).toEqual(
      [...PUBLIC_PAGES, '/explore/[classId]', '/practice/[slug]'].sort(),
    );
  });

  it('địa chỉ gốc lấy từ tên miền Vercel cấp', () => {
    expect(siteUrl('classail.live')).toBe(SITE);
    expect(siteUrl('')).toBe('http://localhost:3000');
  });
});
