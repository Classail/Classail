import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import type { MeResponse, QuizDetail } from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { dQuizHost } from '../../lib/i18n/messages/d-quiz-host';
import QuizHost from './QuizHost';

const quizFn = jest.fn();
const classesFn = jest.fn();
let me: Partial<MeResponse> | null = null;

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => jest.fn(),
  useParams: () => ({ quizId: 'quiz-csc10005' }),
  useSearchParams: () => [new URLSearchParams()],
}));

jest.mock('@classail/web-core/session', () => ({
  useMe: () => me,
  canTeachClasses: (m: Partial<MeResponse> | null) => !!m?.canTeachClasses,
}));

jest.mock('../live/api', () => ({
  liveErrorText: (e: unknown, fallback: string) =>
    e instanceof Error ? e.message : fallback,
  liveApi: {
    quiz: (...a: unknown[]) => quizFn(...a),
    classes: (...a: unknown[]) => classesFn(...a),
    create: jest.fn(),
  },
}));

// Khung trang cần phiên đăng nhập và thanh bên; test chỉ cần nội dung bên trong.
jest.mock('../../shells', () => ({
  TeacherShell: ({ children }: { children: ReactNode }) => (
    <main>{children}</main>
  ),
}));

const quiz = {
  id: 'quiz-csc10005',
  title: 'Cơ sở dữ liệu: SQL cơ bản',
  status: 'PUBLISHED',
  visibility: 'PRIVATE',
  moderation: null,
  questions: [{}, {}],
} as unknown as QuizDetail;

beforeEach(() => {
  quizFn.mockReset().mockResolvedValue(quiz);
  classesFn.mockReset();
});

describe('QuizHost: danh sách lớp theo loại tài khoản', () => {
  it('tài khoản cá nhân không gọi danh sách lớp và không báo lỗi tải (SCRUM-271)', async () => {
    me = { canTeachClasses: false };
    // Máy chủ từ chối GET /classes với tài khoản không dạy lớp trong tổ chức (ORG_ROLE_REQUIRED).
    classesFn.mockRejectedValue(new Error('ORG_ROLE_REQUIRED'));
    render(<QuizHost />);

    expect(
      await screen.findByText(tr(dQuizHost, 'noClassesPersonal')),
    ).toBeInTheDocument();
    expect(classesFn).not.toHaveBeenCalled();
    expect(
      screen.queryByText(tr(dQuizHost, 'classesFailed')),
    ).not.toBeInTheDocument();
  });

  it('giảng viên trong tổ chức vẫn thấy lớp để chọn', async () => {
    me = { canTeachClasses: true };
    classesFn.mockResolvedValue({
      data: [{ id: 'class-1', name: 'CSC10004 · Nhóm 2', memberCount: 31 }],
      meta: { page: 1, pageSize: 100, total: 1 },
    });
    render(<QuizHost />);

    expect(
      await screen.findByText(
        tr(dQuizHost, 'className', { name: 'CSC10004 · Nhóm 2' }),
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(tr(dQuizHost, 'noClassesPersonal')),
    ).not.toBeInTheDocument();
  });
});
