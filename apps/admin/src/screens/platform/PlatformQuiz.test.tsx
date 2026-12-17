import type { ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PlatformQuizView } from '@classail/contracts';
import { common, tr } from '@classail/web-core/i18n';
import { platform } from '../../messages/platform';
import PlatformQuiz from './PlatformQuiz';

const quizFn = jest.fn();
const toastMock = jest.fn();

jest.mock('@classail/ui', () => {
  const actual = jest.requireActual('@classail/ui');
  return { ...actual, toast: (...a: unknown[]) => toastMock(...a) };
});

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => jest.fn(),
  useParams: () => ({ quizId: 'quiz-csc10001' }),
}));

jest.mock('./api', () => ({
  platformApi: {
    quiz: (...a: unknown[]) => quizFn(...a),
    approve: jest.fn(),
    reject: jest.fn(),
    hide: jest.fn(),
    unhide: jest.fn(),
    dismissReports: jest.fn(),
  },
}));

// Khung trang cần phiên đăng nhập và thanh bên; test chỉ cần nội dung bên trong.
jest.mock('../../components/AdminShell', () => ({
  AdminShell: ({
    children,
    actions,
  }: {
    children: ReactNode;
    actions?: ReactNode;
  }) => (
    <main>
      {actions}
      {children}
    </main>
  ),
}));

const at = '2026-12-03T01:00:00.000Z';

function quiz(over: Partial<PlatformQuizView> = {}): PlatformQuizView {
  return {
    id: 'quiz-csc10001',
    title: 'CSC10001 Nhập môn lập trình',
    description: '',
    ownerName: 'Nguyễn Thu Hà',
    visibility: 'PUBLIC',
    hiddenAt: null,
    version: 1,
    publishedAt: at,
    questions: [],
    moderations: [],
    reports: [],
    ...over,
  };
}

const pendingMakePublic = {
  id: 'mod-1',
  trigger: 'MAKE_PUBLIC' as const,
  verdict: 'SUSPICIOUS' as const,
  categories: [],
  aiReason: '',
  aiModel: null,
  checkedAt: at,
  status: 'PENDING' as const,
  decidedByName: null,
  decidedAt: null,
  decisionReason: null,
};

const btn = (key: Parameters<typeof tr<typeof platform.vi>>[1]) =>
  screen.queryByRole('button', { name: tr(platform, key) });

beforeEach(() => jest.clearAllMocks());

describe('PlatformQuiz: hộp lý do', () => {
  // Câu giới thiệu ở hộp báo cáo quiz của web (report.intro): không được lẫn vào hộp lý do của quản trị nền tảng.
  const reportedHint =
    'Báo cáo gửi tới quản trị nền tảng để xem xét. Chủ quiz không biết ai báo cáo. Mỗi tài khoản báo cáo một quiz một lần.';

  it('hộp Từ chối không ghi câu "Chủ quiz không biết ai báo cáo"', async () => {
    const user = userEvent.setup();
    quizFn.mockResolvedValue(
      quiz({ visibility: 'PENDING_REVIEW', moderations: [pendingMakePublic] }),
    );
    render(<PlatformQuiz />);

    await user.click(
      await screen.findByRole('button', {
        name: tr(platform, 'action.reject'),
      }),
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(tr(platform, 'dialog.rejectHint'));
    expect(dialog).not.toHaveTextContent(/không biết ai báo cáo/);
    expect(reportedHint).toMatch(/không biết ai báo cáo/);
  });

  it('hộp Ẩn không ghi câu "Chủ quiz không biết ai báo cáo"', async () => {
    const user = userEvent.setup();
    quizFn.mockResolvedValue(quiz());
    render(<PlatformQuiz />);

    await user.click(
      await screen.findByRole('button', { name: tr(platform, 'action.hide') }),
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(tr(platform, 'dialog.hideHint'));
    expect(dialog).not.toHaveTextContent(/không biết ai báo cáo/);
  });
});

describe('PlatformQuiz: nút Ẩn khỏi trang công khai', () => {
  it('quiz công khai thì có nút Ẩn', async () => {
    quizFn.mockResolvedValue(quiz());
    render(<PlatformQuiz />);
    expect(
      await screen.findByRole('button', { name: tr(platform, 'action.hide') }),
    ).toBeInTheDocument();
  });

  it('quiz đã về Riêng tư (bị từ chối) thì không còn nút Ẩn', async () => {
    quizFn.mockResolvedValue(
      quiz({
        visibility: 'PRIVATE',
        moderations: [
          {
            ...pendingMakePublic,
            status: 'REJECTED',
            decidedByName: 'Văn Hạnh',
            decidedAt: at,
            decisionReason: 'Nội dung thử nghiệm',
          },
        ],
      }),
    );
    render(<PlatformQuiz />);
    await screen.findByText(tr(platform, 'visibility.PRIVATE'));
    expect(btn('action.hide')).not.toBeInTheDocument();
  });

  it('quiz đang chờ duyệt lần đầu (chưa công khai) thì không có nút Ẩn', async () => {
    quizFn.mockResolvedValue(
      quiz({ visibility: 'PENDING_REVIEW', moderations: [pendingMakePublic] }),
    );
    render(<PlatformQuiz />);
    await screen.findByRole('button', { name: tr(platform, 'action.reject') });
    expect(btn('action.hide')).not.toBeInTheDocument();
  });

  it('quiz đã ẩn thì vẫn có nút Bỏ ẩn', async () => {
    quizFn.mockResolvedValue(quiz({ visibility: 'PRIVATE', hiddenAt: at }));
    render(<PlatformQuiz />);
    expect(
      await screen.findByRole('button', {
        name: tr(platform, 'action.unhide'),
      }),
    ).toBeInTheDocument();
  });
});

describe('PlatformQuiz: Lịch sử kiểm duyệt', () => {
  const history = async () =>
    (
      await screen.findByRole('heading', {
        name: tr(platform, 'quiz.history'),
      })
    ).parentElement as HTMLElement;

  it('dòng ẩn, bỏ ẩn từ API hiện người làm, giờ và lý do ẩn', async () => {
    quizFn.mockResolvedValue(
      quiz({
        visibility: 'PRIVATE',
        moderations: [
          {
            ...pendingMakePublic,
            id: 'mod-3',
            trigger: 'ADMIN_UNHIDE',
            verdict: null,
            status: 'UNHIDDEN',
            decidedByName: 'Văn Hạnh',
            decidedAt: '2026-12-03T03:00:00.000Z',
          },
          {
            ...pendingMakePublic,
            id: 'mod-2',
            trigger: 'ADMIN_HIDE',
            verdict: null,
            status: 'HIDDEN',
            decidedByName: 'Văn Hạnh',
            decidedAt: '2026-12-03T02:00:00.000Z',
            decisionReason: 'Spam quảng cáo trong câu hỏi.',
          },
          {
            ...pendingMakePublic,
            status: 'APPROVED',
            decidedByName: 'Văn Hạnh',
            decidedAt: at,
          },
        ],
      }),
    );
    render(<PlatformQuiz />);
    const rows = within(await history()).getAllByTestId('history-row');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent(tr(platform, 'status.UNHIDDEN'));
    expect(rows[0]).toHaveTextContent(tr(platform, 'trigger.ADMIN_UNHIDE'));
    expect(rows[1]).toHaveTextContent(tr(platform, 'status.HIDDEN'));
    expect(rows[1]).toHaveTextContent(tr(platform, 'trigger.ADMIN_HIDE'));
    expect(rows[1]).toHaveTextContent('Văn Hạnh');
    expect(rows[1]).toHaveTextContent(
      tr(platform, 'quiz.decisionReason', {
        reason: 'Spam quảng cáo trong câu hỏi.',
      }),
    );
    expect(rows[2]).toHaveTextContent(tr(platform, 'status.APPROVED'));
  });

  it('chưa có lần kiểm nào thì báo trống', async () => {
    quizFn.mockResolvedValue(quiz());
    render(<PlatformQuiz />);
    expect(
      within(await history()).getByText(tr(platform, 'quiz.historyEmpty')),
    ).toBeInTheDocument();
  });
});

describe('PlatformQuiz: kiểm tra bằng AI', () => {
  it('bấm Kiểm tra bằng AI chỉ báo tính năng đang phát triển, không gọi API', async () => {
    const user = userEvent.setup();
    quizFn.mockResolvedValue(
      quiz({ visibility: 'PENDING_REVIEW', moderations: [pendingMakePublic] }),
    );
    render(<PlatformQuiz />);

    await user.click(
      await screen.findByRole('button', {
        name: tr(platform, 'action.aiCheck'),
      }),
    );

    expect(toastMock).toHaveBeenCalledWith(tr(common, 'inDevelopment'), 'info');
    expect(quizFn).toHaveBeenCalledTimes(1);
  });
});
