import { act, render } from '@testing-library/react';
import { globSync } from 'node:fs';
import { join } from 'node:path';
import { useLocale } from '@classail/web-core/i18n';
import { DocumentTitle } from '@/components/DocumentTitle';
import { ROUTE_TITLES, routeTitleKey, usePageName } from './pageTitle';

let mockPath = '/';
jest.mock('next/navigation', () => ({ usePathname: () => mockPath }));

function Named({ name }: { name?: string }) {
  usePageName(name);
  return null;
}

const view = (name?: string | false) => (
  <>
    <DocumentTitle />
    {name !== false && <Named name={name} />}
  </>
);

beforeEach(() => {
  mockPath = '/';
  document.head.innerHTML = '<title>Classail · Quiz cho lớp học</title>';
  useLocale.setState({ locale: 'vi' });
});

describe('tiêu đề từng trang (SCRUM-445)', () => {
  it('mọi trang trong app/ đều có tên, không thừa trang đã bỏ', () => {
    const app = join(__dirname, '../app');
    const routes = globSync('**/page.tsx', { cwd: app }).map(
      (file) =>
        '/' +
        file
          .split(/[\\/]/)
          .slice(0, -1)
          .filter((s) => !s.startsWith('('))
          .join('/'),
    );
    expect(Object.keys(ROUTE_TITLES).sort()).toEqual(routes.sort());
  });

  it('phần cố định của địa chỉ thắng tham số', () => {
    expect(routeTitleKey('/groups/new')).toBe('groupNew');
    expect(routeTitleKey('/groups/abc')).toBe('group');
    expect(routeTitleKey('/quizzes/import-format')).toBe('importFormat');
    expect(routeTitleKey('/khong-co')).toBe('site');
  });

  it('đổi theo trang và ngôn ngữ đang chọn', () => {
    const { rerender } = render(view(false));
    expect(document.title).toBe('Classail · Quiz cho lớp học');
    mockPath = '/explore';
    rerender(view(false));
    expect(document.title).toBe('Cộng đồng · Classail');
    act(() => useLocale.setState({ locale: 'en' }));
    expect(document.title).toBe('Community · Classail');
  });

  it('dùng tên quiz, nhóm, bài khi tải xong và bỏ tên khi rời trang', () => {
    mockPath = '/groups/abc';
    const { rerender } = render(view(undefined));
    expect(document.title).toBe('Nhóm · Classail');
    rerender(view('CSC10004  Cấu trúc dữ liệu '));
    expect(document.title).toBe('CSC10004 Cấu trúc dữ liệu · Classail');
    mockPath = '/groups';
    rerender(view(false));
    expect(document.title).toBe('Nhóm · Classail');
  });

  it('Next.js ghi lại thẻ title sau khi chuyển trang thì đặt lại', async () => {
    mockPath = '/help';
    render(view(false));
    await act(async () => {
      document.head.innerHTML = '<title>Classail · Quiz cho lớp học</title>';
    });
    expect(document.title).toBe('Trợ giúp · Classail');
  });
});
