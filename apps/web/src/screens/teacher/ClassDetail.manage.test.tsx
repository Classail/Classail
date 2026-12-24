import type { ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ClassDetail as ClassDetailView } from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { eClass } from '../../lib/i18n/messages/e-class';
import { ePlan } from '../../lib/i18n/messages/e-plan';
import { usePlanDialog } from '../../lib/plan';
import { plan } from '../../test/plan';
import ClassDetail from './ClassDetail';

const CLASS_ID = 'class-1';

/** Lớp phía "máy chủ": PATCH và unarchive trong test sửa biến này rồi trả bản mới. */
let server: ClassDetailView;
let me: { id: string; plan: ReturnType<typeof plan> };
const apiMock = jest.fn();
const refreshTeacherClasses = jest.fn();

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => jest.fn(),
  useParams: () => ({ classId: 'class-1' }),
}));

jest.mock('@classail/web-core/session', () => ({
  useMe: () => me,
  useSession: { getState: () => ({ me }), setState: jest.fn() },
}));

// jsdom không có matchMedia.
jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => false }));

jest.mock('../../shells', () => ({
  refreshTeacherClasses: () => refreshTeacherClasses(),
  TeacherShell: ({
    title,
    actions,
    children,
  }: {
    title: ReactNode;
    actions?: ReactNode;
    children: ReactNode;
  }) => (
    <div>
      <h1>{title}</h1>
      {actions}
      {children}
    </div>
  ),
}));

jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...a: unknown[]) => apiMock(...a),
}));

jest.mock('./ClassGradebook', () => ({
  ClassGradebook: ({ readOnly }: { readOnly?: boolean }) => (
    <p>{readOnly ? 'bảng điểm chỉ xem' : 'bảng điểm'}</p>
  ),
}));

function classView(patch: Partial<ClassDetailView> = {}): ClassDetailView {
  return {
    id: CLASS_ID,
    orgId: 'org-1',
    orgName: 'Trường Đại học Khoa học Tự nhiên',
    name: 'CSC22101 · Nhóm 1',
    code: 'ABC123',
    archived: false,
    memberCount: 0,
    createdAt: '2026-11-20T10:00:00.000Z',
    liveForm: null,
    ...patch,
  };
}

beforeEach(() => {
  server = classView();
  me = { id: 'acc-ha', plan: plan('FREE') };
  usePlanDialog.setState({ feature: null });
  apiMock.mockReset();
  refreshTeacherClasses.mockReset();
  apiMock.mockImplementation(
    async (
      path: string,
      opts?: { method?: string; body?: { name: string } },
    ) => {
      if (path === `/classes/${CLASS_ID}` && opts?.method === 'PATCH') {
        server = { ...server, name: opts.body?.name ?? server.name };
        return server;
      }
      if (path === `/classes/${CLASS_ID}/unarchive`) {
        server = { ...server, archived: false };
        return server;
      }
      if (path === `/classes/${CLASS_ID}`) return server;
      if (path === `/classes/${CLASS_ID}/members`) return [];
      if (path === '/assignments' || path === '/quizzes')
        return { data: [], page: 1, pageSize: 100, total: 0 };
      throw new Error(`Không có dữ liệu mẫu cho ${path}`);
    },
  );
});

describe('ClassDetail: đổi tên và mở lại lớp', () => {
  it('đổi tên lớp qua hộp thoại, tiêu đề và thanh bên cập nhật', async () => {
    const user = userEvent.setup();
    render(<ClassDetail />);
    expect(
      await screen.findByRole('heading', { name: 'CSC22101 · Nhóm 1' }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: tr(eClass, 'detail.rename.button') }),
    );
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByLabelText(tr(eClass, 'list.nameLabel'));
    await user.clear(input);
    await user.type(input, 'CSC22101 · Nhóm 2');
    await user.click(
      within(dialog).getByRole('button', {
        name: tr(eClass, 'detail.rename.save'),
      }),
    );

    expect(apiMock).toHaveBeenCalledWith(`/classes/${CLASS_ID}`, {
      method: 'PATCH',
      body: { name: 'CSC22101 · Nhóm 2', kind: 'CLASS' },
    });
    expect(
      await screen.findByRole('heading', { name: 'CSC22101 · Nhóm 2' }),
    ).toBeInTheDocument();
    expect(refreshTeacherClasses).toHaveBeenCalled();
  });

  it('tên trống thì báo ngay dưới ô, không gọi máy chủ', async () => {
    const user = userEvent.setup();
    render(<ClassDetail />);
    await user.click(
      await screen.findByRole('button', {
        name: tr(eClass, 'detail.rename.button'),
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.clear(
      within(dialog).getByLabelText(tr(eClass, 'list.nameLabel')),
    );
    await user.click(
      within(dialog).getByRole('button', {
        name: tr(eClass, 'detail.rename.save'),
      }),
    );
    expect(
      within(dialog).getByText(tr(eClass, 'list.nameRequired')),
    ).toBeInTheDocument();
    expect(apiMock).not.toHaveBeenCalledWith(
      `/classes/${CLASS_ID}`,
      expect.objectContaining({ method: 'PATCH' }),
    );
  });

  it('lớp đã lưu trữ có nút Mở lại lớp; bấm thì lớp hoạt động lại và có lại nút Lưu trữ', async () => {
    server = classView({ archived: true });
    const user = userEvent.setup();
    render(<ClassDetail />);

    await user.click(
      await screen.findByRole('button', {
        name: tr(eClass, 'detail.unarchive.button', { noun: 'lớp' }),
      }),
    );

    expect(apiMock).toHaveBeenCalledWith(`/classes/${CLASS_ID}/unarchive`, {
      method: 'POST',
    });
    expect(
      await screen.findByRole('button', {
        name: tr(eClass, 'detail.archive.button', { noun: 'lớp' }),
      }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('button', {
          name: tr(eClass, 'detail.unarchive.button', { noun: 'lớp' }),
        }),
      ).not.toBeInTheDocument(),
    );
    expect(refreshTeacherClasses).toHaveBeenCalled();
  });

  it('lớp đang hoạt động không có nút Mở lại lớp', async () => {
    render(<ClassDetail />);
    expect(
      await screen.findByRole('button', {
        name: tr(eClass, 'detail.archive.button', { noun: 'lớp' }),
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: tr(eClass, 'detail.unarchive.button', { noun: 'lớp' }),
      }),
    ).not.toBeInTheDocument();
  });
});

describe('ClassDetail: tính năng theo gói của chủ lớp (RB-134)', () => {
  const personal = (patch: Partial<ClassDetailView> = {}) =>
    classView({ orgName: null, ...patch });

  it('nhóm của gói Miễn phí: không có bảng điểm, bấm mục Pro thì mở giới thiệu gói', async () => {
    server = personal({ kind: 'GROUP' });
    const user = userEvent.setup();
    render(<ClassDetail />);
    await screen.findByRole('heading', { name: 'CSC22101 · Nhóm 1' });
    expect(screen.queryByText(/bảng điểm/)).not.toBeInTheDocument();
    expect(
      screen.queryByText(tr(eClass, 'detail.form.title')),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: tr(eClass, 'detail.assign', { noun: 'nhóm' }),
      }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', {
        name: new RegExp(tr(eClass, 'pro.GRADEBOOK.title')),
      }),
    );
    expect(usePlanDialog.getState().feature).toBe('GRADEBOOK');
    await user.click(
      screen.getByRole('button', {
        name: `${tr(eClass, 'detail.importStudents')} ${tr(ePlan, 'pro')}`,
      }),
    );
    expect(usePlanDialog.getState().feature).toBe('ROSTER_IMPORT');
  });

  it('Cá nhân Pro: đủ bảng điểm, biểu mẫu live, không còn mục mở thêm', async () => {
    me.plan = plan('PRO');
    server = personal();
    render(<ClassDetail />);
    expect(await screen.findByText('bảng điểm')).toBeInTheDocument();
    expect(
      screen.getByText(tr(eClass, 'detail.form.title')),
    ).toBeInTheDocument();
    expect(screen.queryByText(tr(eClass, 'pro.title'))).not.toBeInTheDocument();
  });

  it('Pro hết hạn: bảng điểm chỉ xem (RB-126)', async () => {
    me.plan = plan('EXPIRED');
    server = personal();
    render(<ClassDetail />);
    expect(await screen.findByText('bảng điểm chỉ xem')).toBeInTheDocument();
  });

  it('lớp cũ của tổ chức không khoá theo gói cá nhân (RB-135)', async () => {
    render(<ClassDetail />);
    expect(await screen.findByText('bảng điểm')).toBeInTheDocument();
    expect(screen.queryByText(tr(eClass, 'pro.title'))).not.toBeInTheDocument();
  });

  it('đủ 50 người học thì báo người mới không vào được', async () => {
    me.plan = plan('FREE', {
      used: {
        classes: 1,
        learners: 50,
        concurrentLive: 0,
        aiCallsThisMonth: 0,
      },
    });
    server = personal();
    render(<ClassDetail />);
    expect(
      await screen.findByText(
        tr(ePlan, 'limit.full', { max: 50, plan: 'Miễn phí' }),
      ),
    ).toBeInTheDocument();
  });

  it('đổi Nhóm học thành Lớp học mà giữ tên thì vẫn lưu (RB-127)', async () => {
    server = personal({ kind: 'GROUP' });
    const user = userEvent.setup();
    render(<ClassDetail />);
    await user.click(
      await screen.findByRole('button', {
        name: tr(eClass, 'detail.rename.button'),
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(
      within(dialog).getByRole('radio', {
        name: new RegExp(tr(eClass, 'kind.CLASS')),
      }),
    );
    await user.click(
      within(dialog).getByRole('button', {
        name: tr(eClass, 'detail.rename.save'),
      }),
    );
    expect(apiMock).toHaveBeenCalledWith(`/classes/${CLASS_ID}`, {
      method: 'PATCH',
      body: { name: 'CSC22101 · Nhóm 1', kind: 'CLASS' },
    });
  });
});
