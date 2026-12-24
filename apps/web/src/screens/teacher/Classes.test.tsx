import type { ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ClassSummary, MyClassView } from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { ApiError } from '@classail/web-core/api';
import { eClass } from '../../lib/i18n/messages/e-class';
import { ePlan } from '../../lib/i18n/messages/e-plan';
import { plan } from '../../test/plan';
import { P } from '../../routes';
import { useSettingsDialog } from '../../lib/settingsDialog';
import Classes from './Classes';

const apiMock = jest.fn();
const nav = jest.fn();
let me: { id: string; plan: ReturnType<typeof plan> };
let owned: Partial<ClassSummary>[] = [];
let learning: Partial<MyClassView>[] = [];
let createError: ApiError | null = null;

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => nav,
  useSearchParams: () => [new URLSearchParams(), jest.fn()],
}));
jest.mock('@classail/web-core/session', () => ({
  useMe: () => me,
  useSession: { getState: () => ({ me }), setState: jest.fn() },
}));
jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...a: unknown[]) => apiMock(...a),
}));
jest.mock('../../shells', () => ({
  refreshTeacherClasses: jest.fn(),
  TeacherShell: ({
    actions,
    children,
  }: {
    actions?: ReactNode;
    children: ReactNode;
  }) => (
    <main>
      <header>{actions}</header>
      {children}
    </main>
  ),
}));

const cls = (id: string, over: Partial<ClassSummary> = {}) => ({
  id,
  name: `Nhóm ${id}`,
  kind: 'GROUP' as const,
  code: `CODE${id}`,
  archived: false,
  memberCount: 5,
  createdAt: '2026-12-10T10:00:00.000Z',
  orgName: null,
  ...over,
});
const listOf = (data: unknown[]) => ({
  data,
  meta: { page: 1, pageSize: 100, total: data.length },
});

beforeEach(() => {
  me = { id: `acc-${Math.random()}`, plan: plan('FREE') };
  owned = [cls('1'), cls('2')];
  learning = [];
  createError = null;
  nav.mockReset();
  useSettingsDialog.setState({ section: null } as never);
  apiMock.mockReset();
  apiMock.mockImplementation(
    async (path: string, opts?: { method?: string }) => {
      if (path === '/classes' && opts?.method === 'POST') {
        if (createError) throw createError;
        return { id: 'new' };
      }
      if (path === '/classes') return listOf(owned);
      if (path === '/me/classes') return learning;
      if (path === '/me/assignments') return [];
      if (path === '/me') return me;
      return listOf([]);
    },
  );
});

const openCreate = async (user: ReturnType<typeof userEvent.setup>) => {
  await screen.findByText('Nhóm 1');
  await user.click(
    within(screen.getByRole('banner')).getByRole('button', {
      name: tr(
        eClass,
        me.plan.features.length ? 'list.create' : 'list.createAny',
      ),
    }),
  );
};

describe('Classes: tạo lớp hoặc nhóm theo gói (RB-125, RB-127)', () => {
  it('gói Miễn phí mặc định tạo Nhóm học', async () => {
    const user = userEvent.setup();
    render(<Classes />);
    await openCreate(user);
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText(tr(eClass, 'list.nameLabel')),
      'Ôn giải tích',
    );
    await user.click(
      within(dialog).getByRole('button', {
        name: tr(eClass, 'list.createGroup'),
      }),
    );
    expect(apiMock).toHaveBeenCalledWith('/classes', {
      method: 'POST',
      body: { name: 'Ôn giải tích', kind: 'GROUP' },
    });
    await waitFor(() => expect(nav).toHaveBeenCalledWith(P.classDetail('new')));
  });

  it('Cá nhân Pro mặc định là Lớp học', async () => {
    me.plan = plan('PRO');
    const user = userEvent.setup();
    render(<Classes />);
    await openCreate(user);
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('radio', {
        name: new RegExp(tr(eClass, 'kind.CLASS')),
      }),
    ).toBeChecked();
  });

  it('đủ 3 lớp thì nói cách gỡ thay vì mở hộp tạo; lớp lưu trữ và lớp tổ chức không tính', async () => {
    owned = [cls('1'), cls('2'), cls('3'), cls('4', { archived: true })];
    const user = userEvent.setup();
    render(<Classes />);
    await openCreate(user);
    expect(
      await screen.findByRole('dialog', {
        name: tr(ePlan, 'limit.title', { max: 3, plan: 'Miễn phí' }),
      }),
    ).toBeInTheDocument();

    expect(apiMock).not.toHaveBeenCalledWith(
      '/classes',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('lớp cũ của tổ chức không chiếm chỗ trong gói (RB-135)', async () => {
    owned = [cls('1'), cls('2'), cls('3', { orgName: 'HCMUS' })];
    const user = userEvent.setup();
    render(<Classes />);
    await openCreate(user);
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByLabelText(tr(eClass, 'list.nameLabel')),
    ).toBeInTheDocument();
  });

  it('máy chủ báo hết chỗ (tạo ở máy khác) thì cũng hiện hộp hạn mức', async () => {
    createError = new ApiError(422, 'PLAN_LIMIT_REACHED', 'Đã đủ 3 lớp.');
    const user = userEvent.setup();
    render(<Classes />);
    await openCreate(user);
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText(tr(eClass, 'list.nameLabel')),
      'Ôn giải tích',
    );
    await user.click(
      within(dialog).getByRole('button', {
        name: tr(eClass, 'list.createGroup'),
      }),
    );
    expect(
      await screen.findByRole('dialog', {
        name: tr(ePlan, 'limit.title', { max: 3, plan: 'Miễn phí' }),
      }),
    ).toBeInTheDocument();
  });
});

it('tab Tôi học hiện lớp đang học, gọi chủ nhóm là Trưởng nhóm', async () => {
  learning = [
    {
      id: 'c9',
      name: 'CLB Olympic Toán',
      kind: 'GROUP',
      teacherName: 'Trần Minh Khoa',
      memberCount: 30,
      archived: false,
    },
  ];
  const user = userEvent.setup();
  render(<Classes />);
  await user.click(
    await screen.findByRole('tab', {
      name: tr(eClass, 'list.tabLearnCount', { count: 1 }),
    }),
  );
  expect(await screen.findByText('CLB Olympic Toán')).toBeInTheDocument();
  expect(
    screen.getByText(
      tr(eClass, 'list.ownerLine.GROUP', { name: 'Trần Minh Khoa', count: 30 }),
    ),
  ).toBeInTheDocument();
});
