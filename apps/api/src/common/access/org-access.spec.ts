import type { AuthUser } from '../auth/auth-user';
import { AppError } from '../errors/app-error';
import {
  canTeachClasses,
  hasRole,
  isAdminAccount,
  modesFor,
  requireAdminOf,
  requireLearnerRole,
  requireOwner,
  requireRegularAccount,
  requireTeacherRole,
} from './org-access';

const user = (
  memberships: AuthUser['memberships'],
  id = '00000000-0000-0000-0000-000000000001',
  activeOrgId?: string | null,
): AuthUser => ({
  id,
  email: 'test@hcmus.edu.vn',
  name: 'Tài khoản thử',
  activeOrgId:
    activeOrgId !== undefined ? activeOrgId : (memberships[0]?.orgId ?? null),
  memberships,
});

const ORG_A = '00000000-0000-0000-0000-0000000000aa';
const ORG_B = '00000000-0000-0000-0000-0000000000bb';

describe('org-access (RB-31, RB-43, RB-44, RB-46) [SCRUM-61]', () => {
  describe('hasRole', () => {
    it('kiểm tra vai trò khi không chỉ định orgId', () => {
      const u = user([
        { orgId: ORG_A, role: 'TEACHER' },
        { orgId: ORG_B, role: 'LEARNER' },
      ]);
      expect(hasRole(u, 'TEACHER')).toBe(true);
      expect(hasRole(u, 'LEARNER')).toBe(true);
      expect(hasRole(u, 'ADMIN')).toBe(false);
    });

    it('kiểm tra vai trò theo đúng orgId cụ thể', () => {
      const u = user([
        { orgId: ORG_A, role: 'TEACHER' },
        { orgId: ORG_B, role: 'LEARNER' },
      ]);
      expect(hasRole(u, 'TEACHER', ORG_A)).toBe(true);
      expect(hasRole(u, 'TEACHER', ORG_B)).toBe(false);
      expect(hasRole(u, 'LEARNER', ORG_A)).toBe(false);
      expect(hasRole(u, 'LEARNER', ORG_B)).toBe(true);
    });

    it('tài khoản không thuộc tổ chức nào trả về false', () => {
      const u = user([]);
      expect(hasRole(u, 'TEACHER')).toBe(false);
      expect(hasRole(u, 'LEARNER')).toBe(false);
      expect(hasRole(u, 'ADMIN')).toBe(false);
    });
  });

  describe('isAdminAccount & requireRegularAccount (RB-43)', () => {
    it('tài khoản chỉ có vai trò ADMIN là tài khoản quản trị thuần', () => {
      const u = user([{ orgId: ORG_A, role: 'ADMIN' }]);
      expect(isAdminAccount(u)).toBe(true);
      expect(() => requireRegularAccount(u)).toThrow(AppError);
      expect(() => requireRegularAccount(u)).toThrow(
        expect.objectContaining({ code: 'REGULAR_ACCOUNT_ONLY' }),
      );
    });

    it('tài khoản nhiều tổ chức nhưng toàn bộ là ADMIN vẫn là tài khoản quản trị', () => {
      const u = user([
        { orgId: ORG_A, role: 'ADMIN' },
        { orgId: ORG_B, role: 'ADMIN' },
      ]);
      expect(isAdminAccount(u)).toBe(true);
      expect(() => requireRegularAccount(u)).toThrow(AppError);
    });

    it('tài khoản lai (ADMIN ở org A, TEACHER ở org B) không phải admin thuần', () => {
      const u = user([
        { orgId: ORG_A, role: 'ADMIN' },
        { orgId: ORG_B, role: 'TEACHER' },
      ]);
      expect(isAdminAccount(u)).toBe(false);
      expect(() => requireRegularAccount(u)).not.toThrow();
    });

    it('tài khoản tự do không thuộc tổ chức nào là tài khoản thường hợp lệ', () => {
      const u = user([]);
      expect(isAdminAccount(u)).toBe(false);
      expect(() => requireRegularAccount(u)).not.toThrow();
    });
  });

  describe('canTeachClasses (RB-46)', () => {
    it('tài khoản ngoài tổ chức không dạy lớp được', () => {
      const u = user([]);
      expect(canTeachClasses(u)).toBe(false);
    });

    it('Người học không dạy lớp được', () => {
      const u = user([{ orgId: ORG_A, role: 'LEARNER' }]);
      expect(canTeachClasses(u)).toBe(false);
    });

    it('Giảng viên trong tổ chức dạy lớp được', () => {
      const u = user([{ orgId: ORG_A, role: 'TEACHER' }]);
      expect(canTeachClasses(u)).toBe(true);
    });
  });

  describe('modesFor (RB-43, RB-46)', () => {
    it('tài khoản ngoài tổ chức chỉ có giao diện soạn quiz (teacher)', () => {
      const u = user([]);
      expect(modesFor(u)).toEqual(['teacher']);
    });

    it('Người học trong tổ chức có thêm giao diện Người học', () => {
      expect(modesFor(user([{ orgId: ORG_A, role: 'LEARNER' }]))).toEqual([
        'teacher',
        'learner',
      ]);
    });

    it('Giảng viên có giao diện teacher', () => {
      expect(modesFor(user([{ orgId: ORG_A, role: 'TEACHER' }]))).toEqual([
        'teacher',
      ]);
    });

    it('tài khoản quản trị thuần chỉ có giao diện Quản trị', () => {
      const u = user([{ orgId: ORG_A, role: 'ADMIN' }]);
      expect(modesFor(u)).toEqual(['admin']);
    });

    it('tài khoản lai có đủ các giao diện tương ứng', () => {
      const u = user([
        { orgId: ORG_A, role: 'ADMIN' },
        { orgId: ORG_B, role: 'LEARNER' },
      ]);
      expect(modesFor(u)).toEqual(['teacher', 'learner', 'admin']);
    });
  });

  describe('requireTeacherRole (RB-46)', () => {
    it('cho phép khi có vai trò TEACHER trong tổ chức được chỉ định', () => {
      const u = user([{ orgId: ORG_A, role: 'TEACHER' }]);
      expect(() => requireTeacherRole(u, ORG_A)).not.toThrow();
      expect(() => requireTeacherRole(u)).not.toThrow();
    });

    it('từ chối khi không có vai trò TEACHER ở tổ chức yêu cầu', () => {
      const u = user([{ orgId: ORG_A, role: 'TEACHER' }]);
      expect(() => requireTeacherRole(u, ORG_B)).toThrow(
        expect.objectContaining({ code: 'ORG_ROLE_REQUIRED' }),
      );
    });

    it('từ chối tài khoản ngoài tổ chức', () => {
      const u = user([]);
      expect(() => requireTeacherRole(u)).toThrow(AppError);
    });
  });

  describe('requireLearnerRole (RB-46)', () => {
    it('cho phép khi có vai trò LEARNER trong tổ chức', () => {
      const u = user([{ orgId: ORG_A, role: 'LEARNER' }]);
      expect(() => requireLearnerRole(u, ORG_A)).not.toThrow();
      expect(() => requireLearnerRole(u)).not.toThrow();
    });

    it('từ chối khi chỉ là TEACHER hoặc không thuộc tổ chức', () => {
      const teacher = user([{ orgId: ORG_A, role: 'TEACHER' }]);
      expect(() => requireLearnerRole(teacher, ORG_A)).toThrow(
        expect.objectContaining({ code: 'ORG_ROLE_REQUIRED' }),
      );

      const guest = user([]);
      expect(() => requireLearnerRole(guest)).toThrow(AppError);
    });
  });

  describe('requireAdminOf (RB-43)', () => {
    it('cho phép quản trị viên của đúng tổ chức', () => {
      const u = user([{ orgId: ORG_A, role: 'ADMIN' }]);
      expect(() => requireAdminOf(u, ORG_A)).not.toThrow();
    });

    it('từ chối khi là ADMIN nhưng của tổ chức khác', () => {
      const u = user([{ orgId: ORG_A, role: 'ADMIN' }]);
      expect(() => requireAdminOf(u, ORG_B)).toThrow(
        expect.objectContaining({ code: 'ADMIN_ACCOUNT_ONLY' }),
      );
    });

    it('từ chối giảng viên hoặc người học trong cùng tổ chức', () => {
      const u = user([{ orgId: ORG_A, role: 'TEACHER' }]);
      expect(() => requireAdminOf(u, ORG_A)).toThrow(AppError);
    });
  });

  describe('requireOwner (RB-19)', () => {
    it('cho phép khi user id trùng ownerId', () => {
      const u = user([], 'user-123');
      expect(() => requireOwner(u, 'user-123')).not.toThrow();
    });

    it('ném lỗi NOT_OWNER khi user id khác ownerId', () => {
      const u = user([], 'user-123');
      expect(() => requireOwner(u, 'user-456')).toThrow(
        expect.objectContaining({ code: 'NOT_OWNER' }),
      );
    });
  });

  describe('Ngữ cảnh đa tổ chức và activeOrgId (RB-31)', () => {
    it('chuyển ngữ cảnh activeOrgId giữa các tổ chức thành viên', () => {
      const u = user(
        [
          { orgId: ORG_A, role: 'TEACHER' },
          { orgId: ORG_B, role: 'LEARNER' },
        ],
        'user-multi',
        ORG_A,
      );

      const activeA = u.activeOrgId ?? undefined;
      expect(activeA).toBe(ORG_A);
      expect(hasRole(u, 'TEACHER', activeA)).toBe(true);
      expect(hasRole(u, 'LEARNER', activeA)).toBe(false);

      // Chuyển sang Org B
      u.activeOrgId = ORG_B;
      const activeB = u.activeOrgId ?? undefined;
      expect(hasRole(u, 'TEACHER', activeB)).toBe(false);
      expect(hasRole(u, 'LEARNER', activeB)).toBe(true);
    });
  });
});
