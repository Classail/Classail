import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { QuizDetail, QuizValidation } from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { dQuizPublish } from '../../lib/i18n/messages/d-quiz-publish';
import QuizPublish from './QuizPublish';

const getFn = jest.fn();
const validationFn = jest.fn();
const publishFn = jest.fn();

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  Navigate: () => null,
  useNavigate: () => jest.fn(),
  useParams: () => ({ quizId: 'quiz-csc10004' }),
}));

jest.mock('./quizApi', () => ({
  ...jest.requireActual('./quizApi'),
  quizApi: {
    get: (...a: unknown[]) => getFn(...a),
    validation: (...a: unknown[]) => validationFn(...a),
    publish: (...a: unknown[]) => publishFn(...a),
    publishRevision: jest.fn(),
    setVisibility: jest.fn(),
  },
}));

// Khung trang cần phiên đăng nhập và thanh bên; test chỉ cần nội dung bên trong.
jest.mock('../../shells', () => ({
  TeacherShell: ({ children }: { children: ReactNode }) => (
    <main>{children}</main>
  ),
}));

const quiz = (patch: Partial<QuizDetail> = {}): QuizDetail =>
  ({
    id: 'quiz-csc10004',
    title: 'Cấu trúc dữ liệu: cây AVL',
    description: '',
    status: 'DRAFT',
    visibility: 'PRIVATE',
    plays: 0,
    version: 1,
    revisionOfId: null,
    questions: [
      {
        id: 'q1',
        type: 'SINGLE_CHOICE',
        text: 'Độ phức tạp tìm kiếm trên cây AVL?',
        options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
        correctIndex: 1,
      },
    ],
    publishedAt: null,
    updatedAt: '2026-12-05T08:00:00.000Z',
    moderation: null,
    coverImageUrl: null,
    coverImageUrlExpiresAt: null,
    openActivityCount: 0,
    ...patch,
  }) as QuizDetail;

const valid: QuizValidation = { valid: true, issues: [] } as QuizValidation;

const publicLabel = tr(dQuizPublish, 'publicLabel');
const warningTitle = tr(dQuizPublish, 'openActivityWarning.title');

async function renderWith(detail: QuizDetail) {
  getFn.mockResolvedValue(detail);
  render(<QuizPublish />);
  return screen.findByRole('switch', { name: publicLabel });
}

beforeEach(() => {
  getFn.mockReset();
  validationFn.mockReset().mockResolvedValue(valid);
  publishFn.mockReset().mockResolvedValue(quiz({ visibility: 'PUBLIC' }));
});

describe('QuizPublish: cảnh báo khi bật Công khai quiz đang dùng cho hoạt động đang mở (RB-45, AC-45)', () => {
  it('quiz riêng tư có hoạt động đang mở: hỏi lại, "Vẫn công khai" thì bật và xuất bản công khai', async () => {
    const user = userEvent.setup();
    const sw = await renderWith(quiz({ openActivityCount: 2 }));

    await user.click(sw);

    const dialog = screen.getByRole('dialog', { name: warningTitle });
    expect(dialog).toHaveTextContent(
      tr(dQuizPublish, 'openActivityWarning.text', { count: 2 }),
    );
    expect(sw).toHaveAttribute('aria-checked', 'false');

    await user.click(
      screen.getByRole('button', {
        name: tr(dQuizPublish, 'openActivityWarning.confirm'),
      }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sw).toHaveAttribute('aria-checked', 'true');

    await user.click(
      screen.getByRole('button', { name: tr(dQuizPublish, 'publish') }),
    );
    expect(publishFn).toHaveBeenCalledWith('quiz-csc10004', 'PUBLIC');
  });

  it('"Để sau" hoặc Esc đóng hộp thoại, quiz vẫn riêng tư', async () => {
    const user = userEvent.setup();
    const sw = await renderWith(quiz({ openActivityCount: 1 }));

    await user.click(sw);
    await user.click(
      screen.getByRole('button', {
        name: tr(dQuizPublish, 'openActivityWarning.later'),
      }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sw).toHaveAttribute('aria-checked', 'false');

    await user.click(sw);
    expect(screen.getByRole('dialog', { name: warningTitle })).toBeVisible();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sw).toHaveAttribute('aria-checked', 'false');
    // Đóng hộp thoại thì trả focus về công tắc.
    expect(sw).toHaveFocus();
  });

  it('không có hoạt động đang mở thì bật ngay, không hỏi', async () => {
    const user = userEvent.setup();
    const sw = await renderWith(quiz({ openActivityCount: 0 }));

    await user.click(sw);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sw).toHaveAttribute('aria-checked', 'true');
  });

  it('quiz đã công khai sẵn: tắt rồi bật lại không hỏi', async () => {
    const user = userEvent.setup();
    const sw = await renderWith(
      quiz({
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        openActivityCount: 3,
      }),
    );
    expect(sw).toHaveAttribute('aria-checked', 'true');

    await user.click(sw);
    await user.click(sw);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sw).toHaveAttribute('aria-checked', 'true');
  });
});
