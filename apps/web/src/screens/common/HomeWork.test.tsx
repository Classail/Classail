import type { AnchorHTMLAttributes } from 'react';
import { render, screen, within } from '@testing-library/react';
import { HomeWork } from './HomeWork';

// NH-01: bài cần làm, việc đang quản lý và nhóm của mình trong một Trang chủ (RB-149).
const apiMock = jest.fn();
const nav = jest.fn();
let me: { id: string };
let data: Record<string, unknown[]>;

jest.mock('@classail/web-core/router', () => ({
  Link: ({
    to,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
    <a href={to} {...rest} />
  ),
  useNavigate: () => nav,
}));
jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => false }));
jest.mock('@classail/web-core/session', () => ({
  useMe: () => me,
  useSession: { getState: () => ({ me }), setState: jest.fn() },
}));
jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...a: unknown[]) => apiMock(...a),
}));

const page = (rows: unknown[] = []) => ({
  data: rows,
  meta: { page: 1, pageSize: 100, total: rows.length },
});

beforeEach(() => {
  me = { id: `acc-${Math.random()}` };
  data = {};
  apiMock.mockImplementation(async (path: string) =>
    path.startsWith('/me/') ? (data[path] ?? []) : page(data[path]),
  );
});

const region = async (name: string) =>
  within(await screen.findByRole('region', { name }));
const task = (id: string, over = {}) => ({
  id,
  title: `Bài ${id}`,
  classId: 'k',
  className: 'CSC10009 · Nhóm 3',
  status: 'OPEN',
  questionCount: 10,
  attemptStatus: null,
  answeredCount: 0,
  ...over,
});

describe('HomeWork', () => {
  it('người vừa dạy vừa học thấy cả ba khối', async () => {
    data = {
      '/me/assignments': [
        task('1', { attemptStatus: 'IN_PROGRESS', answeredCount: 3 }),
        task('2'),
        task('3', { attemptStatus: 'SUBMITTED' }),
        task('4', { status: 'CLOSED' }),
      ],
      '/me/classes': [
        {
          id: 'k',
          name: 'CSC10009 · Nhóm 3',
          memberCount: 40,
          archived: false,
        },
      ],
      '/classes': [
        {
          id: 'c',
          name: 'CSC10004 · Nhóm 1',
          memberCount: 18,
          archived: false,
          createdAt: '2026-12-10T10:00:00.000Z',
        },
      ],
      '/assignments': [
        {
          id: 'a',
          title: 'Con trỏ',
          classId: 'c',
          className: 'CSC10004 · Nhóm 1',
          submittedCount: 11,
          recipientCount: 18,
        },
      ],
      '/quizzes': [
        {
          id: 'q',
          title: 'Danh sách liên kết',
          status: 'DRAFT',
          questionCount: 6,
          updatedAt: new Date().toISOString(),
        },
        { id: 'p', title: 'Đã xuất bản', status: 'PUBLISHED' },
      ],
    };
    render(<HomeWork />);
    const todo = await region('Bài cần làm');
    expect(todo.getAllByRole('listitem')).toHaveLength(2);
    expect(
      todo.getByText('CSC10009 · Nhóm 3, đã làm 3/10 câu'),
    ).toBeInTheDocument();
    expect(todo.getByRole('link', { name: 'Làm tiếp: Bài 1' })).toHaveAttribute(
      'href',
      '/learn/assignments/1',
    );

    const work = await region('Việc bạn quản lý');
    expect(
      work.getByText('CSC10004 · Nhóm 1, 11/18 đã nộp'),
    ).toBeInTheDocument();
    expect(
      work.getByRole('link', { name: 'Soạn tiếp: Danh sách liên kết' }),
    ).toHaveAttribute('href', '/quizzes/q');
    expect(work.queryByText('Đã xuất bản')).toBeNull();

    const groups = await region('Nhóm của bạn');
    expect(groups.getAllByRole('listitem')).toHaveLength(2);
    expect(groups.getByText('Chủ nhóm')).toBeInTheDocument();
    expect(groups.getByText('Thành viên')).toBeInTheDocument();
  });

  it('người xin vào nhóm đứng đầu việc quản lý, bấm Duyệt mở tab Thành viên', async () => {
    data = {
      '/classes': [
        {
          id: 'c',
          name: 'CSC10001 · Ôn giữa kỳ',
          memberCount: 18,
          archived: false,
          createdAt: '2026-12-10T10:00:00.000Z',
          privacy: 'PRIVATE',
          pendingRequestCount: 3,
          oldestPendingRequestAt: new Date(
            Date.now() - 2 * 3_600_000,
          ).toISOString(),
        },
      ],
    };
    render(<HomeWork />);
    const row = (await region('Việc bạn quản lý')).getAllByRole('listitem')[0];
    expect(row).toHaveTextContent('3 người xin vào nhóm');
    expect(row).toHaveTextContent(
      'CSC10001 · Ôn giữa kỳ, sớm nhất từ 2 giờ trước',
    );
    expect(within(row).getByRole('link')).toHaveAttribute(
      'href',
      '/groups/c?tab=members',
    );
    expect(
      (await region('Nhóm của bạn')).getByRole('link', { name: /CSC10001/ }),
    ).toHaveTextContent('3 người chờ duyệt');
  });

  it('tài khoản mới: mỗi khối nói rõ và có lối bắt đầu', async () => {
    render(<HomeWork />);
    expect(
      await screen.findByText('Không có bài nào đang chờ bạn.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tạo nhóm' })).toHaveAttribute(
      'href',
      '/groups/new',
    );
    expect(screen.getByRole('link', { name: 'Vào bằng mã' })).toHaveAttribute(
      'href',
      '/learn/join-class',
    );
  });
});
