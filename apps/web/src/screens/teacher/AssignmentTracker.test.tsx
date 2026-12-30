import type { ReactNode } from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AssignmentDetail } from '@classail/contracts';
import { Toaster } from '@classail/ui';
import { tr } from '@classail/web-core/i18n';
import { common } from '@classail/web-core/i18n/messages/common';
import { dAssignmentTracker } from '../../lib/i18n/messages/d-assignment-tracker';
import { eDue } from '../../lib/i18n/messages/e-due';
import { dViolations } from '../../lib/i18n/messages/d-violations';
import AssignmentTracker from './AssignmentTracker';

const apiMock = jest.fn();
let search = '';

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  Navigate: () => null,
  useNavigate: () => jest.fn(),
  useParams: () => ({ id: 'asg-csc10003' }),
  useSearchParams: () => [new URLSearchParams(search), jest.fn()],
}));

// Khung trang đọc phiên đăng nhập; nút thao tác nằm trong `actions`.
jest.mock('../../shells', () => ({
  PageShell: ({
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

jest.mock('@classail/web-core/api', () => {
  const actual = jest.requireActual('@classail/web-core/api');
  return { ...actual, api: (...a: unknown[]) => apiMock(...a) };
});

const t = (key: string, vars?: Record<string, string | number>) =>
  tr(dAssignmentTracker, key as never, vars);

function detail(overrides: Partial<AssignmentDetail> = {}): AssignmentDetail {
  return {
    id: 'asg-csc10003',
    title: 'CSC10003 · Ôn tập con trỏ',
    classId: 'class-csc10003',
    className: 'CSC10003 · Nhóm 1',
    status: 'CLOSED',
    recipientCount: 2,
    submittedCount: 1,
    openedAt: '2026-12-01T08:00:00.000Z',
    closedAt: '2026-12-02T08:00:00.000Z',
    quizId: 'quiz-csc10003',
    questionCount: 2,
    completionRate: 50,
    recipients: [
      {
        accountId: 'hcmus-huy',
        name: 'Phạm Quốc Huy',
        status: 'SUBMITTED',
        activated: true,
        answeredCount: 2,
        submittedAt: '2026-12-01T09:00:00.000Z',
      },
      {
        accountId: 'hcmus-ngoc',
        name: 'Trần Bảo Ngọc',
        status: 'NOT_STARTED',
        activated: true,
        answeredCount: 0,
        submittedAt: null,
      },
    ],
    ...overrides,
  };
}

describe('AssignmentTracker: sửa bài đã giao (BR-26, RB-105)', () => {
  beforeEach(() => {
    apiMock.mockReset();
    search = '';
  });

  it('đổi tên gửi PATCH title đã trim và hiện tên mới; hộp có câu giải thích không đổi câu hỏi, lớp', async () => {
    apiMock.mockResolvedValueOnce(detail({ status: 'OPEN', closedAt: null }));
    render(<AssignmentTracker />);
    await userEvent.click(
      await screen.findByRole('button', { name: t('edit') }),
    );

    expect(screen.getByText(t('rename.locked'))).toBeInTheDocument();
    const input = screen.getByLabelText(t('rename.label'));
    expect(input).toHaveValue('CSC10003 · Ôn tập con trỏ');

    apiMock.mockResolvedValueOnce(
      detail({ status: 'OPEN', closedAt: null, title: 'CSC10003 · Làm bù' }),
    );
    await userEvent.clear(input);
    await userEvent.type(input, '  CSC10003 · Làm bù  ');
    await userEvent.click(
      screen.getByRole('button', { name: tr(common, 'action.saveChanges') }),
    );

    expect(apiMock).toHaveBeenLastCalledWith('/assignments/asg-csc10003', {
      method: 'PATCH',
      body: { title: 'CSC10003 · Làm bù' },
    });
    // Lưu xong thì đóng hộp đổi tên.
    await waitFor(() =>
      expect(screen.queryByText(t('rename.locked'))).not.toBeInTheDocument(),
    );
  });

  it('tên rỗng báo lỗi, không gọi API', async () => {
    apiMock.mockResolvedValueOnce(detail());
    search = 'edit=1';
    render(<AssignmentTracker />);
    const input = await screen.findByLabelText(t('rename.label'));
    await userEvent.clear(input);
    await userEvent.click(
      screen.getByRole('button', { name: tr(common, 'action.saveChanges') }),
    );
    expect(screen.getByText(t('rename.empty'))).toBeInTheDocument();
    expect(apiMock).toHaveBeenCalledTimes(1);
  });

  it('bài đã đóng có nút Mở lại; xác nhận báo kết quả tạm ẩn rồi gửi PATCH status OPEN', async () => {
    apiMock.mockResolvedValueOnce(detail());
    render(<AssignmentTracker />);
    await userEvent.click(
      await screen.findByRole('button', { name: t('reopen.action') }),
    );

    expect(screen.getByText(t('reopen.hidden'))).toBeInTheDocument();
    apiMock.mockResolvedValueOnce(detail({ status: 'OPEN', closedAt: null }));
    await userEvent.click(
      screen
        .getAllByRole('button', { name: t('reopen.action') })
        .at(-1) as HTMLElement,
    );

    expect(apiMock).toHaveBeenLastCalledWith('/assignments/asg-csc10003', {
      method: 'PATCH',
      body: { status: 'OPEN' },
    });
    // Bài mở lại: có nút Đóng bài, không còn nút Mở lại.
    expect(
      await screen.findByRole('button', { name: t('close') }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: t('reopen.action') }),
    ).not.toBeInTheDocument();
  });

  it('bài đang mở không có nút Mở lại', async () => {
    apiMock.mockResolvedValueOnce(detail({ status: 'OPEN', closedAt: null }));
    render(<AssignmentTracker />);
    await screen.findByRole('button', { name: t('close') });
    expect(
      screen.queryByRole('button', { name: t('reopen.action') }),
    ).not.toBeInTheDocument();
  });
});

describe('AssignmentTracker: số vi phạm chống gian lận (RB-107, RB-108)', () => {
  const tv = (key: string, vars?: Record<string, string | number>) =>
    tr(dViolations, key as never, vars);
  const antiCheat = {
    detectLeavePage: true,
    requireFullscreen: true,
    blockCopy: true,
    blurOnLeave: true,
    watermark: false,
    maxViolations: 3,
  };

  beforeEach(() => {
    apiMock.mockReset();
    search = '';
  });

  it('bài không bật chống gian lận: không có cột vi phạm, không có nút chi tiết', async () => {
    apiMock.mockResolvedValueOnce(detail({ antiCheat: null }));
    render(<AssignmentTracker />);
    await screen.findByText('Phạm Quốc Huy');
    expect(
      screen.queryByRole('columnheader', { name: tv('col.counted') }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: tv('detailsFor', { name: 'Phạm Quốc Huy' }),
      }),
    ).not.toBeInTheDocument();
  });

  it('bài bật: cột theo biện pháp, số theo loại, "n/giới hạn", nhãn tự nộp; thiếu số thì "—"', async () => {
    apiMock.mockResolvedValueOnce(
      detail({
        antiCheat,
        recipients: [
          {
            accountId: 'hcmus-huy',
            name: 'Phạm Quốc Huy',
            status: 'AUTO_CLOSED',
            closeReason: 'VIOLATIONS',
            activated: true,
            answeredCount: 1,
            submittedAt: null,
            violationCount: 4,
            violations: {
              LEAVE_PAGE: 3,
              FULLSCREEN_EXIT: 1,
              COPY: 2,
              PASTE: 1,
            },
          },
          // API chưa trả số vi phạm (SCRUM-276).
          {
            accountId: 'hcmus-ngoc',
            name: 'Trần Bảo Ngọc',
            status: 'SUBMITTED',
            activated: true,
            answeredCount: 2,
            submittedAt: '2026-12-01T09:00:00.000Z',
          },
        ],
      }),
    );
    render(<AssignmentTracker />);

    for (const key of [
      'col.leavePage',
      'col.fullscreenExit',
      'col.copyPaste',
      'col.counted',
    ])
      expect(
        await screen.findByRole('columnheader', { name: tv(key) }),
      ).toBeInTheDocument();
    expect(screen.getByText(tv('note.limit', { max: 3 }))).toBeInTheDocument();

    const huy = screen.getByText('Phạm Quốc Huy').closest('tr') as HTMLElement;
    const cells = within(huy)
      .getAllByRole('cell')
      .map((c) => c.textContent);
    expect(cells).toEqual(
      expect.arrayContaining(['3', '1', '3', expect.stringContaining('4/3')]),
    );
    expect(within(huy).getByText(tv('autoSubmitted'))).toBeInTheDocument();

    const ngoc = screen.getByText('Trần Bảo Ngọc').closest('tr') as HTMLElement;
    expect(
      within(ngoc).queryByText(tv('autoSubmitted')),
    ).not.toBeInTheDocument();
    expect(
      within(ngoc)
        .getAllByRole('cell')
        .filter((c) => c.textContent?.startsWith('—')).length,
    ).toBeGreaterThanOrEqual(4);
  });

  it('bấm Chi tiết hiện toast "Tính năng đang được phát triển"', async () => {
    apiMock.mockResolvedValueOnce(
      detail({
        antiCheat: { ...antiCheat, maxViolations: null },
        recipients: [
          {
            accountId: 'hcmus-huy',
            name: 'Phạm Quốc Huy',
            status: 'SUBMITTED',
            activated: true,
            answeredCount: 2,
            submittedAt: '2026-12-01T09:00:00.000Z',
            violationCount: 1,
            violations: { LEAVE_PAGE: 1 },
          },
        ],
      }),
    );
    render(
      <>
        <AssignmentTracker />
        <Toaster />
      </>,
    );
    expect(await screen.findByText(tv('note.recordOnly'))).toBeInTheDocument();
    const msg = tr(common, 'inDevelopment');
    const before = screen.queryAllByText(msg).length;
    await userEvent.click(
      screen.getByRole('button', {
        name: tv('detailsFor', { name: 'Phạm Quốc Huy' }),
      }),
    );
    await waitFor(() =>
      expect(screen.getAllByText(msg)).toHaveLength(before + 1),
    );
  });
});

describe('AssignmentTracker: hạn nộp (RB-153, RB-154)', () => {
  const year = new Date().getFullYear() + 1;
  const dueAt = new Date(year, 5, 15, 23, 59).toISOString();
  const later = new Date(year, 5, 18, 23, 59).toISOString();
  const open = { status: 'OPEN', closedAt: null } as const;
  const save = () =>
    userEvent.click(
      screen.getByRole('button', { name: tr(common, 'action.saveChanges') }),
    );
  const setDate = (value: string) =>
    fireEvent.change(screen.getByLabelText(tr(eDue, 'date')), {
      target: { value },
    });

  beforeEach(() => {
    apiMock.mockReset();
    search = '';
  });

  it('bài đang mở có hạn: hiện khung báo hạn; chưa có hạn thì không', async () => {
    apiMock.mockResolvedValueOnce(detail({ ...open, dueAt }));
    const { unmount } = render(<AssignmentTracker />);
    expect(await screen.findByText(t('dueBannerText'))).toBeInTheDocument();
    unmount();
    apiMock.mockResolvedValueOnce(detail(open));
    render(<AssignmentTracker />);
    await screen.findByRole('button', { name: t('close') });
    expect(screen.queryByText(t('dueBannerText'))).not.toBeInTheDocument();
  });

  it('lùi hạn chỉ gửi dueAt, không gửi tên không đổi', async () => {
    apiMock.mockResolvedValueOnce(detail({ ...open, dueAt }));
    search = 'edit=1';
    render(<AssignmentTracker />);
    await screen.findByLabelText(t('rename.label'));
    setDate(`${year}-06-18`);
    expect(screen.getByText(/^Lùi thêm 3 ngày: bài tự đóng/)).toBeVisible();
    apiMock.mockResolvedValueOnce(detail({ ...open, dueAt: later }));
    await save();
    expect(apiMock).toHaveBeenLastCalledWith('/assignments/asg-csc10003', {
      method: 'PATCH',
      body: { dueAt: later },
    });
  });

  it('Bỏ hạn gửi dueAt null; không đổi gì thì đóng hộp, không gọi API', async () => {
    apiMock.mockResolvedValueOnce(detail({ ...open, dueAt }));
    search = 'edit=1';
    render(<AssignmentTracker />);
    await screen.findByLabelText(t('rename.label'));
    await save();
    expect(apiMock).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: t('edit') }));
    await userEvent.click(
      screen.getByRole('button', { name: tr(eDue, 'clear') }),
    );
    apiMock.mockResolvedValueOnce(detail({ ...open, dueAt: null }));
    await save();
    expect(apiMock).toHaveBeenLastCalledWith('/assignments/asg-csc10003', {
      method: 'PATCH',
      body: { dueAt: null },
    });
  });

  it('bài đã đóng: hộp Sửa bài không có hạn; mở lại kèm hạn mới', async () => {
    apiMock.mockResolvedValueOnce(detail({ dueAt, closedByDue: true }));
    search = 'edit=1';
    render(<AssignmentTracker />);
    await screen.findByLabelText(t('rename.label'));
    expect(screen.queryByLabelText(tr(eDue, 'date'))).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: tr(common, 'action.cancel') }),
    );

    await userEvent.click(
      screen.getByRole('button', { name: t('reopen.action') }),
    );
    expect(
      screen.getByText(t('reopen.counts', { waiting: 1, done: 1 })),
    ).toBeInTheDocument();
    setDate(`${year}-06-18`);
    apiMock.mockResolvedValueOnce(detail({ ...open, dueAt: later }));
    await userEvent.click(
      screen
        .getAllByRole('button', { name: t('reopen.action') })
        .at(-1) as HTMLElement,
    );
    expect(apiMock).toHaveBeenLastCalledWith('/assignments/asg-csc10003', {
      method: 'PATCH',
      body: { status: 'OPEN', dueAt: later },
    });
  });
});
