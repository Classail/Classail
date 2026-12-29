import { render, screen } from '@testing-library/react';
import type { MeResponse } from '@classail/contracts';
import { P } from '../../routes';
import { RequireTournamentCreator, canCreateTournament } from './common';

// SCRUM-385, RB-111: chỉ quản trị tổ chức (giải cấp tổ chức) và giảng viên (giải cấp lớp) tạo được giải. Mọi tài khoản
// thường đều soạn được quiz (`modes` có `teacher`), nên xét theo vai trò trong tổ chức.

let me: MeResponse | null = null;

jest.mock('@classail/web-core/router', () => ({
  Navigate: ({ to }: { to: string }) => <p>chuyển tới {to}</p>,
}));
jest.mock('@classail/web-core/session', () => ({
  ...jest.requireActual('@classail/web-core/session'),
  useMe: () => me,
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
  it.each<[string, MeResponse | null, boolean]>([
    ['quản trị tổ chức', account('ADMIN'), true],
    ['giảng viên của tổ chức', account('TEACHER'), true],
    ['người học', account('LEARNER'), false],
    ['chưa đăng nhập', null, false],
  ])('%s', (_name, who, expected) => {
    expect(canCreateTournament(who)).toBe(expected);
  });
});

describe('RequireTournamentCreator (SCRUM-385)', () => {
  it('người học mở thẳng /tournaments/new: sang trang Không có quyền, cần vai trò Giảng viên', () => {
    me = account('LEARNER');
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
    render(
      <RequireTournamentCreator>
        <Form />
      </RequireTournamentCreator>,
    );
    expect(screen.getByText('Form tạo giải')).toBeInTheDocument();
  });

  it('quản trị tổ chức thấy form tạo giải', () => {
    me = account('ADMIN');
    render(
      <RequireTournamentCreator>
        <Form />
      </RequireTournamentCreator>,
    );
    expect(screen.getByText('Form tạo giải')).toBeInTheDocument();
  });
});
