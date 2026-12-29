import type { ReactNode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Paginated, PublicQuizSummary } from '@classail/contracts';
import { api } from '@classail/web-core/api';
import { PublicQuizSection, PublicQuizzesPage } from './PublicQuizzes';

// SCRUM-360: trang chủ phải tìm được quiz công khai (BR-GST-06) và luôn có lối xem hết.

const navigate = jest.fn();
let search = new URLSearchParams();

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => navigate,
  useSearchParams: () => [search, jest.fn()],
}));
jest.mock('../../shells', () => ({
  PublicShell: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => false }));
jest.mock('./QuizCover', () => ({ QuizCover: () => null }));
jest.mock('./QuizRating', () => ({ QuizRatingBadge: () => null }));
jest.mock('@classail/web-core/api', () => ({
  api: jest.fn(),
  errorMessage: (_e: unknown, fallback: string) => fallback,
  isApiError: () => false,
}));

const apiMock = api as jest.MockedFunction<typeof api>;

const quiz = (n: number): PublicQuizSummary => ({
  id: `quiz-${n}`,
  slug: `cau-truc-du-lieu-csc10004-phan-${n}`,
  title: `Cấu trúc dữ liệu CSC10004 phần ${n}`,
  description: '',
  authorName: 'Nguyễn Thu Hà',
  questionCount: 4,
  plays: 10 * n,
  updatedAt: '2026-12-05T00:00:00.000Z',
  coverImageUrl: null,
  coverImageUrlExpiresAt: null,
  ratingAverage: null,
  ratingCount: 0,
});

const page = (count: number): Paginated<PublicQuizSummary> => ({
  data: Array.from({ length: count }, (_, i) => quiz(i + 1)),
  meta: { page: 1, pageSize: 6, total: count },
});

beforeEach(() => {
  jest.useRealTimers();
  navigate.mockReset();
  apiMock.mockReset();
  search = new URLSearchParams();
});

describe('Khối Quiz công khai ở trang chủ', () => {
  it('có ô tìm quiz khi số quiz không vượt số thẻ (không có nút Xem tất cả)', async () => {
    apiMock.mockResolvedValue(page(6));
    render(<PublicQuizSection />);
    expect(
      await screen.findByText('Cấu trúc dữ liệu CSC10004 phần 1'),
    ).toBeTruthy();
    expect(screen.getByRole('searchbox', { name: 'Tìm quiz' })).toBeTruthy();
  });

  it('gửi từ khoá sang trang Quiz công khai', async () => {
    apiMock.mockResolvedValue(page(6));
    render(<PublicQuizSection />);
    const box = await screen.findByRole('searchbox', { name: 'Tìm quiz' });
    fireEvent.change(box, { target: { value: '  cây AVL ' } });
    fireEvent.submit(box.closest('form') as HTMLFormElement);
    expect(navigate).toHaveBeenCalledWith('/explore/quizzes?q=c%C3%A2y+AVL');
  });

  it('ô trống vẫn mở trang Quiz công khai', async () => {
    apiMock.mockResolvedValue(page(2));
    render(<PublicQuizSection />);
    const box = await screen.findByRole('searchbox', { name: 'Tìm quiz' });
    fireEvent.submit(box.closest('form') as HTMLFormElement);
    expect(navigate).toHaveBeenCalledWith('/explore/quizzes');
  });

  it('ô tìm hiện ngay cả khi API còn đang tải (máy chủ khởi động chậm)', () => {
    apiMock.mockReturnValue(new Promise(() => undefined));
    render(<PublicQuizSection />);
    expect(screen.getByRole('searchbox', { name: 'Tìm quiz' })).toBeTruthy();
  });

  it('còn quiz chưa hiện thì có liên kết Xem tất cả sang trang Quiz công khai', async () => {
    apiMock.mockResolvedValue(page(7));
    render(<PublicQuizSection limit={4} />);
    const all = await screen.findByRole('link', { name: 'Xem tất cả 7 quiz' });
    expect(all.getAttribute('href')).toBe('/explore/quizzes');
  });

  it('ẩn cả khối khi chưa có quiz công khai nào', async () => {
    apiMock.mockResolvedValue(page(0));
    render(<PublicQuizSection />);
    await act(async () => undefined);
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.queryByText('Quiz công khai')).toBeNull();
  });
});

describe('Trang Quiz công khai', () => {
  it('nhận từ khoá ?q= từ trang chủ: điền sẵn ô tìm và tìm ngay', async () => {
    search = new URLSearchParams({ q: 'cây AVL' });
    apiMock.mockResolvedValue(page(1));
    render(<PublicQuizzesPage />);
    const box = screen.getByRole('searchbox', { name: 'Tìm quiz' });
    expect((box as HTMLInputElement).value).toBe('cây AVL');
    expect(
      await screen.findByText('Cấu trúc dữ liệu CSC10004 phần 1'),
    ).toBeTruthy();
    expect(apiMock).toHaveBeenCalledWith(
      '/public-quizzes',
      expect.objectContaining({
        query: expect.objectContaining({ q: 'cây AVL', page: 1 }),
      }),
    );
  });
});
