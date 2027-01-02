import type { AuthUser } from '../auth/auth-user';
import { AppError } from '../errors/app-error';
import {
  CLASS_ACTIONS,
  canInClass,
  canManageActivity,
  canTeachClasses,
  classRoleOf,
  hasRole,
  isAdminAccount,
  isOrgSuspended,
  modesFor,
  requireAdminOf,
  requireClassAccess,
  requireClassAction,
  requireManageActivity,
  requireOrgNotSuspended,
  requireOwner,
  requireRegularAccount,
  requireViewActivity,
  type ClassAccessRef,
  type ClassAccessRole,
  type ClassAction,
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
    it.each([
      ['không thuộc tổ chức nào', []],
      ['là Người học ở một tổ chức', [{ orgId: ORG_A, role: 'LEARNER' }]],
      ['là Giảng viên ở một tổ chức', [{ orgId: ORG_A, role: 'TEACHER' }]],
    ] as [string, AuthUser['memberships']][])(
      'tài khoản thường %s đều tạo lớp, giao bài được',
      (_name, memberships) => {
        expect(canTeachClasses(user(memberships))).toBe(true);
      },
    );

    it('tài khoản quản trị tổ chức thì không (RB-43)', () => {
      expect(canTeachClasses(user([{ orgId: ORG_A, role: 'ADMIN' }]))).toBe(
        false,
      );
    });
  });

  describe('modesFor (RB-43, RB-46)', () => {
    it.each([
      ['không thuộc tổ chức nào', []],
      ['là Người học ở một tổ chức', [{ orgId: ORG_A, role: 'LEARNER' }]],
      ['là Giảng viên ở một tổ chức', [{ orgId: ORG_A, role: 'TEACHER' }]],
    ] as [string, AuthUser['memberships']][])(
      'tài khoản thường %s có cả giao diện dạy và học',
      (_name, memberships) => {
        expect(modesFor(user(memberships))).toEqual(['teacher', 'learner']);
      },
    );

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

  describe('requireClassAccess (RB-43, RB-46, RB-123)', () => {
    it('cho mọi tài khoản thường, không xét vai trò trong tổ chức', () => {
      for (const memberships of [
        [],
        [{ orgId: ORG_A, role: 'LEARNER' as const }],
        [{ orgId: ORG_B, role: 'TEACHER' as const }],
      ]) {
        expect(() => requireClassAccess(user(memberships))).not.toThrow();
        expect(() =>
          requireClassAccess(user(memberships), ORG_A),
        ).not.toThrow();
      }
    });

    it('chặn tài khoản quản trị tổ chức bằng REGULAR_ACCOUNT_ONLY', () => {
      const admin = user([{ orgId: ORG_A, role: 'ADMIN' }]);
      expect(() => requireClassAccess(admin, ORG_A)).toThrow(
        expect.objectContaining({ code: 'REGULAR_ACCOUNT_ONLY' }),
      );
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
    const expectSuspended = (fn: () => void, message = SUSPENDED_DETAIL) => {
      let err: unknown;
      try {
        fn();
      } catch (e) {
        err = e;
      }
      expect(err).toBeInstanceOf(AppError);
      expect(err).toMatchObject({
        code: 'ORG_SUSPENDED',
        message,
      });
    };

    it('require* theo tổ chức bị khoá ném ORG_SUSPENDED', () => {
      const u = suspendedUser([], [{ orgId: ORG_A, role: 'TEACHER' }]);
      expectSuspended(() => requireClassAccess(u, ORG_A));
      expectSuspended(() => requireAdminOf(u, ORG_A));
      expectSuspended(() => requireOrgNotSuspended(u, ORG_A));
      expect(isOrgSuspended(u, ORG_A)).toBe(true);
    });

    it('chủ lớp không có dòng thành viên vẫn bị chặn khi chỗ chứa của lớp bị khoá (RB-124)', () => {
      const owner: AuthUser = { ...user([]), suspendedOrgIds: [ORG_A] };
      // Chủ lớp cá nhân không thuộc tổ chức nào: câu báo nói về lớp, không nói về tổ chức.
      expectSuspended(
        () => requireClassAccess(owner, ORG_A),
        'Lớp học đang bị tạm khoá. Liên hệ đội vận hành Classail.',
      );
      expect(() => requireClassAccess(owner)).not.toThrow();
    });

    it('tổ chức khác không bị khoá vẫn dùng bình thường', () => {
      const u = suspendedUser([], [{ orgId: ORG_A, role: 'TEACHER' }]);
      expect(() => requireClassAccess(u, ORG_B)).not.toThrow();
      expect(() => requireClassAccess(u)).not.toThrow();
      expect(isOrgSuspended(u, ORG_B)).toBe(false);
      expect(() => requireOrgNotSuspended(u, ORG_B)).not.toThrow();
    });

    it('người ngoài tổ chức bị khoá nhận lỗi quản trị, không biết tổ chức bị khoá', () => {
      const outsider = user([{ orgId: ORG_B, role: 'TEACHER' }]);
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

describe('vai trò trong nhóm (BRD 7.12, RB-142, RB-143, AC-77) [SCRUM-424]', () => {
  const CHU = user([], 'chu-nhom');
  const AD = user([], 'admin-nhom');
  const TV = user([], 'thanh-vien');
  const NGOAI = user([], 'nguoi-ngoai');
  const DA_ROI = user([], 'admin-da-roi');
  const nhom: ClassAccessRef = {
    ownerId: CHU.id,
    members: [
      { accountId: AD.id, role: 'ADMIN', removedAt: null },
      { accountId: TV.id, role: 'MEMBER', removedAt: null },
      {
        accountId: DA_ROI.id,
        role: 'ADMIN',
        removedAt: new Date('2027-01-01T00:00:00.000Z'),
      },
    ],
  };

  it.each([
    [CHU, 'OWNER'],
    [AD, 'ADMIN'],
    [TV, 'MEMBER'],
    [NGOAI, 'OUTSIDER'],
    [DA_ROI, 'OUTSIDER'],
  ] as [AuthUser, ClassAccessRole][])(
    'classRoleOf trả đúng vai trò (%#)',
    (nguoi, vaiTro) => {
      expect(classRoleOf(nguoi, nhom)).toBe(vaiTro);
    },
  );

  // Chép tay từ bảng BRD 7.12: [Chủ nhóm, Admin, Thành viên, người ngoài].
  const BANG: Record<ClassAction, [boolean, boolean, boolean, boolean]> = {
    manageClass: [true, false, false, false],
    manageAdmins: [true, false, false, false],
    viewClass: [true, true, false, false],
    manageMembers: [true, true, false, false],
    assign: [true, true, false, false],
    viewResults: [true, true, false, false],
    manageOwnActivity: [true, true, false, false],
    manageAnyActivity: [true, false, false, false],
    createTournament: [true, false, false, false],
    assignSubject: [true, false, false, false],
    learn: [false, false, true, false],
    leave: [false, true, true, false],
  };

  it('bảng kiểm đủ mọi việc trong CLASS_ACTIONS', () => {
    expect(Object.keys(BANG).sort()).toEqual(Object.keys(CLASS_ACTIONS).sort());
  });

  it.each(
    (Object.keys(BANG) as ClassAction[]).flatMap((viec) =>
      [CHU, AD, TV, NGOAI].map(
        (nguoi, i) =>
          [viec, classRoleOf(nguoi, nhom), nguoi, BANG[viec][i]] as const,
      ),
    ),
  )('%s với vai trò %s', (viec, vaiTro, nguoi, duoc) => {
    expect(canInClass(vaiTro, viec)).toBe(duoc);
    const goi = () => requireClassAction(nguoi, nhom, viec);
    if (duoc) expect(goi()).toBe(vaiTro);
    else expect(goi).toThrow(expect.objectContaining({ code: 'NOT_OWNER' }));
  });

  it.each([
    ['bài của Chủ nhóm', CHU.id, [true, false, false, false, false]],
    ['bài của Admin', AD.id, [true, true, false, false, false]],
    ['bài của Admin đã rời', DA_ROI.id, [true, false, false, false, false]],
  ] as [string, string, boolean[]][])(
    'sửa, đóng %s theo vai trò (RB-143, AC-78)',
    (_ten, ownerId, duoc) => {
      const bai = { ownerId, classroom: nhom };
      expect(
        [CHU, AD, TV, NGOAI, DA_ROI].map((u) => canManageActivity(u, bai)),
      ).toEqual(duoc);
    },
  );

  it('xem bài của nhóm: Chủ nhóm và mọi Admin, kể cả bài người khác giao', () => {
    const bai = { ownerId: CHU.id, classroom: nhom };
    for (const u of [CHU, AD])
      expect(() => requireViewActivity(u, bai)).not.toThrow();
    for (const u of [TV, NGOAI, DA_ROI])
      expect(() => requireViewActivity(u, bai)).toThrow(
        expect.objectContaining({ code: 'NOT_OWNER' }),
      );
  });

  it('bài giao bằng link chỉ xét người tạo', () => {
    const bai = { ownerId: AD.id, classroom: null };
    expect(() => requireViewActivity(AD, bai)).not.toThrow();
    expect(() => requireManageActivity(AD, bai)).not.toThrow();
    expect(() => requireViewActivity(CHU, bai)).toThrow(AppError);
    expect(() => requireManageActivity(CHU, bai)).toThrow(
      expect.objectContaining({ code: 'NOT_OWNER' }),
    );
  });
});
