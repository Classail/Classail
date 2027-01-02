import type { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { ClassCodeLookup } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { IS_PUBLIC } from '../../common/auth/public.decorator';
import { RATE_LIMIT_METADATA } from '../../common/http/rate-limit';
import { createValidationPipe } from '../../common/http/validation-pipe';
import { AppError } from '../../common/errors/app-error';
import { EVENTS } from '../../common/events';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { AvatarImageStore } from '../accounts/avatar.image-store';
import { PlansService } from '../platform-system/plans.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type { ClassMember } from '../../generated/prisma/client';
import { ClassesPolicy } from './classes.policy';
import { ClassesController } from './classes.controller';
import {
  ClassCodeParamsDto,
  CreateClassDto,
  SetClassMemberRoleDto,
  SetLiveFormDto,
  UpdateClassDto,
} from './classes.dto';
import { toClassMemberView } from './classes.mapper';
import { ClassesPrismaRepository } from './classes.prisma-repository';
import {
  CLASSES_REPOSITORY,
  type ClassesRepository,
  type ClassroomForJoin,
  type ClassroomWithStats,
  type ImportAccountInfo,
  type MyClassItem,
  type OrgMemberStudentInfo,
} from './classes.repository';
import {
  CLASS_CODE_ALPHABET,
  CLASS_CODE_LENGTH,
  ClassesService,
  newClassCode,
} from './classes.service';

// Mẫu unit test cho service: repository là đối tượng giả (jest.fn), không cần database.
// Viết test cho từng quy tắc trước khi viết thân hàm; các test bỏ trống đã được hoàn tất.

const AVATAR = { kind: 'PRESET', preset: 'avatar-01' };
/** Cột ảnh đại diện của tài khoản chưa có ảnh (RB-150). */
const NO_AVATAR = {
  avatarChoice: 'PROVIDER' as const,
  avatarPreset: null,
  avatarImagePath: null,
  providerAvatarPath: null,
};

const HCMUS = '55555555-5555-4555-8555-555555555555';
const HA: AuthUser = {
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: HCMUS,
  memberships: [{ orgId: HCMUS, role: 'TEACHER' }],
};
const GV_KHAC: AuthUser = {
  ...HA,
  kind: 'REGULAR',
  id: '22222222-2222-4222-8222-222222222222',
  email: 'minh.lv@hcmus.edu.vn',
  name: 'Lê Văn Minh',
};
const NOW = new Date('2026-11-07T08:00:00.000Z');
/** Hạn lời mời 7 ngày tính từ NOW (INVITATION_TTL_MS). */
const EXPIRES = new Date(NOW.getTime() + 7 * 24 * 60 * 60 * 1000);

const NH: AuthUser = {
  ...HA,
  kind: 'REGULAR',
  id: '33333333-3333-4333-8333-333333333333',
  email: 'minh.tran@hcmus.edu.vn',
  name: 'Trần Minh',
  memberships: [{ orgId: HCMUS, role: 'LEARNER' }],
};
const NH_ORG_KHAC: AuthUser = {
  ...NH,
  kind: 'REGULAR',
  activeOrgId: '77777777-7777-4777-8777-777777777777',
  memberships: [
    {
      orgId: '77777777-7777-4777-8777-777777777777',
      role: 'LEARNER',
    },
  ],
};
const SPACE = '99999999-9999-4999-8999-999999999990';
const ADMIN: AuthUser = {
  ...HA,
  kind: 'ORG_ADMIN',
  id: '44444444-4444-4444-8444-444444444444',
  email: 'admin@hcmus.edu.vn',
  memberships: [{ orgId: HCMUS, role: 'ADMIN' }],
};

const classroom = (
  patch: Partial<ClassroomWithStats> = {},
): ClassroomWithStats => ({
  id: '66666666-6666-4666-8666-666666666666',
  orgId: HCMUS,
  ownerId: HA.id,
  name: 'CSC10004 · Nhóm 2',
  kind: 'CLASS',
  code: 'K7M2QX',
  liveForm: null,
  subjectId: null,
  semester: null,
  academicYear: null,
  archivedAt: null,
  createdAt: NOW,
  org: { name: 'Trường ĐH Khoa học Tự nhiên, ĐHQG-HCM', kind: 'ENTERPRISE' },
  owner: { ...NO_AVATAR, name: HA.name, email: HA.email },
  members: [],
  _count: { members: 0, assignments: 0 },
  ...patch,
});

/** Lớp tìm theo mã: kèm trạng thái khoá của chỗ chứa. */
const joinable = (
  patch: Partial<ClassroomWithStats> = {},
  suspendedAt: Date | null = null,
): ClassroomForJoin =>
  ({
    ...classroom(patch),
    org: { ...classroom().org, suspendedAt },
  }) as ClassroomForJoin;

const classMember = (patch: Partial<ClassMember> = {}): ClassMember => ({
  classId: classroom().id,
  accountId: NH.id,
  joinedAt: NOW,
  removedAt: null,
  role: 'MEMBER',
  roleSetAt: null,
  removal: null,
  ...patch,
});

/** Lớp có một Admin là GV_KHAC (RB-142). */
const withAdmin = (
  patch: Partial<ClassroomWithStats> = {},
): ClassroomWithStats =>
  classroom({
    members: [{ accountId: GV_KHAC.id, role: 'ADMIN', removedAt: null }],
    ...patch,
  });

const myClass = (patch: Partial<MyClassItem> = {}): MyClassItem => ({
  ...classMember(),
  classroom: {
    ...classroom(),
    owner: { ...NO_AVATAR, name: HA.name },
    members: [],
    org: { name: 'Trường ĐH Khoa học Tự nhiên, ĐHQG-HCM', kind: 'ENTERPRISE' },
  },
  ...patch,
});

/** Một dòng org_members của người học trong HCMUS (OrgMemberStudentInfo) cho các test nhập danh sách. */
const orgMember = (
  patch: Partial<OrgMemberStudentInfo> = {},
): OrgMemberStudentInfo => ({
  id: 'org-m-1',
  orgId: HCMUS,
  accountId: 'acc-1',
  studentId: '20120001',
  email: 'sv1@hcmus.edu.vn',
  name: 'Sinh viên Một',
  role: 'LEARNER',
  status: 'JOINED',
  expiresAt: EXPIRES,
  activationTokenHash: null,
  ...patch,
});

async function setup() {
  const repo: jest.Mocked<ClassesRepository> = {
    ensurePersonalSpace: jest.fn().mockResolvedValue(SPACE),
    listManaged: jest.fn(),
    findById: jest.fn(),
    findByCode: jest.fn(),
    codeExists: jest.fn(),
    create: jest.fn(),
    rename: jest.fn(),
    setLiveForm: jest.fn(),
    archive: jest.fn(),
    unarchive: jest.fn(),
    setCode: jest.fn(),
    listMembers: jest.fn(),
    findMember: jest.fn(),
    findMemberWithAccount: jest.fn(),
    findAccountInfo: jest.fn(),
    setMemberRole: jest.fn(),
    upsertMember: jest.fn(),
    markMemberRemoved: jest.fn(),
    listByMember: jest.fn(),
    findOrgMemberByStudentId: jest.fn(),
    findOrgMemberByEmail: jest.fn(),
    findAccountByEmail: jest.fn(),
    findOrgMembersByStudentIds: jest.fn().mockResolvedValue([]),
    findOrgMembersByEmails: jest.fn().mockResolvedValue([]),
    findAccountsByEmails: jest.fn().mockResolvedValue([]),
    importStudentToClass: jest.fn(),
    importStudentsToClassBatch: jest.fn(),
    findUnactivatedMembers: jest.fn(),
    updateActivationToken: jest.fn(),
  };
  // Gói của tổ chức (F69): mặc định cho tạo; test hạn mức đặt mockRejectedValue.
  const plans = {
    assertCanAddLearners: jest.fn().mockResolvedValue(undefined),
    requireFeature: jest.fn().mockResolvedValue(undefined),
    assertCanCreate: jest.fn().mockResolvedValue(undefined),
    usageOf: jest.fn(),
    classPlanOf: jest.fn().mockResolvedValue({
      name: 'Miễn phí',
      features: ['GRADEBOOK'],
      readOnlyFeatures: [],
      adminLimit: 1,
    }),
  };
  const clock = { now: jest.fn(() => NOW) };
  const events = { emit: jest.fn() };
  const supabase = { adminAuth: { generateLink: jest.fn() } };
  const moduleRef = await Test.createTestingModule({
    providers: [
      ClassesService,
      ClassesPolicy,
      { provide: CLASSES_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: clock },
      { provide: EventEmitter2, useValue: events },
      { provide: SupabaseAdminService, useValue: supabase },
      { provide: PlansService, useValue: plans },
      {
        provide: AvatarImageStore,
        useValue: {
          views: (accounts: unknown[]) =>
            Promise.resolve(accounts.map(() => AVATAR)),
        },
      },
    ],
  }).compile();
  return {
    service: moduleRef.get(ClassesService),
    plans,
    repo,
    clock,
    events,
    supabase,
  };
}

describe('ClassesService', () => {
  describe('biểu mẫu live mặc định (F13)', () => {
    it('chỉ chủ lớp đang hoạt động lưu được mẫu hợp lệ', async () => {
      const { service, repo } = await setup();
      const form = {
        fields: [
          {
            id: 'student-code',
            type: 'NUMBER' as const,
            label: 'MSSV',
            required: true,
            minLength: 8,
            maxLength: 8,
            identifier: true,
          },
        ],
      };
      repo.findById.mockResolvedValue(classroom());
      repo.setLiveForm.mockResolvedValue(classroom({ liveForm: form }));
      await expect(
        service.setLiveForm(HA, classroom().id, form),
      ).resolves.toMatchObject({ liveForm: form });
      expect(repo.setLiveForm).toHaveBeenCalledWith(classroom().id, form);
      await expect(
        service.setLiveForm(HA, classroom().id, {
          fields: [...form.fields, ...form.fields],
        }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      expect(repo.setLiveForm).toHaveBeenCalledTimes(1);
    });
  });
  describe('lookupByCode', () => {
    it('trả thông tin tối thiểu của lớp hợp lệ, không lộ dữ liệu cá nhân', async () => {
      const { service, repo } = await setup();
      repo.findByCode.mockResolvedValue(joinable());

      await expect(service.lookupByCode(classroom().code)).resolves.toEqual({
        id: classroom().id,
        name: classroom().name,
      } satisfies ClassCodeLookup);
    });

    it('mã sai hoặc mã cũ trả CLASS_CODE_INVALID', async () => {
      const { service, repo } = await setup();
      repo.findByCode.mockResolvedValue(null);

      await expect(service.lookupByCode('K7M2QX')).rejects.toMatchObject({
        code: 'CLASS_CODE_INVALID',
      });
    });

    it('lớp lưu trữ trả CLASS_ARCHIVED', async () => {
      const { service, repo } = await setup();
      repo.findByCode.mockResolvedValue(joinable({ archivedAt: NOW }));

      await expect(
        service.lookupByCode(classroom().code),
      ).rejects.toMatchObject({ code: 'CLASS_ARCHIVED' });
    });
  });

  describe('ClassCodeParamsDto và controller', () => {
    it('chuẩn hóa mã path và từ chối mã sai định dạng', async () => {
      const dto = plainToInstance(ClassCodeParamsDto, { code: ' k7m2qx ' });
      expect(dto.code).toBe('K7M2QX');
      await expect(validate(dto)).resolves.toHaveLength(0);

      const invalid = plainToInstance(ClassCodeParamsDto, { code: 'K7M2Q!' });
      await expect(validate(invalid)).resolves.not.toHaveLength(0);

      const wrongLength = plainToInstance(ClassCodeParamsDto, {
        code: 'SHORT',
      });
      await expect(validate(wrongLength)).resolves.not.toHaveLength(0);
    });

    it('route là public và controller chỉ ủy quyền cho service', async () => {
      const lookupByCode = jest.fn().mockResolvedValue({
        id: classroom().id,
        name: classroom().name,
      });
      const controller = new ClassesController({
        lookupByCode,
      } as unknown as ClassesService);
      const result = await controller.lookupByCode({ code: classroom().code });

      expect(result).toEqual({ id: classroom().id, name: classroom().name });
      expect(lookupByCode).toHaveBeenCalledWith(classroom().code);
      expect(
        Reflect.getMetadata(
          IS_PUBLIC,
          ClassesController.prototype.lookupByCode,
        ),
      ).toBe(true);
    });

    it('tra cứu mã và vào lớp bằng mã đều giới hạn tần suất joinClass (đếm lần sai theo IP như dò PIN) để chặn dò mã lớp (RB-21)', () => {
      expect(
        Reflect.getMetadata(
          RATE_LIMIT_METADATA,
          ClassesController.prototype.lookupByCode,
        ),
      ).toBe('joinClass');
      expect(
        Reflect.getMetadata(
          RATE_LIMIT_METADATA,
          ClassesController.prototype.enroll,
        ),
      ).toBe('joinClass');
    });

    it('SetLiveFormDto: form phải là object, không nhận chuỗi hay thiếu form (F13)', async () => {
      const ok = plainToInstance(SetLiveFormDto, { form: { fields: [] } });
      await expect(validate(ok)).resolves.toHaveLength(0);
      const str = plainToInstance(SetLiveFormDto, { form: 'fields' });
      await expect(validate(str)).resolves.not.toHaveLength(0);
      const missing = plainToInstance(SetLiveFormDto, {});
      await expect(validate(missing)).resolves.not.toHaveLength(0);
    });
  });

  describe('khung dựng sẵn (findOwned)', () => {
    it('trả CLASS_NOT_FOUND khi không có lớp', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(null);
      await expect(service.get(HA, classroom().id)).rejects.toMatchObject({
        code: 'CLASS_NOT_FOUND',
      });
    });

    it('chặn giáo viên khác đọc danh sách lớp (NOT_OWNER, AC-11)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      await expect(
        service.listMembers(GV_KHAC, classroom().id),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    });

    it('chặn người học đọc danh sách lớp đầy đủ (NOT_OWNER, BR-CLS-05)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      await expect(
        service.listMembers(NH, classroom().id),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(repo.listMembers).not.toHaveBeenCalled();
    });

    it('chặn giáo viên khác xem chi tiết lớp (RB-19, RB-21)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      await expect(service.get(GV_KHAC, classroom().id)).rejects.toMatchObject({
        code: 'NOT_OWNER',
      });
    });

    it('chủ lớp đã mất vai trò Giảng viên vẫn mở được lớp cũ; chỗ chứa bị khoá thì ORG_SUSPENDED (AC-73, RB-116)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      await expect(
        service.get({ ...HA, memberships: [] }, classroom().id),
      ).resolves.toMatchObject({ id: classroom().id });
      await expect(
        service.get(
          { ...HA, memberships: [], suspendedOrgIds: [HCMUS] },
          classroom().id,
        ),
      ).rejects.toMatchObject({ code: 'ORG_SUSPENDED' });
    });
  });

  describe('newClassCode', () => {
    it('sinh đúng 6 ký tự, chỉ trong ABCDEFGHJKLMNPQRSTUVWXYZ23456789 (RB-21)', () => {
      const code = newClassCode();
      expect(code).toHaveLength(CLASS_CODE_LENGTH);
      expect(code).toMatch(new RegExp(`^[${CLASS_CODE_ALPHABET}]+$`));
    });
  });

  describe('list', () => {
    it('mọi lớp của người gọi, không theo tổ chức đang chọn (RB-46, RB-135)', async () => {
      const { service, repo } = await setup();
      repo.listManaged.mockResolvedValue({ items: [classroom()], total: 1 });
      await service.list(HA, {
        archived: false,
        q: 'CSC',
        page: 2,
        pageSize: 5,
        sort: 'name',
      });
      expect(repo.listManaged).toHaveBeenCalledWith({
        accountId: HA.id,
        archived: false,
        q: 'CSC',
        skip: 5,
        take: 5,
        orderBy: { name: 'asc' },
      });
    });
    it('chưa chọn tổ chức vẫn có danh sách; tài khoản quản trị thì REGULAR_ACCOUNT_ONLY (RB-43, RB-46)', async () => {
      const { service, repo } = await setup();
      await expect(service.list(ADMIN, {})).rejects.toMatchObject({
        code: 'REGULAR_ACCOUNT_ONLY',
      });
      expect(repo.listManaged).not.toHaveBeenCalled();
      repo.listManaged.mockResolvedValue({ items: [], total: 0 });
      await expect(
        service.list({ ...HA, activeOrgId: null, memberships: [] }, {}),
      ).resolves.toMatchObject({ data: [] });
    });
    it('lọc archived true/false, bỏ trống thì mọi lớp', async () => {
      const { service, repo } = await setup();
      repo.listManaged.mockResolvedValue({ items: [], total: 0 });
      await service.list(HA, { archived: true });
      await service.list(HA, { archived: false });
      await service.list(HA, {});
      expect(
        repo.listManaged.mock.calls.map(([filter]) => filter.archived),
      ).toEqual([true, false, undefined]);
    });
    it('memberCount không đếm người đã bị loại', async () => {
      const { service, repo } = await setup();
      repo.listManaged.mockResolvedValue({
        items: [classroom({ _count: { members: 2, assignments: 0 } })],
        total: 1,
      });
      const result = await service.list(HA, {});
      expect(result.data[0].memberCount).toBe(2);
    });
    it('orgName chỉ có ở lớp cũ thuộc tổ chức; lớp trong không gian cá nhân là null (RB-122, RB-135)', async () => {
      const { service, repo } = await setup();
      repo.listManaged.mockResolvedValue({
        items: [
          classroom(),
          classroom({ org: { name: 'Không gian', kind: 'PERSONAL' } }),
        ],
        total: 2,
      });
      const result = await service.list(HA, {});
      expect(result.data.map((c) => c.orgName)).toEqual([
        'Trường ĐH Khoa học Tự nhiên, ĐHQG-HCM',
        null,
      ]);
    });
  });

  describe('create', () => {
    it('tạo lớp trong không gian cá nhân với loại đã chọn, chủ lớp là người gọi (RB-122, RB-127)', async () => {
      const { service, repo, events } = await setup();
      repo.codeExists.mockResolvedValue(false);
      repo.create.mockResolvedValue(classroom());
      await service.create(HA, { name: 'CSC10004 · Nhóm 2', kind: 'CLASS' });
      expect(repo.ensurePersonalSpace).toHaveBeenCalledWith(HA);
      expect(repo.create).toHaveBeenCalledWith({
        orgId: SPACE,
        ownerId: HA.id,
        name: 'CSC10004 · Nhóm 2',
        kind: 'CLASS',
        code: expect.stringMatching(/^[A-Z2-9]{6}$/),
      });
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'class.create',
        targetId: classroom().id,
        orgId: SPACE,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });
    it('tạo phải gửi loại đang mở; sửa lớp không nhận loại (RB-127, AC-62)', async () => {
      const pipe = createValidationPipe();
      const parse = (metatype: Type, body: object) =>
        pipe.transform(
          { name: 'CSC10004 · Nhóm 3', ...body },
          {
            type: 'body',
            metatype,
          },
        );
      await expect(
        parse(CreateClassDto, { kind: 'CLASS' }),
      ).resolves.toMatchObject({ kind: 'CLASS' });
      for (const body of [
        {},
        { kind: null },
        { kind: 'GROUP' },
        { kind: 'CLUB' },
      ])
        await expect(parse(CreateClassDto, body)).rejects.toMatchObject({
          code: 'VALIDATION_FAILED',
          fieldErrors: [expect.objectContaining({ field: 'kind' })],
        });
      await expect(parse(UpdateClassDto, {})).resolves.toBeDefined();
      await expect(
        parse(UpdateClassDto, { kind: 'CLASS' }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    });
    it('kiểm gói của không gian cá nhân trước khi tạo; chạm hạn mức thì không tạo (RB-117)', async () => {
      const { service, repo, plans } = await setup();
      repo.codeExists.mockResolvedValue(false);
      repo.create.mockResolvedValue(classroom());
      await service.create(HA, { name: 'CSC10004 · Nhóm 3', kind: 'CLASS' });
      expect(plans.assertCanCreate).toHaveBeenCalledWith(SPACE, 'class');

      plans.assertCanCreate.mockRejectedValueOnce(
        new AppError('PLAN_LIMIT_REACHED', 'Gói Dùng thử cho tối đa 10 lớp.'),
      );
      repo.create.mockClear();
      await expect(
        service.create(HA, { name: 'CSC10004 · Nhóm 4', kind: 'CLASS' }),
      ).rejects.toMatchObject({ code: 'PLAN_LIMIT_REACHED' });
      expect(repo.create).not.toHaveBeenCalled();
    });
    it('tài khoản ngoài tổ chức tạo lớp được; tài khoản quản trị thì không (RB-43, RB-46)', async () => {
      const { service, repo } = await setup();
      repo.codeExists.mockResolvedValue(false);
      repo.create.mockResolvedValue(classroom());
      await expect(
        service.create(
          { ...HA, activeOrgId: null, memberships: [] },
          { name: 'Lớp', kind: 'CLASS' },
        ),
      ).resolves.toBeDefined();
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({ orgId: SPACE, kind: 'CLASS' }),
      );

      repo.ensurePersonalSpace.mockClear();
      await expect(
        service.create(ADMIN, { name: 'Lớp', kind: 'CLASS' }),
      ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });
      expect(repo.ensurePersonalSpace).not.toHaveBeenCalled();
    });
    it('sinh lại mã khi trùng, tối đa 5 lần (RB-21)', async () => {
      const { service, repo } = await setup();
      repo.codeExists
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false);
      repo.create.mockResolvedValue(classroom());
      await service.create(HA, { name: 'Lớp mới', kind: 'CLASS' });
      expect(repo.codeExists).toHaveBeenCalledTimes(5);
      expect(repo.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('rename, archive', () => {
    it('đổi tên lớp lưu trữ thì CLASS_ARCHIVED', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom({ archivedAt: NOW }));
      await expect(
        service.rename(HA, classroom().id, { name: 'Tên mới' }),
      ).rejects.toMatchObject({ code: 'CLASS_ARCHIVED' });
      expect(repo.rename).not.toHaveBeenCalled();
    });
    it('lưu trữ ghi archivedAt theo giờ máy chủ', async () => {
      const { service, repo, clock, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.archive.mockResolvedValue(classroom({ archivedAt: NOW }));
      await service.archive(HA, classroom().id);
      expect(clock.now).toHaveBeenCalled();
      expect(repo.archive).toHaveBeenCalledWith(classroom().id, NOW);
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'class.archive',
        targetId: classroom().id,
        orgId: HCMUS,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });
    it('lưu trữ lớp đã lưu trữ thì CLASS_ARCHIVED', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom({ archivedAt: NOW }));
      await expect(service.archive(HA, classroom().id)).rejects.toMatchObject({
        code: 'CLASS_ARCHIVED',
      });
      expect(repo.archive).not.toHaveBeenCalled();
    });
  });

  describe('unarchive', () => {
    it('mở lại lớp đã lưu trữ: xoá archivedAt, ghi nhật ký class.unarchive', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(classroom({ archivedAt: NOW }));
      repo.unarchive.mockResolvedValue(classroom());
      const result = await service.unarchive(HA, classroom().id);
      expect(repo.unarchive).toHaveBeenCalledWith(classroom().id);
      expect(result.archived).toBe(false);
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'class.unarchive',
        targetId: classroom().id,
        orgId: HCMUS,
      });
    });
    it('mở lại tính vào hạn mức lớp của gói: đã đủ thì PLAN_LIMIT_REACHED, lớp vẫn lưu trữ (RB-125)', async () => {
      const { service, repo, plans } = await setup();
      repo.findById.mockResolvedValue(classroom({ archivedAt: NOW }));
      plans.assertCanCreate.mockRejectedValueOnce(
        new AppError('PLAN_LIMIT_REACHED', 'Tối đa 3 lớp.'),
      );
      await expect(service.unarchive(HA, classroom().id)).rejects.toMatchObject(
        { code: 'PLAN_LIMIT_REACHED' },
      );
      expect(repo.unarchive).not.toHaveBeenCalled();
    });
    it('lớp chưa lưu trữ thì CLASS_NOT_ARCHIVED, không ghi gì', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      await expect(service.unarchive(HA, classroom().id)).rejects.toMatchObject(
        { code: 'CLASS_NOT_ARCHIVED' },
      );
      expect(repo.unarchive).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });
    it('giáo viên khác mở lại thì NOT_OWNER (RB-19)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom({ archivedAt: NOW }));
      await expect(
        service.unarchive(GV_KHAC, classroom().id),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(repo.unarchive).not.toHaveBeenCalled();
    });
    it('chỗ chứa của lớp bị khoá thì ORG_SUSPENDED (RB-116)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom({ archivedAt: NOW }));
      await expect(
        service.unarchive(
          { ...HA, memberships: [], suspendedOrgIds: [HCMUS] },
          classroom().id,
        ),
      ).rejects.toMatchObject({ code: 'ORG_SUSPENDED' });
      expect(repo.unarchive).not.toHaveBeenCalled();
    });
  });

  describe('rotateCode', () => {
    it('đổi mã, mã cũ hết hiệu lực (RB-21)', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.codeExists.mockResolvedValue(false);
      const result = await service.rotateCode(HA, classroom().id);
      expect(result.code).toMatch(/^[A-Z2-9]{6}$/);
      expect(repo.setCode).toHaveBeenCalledWith(classroom().id, result.code);
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'class.code_reset',
        targetId: classroom().id,
        orgId: HCMUS,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });
    it('lớp lưu trữ thì CLASS_ARCHIVED', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom({ archivedAt: NOW }));
      await expect(
        service.rotateCode(HA, classroom().id),
      ).rejects.toMatchObject({ code: 'CLASS_ARCHIVED' });
      expect(repo.setCode).not.toHaveBeenCalled();
    });
  });

  describe('listMembers, removeMember', () => {
    it('chỉ người chưa bị loại, sắp theo tên', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([
        {
          ...classMember(),
          account: { ...NO_AVATAR, name: 'Trần Minh', email: NH.email },
        },
      ]);
      await expect(service.listMembers(HA, classroom().id)).resolves.toEqual([
        expect.objectContaining({
          accountId: NH.id,
          name: NH.name,
          avatar: AVATAR,
        }),
      ]);
      expect(repo.listMembers).toHaveBeenCalledWith(classroom().id);
    });
    it('lớp lưu trữ vẫn xem được chi tiết và roster để giữ lịch sử (RB-24)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom({ archivedAt: NOW }));
      repo.listMembers.mockResolvedValue([
        {
          ...classMember(),
          account: { ...NO_AVATAR, name: NH.name, email: NH.email },
        },
      ]);

      await expect(service.get(HA, classroom().id)).resolves.toEqual(
        expect.objectContaining({ archived: true }),
      );
      await expect(service.listMembers(HA, classroom().id)).resolves.toEqual([
        expect.objectContaining({ accountId: NH.id, name: NH.name }),
      ]);
    });
    it('loại người học ghi removedAt, không xoá dòng (RB-23)', async () => {
      const { service, repo, clock, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.findMember.mockResolvedValue(classMember());
      await service.removeMember(HA, classroom().id, NH.id);
      expect(repo.markMemberRemoved).toHaveBeenCalledWith(
        classroom().id,
        NH.id,
        NOW,
        'REMOVED',
      );
      expect(clock.now).toHaveBeenCalled();
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'class.learner_remove',
        targetId: classroom().id,
        orgId: HCMUS,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });
    it('tài khoản chưa từng ở lớp thì MEMBER_NOT_FOUND', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.findMember.mockResolvedValue(null);
      await expect(
        service.removeMember(HA, classroom().id, NH.id),
      ).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
      expect(repo.markMemberRemoved).not.toHaveBeenCalled();
    });
    it('loại lặp không đổi removedAt', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.findMember.mockResolvedValue(classMember({ removedAt: NOW }));
      await service.removeMember(HA, classroom().id, NH.id);
      expect(repo.markMemberRemoved).not.toHaveBeenCalled();
    });
    it('lớp lưu trữ thì CLASS_ARCHIVED', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom({ archivedAt: NOW }));
      await expect(
        service.removeMember(HA, classroom().id, NH.id),
      ).rejects.toMatchObject({ code: 'CLASS_ARCHIVED' });
      expect(repo.findMember).not.toHaveBeenCalled();
    });
  });

  describe('vai trò Admin (RB-142, RB-143)', () => {
    const memberRow = (patch: Partial<ClassMember> = {}) => ({
      ...classMember(patch),
      account: { ...NO_AVATAR, name: NH.name, email: NH.email },
    });
    const activated: ImportAccountInfo = {
      id: NH.id,
      kind: 'REGULAR',
      name: NH.name,
      email: NH.email,
      termsAcceptedAt: NOW,
      memberships: [],
    };

    it('Admin mở được nhóm, xem thành viên, đổi mã, loại Thành viên', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(withAdmin());
      repo.listMembers.mockResolvedValue([memberRow()]);
      repo.codeExists.mockResolvedValue(false);
      repo.findMember.mockResolvedValue(classMember());
      await expect(service.get(GV_KHAC, classroom().id)).resolves.toMatchObject(
        {
          myRole: 'ADMIN',
          adminCount: 1,
          adminLimit: 1,
          features: ['GRADEBOOK'],
          readOnlyFeatures: [],
          owner: { name: HA.name, email: HA.email, avatar: AVATAR },
        },
      );
      await expect(
        service.listMembers(GV_KHAC, classroom().id),
      ).resolves.toMatchObject([{ role: 'MEMBER' }]);
      await expect(
        service.rotateCode(GV_KHAC, classroom().id),
      ).resolves.toBeDefined();
      await service.removeMember(GV_KHAC, classroom().id, NH.id);
      expect(repo.markMemberRemoved).toHaveBeenCalledTimes(1);
    });

    it('Admin đổi tên, đặt biểu mẫu live, lưu trữ, mở lại, đặt Admin đều NOT_OWNER (AC-77)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(withAdmin());
      const id = classroom().id;
      for (const call of [
        () => service.rename(GV_KHAC, id, { name: 'Tên mới' }),
        () => service.setLiveForm(GV_KHAC, id, { fields: [] }),
        () => service.archive(GV_KHAC, id),
        () => service.unarchive(GV_KHAC, id),
        () => service.setMemberRole(GV_KHAC, id, NH.id, { role: 'ADMIN' }),
      ])
        await expect(call()).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(repo.rename).not.toHaveBeenCalled();
      expect(repo.archive).not.toHaveBeenCalled();
      expect(repo.setMemberRole).not.toHaveBeenCalled();
    });

    it('Admin không loại Admin khác; Chủ nhóm loại được (AC-77)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(withAdmin());
      repo.findMember.mockResolvedValue(classMember({ role: 'ADMIN' }));
      await expect(
        service.removeMember(GV_KHAC, classroom().id, NH.id),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(repo.markMemberRemoved).not.toHaveBeenCalled();
      await service.removeMember(HA, classroom().id, NH.id);
      expect(repo.markMemberRemoved).toHaveBeenCalledWith(
        classroom().id,
        NH.id,
        NOW,
        'REMOVED',
      );
    });

    it('Admin đã bị loại không mở được nhóm (AC-78)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(
        withAdmin({
          members: [{ accountId: GV_KHAC.id, role: 'ADMIN', removedAt: NOW }],
        }),
      );
      await expect(service.get(GV_KHAC, classroom().id)).rejects.toMatchObject({
        code: 'NOT_OWNER',
      });
    });

    it('danh sách: myRole theo từng nhóm, tính năng theo gói của chỗ chứa, mỗi chỗ chứa đọc gói một lần', async () => {
      const { service, repo, plans } = await setup();
      repo.listManaged.mockResolvedValue({
        items: [
          withAdmin({ _count: { members: 3, assignments: 2 } }),
          classroom({ ownerId: GV_KHAC.id }),
        ],
        total: 2,
      });
      const { data } = await service.list(GV_KHAC, {});
      expect(data.map((c) => c.myRole)).toEqual(['ADMIN', 'OWNER']);
      expect(data[0]).toMatchObject({
        openAssignmentCount: 2,
        features: ['GRADEBOOK'],
        readOnlyFeatures: [],
      });
      expect(plans.classPlanOf).toHaveBeenCalledTimes(1);
      expect(plans.classPlanOf).toHaveBeenCalledWith(HCMUS);
    });

    it('Chủ nhóm đặt Admin: ghi vai trò trong hạn mức, nhật ký, báo người được đặt', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.findMemberWithAccount.mockResolvedValue(memberRow());
      repo.findAccountInfo.mockResolvedValue(activated);
      repo.setMemberRole.mockResolvedValue('OK');
      await expect(
        service.setMemberRole(HA, classroom().id, NH.id, { role: 'ADMIN' }),
      ).resolves.toMatchObject({
        accountId: NH.id,
        role: 'ADMIN',
        avatar: AVATAR,
      });
      expect(repo.setMemberRole).toHaveBeenCalledWith({
        classId: classroom().id,
        accountId: NH.id,
        role: 'ADMIN',
        at: NOW,
        adminLimit: 1,
      });
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'class.admin_set',
        targetId: classroom().id,
        orgId: HCMUS,
      });
      expect(events.emit).toHaveBeenCalledWith(EVENTS.classAdminSet, {
        accountId: NH.id,
        classId: classroom().id,
        className: classroom().name,
        ownerName: HA.name,
      });
    });

    it('quá số Admin của gói thì PLAN_LIMIT_REACHED, không báo ai (AC-77, RB-125)', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(withAdmin());
      repo.findMemberWithAccount.mockResolvedValue(memberRow());
      repo.findAccountInfo.mockResolvedValue(activated);
      repo.setMemberRole.mockResolvedValue('ADMIN_LIMIT');
      await expect(
        service.setMemberRole(HA, classroom().id, NH.id, { role: 'ADMIN' }),
      ).rejects.toMatchObject({ code: 'PLAN_LIMIT_REACHED' });
      expect(events.emit).not.toHaveBeenCalled();
    });

    it('người chưa kích hoạt thì CLASS_MEMBER_NOT_ACTIVATED', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.findMemberWithAccount.mockResolvedValue(memberRow());
      repo.findAccountInfo.mockResolvedValue({
        ...activated,
        termsAcceptedAt: null,
        memberships: [{ status: 'INACTIVE' }],
      });
      await expect(
        service.setMemberRole(HA, classroom().id, NH.id, { role: 'ADMIN' }),
      ).rejects.toMatchObject({ code: 'CLASS_MEMBER_NOT_ACTIVATED' });
      expect(repo.setMemberRole).not.toHaveBeenCalled();
    });

    it('không còn trong nhóm thì MEMBER_NOT_FOUND, kể cả vừa rời lúc đang ghi', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      for (const row of [null, memberRow({ removedAt: NOW })]) {
        repo.findMemberWithAccount.mockResolvedValue(row);
        await expect(
          service.setMemberRole(HA, classroom().id, NH.id, { role: 'ADMIN' }),
        ).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
      }
      repo.findMemberWithAccount.mockResolvedValue(memberRow());
      repo.findAccountInfo.mockResolvedValue(activated);
      repo.setMemberRole.mockResolvedValue('NOT_MEMBER');
      await expect(
        service.setMemberRole(HA, classroom().id, NH.id, { role: 'ADMIN' }),
      ).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
    });

    it('thôi Admin: về Thành viên, ghi nhật ký, không gửi thông báo đặt Admin', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.findMemberWithAccount.mockResolvedValue(
        memberRow({ role: 'ADMIN' }),
      );
      repo.setMemberRole.mockResolvedValue('OK');
      await expect(
        service.setMemberRole(HA, classroom().id, NH.id, { role: 'MEMBER' }),
      ).resolves.toMatchObject({ role: 'MEMBER' });
      expect(repo.findAccountInfo).not.toHaveBeenCalled();
      expect(events.emit).toHaveBeenCalledTimes(1);
      expect(events.emit).toHaveBeenCalledWith(
        'audit.action',
        expect.objectContaining({ action: 'class.admin_unset' }),
      );
    });

    it('đặt lại đúng vai trò đang có thì không đổi gì; lớp lưu trữ thì CLASS_ARCHIVED', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.findMemberWithAccount.mockResolvedValue(
        memberRow({ role: 'ADMIN' }),
      );
      await expect(
        service.setMemberRole(HA, classroom().id, NH.id, { role: 'ADMIN' }),
      ).resolves.toMatchObject({ role: 'ADMIN' });
      expect(repo.setMemberRole).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
      repo.findById.mockResolvedValue(classroom({ archivedAt: NOW }));
      await expect(
        service.setMemberRole(HA, classroom().id, NH.id, { role: 'MEMBER' }),
      ).rejects.toMatchObject({ code: 'CLASS_ARCHIVED' });
    });

    it('SetClassMemberRoleDto chỉ nhận ADMIN, MEMBER', async () => {
      for (const [role, errors] of [
        ['ADMIN', 0],
        ['MEMBER', 0],
        ['OWNER', 1],
        [undefined, 1],
      ] as const)
        await expect(
          validate(plainToInstance(SetClassMemberRoleDto, { role })),
        ).resolves.toHaveLength(errors);
    });

    it('Admin nhập danh sách: email Chủ nhóm vẫn bị từ chối (RB-123)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(withAdmin());
      repo.listMembers.mockResolvedValue([]);
      const res = await service.previewImportStudents(GV_KHAC, classroom().id, {
        students: [{ studentId: '20120001', name: HA.name, email: HA.email }],
      });
      expect(res.items[0]).toMatchObject({
        outcome: 'INVALID_EMAIL',
        message: expect.stringContaining('chủ lớp'),
      });
    });

    it('Admin, Thành viên tự rời nhóm: ghi LEFT, gọi lặp không đổi gì, cả khi lớp lưu trữ (RB-159)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(withAdmin({ archivedAt: NOW }));
      repo.findMember.mockResolvedValue(classMember({ role: 'ADMIN' }));
      await service.leave(NH, classroom().id);
      expect(repo.markMemberRemoved).toHaveBeenCalledWith(
        classroom().id,
        NH.id,
        NOW,
        'LEFT',
      );
      repo.findMember.mockResolvedValue(classMember({ removedAt: NOW }));
      await service.leave(NH, classroom().id);
      expect(repo.markMemberRemoved).toHaveBeenCalledTimes(1);
    });

    it('rời nhóm: Chủ nhóm VALIDATION_FAILED, người ngoài MEMBER_NOT_FOUND, sai id CLASS_NOT_FOUND', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.findMember.mockResolvedValue(null);
      await expect(service.leave(HA, classroom().id)).rejects.toMatchObject({
        code: 'VALIDATION_FAILED',
      });
      await expect(service.leave(NH, classroom().id)).rejects.toMatchObject({
        code: 'MEMBER_NOT_FOUND',
      });
      repo.findById.mockResolvedValue(null);
      await expect(service.leave(NH, classroom().id)).rejects.toMatchObject({
        code: 'CLASS_NOT_FOUND',
      });
      expect(repo.markMemberRemoved).not.toHaveBeenCalled();
    });

    it('lớp của tôi có Chủ nhóm và Admin, không có email', async () => {
      const { service, repo } = await setup();
      const item = myClass();
      item.classroom.members = [
        { account: { ...NO_AVATAR, name: GV_KHAC.name } },
      ];
      repo.listByMember.mockResolvedValue([item]);
      const [view] = await service.listMine(NH);
      expect(view.staff).toEqual([
        { name: HA.name, role: 'OWNER', avatar: AVATAR },
        { name: GV_KHAC.name, role: 'ADMIN', avatar: AVATAR },
      ]);
    });
  });

  describe('enroll', () => {
    it('tài khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY (RB-43)', async () => {
      const { service, repo } = await setup();
      await expect(
        service.enroll(ADMIN, { code: 'K7M2QX' }),
      ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });
      expect(repo.findByCode).not.toHaveBeenCalled();
    });
    it('mã sai hoặc mã cũ thì CLASS_CODE_INVALID (RB-21)', async () => {
      const { service, repo } = await setup();
      repo.findByCode.mockResolvedValue(null);
      await expect(
        service.enroll(NH, { code: 'K7M2QX' }),
      ).rejects.toMatchObject({ code: 'CLASS_CODE_INVALID' });
    });

    it('mã cũ bị chặn sau khi đổi mã lớp (RB-21)', async () => {
      const { service, repo } = await setup();
      const oldCode = classroom().code;
      let activeCode = oldCode;
      repo.findById.mockImplementation(async () =>
        classroom({ code: activeCode }),
      );
      repo.codeExists.mockResolvedValue(false);
      repo.setCode.mockImplementation(async (_classId, code) => {
        activeCode = code;
      });
      repo.findByCode.mockImplementation(async (code) =>
        code === activeCode ? joinable({ code: activeCode }) : null,
      );

      await service.rotateCode(HA, classroom().id);

      await expect(service.enroll(NH, { code: oldCode })).rejects.toMatchObject(
        { code: 'CLASS_CODE_INVALID' },
      );
      expect(repo.upsertMember).not.toHaveBeenCalled();
    });
    it('không cần tổ chức hay vai trò: ai là tài khoản thường nhập đúng mã đều vào được (AC-11, RB-46)', async () => {
      for (const user of [
        NH_ORG_KHAC,
        { ...NH, activeOrgId: null, memberships: [] },
        GV_KHAC,
      ]) {
        const { service, repo } = await setup();
        repo.findByCode.mockResolvedValue(joinable());
        repo.findMember.mockResolvedValue(null);
        await expect(
          service.enroll(user, { code: classroom().code }),
        ).resolves.toBeDefined();
        expect(repo.upsertMember).toHaveBeenCalledTimes(1);
      }
    });
    it('chủ lớp không vào lớp của mình; chỗ chứa bị khoá thì ORG_SUSPENDED (RB-116, RB-123)', async () => {
      const { service, repo } = await setup();
      repo.findByCode.mockResolvedValue(joinable());
      await expect(
        service.enroll(HA, { code: classroom().code }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      repo.findByCode.mockResolvedValue(joinable({}, NOW));
      await expect(
        service.enroll(NH, { code: classroom().code }),
      ).rejects.toMatchObject({ code: 'ORG_SUSPENDED' });
      expect(repo.upsertMember).not.toHaveBeenCalled();
    });
    it('lớp lưu trữ thì CLASS_ARCHIVED (RB-21)', async () => {
      const { service, repo } = await setup();
      repo.findByCode.mockResolvedValue(joinable({ archivedAt: NOW }));
      await expect(
        service.enroll(NH, { code: classroom().code }),
      ).rejects.toMatchObject({ code: 'CLASS_ARCHIVED' });
      expect(repo.findMember).not.toHaveBeenCalled();
    });
    it('vào lặp trả alreadyMember true, không tạo trùng (RB-21)', async () => {
      const { service, repo } = await setup();
      repo.findByCode.mockResolvedValue(joinable());
      repo.findMember.mockResolvedValue(classMember());
      await expect(
        service.enroll(NH, { code: classroom().code }),
      ).resolves.toEqual({
        classId: classroom().id,
        className: classroom().name,
        alreadyMember: true,
      });
      expect(repo.upsertMember).not.toHaveBeenCalled();
    });
    it('chủ lớp đã đủ người học theo gói thì CLASS_FULL; người đã ở trong lớp không bị chặn (RB-125)', async () => {
      const { service, repo, plans } = await setup();
      repo.findByCode.mockResolvedValue(joinable());
      repo.findMember.mockResolvedValue(null);
      plans.assertCanAddLearners.mockRejectedValue(
        new AppError('CLASS_FULL', 'Lớp đã đủ người học.'),
      );
      await expect(
        service.enroll(NH, { code: classroom().code }),
      ).rejects.toMatchObject({ code: 'CLASS_FULL' });
      expect(plans.assertCanAddLearners).toHaveBeenCalledWith(
        classroom().orgId,
        { accountIds: [NH.id] },
        'learner',
      );
      expect(repo.upsertMember).not.toHaveBeenCalled();

      repo.findMember.mockResolvedValue(classMember());
      await expect(
        service.enroll(NH, { code: classroom().code }),
      ).resolves.toMatchObject({ alreadyMember: true });
    });
    it('người đã bị loại nhập lại mã thì vào lại, alreadyMember false', async () => {
      const { service, repo, clock } = await setup();
      repo.findByCode.mockResolvedValue(joinable());
      repo.findMember.mockResolvedValue(classMember({ removedAt: NOW }));
      await expect(
        service.enroll(NH, { code: classroom().code }),
      ).resolves.toMatchObject({ alreadyMember: false });
      expect(repo.upsertMember).toHaveBeenCalledWith(
        classroom().id,
        NH.id,
        NOW,
      );
      expect(clock.now).toHaveBeenCalled();
    });
  });

  describe('listMine', () => {
    it('chỉ lớp đang là thành viên (removedAt null), mới vào trước', async () => {
      const { service, repo } = await setup();
      repo.listByMember.mockResolvedValue([myClass()]);
      await expect(service.listMine(NH)).resolves.toEqual([
        expect.objectContaining({
          id: classroom().id,
          teacherName: HA.name,
          joinedAt: NOW.toISOString(),
        }),
      ]);
      expect(repo.listByMember).toHaveBeenCalledWith(NH.id);
    });
    it('tài khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY; giảng viên cũng xem được lớp mình học (RB-43, RB-46)', async () => {
      const { service, repo } = await setup();
      await expect(service.listMine(ADMIN)).rejects.toMatchObject({
        code: 'REGULAR_ACCOUNT_ONLY',
      });
      expect(repo.listByMember).not.toHaveBeenCalled();
      repo.listByMember.mockResolvedValue([]);
      await expect(service.listMine(HA)).resolves.toEqual([]);
    });
  });

  describe('getImportTemplate', () => {
    it('trả về chuỗi CSV có tiêu đề và dòng mẫu đúng định dạng HCMUS', async () => {
      const { service } = await setup();
      const csv = service.getImportTemplate();
      expect(csv).toContain('MSSV,Họ và tên,Email');
      expect(csv).toContain('@hcmus.edu.vn');
      expect(csv).toContain('20120001');
    });
  });

  describe('previewImportStudents', () => {
    it('phát hiện dòng lỗi thiếu MSSV, thiếu tên, sai email', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);

      const res = await service.previewImportStudents(HA, classroom().id, {
        students: [
          { studentId: '', name: 'Nguyễn Văn A', email: 'a@hcmus.edu.vn' },
          { studentId: '20120002', name: '', email: 'b@hcmus.edu.vn' },
          { studentId: '20120003', name: 'Trần Văn C', email: 'invalid-email' },
        ],
      });

      expect(res.validCount).toBe(0);
      expect(res.errorCount).toBe(3);
      expect(res.items[0].outcome).toBe('MISSING_STUDENT_ID');
      expect(res.items[1].outcome).toBe('MISSING_NAME');
      expect(res.items[2].outcome).toBe('INVALID_EMAIL');
    });

    it('phát hiện MSSV không đúng 8 chữ số và không tính là dòng hợp lệ (SCRUM-305)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);

      const res = await service.previewImportStudents(HA, classroom().id, {
        students: [
          {
            studentId: '2212001',
            name: 'Nguyễn Văn An',
            email: 'an.nv@hcmus.edu.vn',
          },
          {
            studentId: '221200012',
            name: 'Trần Thị Bình',
            email: 'binh.tt@hcmus.edu.vn',
          },
          {
            studentId: 'SV22A001',
            name: 'Lê Văn Cường',
            email: 'cuong.lv@hcmus.edu.vn',
          },
        ],
      });

      expect(res.validCount).toBe(0);
      expect(res.errorCount).toBe(3);
      expect(
        res.items.every((item) => item.outcome === 'INVALID_STUDENT_ID'),
      ).toBe(true);
      expect(res.items[0].message).toBe('MSSV gồm đúng 8 chữ số.');
    });

    it('phát hiện MSSV trùng nhau trong chính file nhập', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);

      const res = await service.previewImportStudents(HA, classroom().id, {
        students: [
          {
            studentId: '20120001',
            name: 'Sinh viên 1',
            email: 'sv1@hcmus.edu.vn',
          },
          {
            studentId: '20120001',
            name: 'Sinh viên 2',
            email: 'sv2@hcmus.edu.vn',
          },
        ],
      });

      expect(res.items[0].outcome).toBe('VALID');
      expect(res.items[1].outcome).toBe('DUPLICATE_IN_FILE');
      expect(res.errorCount).toBe(1);
    });

    it('phát hiện email trùng nhau trong chính file nhập', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);

      const res = await service.previewImportStudents(HA, classroom().id, {
        students: [
          {
            studentId: '20120001',
            name: 'Sinh viên 1',
            email: 'same@hcmus.edu.vn',
          },
          {
            studentId: '20120002',
            name: 'Sinh viên 2',
            email: 'same@hcmus.edu.vn',
          },
        ],
      });

      expect(res.items[0].outcome).toBe('VALID');
      expect(res.items[1].outcome).toBe('DUPLICATE_IN_FILE');
      expect(res.errorCount).toBe(1);
    });

    it('phát hiện MSSV đã tồn tại trong tổ chức nhưng khác email (DUPLICATE_STUDENT_ID_DIFF_EMAIL)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);
      repo.findOrgMembersByStudentIds.mockResolvedValue([
        {
          id: 'org-m-1',
          orgId: HCMUS,
          accountId: 'acc-1',
          name: 'Khác',
          email: 'other@hcmus.edu.vn',
          studentId: '20120001',
          role: 'LEARNER',
          status: 'JOINED',
          expiresAt: EXPIRES,
          activationTokenHash: null,
        },
      ]);

      const res = await service.previewImportStudents(HA, classroom().id, {
        students: [
          {
            studentId: '20120001',
            name: 'Sinh viên A',
            email: 'svA@hcmus.edu.vn',
          },
        ],
      });

      expect(res.items[0].outcome).toBe('DUPLICATE_STUDENT_ID_DIFF_EMAIL');
      expect(res.errorCount).toBe(1);
    });

    it('phát hiện sinh viên đã có trong lớp (ALREADY_IN_CLASS)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([
        {
          classId: classroom().id,
          accountId: 'acc-existing',
          joinedAt: NOW,
          removedAt: null,
          role: 'MEMBER',
          roleSetAt: null,
          removal: null,
          account: {
            ...NO_AVATAR,
            name: 'Đã Có',
            email: 'daco@hcmus.edu.vn',
            memberships: [{ studentId: '20120001', status: 'JOINED' }],
          },
        },
      ]);
      repo.findOrgMembersByStudentIds.mockResolvedValue([
        {
          id: 'org-m-existing',
          orgId: HCMUS,
          accountId: 'acc-existing',
          name: 'Đã Có',
          email: 'daco@hcmus.edu.vn',
          studentId: '20120001',
          role: 'LEARNER',
          status: 'JOINED',
          expiresAt: EXPIRES,
          activationTokenHash: null,
        },
      ]);
      repo.findOrgMembersByEmails.mockResolvedValue([
        {
          id: 'org-m-existing',
          orgId: HCMUS,
          accountId: 'acc-existing',
          name: 'Đã Có',
          email: 'daco@hcmus.edu.vn',
          studentId: '20120001',
          role: 'LEARNER',
          status: 'JOINED',
          expiresAt: EXPIRES,
          activationTokenHash: null,
        },
      ]);
      repo.findAccountsByEmails.mockResolvedValue([
        {
          kind: 'REGULAR',
          id: 'acc-existing',
          email: 'daco@hcmus.edu.vn',
          termsAcceptedAt: null,
          memberships: [{ status: 'JOINED' as const }],
          name: 'Đã Có',
        },
      ]);

      const res = await service.previewImportStudents(HA, classroom().id, {
        students: [
          { studentId: '20120001', name: 'Đã Có', email: 'daco@hcmus.edu.vn' },
        ],
      });

      expect(res.items[0].outcome).toBe('ALREADY_IN_CLASS');
    });

    it('phân biệt EXISTING_ACCOUNT vs VALID cho tài khoản mới', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);
      repo.findOrgMembersByEmails.mockResolvedValue([
        {
          id: 'org-m-2',
          orgId: HCMUS,
          accountId: 'acc-2',
          name: 'Đã Có Tài Khoản',
          email: 'existing@hcmus.edu.vn',
          studentId: '20120002',
          role: 'LEARNER',
          status: 'JOINED',
          expiresAt: EXPIRES,
          activationTokenHash: null,
        },
      ]);
      repo.findAccountsByEmails.mockResolvedValue([
        {
          kind: 'REGULAR',
          id: 'acc-2',
          email: 'existing@hcmus.edu.vn',
          termsAcceptedAt: null,
          memberships: [{ status: 'JOINED' as const }],
          name: 'Đã Có Tài Khoản',
        },
      ]);

      const res = await service.previewImportStudents(HA, classroom().id, {
        students: [
          {
            studentId: '20120002',
            name: 'Đã Có Tài Khoản',
            email: 'existing@hcmus.edu.vn',
          },
          {
            studentId: '20120003',
            name: 'Người mới',
            email: 'new@hcmus.edu.vn',
          },
        ],
      });

      expect(res.items[0].outcome).toBe('EXISTING_ACCOUNT');
      expect(res.items[1].outcome).toBe('VALID');
      expect(res.validCount).toBe(2);
    });

    it('email của chủ lớp và của tài khoản quản trị tổ chức bị từ chối; giảng viên khác thì nhập được (RB-43, RB-46, RB-123)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);
      repo.findOrgMembersByEmails.mockResolvedValue([
        orgMember({
          id: 'org-m-gv',
          accountId: GV_KHAC.id,
          email: GV_KHAC.email,
          name: GV_KHAC.name,
          studentId: null,
          role: 'TEACHER',
        }),
      ]);
      const info = (
        account: AuthUser,
        kind: 'REGULAR' | 'ORG_ADMIN',
      ): ImportAccountInfo => ({
        id: account.id,
        kind,
        email: account.email,
        name: account.name,
        termsAcceptedAt: NOW,
        memberships: [{ status: 'JOINED' }],
      });
      repo.findAccountsByEmails.mockResolvedValue([
        info(GV_KHAC, 'REGULAR'),
        info(HA, 'REGULAR'),
        info(ADMIN, 'ORG_ADMIN'),
      ]);

      const res = await service.previewImportStudents(HA, classroom().id, {
        students: [GV_KHAC, HA, ADMIN].map((account, i) => ({
          studentId: `2012007${i}`,
          name: 'Sinh viên',
          email: account.email,
        })),
      });

      expect(res.items.map((item) => item.outcome)).toEqual([
        'EXISTING_ACCOUNT',
        'INVALID_EMAIL',
        'INVALID_EMAIL',
      ]);
      expect(res.items[1].message).toMatch(/chủ lớp không làm người học/);
      expect(res.items[2].message).toMatch(/quản trị tổ chức/);
      expect(res.validCount).toBe(1);
      expect(res.errorCount).toBe(2);
    });

    it('người đã vào lớp bằng mã được bổ sung MSSV, không báo "được thêm vào lớp" (RB-46, RB-56)', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      // Vào bằng mã: có trong lớp, chưa có dòng danh bạ.
      repo.listMembers.mockResolvedValue([
        { ...classMember(), account: { id: NH.id, memberships: [] } },
      ] as never);
      repo.findAccountsByEmails.mockResolvedValue([
        {
          id: NH.id,
          kind: 'REGULAR',
          email: NH.email,
          name: NH.name,
          termsAcceptedAt: NOW,
          memberships: [],
        },
      ]);
      repo.importStudentsToClassBatch.mockResolvedValue([
        { isNewMember: false, orgMemberId: 'm-new' },
      ] as never);
      const res = await service.importStudents(HA, classroom().id, {
        students: [{ studentId: '20120001', name: NH.name, email: NH.email }],
      });
      expect(res.items[0]).toMatchObject({ outcome: 'EXISTING_ACCOUNT' });
      expect(repo.importStudentsToClassBatch).toHaveBeenCalledWith([
        expect.objectContaining({ studentId: '20120001', status: 'JOINED' }),
      ]);
      expect(events.emit).not.toHaveBeenCalledWith(
        'class.member-added',
        expect.anything(),
      );
    });

    it('tài khoản Auth đã có nhưng chưa kích hoạt ở đâu (không dòng JOINED, PENDING) là VALID: sẽ gửi lại email kích hoạt', async () => {
      const { service, repo, supabase } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);
      // Không có dòng org_members nào: hỏi Supabase, email chưa xác minh (SCRUM-288).
      Object.assign(supabase, {
        isConfigured: true,
        isEmailConfirmed: jest.fn().mockResolvedValue(false),
      });
      repo.findAccountsByEmails.mockResolvedValue([
        {
          kind: 'REGULAR' as const,
          id: 'orphan-id',
          email: 'orphan@hcmus.edu.vn',
          name: 'Mồ côi',
          termsAcceptedAt: null,
          memberships: [],
        },
        {
          kind: 'REGULAR' as const,
          id: 'inactive-o1',
          email: 'o1@hcmus.edu.vn',
          name: 'Chưa kích hoạt',
          termsAcceptedAt: null,
          memberships: [{ status: 'INACTIVE' }],
        },
      ]);

      const res = await service.previewImportStudents(HA, classroom().id, {
        students: [
          {
            studentId: '20120011',
            name: 'Mồ côi',
            email: 'orphan@hcmus.edu.vn',
          },
          {
            studentId: '20120012',
            name: 'Chưa kích hoạt',
            email: 'o1@hcmus.edu.vn',
          },
        ],
      });

      expect(res.items.map((i) => i.outcome)).toEqual(['VALID', 'VALID']);
      expect(res.items[0].message).toMatch(/chưa kích hoạt/);
      expect(res.validCount).toBe(2);
    });

    it('dòng DECLINED trong tổ chức là EXISTING_ACCOUNT và sẽ được mời lại (RB-32)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);
      repo.findOrgMembersByEmails.mockResolvedValue([
        orgMember({ status: 'DECLINED' }),
      ]);
      repo.findAccountsByEmails.mockResolvedValue([
        {
          kind: 'REGULAR' as const,
          id: 'acc-1',
          email: 'sv1@hcmus.edu.vn',
          name: 'Sinh viên Một',
          termsAcceptedAt: null,
          memberships: [{ status: 'DECLINED' }],
        },
      ]);

      const res = await service.previewImportStudents(HA, classroom().id, {
        students: [
          {
            studentId: '20120001',
            name: 'Sinh viên Một',
            email: 'sv1@hcmus.edu.vn',
          },
        ],
      });

      expect(res.items[0].outcome).toBe('EXISTING_ACCOUNT');
      expect(res.items[0].message).toMatch(/mời lại/);
    });

    it('chặn người không phải chủ lớp gọi preview (NOT_OWNER)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      await expect(
        service.previewImportStudents(GV_KHAC, classroom().id, {
          students: [],
        }),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    });
  });

  describe('importStudents', () => {
    it('nhập thành công danh sách: sinh viên mới tạo tài khoản chờ kích hoạt và bắn event', async () => {
      const { service, repo, events, supabase } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);
      (supabase as unknown as { isConfigured: boolean }).isConfigured = true;
      (supabase as unknown as { createUser: jest.Mock }).createUser = jest
        .fn()
        .mockResolvedValue('new-supabase-id');
      repo.importStudentsToClassBatch.mockResolvedValue([
        { isNewMember: true, orgMemberId: 'org-m-new' },
      ]);

      const res = await service.importStudents(HA, classroom().id, {
        students: [
          {
            studentId: '20120099',
            name: 'Nguyễn Tân Binh',
            email: 'newbie@hcmus.edu.vn',
          },
        ],
      });

      expect(res.totalAdded).toBe(1);
      expect(res.newAccountsCreated).toBe(1);
      expect(
        (supabase as unknown as { createUser: jest.Mock }).createUser,
      ).toHaveBeenCalledWith({
        email: 'newbie@hcmus.edu.vn',
        name: 'Nguyễn Tân Binh',
        emailConfirmed: false,
      });
      expect(repo.importStudentsToClassBatch).toHaveBeenCalledWith([
        expect.objectContaining({
          classId: classroom().id,
          orgId: HCMUS,
          studentId: '20120099',
          email: 'newbie@hcmus.edu.vn',
          name: 'Nguyễn Tân Binh',
          accountId: 'new-supabase-id',
        }),
      ]);
      expect(events.emit).toHaveBeenCalledWith(
        'invitation.created',
        expect.objectContaining({
          memberId: 'org-m-new',
          email: 'newbie@hcmus.edu.vn',
          role: 'LEARNER',
        }),
      );
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'class.roster_import',
        targetId: classroom().id,
        orgId: HCMUS,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(2);
    });

    it('nhập sinh viên đã có tài khoản: thêm vào lớp, gửi thông báo đã thêm', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);
      repo.findOrgMembersByStudentIds.mockResolvedValue([
        {
          id: 'org-m-exist',
          orgId: HCMUS,
          accountId: 'existing-id',
          name: 'Đã Có Sẵn',
          email: 'exist@hcmus.edu.vn',
          studentId: '20120088',
          role: 'LEARNER',
          status: 'JOINED',
          expiresAt: EXPIRES,
          activationTokenHash: null,
        },
      ]);
      repo.findOrgMembersByEmails.mockResolvedValue([
        {
          id: 'org-m-exist',
          orgId: HCMUS,
          accountId: 'existing-id',
          name: 'Đã Có Sẵn',
          email: 'exist@hcmus.edu.vn',
          studentId: '20120088',
          role: 'LEARNER',
          status: 'JOINED',
          expiresAt: EXPIRES,
          activationTokenHash: null,
        },
      ]);
      repo.findAccountsByEmails.mockResolvedValue([
        {
          kind: 'REGULAR',
          id: 'existing-id',
          email: 'exist@hcmus.edu.vn',
          termsAcceptedAt: null,
          memberships: [{ status: 'JOINED' as const }],
          name: 'Đã Có Sẵn',
        },
      ]);
      repo.importStudentsToClassBatch.mockResolvedValue([
        { isNewMember: false, orgMemberId: 'org-m-exist' },
      ]);

      const res = await service.importStudents(HA, classroom().id, {
        students: [
          {
            studentId: '20120088',
            name: 'Đã Có Sẵn',
            email: 'exist@hcmus.edu.vn',
          },
        ],
      });

      expect(res.totalAdded).toBe(1);
      expect(res.newAccountsCreated).toBe(0);
      expect(events.emit).toHaveBeenCalledWith('class.member-added', {
        recipientIds: ['existing-id'],
        classId: classroom().id,
        className: classroom().name,
        orgName: expect.any(String),
        teacherName: HA.name,
      });
      expect(events.emit).not.toHaveBeenCalledWith(
        'invitation.created',
        expect.anything(),
      );
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'class.roster_import',
        targetId: classroom().id,
        orgId: HCMUS,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });

    it('kiểm hạn mức thành viên theo số người mới của tổ chức; vượt thì không nhập dòng nào (RB-117)', async () => {
      const { service, repo, supabase, plans } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);
      const joined = {
        id: 'org-m-exist',
        orgId: HCMUS,
        accountId: 'existing-id',
        name: 'Đã Có Sẵn',
        email: 'exist@hcmus.edu.vn',
        studentId: '20120088',
        status: 'JOINED' as const,
        activationTokenHash: null,
        role: 'LEARNER' as const,
        expiresAt: EXPIRES,
      };
      repo.findOrgMembersByStudentIds.mockResolvedValue([joined]);
      repo.findOrgMembersByEmails.mockResolvedValue([joined]);
      repo.findAccountsByEmails.mockResolvedValue([
        {
          kind: 'REGULAR',
          id: 'existing-id',
          email: 'exist@hcmus.edu.vn',
          termsAcceptedAt: null,
          memberships: [{ status: 'JOINED' as const }],
          name: 'Đã Có Sẵn',
        },
      ]);
      const createUser = jest.fn().mockResolvedValue('new-supabase-id');
      Object.assign(supabase, { isConfigured: true, createUser });
      plans.assertCanCreate.mockRejectedValueOnce(
        new AppError(
          'ORG_MEMBER_LIMIT',
          'Gói Dùng thử cho tối đa 50 thành viên.',
        ),
      );

      await expect(
        service.importStudents(HA, classroom().id, {
          students: [
            {
              studentId: '20120088',
              name: 'Đã Có Sẵn',
              email: 'exist@hcmus.edu.vn',
            },
            {
              studentId: '20120099',
              name: 'Nguyễn Tân Binh',
              email: 'newbie@hcmus.edu.vn',
            },
          ],
        }),
      ).rejects.toMatchObject({ code: 'ORG_MEMBER_LIMIT' });
      // Người đã là thành viên không tính thêm; chỉ một người mới.
      expect(plans.assertCanCreate).toHaveBeenCalledWith(HCMUS, 'member', 1);
      expect(createUser).not.toHaveBeenCalled();
      expect(repo.importStudentsToClassBatch).not.toHaveBeenCalled();
    });

    it('gói không có Nhập danh sách thì xem trước, nhập và thêm tay đều bị chặn (RB-134)', async () => {
      const { service, repo, plans } = await setup();
      repo.findById.mockResolvedValue(classroom());
      plans.requireFeature.mockRejectedValue(
        new AppError('PLAN_FEATURE_REQUIRED', 'Cần gói Cá nhân Pro.'),
      );
      const one = {
        studentId: '20120099',
        name: 'Nguyễn Tân Binh',
        email: 'newbie@hcmus.edu.vn',
      };
      for (const call of [
        () =>
          service.previewImportStudents(HA, classroom().id, {
            students: [one],
          }),
        () => service.importStudents(HA, classroom().id, { students: [one] }),
        () => service.addMember(HA, classroom().id, one),
      ])
        await expect(call()).rejects.toMatchObject({
          code: 'PLAN_FEATURE_REQUIRED',
        });
      expect(plans.requireFeature).toHaveBeenCalledWith(
        classroom().orgId,
        'ROSTER_IMPORT',
      );
      // Dừng trước khi tra email, MSSV của người khác.
      expect(repo.findAccountsByEmails).not.toHaveBeenCalled();
    });

    it('vượt hạn mức người học của gói cá nhân thì không nhập dòng nào (RB-125)', async () => {
      const { service, repo, supabase, plans } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);
      const createUser = jest.fn();
      Object.assign(supabase, { isConfigured: true, createUser });
      plans.assertCanAddLearners.mockRejectedValueOnce(
        new AppError('PLAN_LIMIT_REACHED', 'Tối đa 500 người học.'),
      );
      await expect(
        service.importStudents(HA, classroom().id, {
          students: [
            {
              studentId: '20120099',
              name: 'Nguyễn Tân Binh',
              email: 'newbie@hcmus.edu.vn',
            },
          ],
        }),
      ).rejects.toMatchObject({ code: 'PLAN_LIMIT_REACHED' });
      expect(plans.assertCanAddLearners).toHaveBeenCalledWith(
        classroom().orgId,
        { accountIds: [], newPeople: 1 },
      );
      expect(createUser).not.toHaveBeenCalled();
      expect(repo.importStudentsToClassBatch).not.toHaveBeenCalled();
    });

    it('nhập lại cùng file không tạo trùng (idempotent)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([
        {
          classId: classroom().id,
          accountId: 'existing-id',
          joinedAt: NOW,
          removedAt: null,
          role: 'MEMBER',
          roleSetAt: null,
          removal: null,
          account: {
            ...NO_AVATAR,
            name: 'Đã Có',
            email: 'exist@hcmus.edu.vn',
            memberships: [{ studentId: '20120088', status: 'JOINED' }],
          },
        },
      ]);
      repo.findOrgMembersByStudentIds.mockResolvedValue([
        {
          id: 'org-m-exist',
          orgId: HCMUS,
          accountId: 'existing-id',
          name: 'Đã Có',
          email: 'exist@hcmus.edu.vn',
          studentId: '20120088',
          role: 'LEARNER',
          status: 'JOINED',
          expiresAt: EXPIRES,
          activationTokenHash: null,
        },
      ]);
      repo.findOrgMembersByEmails.mockResolvedValue([
        {
          id: 'org-m-exist',
          orgId: HCMUS,
          accountId: 'existing-id',
          name: 'Đã Có',
          email: 'exist@hcmus.edu.vn',
          studentId: '20120088',
          role: 'LEARNER',
          status: 'JOINED',
          expiresAt: EXPIRES,
          activationTokenHash: null,
        },
      ]);
      repo.findAccountsByEmails.mockResolvedValue([
        {
          kind: 'REGULAR',
          id: 'existing-id',
          email: 'exist@hcmus.edu.vn',
          termsAcceptedAt: null,
          memberships: [{ status: 'JOINED' as const }],
          name: 'Đã Có',
        },
      ]);

      const res = await service.importStudents(HA, classroom().id, {
        students: [
          { studentId: '20120088', name: 'Đã Có', email: 'exist@hcmus.edu.vn' },
        ],
      });

      expect(res.totalAdded).toBe(0);
      expect(res.alreadyInClass).toBe(1);
      expect(repo.importStudentsToClassBatch).not.toHaveBeenCalled();
    });

    it('tài khoản Auth đã tạo nhưng ghi DB lỗi lần trước (không dòng org_members): INACTIVE kèm token, không createUser lại, gửi email kích hoạt', async () => {
      const { service, repo, events, supabase } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);
      (supabase as unknown as { isConfigured: boolean }).isConfigured = true;
      const createUser = jest.fn();
      (supabase as unknown as { createUser: jest.Mock }).createUser =
        createUser;
      // Không có dòng org_members nào: hỏi Supabase, email chưa xác minh (SCRUM-288).
      (
        supabase as unknown as { isEmailConfirmed: jest.Mock }
      ).isEmailConfirmed = jest.fn().mockResolvedValue(false);
      repo.findAccountsByEmails.mockResolvedValue([
        {
          kind: 'REGULAR' as const,
          id: 'orphan-id',
          email: 'orphan@hcmus.edu.vn',
          name: 'Mồ côi',
          termsAcceptedAt: null,
          memberships: [],
        },
      ]);
      repo.importStudentsToClassBatch.mockResolvedValue([
        { isNewMember: true, orgMemberId: 'org-m-orphan' },
      ]);

      const res = await service.importStudents(HA, classroom().id, {
        students: [
          {
            studentId: '20120011',
            name: 'Mồ côi',
            email: 'orphan@hcmus.edu.vn',
          },
        ],
      });

      expect(createUser).not.toHaveBeenCalled();
      expect(res.totalAdded).toBe(1);
      expect(res.newAccountsCreated).toBe(0);
      expect(repo.importStudentsToClassBatch).toHaveBeenCalledWith([
        expect.objectContaining({
          accountId: 'orphan-id',
          status: 'INACTIVE',
          activationTokenHash: expect.any(String),
        }),
      ]);
      expect(events.emit).toHaveBeenCalledWith(
        'invitation.created',
        expect.objectContaining({
          memberId: 'org-m-orphan',
          email: 'orphan@hcmus.edu.vn',
          accountId: null,
          activationToken: expect.any(String),
        }),
      );
      expect(events.emit).not.toHaveBeenCalledWith(
        'class.member-added',
        expect.anything(),
      );
    });

    it('sinh viên INACTIVE ở tổ chức khác nhập vào tổ chức này: INACTIVE kèm token mới, không JOINED (gửi lại được)', async () => {
      const { service, repo, events, supabase } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);
      (supabase as unknown as { isConfigured: boolean }).isConfigured = true;
      const createUser = jest.fn();
      (supabase as unknown as { createUser: jest.Mock }).createUser =
        createUser;
      repo.findAccountsByEmails.mockResolvedValue([
        {
          kind: 'REGULAR' as const,
          id: 'inactive-o1',
          email: 'o1@hcmus.edu.vn',
          name: 'Chưa kích hoạt',
          termsAcceptedAt: null,
          memberships: [{ status: 'INACTIVE' }],
        },
      ]);
      repo.importStudentsToClassBatch.mockResolvedValue([
        { isNewMember: true, orgMemberId: 'org-m-o2' },
      ]);

      await service.importStudents(HA, classroom().id, {
        students: [
          {
            studentId: '20120012',
            name: 'Chưa kích hoạt',
            email: 'o1@hcmus.edu.vn',
          },
        ],
      });

      expect(createUser).not.toHaveBeenCalled();
      expect(repo.importStudentsToClassBatch).toHaveBeenCalledWith([
        expect.objectContaining({
          accountId: 'inactive-o1',
          status: 'INACTIVE',
          activationTokenHash: expect.any(String),
        }),
      ]);
      expect(events.emit).toHaveBeenCalledWith(
        'invitation.created',
        expect.objectContaining({
          memberId: 'org-m-o2',
          activationToken: expect.any(String),
        }),
      );
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'org.invite',
        targetId: 'org-m-o2',
        orgId: HCMUS,
      });
    });

    it('dòng DECLINED trong tổ chức: mời lại PENDING, phát invitationCreated TH1 (có accountId), không coi là đã tham gia', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);
      repo.findOrgMembersByEmails.mockResolvedValue([
        orgMember({ status: 'DECLINED' }),
      ]);
      repo.findAccountsByEmails.mockResolvedValue([
        {
          kind: 'REGULAR' as const,
          id: 'acc-1',
          email: 'sv1@hcmus.edu.vn',
          name: 'Sinh viên Một',
          termsAcceptedAt: null,
          memberships: [{ status: 'DECLINED' }],
        },
      ]);
      repo.importStudentsToClassBatch.mockResolvedValue([
        { isNewMember: false, orgMemberId: 'org-m-1' },
      ]);

      const res = await service.importStudents(HA, classroom().id, {
        students: [
          {
            studentId: '20120001',
            name: 'Sinh viên Một',
            email: 'sv1@hcmus.edu.vn',
          },
        ],
      });

      expect(res.totalAdded).toBe(1);
      expect(repo.importStudentsToClassBatch).toHaveBeenCalledWith([
        expect.objectContaining({
          accountId: 'acc-1',
          status: 'PENDING',
          activationTokenHash: null,
        }),
      ]);
      expect(events.emit).toHaveBeenCalledWith(
        'invitation.created',
        expect.objectContaining({
          memberId: 'org-m-1',
          accountId: 'acc-1',
          activationToken: null,
        }),
      );
      expect(events.emit).not.toHaveBeenCalledWith(
        'class.member-added',
        expect.anything(),
      );
    });

    it('email tài khoản quản trị tổ chức không được ghi vào lớp (RB-43)', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.listMembers.mockResolvedValue([]);
      repo.findOrgMembersByEmails.mockResolvedValue([
        orgMember({
          accountId: GV_KHAC.id,
          email: GV_KHAC.email,
          studentId: null,
          role: 'ADMIN',
        }),
      ]);
      repo.findAccountsByEmails.mockResolvedValue([
        {
          kind: 'ORG_ADMIN' as const,
          id: GV_KHAC.id,
          email: GV_KHAC.email,
          name: GV_KHAC.name,
          termsAcceptedAt: null,
          memberships: [{ status: 'JOINED' }],
        },
      ]);

      const res = await service.importStudents(HA, classroom().id, {
        students: [
          { studentId: '20120077', name: GV_KHAC.name, email: GV_KHAC.email },
        ],
      });

      expect(res.totalAdded).toBe(0);
      expect(repo.importStudentsToClassBatch).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });
  });

  describe('resendActivation và resendAllActivations', () => {
    it('resendActivation báo MEMBER_NOT_FOUND nếu không tìm thấy hoặc đã kích hoạt', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.findUnactivatedMembers.mockResolvedValue([]);

      await expect(
        service.resendActivation(HA, classroom().id, 'non-existent-id'),
      ).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
    });

    it('resendActivation cập nhật token và bắn event cho người chưa kích hoạt', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.findUnactivatedMembers.mockResolvedValue([
        {
          accountId: 'inactive-id',
          email: 'inactive@hcmus.edu.vn',
          name: 'Chưa Kích Hoạt',
          orgMemberId: 'org-member-1',
          activationSentAt: null,
          activationSendCount: 0,
        },
      ]);

      const res = await service.resendActivation(
        HA,
        classroom().id,
        'inactive-id',
      );
      expect(res.resent).toBe(true);
      expect(repo.updateActivationToken).toHaveBeenCalledWith(
        'org-member-1',
        expect.any(String),
        expect.any(Date),
        { at: NOW, count: 1 },
      );
      expect(events.emit).toHaveBeenCalledWith(
        'invitation.created',
        expect.objectContaining({
          email: 'inactive@hcmus.edu.vn',
          role: 'LEARNER',
        }),
      );
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'org.invite_resend',
        targetId: 'org-member-1',
        orgId: HCMUS,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });

    it('resendActivation chặn người đã đủ 5 lần trong giờ (SCRUM-306)', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.findUnactivatedMembers.mockResolvedValue([
        {
          accountId: 'inactive-id',
          email: 'inactive@hcmus.edu.vn',
          name: 'Chưa Kích Hoạt',
          orgMemberId: 'org-member-1',
          activationSentAt: new Date(NOW.getTime() - 10 * 60 * 1000),
          activationSendCount: 5,
        },
      ]);

      await expect(
        service.resendActivation(HA, classroom().id, 'inactive-id'),
      ).rejects.toMatchObject({ code: 'ACTIVATION_RESEND_LIMIT' });
      expect(repo.updateActivationToken).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalledWith(
        'invitation.created',
        expect.anything(),
      );
    });

    it('resendAllActivations gửi lại cho toàn bộ người chưa kích hoạt trong lớp', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.findUnactivatedMembers.mockResolvedValue([
        {
          accountId: 'inactive-1',
          email: 'inactive1@hcmus.edu.vn',
          name: 'Chưa Kích Hoạt 1',
          orgMemberId: 'org-member-1',
          activationSentAt: null,
          activationSendCount: 0,
        },
        {
          accountId: 'inactive-2',
          email: 'inactive2@hcmus.edu.vn',
          name: 'Chưa Kích Hoạt 2',
          orgMemberId: 'org-member-2',
          activationSentAt: null,
          activationSendCount: 0,
        },
      ]);

      const res = await service.resendAllActivations(HA, classroom().id);
      expect(res.resentCount).toBe(2);
      expect(repo.updateActivationToken).toHaveBeenCalledTimes(2);
      expect(
        events.emit.mock.calls.filter(
          ([name]) => name === 'invitation.created',
        ),
      ).toHaveLength(2);
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'org.invite_resend',
        targetId: 'org-member-2',
        orgId: HCMUS,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(2);
    });

    it('resendAllActivations bỏ qua người đã đủ lượt nhưng vẫn gửi cho người còn lượt (SCRUM-306)', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(classroom());
      repo.findUnactivatedMembers.mockResolvedValue([
        {
          accountId: 'inactive-capped',
          email: 'capped@hcmus.edu.vn',
          name: 'Đủ lượt',
          orgMemberId: 'org-member-capped',
          activationSentAt: new Date(NOW.getTime() - 10 * 60 * 1000),
          activationSendCount: 5,
        },
        {
          accountId: 'inactive-available',
          email: 'available@hcmus.edu.vn',
          name: 'Còn lượt',
          orgMemberId: 'org-member-available',
          activationSentAt: null,
          activationSendCount: 0,
        },
      ]);

      await expect(
        service.resendAllActivations(HA, classroom().id),
      ).resolves.toEqual({ resentCount: 1 });
      expect(repo.updateActivationToken).toHaveBeenCalledTimes(1);
      expect(repo.updateActivationToken).toHaveBeenCalledWith(
        'org-member-available',
        expect.any(String),
        expect.any(Date),
        { at: NOW, count: 1 },
      );
      expect(
        events.emit.mock.calls.filter(
          ([name]) => name === 'invitation.created',
        ),
      ).toHaveLength(1);
    });
  });
});

describe('ClassesPrismaRepository.findByCode', () => {
  it('tìm đúng mã lớp đã chuẩn hóa và không truy vấn roster', async () => {
    const findUnique = jest.fn().mockResolvedValue(classroom());
    const repo = new ClassesPrismaRepository({
      db: { classroom: { findUnique } },
    } as unknown as PrismaService);

    await expect(repo.findByCode(classroom().code)).resolves.toEqual(
      classroom(),
    );
    expect(findUnique).toHaveBeenCalledWith({
      where: { code: classroom().code },
      include: { org: { select: { suspendedAt: true } } },
    });
  });
});

describe('toClassMemberView', () => {
  it('trả trạng thái thật trong tổ chức: PENDING, DECLINED không hiện là JOINED', () => {
    const view = (status: 'JOINED' | 'INACTIVE' | 'PENDING' | 'DECLINED') =>
      toClassMemberView(
        {
          ...classMember(),
          account: {
            ...NO_AVATAR,
            name: NH.name,
            email: NH.email,
            memberships: [{ studentId: '20120001', status }],
          },
        },
        null,
      ).status;
    expect(view('PENDING')).toBe('PENDING');
    expect(view('DECLINED')).toBe('DECLINED');
    expect(view('INACTIVE')).toBe('INACTIVE');
    expect(view('JOINED')).toBe('JOINED');
  });
});

describe('ClassesPrismaRepository vai trò (RB-142, RB-159)', () => {
  const data = {
    classId: classroom().id,
    accountId: NH.id,
    role: 'ADMIN' as const,
    at: NOW,
    adminLimit: 1,
  };
  function roleTx(member: ClassMember | null, admins = 0) {
    const tx = {
      $queryRaw: jest.fn(),
      classMember: {
        findUnique: jest.fn().mockResolvedValue(member),
        count: jest.fn().mockResolvedValue(admins),
        update: jest.fn(),
      },
      attempt: { updateMany: jest.fn() },
    };
    const repo = new ClassesPrismaRepository({
      db: { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) },
    } as unknown as PrismaService);
    return { repo, tx };
  }

  it('lên Admin: khoá dòng lớp, ghi vai trò, chốt lượt đang dở của người đó trong lớp (AC-79)', async () => {
    const { repo, tx } = roleTx(classMember());
    await expect(repo.setMemberRole(data)).resolves.toBe('OK');
    expect(tx.$queryRaw.mock.calls[0][0].join('?')).toContain('FOR UPDATE');
    expect(tx.classMember.update).toHaveBeenCalledWith({
      where: {
        classId_accountId: { classId: data.classId, accountId: NH.id },
      },
      data: { role: 'ADMIN', roleSetAt: NOW },
    });
    expect(tx.attempt.updateMany).toHaveBeenCalledWith({
      where: {
        accountId: NH.id,
        status: 'IN_PROGRESS',
        assignment: { classId: data.classId },
      },
      data: {
        status: 'AUTO_CLOSED',
        closeReason: 'ASSIGNMENT_CLOSED',
        closedAt: NOW,
        version: { increment: 1 },
      },
    });
  });

  it('đủ Admin thì ADMIN_LIMIT, đã rời thì NOT_MEMBER, không ghi gì', async () => {
    const full = roleTx(classMember(), 1);
    await expect(full.repo.setMemberRole(data)).resolves.toBe('ADMIN_LIMIT');
    const left = roleTx(classMember({ removedAt: NOW }));
    await expect(left.repo.setMemberRole(data)).resolves.toBe('NOT_MEMBER');
    for (const { tx } of [full, left]) {
      expect(tx.classMember.update).not.toHaveBeenCalled();
      expect(tx.attempt.updateMany).not.toHaveBeenCalled();
    }
  });

  it('thôi Admin không xét hạn mức, không đụng lượt làm (RB-126)', async () => {
    const { repo, tx } = roleTx(classMember({ role: 'ADMIN' }), 9);
    await expect(repo.setMemberRole({ ...data, role: 'MEMBER' })).resolves.toBe(
      'OK',
    );
    expect(tx.attempt.updateMany).not.toHaveBeenCalled();
  });

  it('Admin rời nhóm: về MEMBER và giữ mốc thôi Admin; Thành viên rời thì không có mốc', async () => {
    const updateMany = jest.fn();
    const update = jest.fn();
    const repo = new ClassesPrismaRepository({
      db: {
        $transaction: (ops: unknown[]) => Promise.all(ops),
        classMember: { updateMany, update },
      },
    } as unknown as PrismaService);
    await repo.markMemberRemoved(data.classId, NH.id, NOW, 'LEFT');
    expect(updateMany).toHaveBeenCalledWith({
      where: { classId: data.classId, accountId: NH.id, role: 'ADMIN' },
      data: { role: 'MEMBER', roleSetAt: NOW },
    });
    expect(update).toHaveBeenCalledWith({
      where: {
        classId_accountId: { classId: data.classId, accountId: NH.id },
      },
      data: { removedAt: NOW, removal: 'LEFT' },
    });
  });
});

describe('ClassesPrismaRepository.archive', () => {
  it('trả lớp kèm subject như findById để subjectCode không thành null ngay sau khi lưu trữ', async () => {
    const update = jest.fn().mockResolvedValue(classroom({ archivedAt: NOW }));
    const repo = new ClassesPrismaRepository({
      db: { classroom: { update } },
    } as unknown as PrismaService);
    await repo.archive(classroom().id, NOW);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          subject: { select: { id: true, code: true } },
        }),
      }),
    );
  });
});

describe('ClassesPrismaRepository.importStudentsToClassBatch', () => {
  const params = (
    status: 'INACTIVE' | 'PENDING' | 'JOINED',
    activationTokenHash: string | null,
  ) => ({
    orgId: HCMUS,
    classId: classroom().id,
    accountId: 'acc-1',
    studentId: '20120001',
    name: 'Sinh viên Một',
    email: 'sv1@hcmus.edu.vn',
    status,
    invitedById: HA.id,
    at: NOW,
    expiresAt: EXPIRES,
    activationTokenHash,
  });
  const fakeDb = (existing: Partial<OrgMemberStudentInfo> | null) => {
    const tx = {
      orgMember: {
        findFirst: jest.fn().mockResolvedValue(existing),
        create: jest.fn().mockResolvedValue({ id: 'org-m-new' }),
        update: jest.fn().mockResolvedValue({}),
      },
      classMember: { createMany: jest.fn(), updateMany: jest.fn() },
    };
    const repo = new ClassesPrismaRepository({
      db: {
        $transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
      },
    } as unknown as PrismaService);
    return { repo, tx };
  };

  it('dòng DECLINED mời lại PENDING: ghi trạng thái, người mời, hạn mới, respondedAt null (RB-32)', async () => {
    const { repo, tx } = fakeDb(orgMember({ status: 'DECLINED' }));
    await repo.importStudentsToClassBatch([params('PENDING', null)]);
    expect(tx.orgMember.create).not.toHaveBeenCalled();
    expect(tx.orgMember.update).toHaveBeenCalledWith({
      where: { id: 'org-m-1' },
      data: expect.objectContaining({
        status: 'PENDING',
        invitedAt: NOW,
        expiresAt: EXPIRES,
        respondedAt: null,
        activationTokenHash: null,
      }),
    });
  });

  it('dòng INACTIVE nhận token mới khi gửi lại kích hoạt; dòng JOINED giữ nguyên', async () => {
    const inactive = fakeDb(orgMember({ status: 'INACTIVE' }));
    await inactive.repo.importStudentsToClassBatch([
      params('INACTIVE', 'hash-moi'),
    ]);
    expect(inactive.tx.orgMember.update).toHaveBeenCalledWith({
      where: { id: 'org-m-1' },
      data: expect.objectContaining({
        activationTokenHash: 'hash-moi',
        expiresAt: EXPIRES,
      }),
    });

    const joined = fakeDb(orgMember({ status: 'JOINED' }));
    await joined.repo.importStudentsToClassBatch([params('JOINED', null)]);
    expect(joined.tx.orgMember.update).not.toHaveBeenCalled();
    expect(joined.tx.classMember.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true }),
    );
  });

  it('dòng JOINED không bị đưa về INACTIVE hay PENDING và không nhận token (SCRUM-403)', async () => {
    for (const p of [params('INACTIVE', 'hash-moi'), params('PENDING', null)]) {
      const { repo, tx } = fakeDb(orgMember({ status: 'JOINED' }));
      await repo.importStudentsToClassBatch([p]);
      expect(tx.orgMember.update).not.toHaveBeenCalled();
      expect(tx.classMember.createMany).toHaveBeenCalled();
    }
  });

  it('dòng đang thuộc tài khoản khác thì báo lỗi, không ghi gì (SCRUM-403)', async () => {
    const { repo, tx } = fakeDb(orgMember({ accountId: 'acc-khac' }));
    await expect(
      repo.importStudentsToClassBatch([params('INACTIVE', 'hash-moi')]),
    ).rejects.toMatchObject({ code: 'STUDENT_ID_CONFLICT' });
    expect(tx.orgMember.update).not.toHaveBeenCalled();
    expect(tx.classMember.createMany).not.toHaveBeenCalled();
  });
});

describe('ClassesService audit và transaction', () => {
  it('chỉ phát class.create sau khi repository hoàn tất', async () => {
    const { service, repo, events } = await setup();
    let resolve!: (value: ReturnType<typeof classroom>) => void;
    const pending = new Promise<ReturnType<typeof classroom>>((done) => {
      resolve = done;
    });
    repo.create.mockReturnValue(pending);
    const result = service.create(HA, { name: 'Lớp mới', kind: 'CLASS' });
    // Chờ service đi tới repository, chưa cho phép commit trả về.
    await new Promise<void>((done) => setImmediate(done));
    expect(repo.create).toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
    resolve(classroom());
    await result;
    expect(events.emit).toHaveBeenCalledWith('audit.action', {
      actorId: HA.id,
      action: 'class.create',
      targetId: classroom().id,
      orgId: SPACE,
    });
  });
  it('import rollback không phát audit hoặc notification', async () => {
    const { service, repo, events } = await setup();
    repo.findById.mockResolvedValue(classroom());
    repo.listMembers.mockResolvedValue([]);
    repo.findAccountsByEmails.mockResolvedValue([
      {
        kind: 'REGULAR' as const,
        id: GV_KHAC.id,
        email: GV_KHAC.email,
        name: GV_KHAC.name,
        termsAcceptedAt: NOW,
        memberships: [],
      },
    ]);
    repo.importStudentsToClassBatch.mockRejectedValue(new Error('rollback'));
    await expect(
      service.importStudents(HA, classroom().id, {
        students: [
          { studentId: '20120099', name: GV_KHAC.name, email: GV_KHAC.email },
        ],
      }),
    ).rejects.toThrow('rollback');
    expect(events.emit).not.toHaveBeenCalled();
  });
});

describe('ClassesService.addMember thêm một sinh viên (RB-56, RB-106)', () => {
  const dto = {
    studentId: '22120001',
    name: 'Trần Minh Khoa',
    email: 'khoa.tm@hcmus.edu.vn',
  };

  it('không phải chủ lớp thì NOT_OWNER; lớp đã lưu trữ thì CLASS_ARCHIVED', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(classroom());

    await expect(
      service.addMember(GV_KHAC, classroom().id, dto),
    ).rejects.toMatchObject({
      code: 'NOT_OWNER',
    });

    repo.findById.mockResolvedValue(classroom({ archivedAt: NOW }));
    await expect(
      service.addMember(HA, classroom().id, dto),
    ).rejects.toMatchObject({
      code: 'CLASS_ARCHIVED',
    });
  });

  it('MSSV đã thuộc email khác trong tổ chức, hoặc email đã gắn MSSV khác, thì STUDENT_ID_CONFLICT', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(classroom());
    repo.listMembers.mockResolvedValue([]);
    repo.findAccountsByEmails.mockResolvedValue([]);

    // MSSV đã thuộc email khác
    repo.findOrgMembersByStudentIds.mockResolvedValue([
      {
        id: 'om-1',
        orgId: HCMUS,
        name: 'Sinh viên khác',
        email: 'other@hcmus.edu.vn',
        studentId: '22120001',
        accountId: 'acc-other',
        status: 'JOINED',
        role: 'LEARNER',
        expiresAt: EXPIRES,
        activationTokenHash: null,
      },
    ]);
    await expect(
      service.addMember(HA, classroom().id, dto),
    ).rejects.toMatchObject({
      code: 'STUDENT_ID_CONFLICT',
    });

    // Email đã gắn MSSV khác
    repo.findOrgMembersByStudentIds.mockResolvedValue([]);
    repo.findOrgMembersByEmails.mockResolvedValue([
      {
        id: 'om-2',
        orgId: HCMUS,
        name: dto.name,
        email: 'khoa.tm@hcmus.edu.vn',
        studentId: '22129999',
        accountId: 'acc-khoa',
        status: 'JOINED',
        role: 'LEARNER',
        expiresAt: EXPIRES,
        activationTokenHash: null,
      },
    ]);
    await expect(
      service.addMember(HA, classroom().id, dto),
    ).rejects.toMatchObject({
      code: 'STUDENT_ID_CONFLICT',
    });
  });

  it('sinh viên đang trong lớp thì CLASS_MEMBER_EXISTS', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(classroom());
    // Người còn trong lớp luôn còn dòng org_members (listMembers lọc theo membership trong tổ chức).
    repo.findOrgMembersByEmails.mockResolvedValue([
      {
        id: 'om-1',
        orgId: HCMUS,
        name: dto.name,
        email: dto.email,
        studentId: dto.studentId,
        accountId: 'acc-1',
        status: 'JOINED',
        role: 'LEARNER',
        expiresAt: EXPIRES,
        activationTokenHash: null,
      },
    ]);
    repo.findAccountsByEmails.mockResolvedValue([
      {
        kind: 'REGULAR' as const,
        id: 'acc-1',
        email: dto.email,
        name: dto.name,
        termsAcceptedAt: NOW,
        memberships: [{ status: 'JOINED' }],
      },
    ]);
    repo.listMembers.mockResolvedValue([
      {
        classId: classroom().id,
        accountId: 'acc-1',
        joinedAt: NOW,
        removedAt: null,
        role: 'MEMBER',
        roleSetAt: null,
        removal: null,
        account: {
          ...NO_AVATAR,
          name: dto.name,
          email: dto.email,
          memberships: [{ studentId: dto.studentId, status: 'JOINED' }],
        },
      },
    ]);

    await expect(
      service.addMember(HA, classroom().id, dto),
    ).rejects.toMatchObject({
      code: 'CLASS_MEMBER_EXISTS',
    });
  });

  it('email chưa có tài khoản: tạo tài khoản chờ kích hoạt, OrgMember INACTIVE LEARNER, thêm vào lớp, phát invitationCreated; accountCreated true', async () => {
    const { service, repo, supabase, events } = await setup();
    (supabase as unknown as { isConfigured: boolean }).isConfigured = true;
    (supabase as unknown as { createUser: jest.Mock }).createUser = jest
      .fn()
      .mockResolvedValue('acc-new');
    repo.findById.mockResolvedValue(classroom());
    repo.listMembers.mockResolvedValue([]);
    repo.findAccountsByEmails.mockResolvedValue([]);
    repo.importStudentsToClassBatch.mockResolvedValue([
      { orgMemberId: 'om-new', isNewMember: true },
    ]);

    const res = await service.addMember(HA, classroom().id, dto);

    expect(res).toEqual({
      accountCreated: true,
      member: {
        accountId: 'acc-new',
        name: dto.name,
        email: dto.email,
        studentId: dto.studentId,
        status: 'INACTIVE',
        joinedAt: NOW.toISOString(),
        role: 'MEMBER',
      },
    });
    expect(repo.importStudentsToClassBatch).toHaveBeenCalledWith([
      expect.objectContaining({
        accountId: 'acc-new',
        studentId: dto.studentId,
        status: 'INACTIVE',
      }),
    ]);
    expect(events.emit).toHaveBeenCalledWith(
      EVENTS.invitationCreated,
      expect.objectContaining({
        memberId: 'om-new',
        email: dto.email,
        role: 'LEARNER',
      }),
    );
    expect(events.emit).toHaveBeenCalledWith(
      EVENTS.auditAction,
      expect.objectContaining({ action: 'class.learner_add' }),
    );
  });

  it('email đã có tài khoản: thêm vào lớp, phát classMemberAdded; accountCreated false', async () => {
    const { service, repo, events } = await setup();
    repo.findById.mockResolvedValue(classroom());
    repo.listMembers.mockResolvedValue([]);
    repo.findAccountsByEmails.mockResolvedValue([
      {
        kind: 'REGULAR' as const,
        id: 'acc-existing',
        email: dto.email,
        name: 'Trần Minh Khoa',
        termsAcceptedAt: NOW,
        memberships: [{ status: 'JOINED' }],
      },
    ]);
    repo.importStudentsToClassBatch.mockResolvedValue([
      { orgMemberId: 'om-existing', isNewMember: false },
    ]);

    const res = await service.addMember(HA, classroom().id, dto);

    expect(res).toEqual({
      accountCreated: false,
      member: {
        accountId: 'acc-existing',
        name: 'Trần Minh Khoa',
        email: dto.email,
        studentId: dto.studentId,
        status: 'JOINED',
        joinedAt: NOW.toISOString(),
        role: 'MEMBER',
      },
    });
    expect(events.emit).toHaveBeenCalledWith(
      EVENTS.classMemberAdded,
      expect.objectContaining({
        recipientIds: ['acc-existing'],
        classId: classroom().id,
      }),
    );
  });

  it('Supabase chưa cấu hình thì AUTH_NOT_CONFIGURED, không ghi gì', async () => {
    const { service, repo, supabase } = await setup();
    (supabase as unknown as { isConfigured: boolean }).isConfigured = false;
    repo.findById.mockResolvedValue(classroom());
    repo.listMembers.mockResolvedValue([]);
    repo.findAccountsByEmails.mockResolvedValue([]);

    await expect(
      service.addMember(HA, classroom().id, dto),
    ).rejects.toMatchObject({
      code: 'AUTH_NOT_CONFIGURED',
    });
    expect(repo.importStudentsToClassBatch).not.toHaveBeenCalled();
  });

  it('người đã bị loại khỏi lớp thêm lại được; ghi nhật ký class.learner_add', async () => {
    const { service, repo, events } = await setup();
    repo.findById.mockResolvedValue(classroom());
    repo.findOrgMembersByEmails.mockResolvedValue([
      {
        id: 'om-1',
        orgId: HCMUS,
        name: dto.name,
        email: dto.email,
        studentId: dto.studentId,
        accountId: 'acc-removed',
        status: 'JOINED',
        role: 'LEARNER',
        expiresAt: EXPIRES,
        activationTokenHash: null,
      },
    ]);
    repo.findAccountsByEmails.mockResolvedValue([
      {
        kind: 'REGULAR' as const,
        id: 'acc-removed',
        email: dto.email,
        name: dto.name,
        termsAcceptedAt: NOW,
        memberships: [{ status: 'JOINED' }],
      },
    ]);
    // Đã bị loại (removedAt khác null) → không tính là đang trong lớp
    repo.listMembers.mockResolvedValue([
      {
        classId: classroom().id,
        accountId: 'acc-removed',
        joinedAt: NOW,
        removedAt: NOW,
        role: 'MEMBER',
        roleSetAt: null,
        removal: 'REMOVED',
        account: {
          ...NO_AVATAR,
          name: dto.name,
          email: dto.email,
          memberships: [{ studentId: dto.studentId, status: 'JOINED' }],
        },
      },
    ]);
    repo.importStudentsToClassBatch.mockResolvedValue([
      { orgMemberId: 'om-1', isNewMember: false },
    ]);

    const res = await service.addMember(HA, classroom().id, dto);

    expect(res.accountCreated).toBe(false);
    expect(res.member.accountId).toBe('acc-removed');
    expect(events.emit).toHaveBeenCalledWith(
      EVENTS.auditAction,
      expect.objectContaining({ action: 'class.learner_add' }),
    );
  });
});

describe('ClassesService nhập danh sách: tài khoản mồ côi chưa kích hoạt (SCRUM-288)', () => {
  const ORPHAN = {
    kind: 'REGULAR' as const,
    id: '99999999-9999-4999-8999-999999999999',
    email: 'mocoi@hcmus.edu.vn',
    name: 'mocoi',
    termsAcceptedAt: null,
    memberships: [],
  };
  const row = {
    studentId: '20120077',
    name: 'Phạm Mồ Côi',
    email: 'mocoi@hcmus.edu.vn',
  };

  async function setupWithSupabase(emailConfirmed: boolean) {
    const ctx = await setup();
    const supabase = ctx.supabase as unknown as {
      isConfigured: boolean;
      isEmailConfirmed: jest.Mock;
      createUser: jest.Mock;
    };
    supabase.isConfigured = true;
    supabase.isEmailConfirmed = jest.fn().mockResolvedValue(emailConfirmed);
    supabase.createUser = jest.fn();
    ctx.repo.findById.mockResolvedValue(classroom());
    ctx.repo.listMembers.mockResolvedValue([]);
    return { ...ctx, supabaseMock: supabase };
  }

  it('xem trước: tài khoản Supabase tạo dở (chưa xác minh, chưa có dòng tổ chức) là VALID, không phải EXISTING_ACCOUNT', async () => {
    const { service, repo, supabaseMock } = await setupWithSupabase(false);
    repo.findAccountsByEmails.mockResolvedValue([ORPHAN]);
    const res = await service.previewImportStudents(HA, classroom().id, {
      students: [row],
    });
    expect(res.items[0].outcome).toBe('VALID');
    expect(supabaseMock.isEmailConfirmed).toHaveBeenCalledWith(ORPHAN.id);
  });

  it('tài khoản chỉ có dòng INACTIVE là chưa kích hoạt, không cần hỏi Supabase', async () => {
    const { service, repo, supabaseMock } = await setupWithSupabase(true);
    repo.findAccountsByEmails.mockResolvedValue([
      { ...ORPHAN, memberships: [{ status: 'INACTIVE' as const }] },
    ]);
    const res = await service.previewImportStudents(HA, classroom().id, {
      students: [row],
    });
    expect(res.items[0].outcome).toBe('VALID');
    expect(supabaseMock.isEmailConfirmed).not.toHaveBeenCalled();
  });

  it('tài khoản đã xác minh email hoặc đã đồng ý điều khoản vẫn là EXISTING_ACCOUNT', async () => {
    const { service, repo } = await setupWithSupabase(true);
    repo.findAccountsByEmails.mockResolvedValue([ORPHAN]);
    let res = await service.previewImportStudents(HA, classroom().id, {
      students: [row],
    });
    expect(res.items[0].outcome).toBe('EXISTING_ACCOUNT');

    const other = await setupWithSupabase(false);
    other.repo.findAccountsByEmails.mockResolvedValue([
      { ...ORPHAN, termsAcceptedAt: NOW },
    ]);
    res = await other.service.previewImportStudents(HA, classroom().id, {
      students: [row],
    });
    expect(res.items[0].outcome).toBe('EXISTING_ACCOUNT');
    expect(other.supabaseMock.isEmailConfirmed).not.toHaveBeenCalled();
  });

  it('nhập: dùng lại tài khoản mồ côi, ghi INACTIVE kèm token và gửi email kích hoạt, không ghi JOINED', async () => {
    const { service, repo, events, supabaseMock } =
      await setupWithSupabase(false);
    repo.findAccountsByEmails.mockResolvedValue([ORPHAN]);
    repo.importStudentsToClassBatch.mockResolvedValue([
      { isNewMember: true, orgMemberId: 'org-m-orphan' },
    ]);

    const res = await service.importStudents(HA, classroom().id, {
      students: [row],
    });

    expect(supabaseMock.createUser).not.toHaveBeenCalled();
    expect(repo.importStudentsToClassBatch).toHaveBeenCalledWith([
      expect.objectContaining({
        accountId: ORPHAN.id,
        status: 'INACTIVE',
        activationTokenHash: expect.any(String),
      }),
    ]);
    expect(res.totalAdded).toBe(1);
    expect(events.emit).toHaveBeenCalledWith(
      'invitation.created',
      expect.objectContaining({
        memberId: 'org-m-orphan',
        email: 'mocoi@hcmus.edu.vn',
        accountId: null,
        activationToken: expect.any(String),
      }),
    );
    expect(events.emit).not.toHaveBeenCalledWith(
      'class.member-added',
      expect.anything(),
    );
  });
});

describe('ClassesPrismaRepository nhập danh sách (SCRUM-288)', () => {
  it('findAccountsByEmails lấy dấu hiệu đã kích hoạt: điều khoản và trạng thái các dòng tổ chức', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const repo = new ClassesPrismaRepository({
      db: { account: { findMany } },
    } as unknown as PrismaService);
    await repo.findAccountsByEmails(['mocoi@hcmus.edu.vn']);
    expect(findMany).toHaveBeenCalledWith({
      where: { email: { in: ['mocoi@hcmus.edu.vn'], mode: 'insensitive' } },
      select: {
        id: true,
        kind: true,
        name: true,
        email: true,
        termsAcceptedAt: true,
        memberships: {
          where: { removedAt: null },
          select: { status: true },
        },
      },
    });
  });

  it('dòng tổ chức INACTIVE sẵn có nhận token kích hoạt mới thay vì giữ token cũ', async () => {
    const at = new Date('2026-12-05T08:00:00.000Z');
    const expiresAt = new Date('2026-12-12T08:00:00.000Z');
    const tx = {
      orgMember: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'org-m-old',
          studentId: '20120077',
          status: 'INACTIVE',
        }),
        create: jest.fn(),
        update: jest.fn(),
      },
      classMember: { createMany: jest.fn(), updateMany: jest.fn() },
    };
    const repo = new ClassesPrismaRepository({
      db: { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) },
    } as unknown as PrismaService);
    await repo.importStudentsToClassBatch([
      {
        orgId: HCMUS,
        classId: classroom().id,
        accountId: '99999999-9999-4999-8999-999999999999',
        studentId: '20120077',
        name: 'Phạm Mồ Côi',
        email: 'mocoi@hcmus.edu.vn',
        status: 'INACTIVE',
        invitedById: HA.id,
        at,
        expiresAt,
        activationTokenHash: 'hash-moi',
      },
    ]);
    expect(tx.orgMember.update).toHaveBeenCalledWith({
      where: { id: 'org-m-old' },
      data: { activationTokenHash: 'hash-moi', expiresAt },
    });
  });

  it('mời lại người đã bị loại thì khôi phục dòng org_members, giữ MSSV và class_members cũ', async () => {
    const at = new Date('2026-12-05T08:00:00.000Z');
    const expiresAt = new Date('2026-12-12T08:00:00.000Z');
    const removedAt = new Date('2026-12-04T08:00:00.000Z');
    const tx = {
      orgMember: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'org-m-old',
          studentId: '20120077',
          status: 'JOINED',
          removedAt,
        }),
        create: jest.fn(),
        update: jest.fn(),
      },
      classMember: { createMany: jest.fn(), updateMany: jest.fn() },
    };
    const repo = new ClassesPrismaRepository({
      db: { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) },
    } as unknown as PrismaService);

    await repo.importStudentsToClassBatch([
      {
        orgId: HCMUS,
        classId: classroom().id,
        accountId: '99999999-9999-4999-8999-999999999999',
        studentId: '20120077',
        name: 'Phạm Mồ Côi',
        email: 'mocoi@hcmus.edu.vn',
        status: 'INACTIVE',
        invitedById: HA.id,
        at,
        expiresAt,
        activationTokenHash: 'hash-moi',
      },
    ]);

    expect(tx.orgMember.update).toHaveBeenCalledWith({
      where: { id: 'org-m-old' },
      data: expect.objectContaining({
        studentId: '20120077',
        removedAt: null,
        status: 'INACTIVE',
      }),
    });
    expect(tx.orgMember.create).not.toHaveBeenCalled();
    // Chỉ người đã bị loại mới đổi ngày vào lớp; người đang ở trong lớp giữ ngày cũ.
    expect(tx.classMember.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({ removedAt: { not: null } }),
      data: { removedAt: null, removal: null, role: 'MEMBER', joinedAt: at },
    });
  });
});
