import { render, screen } from '@testing-library/react';
import type { MeResponse, Mode } from '@classail/contracts';
import { P } from '../../routes';
import { RequireTournamentCreator, canCreateTournament } from './common';

// SCRUM-385, RB-111: chỉ quản trị tổ chức (giải cấp tổ chức) và giảng viên (giải cấp lớp) tạo được giải. Mọi tài khoản
// thường đều có giao diện soạn quiz (`teacher`), nên không xét theo giao diện đang dùng mà theo vai trò trong tổ chức.

let me: MeResponse | null = null;
let mode: Mode = 'teacher';

jest.mock('@classail/web-core/router', () => ({
  Navigate: ({ to }: { to: string }) => <p>chuyển tới {to}</p>,
}));
jest.mock('@classail/web-core/session', () => ({
  ...jest.requireActual('@classail/web-core/session'),
  useMe: () => me,
  useSession: (pick: (s: { mode: Mode; me: MeResponse | null }) => unknown) =>
    pick({ mode, me }),
}));

const ORG = 'org-hcmus';

function account(
  role: 'ADMIN' | 'TEACHER' | 'LEARNER',
  overrides: Partial<MeResponse> = {},
): MeResponse {
  return {
    id: 'acc-1',
    email: 'sv.tran@hcmus.edu.vn',
    name: 'Trần Minh',
    modes: role === 'ADMIN' ? ['admin'] : ['teacher', 'learner'],
    activeOrgId: ORG,
    canTeachClasses: role === 'TEACHER',
    memberships: [{ orgId: ORG, orgName: 'HCMUS', role }],
    ...overrides,
  } as MeResponse;
}

const Form = () => <p>Form tạo giải</p>;

describe('canCreateTournament (SCRUM-385, RB-111)', () => {
  it.each<[string, MeResponse | null, Mode, boolean]>([
    ['quản trị tổ chức ở giao diện Quản trị', account('ADMIN'), 'admin', true],
    ['giảng viên của tổ chức', account('TEACHER'), 'teacher', true],
    [
      'giảng viên đang ở giao diện Người học',
      account('TEACHER'),
      'learner',
      true,
    ],
    [
      'người học đang ở giao diện soạn quiz',
      account('LEARNER'),
      'teacher',
      false,
    ],
    ['người học ở giao diện Người học', account('LEARNER'), 'learner', false],
    ['chưa đăng nhập', null, 'teacher', false],
  ])('%s', (_name, who, current, expected) => {
    expect(canCreateTournament(who, current)).toBe(expected);
  });
});

describe('RequireTournamentCreator (SCRUM-385)', () => {
  it('người học mở thẳng /tournaments/new: sang trang Không có quyền, cần vai trò Giảng viên', () => {
    me = account('LEARNER');
    mode = 'teacher';
    render(
      <RequireTournamentCreator>
        <Form />
      </RequireTournamentCreator>,
    );
    expect(screen.queryByText('Form tạo giải')).toBeNull();
    expect(
      screen.getByText(`chuyển tới ${P.forbiddenNeed('teacher')}`),
    ).toBeInTheDocument();
  });

  it('giảng viên của tổ chức thấy form tạo giải', () => {
    me = account('TEACHER');
    mode = 'teacher';
    render(
      <RequireTournamentCreator>
        <Form />
      </RequireTournamentCreator>,
    );
    expect(screen.getByText('Form tạo giải')).toBeInTheDocument();
  });

  it('quản trị tổ chức thấy form tạo giải', () => {
    me = account('ADMIN');
    mode = 'admin';
    render(
      <RequireTournamentCreator>
        <Form />
      </RequireTournamentCreator>,
    );
    expect(screen.getByText('Form tạo giải')).toBeInTheDocument();
  });
});
