import type { ReactNode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MeResponse, QuizDetail } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import { Toaster } from '@classail/ui';
import { common, tr, type MessageKey } from '@classail/web-core/i18n';
import { dQuizHost } from '../../lib/i18n/messages/d-quiz-host';
import { eDue } from '../../lib/i18n/messages/e-due';
import { dAssignmentSettings } from '../../lib/i18n/messages/d-assignment-settings';
import { usePlanDialog } from '../../lib/plan';
import { plan } from '../../test/plan';
import QuizHost from './QuizHost';

const quizFn = jest.fn();
const classesFn = jest.fn();
const createFn = jest.fn();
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
  useSession: { getState: () => ({ me }), setState: jest.fn() },
  canTeachClasses: (m: Partial<MeResponse> | null) => !!m?.canTeachClasses,
}));

jest.mock('../live/api', () => ({
  liveErrorText: (e: unknown, fallback: string) =>
    e instanceof Error ? e.message : fallback,
  liveApi: {
    quiz: (...a: unknown[]) => quizFn(...a),
    classes: (...a: unknown[]) => classesFn(...a),
    create: (...a: unknown[]) => createFn(...a),
  },
}));

jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...a: unknown[]) => apiMock(...a),
}));

// Khung trang cần phiên đăng nhập; test chỉ cần nội dung bên trong.
jest.mock('../../shells', () => ({
  PageShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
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
  createFn.mockReset();
  apiMock.mockReset().mockResolvedValue({ id: 'assignment-1' });
  search = new URLSearchParams();
  usePlanDialog.setState({ feature: null });
});

describe('QuizHost: danh sách lớp theo loại tài khoản', () => {
  it('tài khoản quản trị tổ chức không gọi danh sách lớp và không báo lỗi tải (RB-43)', async () => {
    me = { canTeachClasses: false };
    classesFn.mockRejectedValue(new Error('REGULAR_ACCOUNT_ONLY'));
    render(<QuizHost />);

    expect(
      await screen.findByText(tr(dQuizHost, 'openPin')),
    ).toBeInTheDocument();
    expect(classesFn).not.toHaveBeenCalled();
    expect(
      screen.queryByText(tr(dQuizHost, 'classesFailed')),
    ).not.toBeInTheDocument();
  });

  it('gói Cá nhân Pro chọn được lớp để mở live', async () => {
    me = { canTeachClasses: true, plan: plan('PRO') };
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
      screen.queryByText(tr(dQuizHost, 'classLiveMore')),
    ).not.toBeInTheDocument();
  });

  it.each([
    ['PRO', 'CLASS', 'class-1'],
    ['FREE', 'OPEN', undefined],
  ] as const)(
    'mở từ trang nhóm (?class=), gói %s: phòng loại %s',
    async (code, kind, classId) => {
      search = new URLSearchParams('mode=live&class=class-1');
      me = { canTeachClasses: true, plan: plan(code) };
      createFn.mockResolvedValue({ id: 'live-1' });
      let answer: (page: unknown) => void = () => undefined;
      classesFn.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      const user = userEvent.setup();
      render(<QuizHost />);
      const open = await screen.findByRole('button', {
        name: tr(dQuizHost, 'create'),
      });
      // Chưa biết nhóm có live lớp hay không thì chưa cho mở phòng.
      expect(open).toBeDisabled();
      await act(async () =>
        answer({
          data: [{ id: 'class-1', name: 'CSC10004 · Nhóm 2', memberCount: 31 }],
          meta: { page: 1, pageSize: 100, total: 1 },
        }),
      );
      await user.click(open);
      expect(createFn).toHaveBeenCalledWith(expect.objectContaining({ kind }));
      expect(createFn.mock.calls[0][0].classId).toBe(classId);
    },
  );

  it('gói Miễn phí chỉ mở bằng PIN: lớp cá nhân ẩn, lớp cũ của tổ chức vẫn chọn được (RB-134, RB-135)', async () => {
    me = { canTeachClasses: true, plan: plan('FREE') };
    classesFn.mockResolvedValue({
      data: [
        {
          id: 'class-1',
          name: 'Ôn giải tích',
          memberCount: 18,
          orgName: null,
        },
        {
          id: 'class-2',
          name: 'CSC10004 · Nhóm 2',
          memberCount: 31,
          orgName: 'HCMUS',
        },
      ],
      meta: { page: 1, pageSize: 100, total: 2 },
    });
    const user = userEvent.setup();
    render(<QuizHost />);

    expect(await screen.findByText('CSC10004 · Nhóm 2')).toBeInTheDocument();
    expect(screen.queryByText('Ôn giải tích')).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: tr(dQuizHost, 'classLiveMore') }),
    );
    expect(usePlanDialog.getState().feature).toBe('CLASS_LIVE');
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

  it.each([
    ['máy chủ đã có bảng tin: gửi kèm câu nhắn (RB-147)', true],
    ['máy chủ chưa có bảng tin: không có ô nhắn', false],
  ])('%s', async (_name, ready) => {
    search = new URLSearchParams('mode=assign&class=class-1');
    classesFn.mockResolvedValue({
      data: [{ id: 'class-1', name: 'CSC10004 · Nhóm 2', memberCount: 31 }],
      meta: { page: 1, pageSize: 100, total: 1 },
    });
    apiMock.mockImplementation(async (path: string) => {
      if (path !== '/classes/class-1/posts') return { id: 'assignment-1' };
      if (!ready) throw new Error('404');
      return { data: [], meta: { page: 1, pageSize: 1, total: 0 } };
    });
    const user = userEvent.setup();
    render(<QuizHost />);
    const assign = await screen.findByRole('button', {
      name: tr(dQuizHost, 'assign'),
    });
    const label = tr(dQuizHost, 'note');
    if (ready)
      await user.type(await screen.findByLabelText(label), ' Làm trước nhé ');
    else expect(screen.queryByLabelText(label)).toBeNull();
    await user.click(assign);
    const body = apiMock.mock.calls.find((c) => c[0] === '/assignments')?.[1]
      .body;
    expect(body.classId).toBe('class-1');
    expect(body.note).toBe(ready ? 'Làm trước nhé' : undefined);
  });

  it('gói Miễn phí bấm Chống gian lận thì thấy giới thiệu gói, bài vẫn giao được không kèm chống gian lận (RB-134)', async () => {
    me = { canTeachClasses: true, plan: plan('FREE') };
    const user = userEvent.setup();
    render(<QuizHost />);
    const toggle = await screen.findByRole('switch', { name: ts('antiCheat') });
    await user.click(toggle);
    expect(usePlanDialog.getState().feature).toBe('ANTI_CHEAT');
    expect(toggle).not.toBeChecked();
    await user.click(
      screen.getByRole('button', { name: tr(dQuizHost, 'assign') }),
    );
    expect(apiMock).toHaveBeenCalledWith(
      '/assignments',
      expect.objectContaining({
        body: expect.objectContaining({ antiCheat: null }),
      }),
    );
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

describe('QuizHost: hạn nộp khi giao bài (RB-153)', () => {
  const assign = () =>
    screen.findByRole('button', { name: tr(dQuizHost, 'assign') });
  const dateField = () => screen.findByLabelText(tr(eDue, 'date'));
  const nextYear = new Date().getFullYear() + 1;

  beforeEach(() => {
    me = { canTeachClasses: true };
    search = new URLSearchParams('mode=assign');
    classesFn.mockResolvedValue({
      data: [],
      meta: { page: 1, pageSize: 100, total: 0 },
    });
  });

  it('chọn ngày thì giờ tự điền 23:59, gửi dueAt; Bỏ hạn thì không gửi trường này', async () => {
    const user = userEvent.setup();
    render(<QuizHost />);
    fireEvent.change(await dateField(), {
      target: { value: `${nextYear}-06-15` },
    });
    expect(screen.getByLabelText(tr(eDue, 'time'))).toHaveValue('23:59');
    await user.click(await assign());
    expect(apiMock.mock.calls[0][1].body.dueAt).toBe(
      new Date(nextYear, 5, 15, 23, 59).toISOString(),
    );

    await user.click(screen.getByRole('button', { name: tr(eDue, 'clear') }));
    await user.click(await assign());
    expect(apiMock.mock.calls[1][1].body).not.toHaveProperty('dueAt');
  });

  it('hạn đã qua thì báo lỗi ở ô hạn, không gọi API', async () => {
    const user = userEvent.setup();
    render(<QuizHost />);
    fireEvent.change(await dateField(), { target: { value: '2026-01-01' } });
    await user.click(await assign());
    expect(screen.getByRole('alert')).toHaveTextContent(
      tr(eDue, 'error.tooSoon', { min: 5 }),
    );
    expect(await dateField()).toBeInvalid();
    expect(apiMock).not.toHaveBeenCalled();
  });

  it('máy chủ chưa có hạn nộp: báo đang phát triển, giữ hạn đang nhập, không giao bài thiếu hạn', async () => {
    apiMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', 'Dữ liệu không hợp lệ.', [
        { field: 'dueAt', message: 'Trường này không được phép gửi lên.' },
      ]),
    );
    const user = userEvent.setup();
    render(
      <>
        <QuizHost />
        <Toaster />
      </>,
    );
    fireEvent.change(await dateField(), {
      target: { value: `${nextYear}-06-15` },
    });
    await user.click(await assign());
    expect(
      await screen.findByText(tr(common, 'inDevelopment')),
    ).toBeInTheDocument();
    expect(await dateField()).toHaveValue(`${nextYear}-06-15`);
    expect(apiMock).toHaveBeenCalledTimes(1);
  });
});
