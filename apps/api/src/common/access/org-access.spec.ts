import type { AuthUser } from '../auth/auth-user';
import { AppError } from '../errors/app-error';
import {
  canTeachClasses,
  isAdminAccount,
  modesFor,
  requireRegularAccount,
  requireTeacherRole,
} from './org-access';

const user = (memberships: AuthUser['memberships']): AuthUser => ({
  id: '00000000-0000-0000-0000-000000000001',
  email: 'test@hcmus.edu.vn',
  name: 'Tài khoản thử',
  activeOrgId: memberships[0]?.orgId ?? null,
  memberships,
});
const ORG = '00000000-0000-0000-0000-0000000000aa';

describe('org-access (RB-43, RB-46)', () => {
  it('tài khoản ngoài tổ chức chỉ có giao diện soạn quiz, không có lớp', () => {
    const u = user([]);
    expect(modesFor(u)).toEqual(['teacher']);
    expect(canTeachClasses(u)).toBe(false);
    expect(() => requireTeacherRole(u)).toThrow(AppError);
  });

  it('Người học trong tổ chức có thêm giao diện Người học', () => {
    expect(modesFor(user([{ orgId: ORG, role: 'LEARNER' }]))).toEqual([
      'teacher',
      'learner',
    ]);
  });

  it('Giảng viên trong tổ chức dạy lớp được', () => {
    expect(canTeachClasses(user([{ orgId: ORG, role: 'TEACHER' }]))).toBe(true);
  });

  it('tài khoản quản trị chỉ có giao diện Quản trị và không soạn quiz', () => {
    const u = user([{ orgId: ORG, role: 'ADMIN' }]);
    expect(isAdminAccount(u)).toBe(true);
    expect(modesFor(u)).toEqual(['admin']);
    expect(() => requireRegularAccount(u)).toThrow(AppError);
  });
});
