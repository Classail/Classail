import type { AuthUser } from '../auth/auth-user';
import { AppError } from '../errors/app-error';
import {
  canTeachClasses,
  hasRole,
  isAdminAccount,
  isOrgSuspended,
  modesFor,
  requireAdminOf,
  requireLearnerRole,
  requireOrgNotSuspended,
  requireOwner,
  requireRegularAccount,
  requireTeacherRole,
} from './org-access';

const user = (
  memberships: AuthUser['memberships'],
  id = '00000000-0000-0000-0000-000000000001',
  activeOrgId?: string | null,
  kind: AuthUser['kind'] = memberships.length > 0 &&
  memberships.every((m) => m.role === 'ADMIN')
    ? 'ORG_ADMIN'
    : 'REGULAR',
): AuthUser => ({
  id,
  kind,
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

    it('vẫn là tài khoản quản trị sau khi đã bị loại khỏi mọi tổ chức (SCRUM-186)', () => {
      const u = user([], undefined, null, 'ORG_ADMIN');
      expect(isAdminAccount(u)).toBe(true);
      expect(modesFor(u)).toEqual(['admin']);
      expect(() => requireRegularAccount(u)).toThrow(
        expect.objectContaining({ code: 'REGULAR_ACCOUNT_ONLY' }),
      );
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
  describe('Tổ chức bị tạm khoá (RB-116, F68)', () => {
    const SUSPENDED_DETAIL =
      'Tổ chức đang bị tạm khoá. Liên hệ đội vận hành Classail.';
    /** Như guard điền: tổ chức bị khoá không nằm trong memberships. */
    const suspendedUser = (
      active: AuthUser['memberships'],
      suspended: AuthUser['memberships'],
    ): AuthUser => ({
      ...user(
        active,
        'user-suspended',
        suspended[0]?.orgId ?? null,
        [...active, ...suspended].length > 0 &&
          [...active, ...suspended].every((m) => m.role === 'ADMIN')
          ? 'ORG_ADMIN'
          : 'REGULAR',
      ),
      suspendedOrgIds: suspended.map((m) => m.orgId),
      suspendedMemberships: suspended,
    });
    const expectSuspended = (fn: () => void) => {
      let err: unknown;
      try {
        fn();
      } catch (e) {
        err = e;
      }
      expect(err).toBeInstanceOf(AppError);
      expect(err).toMatchObject({
        code: 'ORG_SUSPENDED',
        message: SUSPENDED_DETAIL,
      });
    };

    it('require* theo tổ chức bị khoá ném ORG_SUSPENDED trước khi kiểm vai trò', () => {
      const u = suspendedUser([], [{ orgId: ORG_A, role: 'TEACHER' }]);
      expectSuspended(() => requireTeacherRole(u, ORG_A));
      // Kể cả vai trò khác ở tổ chức bị khoá: báo khoá, không báo thiếu vai trò.
      expectSuspended(() => requireLearnerRole(u, ORG_A));
      expectSuspended(() => requireAdminOf(u, ORG_A));
      expectSuspended(() => requireOrgNotSuspended(u, ORG_A));
      expect(isOrgSuspended(u, ORG_A)).toBe(true);
    });

    it('tổ chức khác không bị khoá vẫn dùng bình thường', () => {
      const u = suspendedUser(
        [{ orgId: ORG_B, role: 'TEACHER' }],
        [{ orgId: ORG_A, role: 'TEACHER' }],
      );
      expect(() => requireTeacherRole(u, ORG_B)).not.toThrow();
      expect(() => requireTeacherRole(u)).not.toThrow();
      expect(isOrgSuspended(u, ORG_B)).toBe(false);
      expect(() => requireOrgNotSuspended(u, ORG_B)).not.toThrow();
    });

    it('không chỉ định tổ chức: chỉ có vai trò ở tổ chức bị khoá thì ORG_SUSPENDED', () => {
      const learner = suspendedUser([], [{ orgId: ORG_A, role: 'LEARNER' }]);
      expectSuspended(() => requireLearnerRole(learner));
      // Không có vai trò Giảng viên ở đâu cả: lỗi thiếu vai trò như cũ.
      expect(() => requireTeacherRole(learner)).toThrow(
        expect.objectContaining({ code: 'ORG_ROLE_REQUIRED' }),
      );
    });

    it('người ngoài tổ chức bị khoá vẫn nhận lỗi vai trò, không biết tổ chức bị khoá', () => {
      const outsider = user([{ orgId: ORG_B, role: 'TEACHER' }]);
      expect(() => requireTeacherRole(outsider, ORG_A)).toThrow(
        expect.objectContaining({ code: 'ORG_ROLE_REQUIRED' }),
      );
      expect(() => requireAdminOf(outsider, ORG_A)).toThrow(
        expect.objectContaining({ code: 'ADMIN_ACCOUNT_ONLY' }),
      );
    });

    it('tài khoản cá nhân, quiz riêng, live PIN tự do vẫn dùng được', () => {
      const teacher = suspendedUser([], [{ orgId: ORG_A, role: 'TEACHER' }]);
      expect(() => requireRegularAccount(teacher)).not.toThrow();
      expect(() => requireOwner(teacher, teacher.id)).not.toThrow();
    });

    it('giao diện được dùng giữ nguyên để màn của tổ chức hiện câu báo khoá', () => {
      const admin = suspendedUser([], [{ orgId: ORG_A, role: 'ADMIN' }]);
      // Tài khoản quản trị vẫn là tài khoản quản trị: không thành tài khoản thường khi tổ chức bị khoá (RB-43).
      expect(isAdminAccount(admin)).toBe(true);
      expect(modesFor(admin)).toEqual(['admin']);
      expect(() => requireRegularAccount(admin)).toThrow(
        expect.objectContaining({ code: 'REGULAR_ACCOUNT_ONLY' }),
      );

      const both = suspendedUser(
        [],
        [
          { orgId: ORG_A, role: 'TEACHER' },
          { orgId: ORG_A, role: 'LEARNER' },
        ],
      );
      expect(modesFor(both)).toEqual(['teacher', 'learner']);
      expect(canTeachClasses(both)).toBe(true);
      // Nhưng không có quyền: hasRole chỉ xét tổ chức hoạt động.
      expect(hasRole(both, 'TEACHER')).toBe(false);
    });
  });
});
