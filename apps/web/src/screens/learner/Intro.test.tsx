import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import type { MyAssignmentView } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import { tr } from '@classail/web-core/i18n';
import { cLearner } from '../../lib/i18n/messages/c-learner';
import { Intro } from './Intro';

const apiFn = jest.fn();

jest.mock('@classail/web-core/router', () => ({
  Navigate: ({ to }: { to: string }) => <p>chuyển tới {to}</p>,
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
  useNavigate: () => jest.fn(),
  useParams: () => ({ aid: 'asg-link' }),
  useSearchParams: () => [new URLSearchParams()],
}));

jest.mock('@classail/web-core/session', () => ({
  useMe: () => ({ id: 'acc-trang', email: 'trang.lt@hcmus.edu.vn' }),
}));

// Giữ ApiError, isApiError thật; chỉ thay lời gọi mạng.
jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (path: string) => apiFn(path),
}));

jest.mock('../../shells', () => ({
  PageShell: ({
    name,
    children,
    footer,
  }: {
    name?: string;
    children: ReactNode;
    footer?: ReactNode;
  }) => (
    <main>
      <h1>{name}</h1>
      {children}
      {footer}
    </main>
  ),
}));

const link: MyAssignmentView = {
  id: 'asg-link',
  title: 'CSC10004: Ôn tập cấu trúc dữ liệu',
  classId: null,
  className: null,
  status: 'OPEN',
  questionCount: 4,
  attemptId: null,
  attemptStatus: null,
  answeredCount: 0,
  correctCount: null,
  openedAt: '2026-12-25T08:00:00.000Z',
  timeLimitMinutes: 15,
  antiCheat: null,
};

/** Bài qua link chưa bắt đầu không có trong GET /me/assignments; chỉ GET /me/assignments/{id} trả được. */
const serve = (one: MyAssignmentView | ApiError) =>
  apiFn.mockImplementation(async (path: string) => {
    if (path === '/me/assignments') return [];
    if (path !== '/me/assignments/asg-link') throw new Error(path);
    if (one instanceof ApiError) throw one;
    return one;
  });

const noLimit = tr(cLearner, 'intro.noTimeLimit');

describe('Intro: thông tin bài giao qua link trước khi bắt đầu (SCRUM-415)', () => {
  beforeEach(() => apiFn.mockReset());

  it('có giới hạn giờ thì ghi số phút, không ghi "Không giới hạn giờ"', async () => {
    serve(link);
    render(<Intro />);

    expect(
      await screen.findByRole('heading', { name: link.title }),
    ).toBeTruthy();
    expect(
      screen.getByText(tr(cLearner, 'intro.timeLimit', { minutes: 15 })),
    ).toBeTruthy();
    expect(screen.queryByText(noLimit)).toBeNull();
    expect(
      screen.getByText(tr(cLearner, 'intro.startHintTimed', { minutes: 15 })),
    ).toBeTruthy();
  });

  it('không giới hạn thì vẫn ghi "Không giới hạn giờ"', async () => {
    serve({ ...link, timeLimitMinutes: null });
    render(<Intro />);

    expect(await screen.findByText(noLimit)).toBeTruthy();
    expect(screen.getByText(tr(cLearner, 'intro.startHint'))).toBeTruthy();
  });

  it('bài giao cho lớp khác: báo ngay, không đoán giới hạn giờ, không có nút Bắt đầu', async () => {
    serve(new ApiError(403, 'NOT_A_RECIPIENT', 'Không có trong danh sách.'));
    render(<Intro />);

    expect(
      await screen.findByText(tr(cLearner, 'intro.otherClassTitle')),
    ).toBeTruthy();
    expect(screen.queryByText(noLimit)).toBeNull();
    expect(screen.queryByText(tr(cLearner, 'card.start'))).toBeNull();
  });
});

describe('Intro: hạn nộp (RB-154)', () => {
  const inMinutes = (n: number) =>
    new Date(Date.now() + n * 60_000 + 5_000).toISOString();

  beforeEach(() => apiFn.mockReset());

  it('hạn tới trước giới hạn thời gian: báo số phút thật còn lại', async () => {
    serve({ ...link, dueAt: inMinutes(12) });
    render(<Intro />);
    expect(
      await screen.findByText(
        tr(cLearner, 'intro.shortTitle', { span: '12 phút' }),
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(tr(cLearner, 'intro.fact.minutes', { count: 15 })),
    ).toBeTruthy();
  });

  it('còn đủ thời gian thì không cảnh báo; bài không đặt hạn ghi rõ', async () => {
    serve({ ...link, dueAt: inMinutes(16) });
    const { unmount } = render(<Intro />);
    await screen.findByText(tr(cLearner, 'intro.fact.notStarted'));
    expect(screen.queryByText(/^Bắt đầu bây giờ/)).toBeNull();
    unmount();

    serve({ ...link, dueAt: null });
    render(<Intro />);
    expect(await screen.findByText('Không đặt hạn')).toBeTruthy();
  });
});
