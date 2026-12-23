import type { MeResponse } from '@classail/contracts';
import { canUseTeacherApp } from './teacher';

const me = (patch: Partial<MeResponse>): MeResponse =>
  ({
    id: '11111111-1111-4111-8111-111111111111',
    email: 'ha.nt@hcmus.edu.vn',
    name: 'Nguyễn Thu Hà',
    emailVerified: true,
    activeOrgId: null,
    memberships: [],
    modes: ['teacher'],
    canTeachClasses: true,
    ...patch,
  }) as MeResponse;

describe('canUseTeacherApp', () => {
  it('tài khoản thường dùng được app, không cần thuộc tổ chức (RB-46)', () => {
    expect(canUseTeacherApp(me({}))).toBe(true);
  });

  it('máy chủ báo không dạy lớp được thì không', () => {
    expect(canUseTeacherApp(me({ canTeachClasses: false }))).toBe(false);
    expect(
      canUseTeacherApp(me({ modes: ['learner'], canTeachClasses: false })),
    ).toBe(false);
  });

  it('tài khoản quản trị tổ chức không dùng app (RB-43)', () => {
    expect(
      canUseTeacherApp(me({ modes: ['admin'], canTeachClasses: true })),
    ).toBe(false);
  });
});
