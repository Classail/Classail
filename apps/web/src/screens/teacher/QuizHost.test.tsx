import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MeResponse, QuizDetail } from '@classail/contracts';
import { tr, type MessageKey } from '@classail/web-core/i18n';
import { dQuizHost } from '../../lib/i18n/messages/d-quiz-host';
import { dAssignmentSettings } from '../../lib/i18n/messages/d-assignment-settings';
import QuizHost from './QuizHost';

const quizFn = jest.fn();
const classesFn = jest.fn();
const apiMock = jest.fn();
let me: Partial<MeResponse> | null = null;
let search = new URLSearchParams();

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => jest.fn(),
  useParams: () => ({ quizId: 'quiz-csc10005' }),
  useSearchParams: () => [search],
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

jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...a: unknown[]) => apiMock(...a),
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
  apiMock.mockReset().mockResolvedValue({ id: 'assignment-1' });
  search = new URLSearchParams();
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

describe('QuizHost: giao bài kèm giới hạn thời gian và chống gian lận (SCRUM-376)', () => {
  const ts = (key: MessageKey<(typeof dAssignmentSettings)['vi']>) =>
    tr(dAssignmentSettings, key);

  beforeEach(() => {
    me = { canTeachClasses: true };
    search = new URLSearchParams('mode=assign');
    classesFn.mockResolvedValue({
      data: [],
      meta: { page: 1, pageSize: 100, total: 0 },
    });
  });

  it('mặc định gửi không giới hạn và không bật chống gian lận', async () => {
    const user = userEvent.setup();
    render(<QuizHost />);
    await user.click(
      await screen.findByRole('button', { name: tr(dQuizHost, 'assign') }),
    );

    expect(apiMock).toHaveBeenCalledWith('/assignments', {
      method: 'POST',
      body: {
        quizId: 'quiz-csc10005',
        classId: null,
        timeLimitMinutes: null,
        antiCheat: null,
      },
    });
  });

  it('gửi số phút và các biện pháp giảng viên bật', async () => {
    const user = userEvent.setup();
    render(<QuizHost />);
    await user.type(await screen.findByLabelText(ts('timeLimit')), '45');
    // Các cờ chỉ hiện khi bật công tắc Chống gian lận.
    expect(
      screen.queryByRole('switch', { name: ts('flag.watermark') }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: ts('antiCheat') }));
    await user.click(
      screen.getByRole('switch', { name: ts('flag.watermark') }),
    );
    await user.click(
      screen.getByRole('switch', { name: ts('flag.blurOnLeave') }),
    );
    await user.type(screen.getByLabelText(ts('maxViolations')), '3');
    await user.click(
      screen.getByRole('button', { name: tr(dQuizHost, 'assign') }),
    );

    expect(apiMock).toHaveBeenCalledWith('/assignments', {
      method: 'POST',
      body: {
        quizId: 'quiz-csc10005',
        classId: null,
        timeLimitMinutes: 45,
        antiCheat: {
          detectLeavePage: true,
          requireFullscreen: false,
          blockCopy: false,
          blurOnLeave: false,
          watermark: true,
          maxViolations: 3,
        },
      },
    });
  });

  it('số phút ngoài 1 đến 300 thì báo lỗi, không gọi API', async () => {
    const user = userEvent.setup();
    render(<QuizHost />);
    await user.type(await screen.findByLabelText(ts('timeLimit')), '301');
    await user.click(
      screen.getByRole('button', { name: tr(dQuizHost, 'assign') }),
    );

    expect(
      screen.getByText(
        tr(dAssignmentSettings, 'timeLimitError', { min: 1, max: 300 }),
      ),
    ).toBeInTheDocument();
    expect(apiMock).not.toHaveBeenCalled();
  });
});
