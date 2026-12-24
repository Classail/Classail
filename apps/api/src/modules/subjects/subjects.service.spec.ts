import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Test } from '@nestjs/testing';
import { AppError } from '../../common/errors/app-error';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { PlansService } from '../platform-system/plans.service';
import { toSubjectDetail } from './subjects.mapper';
import { SubjectsPolicy } from './subjects.policy';
import {
  SUBJECTS_REPOSITORY,
  type SubjectsRepository,
  type SubjectWithContent,
} from './subjects.repository';
import { SubjectsService } from './subjects.service';
import { AssignClassToSubjectDto, CreateSubjectClassDto } from './subjects.dto';

const NOW = new Date('2026-11-21T08:00:00.000Z');
const ORG_ID = '99999999-9999-4999-8999-999999999999';
const HA: AuthUser = {
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: ORG_ID,
  memberships: [{ orgId: ORG_ID, role: 'TEACHER' }],
};
const SPACE_ID = '99999999-9999-4999-8999-999999999999';
const LEARNER: AuthUser = {
  ...HA,
  kind: 'REGULAR',
  id: '22222222-2222-4222-8222-222222222222',
  memberships: [{ orgId: ORG_ID, role: 'LEARNER' }],
};

const subject = (
  patch: Partial<SubjectWithContent> = {},
): SubjectWithContent => ({
  id: '33333333-3333-4333-8333-333333333333',
  orgId: ORG_ID,
  ownerId: HA.id,
  code: 'CSC10004',
  name: 'Cấu trúc dữ liệu và giải thuật',
  archivedAt: null,
  createdAt: NOW,
  org: { name: 'Nguyễn Thu Hà', kind: 'PERSONAL' },
  _count: { classes: 0, quizzes: 0 },
  classes: [],
  quizzes: [],
  ...patch,
});

async function setup() {
  const repo = {
    ensurePersonalSpace: jest.fn().mockResolvedValue(SPACE_ID),
    list: jest.fn(),
    findById: jest.fn(),
    findByCode: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    findOwnedQuizIds: jest.fn(),
    addQuizzes: jest.fn(),
    removeQuiz: jest.fn(),
    findClassById: jest.fn(),
    createClass: jest.fn(),
    assignClass: jest.fn(),
  } satisfies Record<keyof SubjectsRepository, jest.Mock>;
  // Gói của chỗ chứa (RB-134): mặc định có đủ tính năng; test chặn đặt mockRejectedValue.
  const plans = {
    requireFeature: jest.fn().mockResolvedValue(undefined),
    requireAccountFeature: jest.fn().mockResolvedValue(undefined),
    assertCanCreate: jest.fn().mockResolvedValue(undefined),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      SubjectsService,
      SubjectsPolicy,
      { provide: SUBJECTS_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: PlansService, useValue: plans },
    ],
  }).compile();
  return { service: moduleRef.get(SubjectsService), repo, plans };
}

describe('SubjectsService', () => {
  describe('academic year DTO validation', () => {
    it('accepts consecutive academic years for create and assign DTOs', async () => {
      const createDto = plainToInstance(CreateSubjectClassDto, {
        name: '24CLC03',
        semester: 'HK1',
        academicYear: '2026-2027',
      }) as CreateSubjectClassDto;
      const assignDto = plainToInstance(AssignClassToSubjectDto, {
        semester: 'HK1',
        academicYear: '2026-2027',
      }) as AssignClassToSubjectDto;

      await expect(validate(createDto)).resolves.toHaveLength(0);
      await expect(validate(assignDto)).resolves.toHaveLength(0);
    });

    it.each(['2026-2028', '2027-2026', '0000-9999', '26-27'])(
      'rejects invalid academic year %s for create and assign DTOs',
      async (academicYear) => {
        const createDto = plainToInstance(CreateSubjectClassDto, {
          name: '24CLC03',
          semester: 'HK1',
          academicYear,
        }) as CreateSubjectClassDto;
        const assignDto = plainToInstance(AssignClassToSubjectDto, {
          semester: 'HK1',
          academicYear,
        }) as AssignClassToSubjectDto;

        await expect(validate(createDto)).resolves.toEqual(
          expect.arrayContaining([
            expect.objectContaining({ property: 'academicYear' }),
          ]),
        );
        await expect(validate(assignDto)).resolves.toEqual(
          expect.arrayContaining([
            expect.objectContaining({ property: 'academicYear' }),
          ]),
        );
      },
    );
  });

  describe('khung dựng sẵn', () => {
    it('list lấy mọi môn của tôi, sắp theo mã (RB-135)', async () => {
      const { service, repo } = await setup();
      repo.list.mockResolvedValue({ items: [subject()], total: 1 });
      const page = await service.list(HA, {});
      expect(repo.list).toHaveBeenCalledWith(
        expect.objectContaining({
          ownerId: HA.id,
          archived: false,
          orderBy: { code: 'asc' },
        }),
      );
      expect(page.data[0]).toMatchObject({ code: 'CSC10004', archived: false });
    });

    it('mọi tài khoản thường dùng trang Môn học; tài khoản quản trị thì không (RB-43, RB-46)', async () => {
      const { service, repo } = await setup();
      repo.list.mockResolvedValue({ items: [], total: 0 });
      await expect(service.list(LEARNER, {})).resolves.toMatchObject({
        data: [],
      });
      await expect(
        service.list({ ...HA, kind: 'ORG_ADMIN' }, {}),
      ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });
    });

    it('môn mới nằm trong không gian cá nhân của người tạo (RB-122)', async () => {
      const { service, repo } = await setup();
      repo.findByCode.mockResolvedValue(null);
      repo.create.mockResolvedValue(subject({ orgId: SPACE_ID }));
      await service.create(
        { ...HA, activeOrgId: null, memberships: [] },
        { code: 'CSC10004', name: 'Cấu trúc dữ liệu và giải thuật' },
      );
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({ orgId: SPACE_ID, ownerId: HA.id }),
      );
    });

    it('giảng viên khác nhận NOT_OWNER; không có môn thì SUBJECT_NOT_FOUND', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValueOnce(subject({ ownerId: LEARNER.id }));
      await expect(service.get(HA, subject().id)).rejects.toMatchObject({
        code: 'NOT_OWNER',
      });
      repo.findById.mockResolvedValueOnce(null);
      await expect(service.get(HA, subject().id)).rejects.toMatchObject({
        code: 'SUBJECT_NOT_FOUND',
      });
    });

    it('toSubjectDetail gom lớp theo học kỳ, mới nhất trước', () => {
      const cls = (
        id: string,
        academicYear: string | null,
        semester: 'HK1' | 'HK2' | null,
      ) => ({
        id,
        orgId: ORG_ID,
        ownerId: HA.id,
        name: id,
        kind: 'CLASS' as const,
        code: 'K7M2QX',
        subjectId: subject().id,
        semester,
        academicYear,
        liveForm: null,
        archivedAt: null,
        createdAt: NOW,
        org: { name: 'HCMUS', kind: 'PERSONAL' as const },
        _count: { members: 3 },
      });
      const detail = toSubjectDetail(
        subject({
          classes: [
            cls('a', '2025-2026', 'HK2'),
            cls('b', '2026-2027', 'HK1'),
            cls('c', null, null),
          ],
        }),
      );
      expect(
        detail.terms.map((t) => `${t.academicYear} ${t.semester}`),
      ).toEqual(['2026-2027 HK1', '2025-2026 HK2', 'null null']);
      expect(detail.terms[0].classes[0].orgName).toBeNull();
      expect(detail.orgName).toBeNull();
      expect(
        toSubjectDetail(subject({ org: { name: 'HCMUS', kind: 'ENTERPRISE' } }))
          .orgName,
      ).toBe('HCMUS');
    });
  });

  describe('create, update (F10)', () => {
    it('mã môn trùng môn khác của tôi thì SUBJECT_CODE_TAKEN (RB-54)', async () => {
      const { service, repo } = await setup();
      repo.findByCode.mockResolvedValue(subject());

      await expect(
        service.create(HA, {
          code: 'CSC10004',
          name: 'Cấu trúc dữ liệu và giải thuật',
        }),
      ).rejects.toMatchObject({ code: 'SUBJECT_CODE_TAKEN' });
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('gói không có Môn học thì không tạo, không sửa được; vẫn xem được môn đã có (RB-126, RB-134)', async () => {
      const { service, repo, plans } = await setup();
      const refused = new AppError(
        'PLAN_FEATURE_REQUIRED',
        'Cần gói Cá nhân Pro.',
      );
      plans.requireAccountFeature.mockRejectedValue(refused);
      plans.requireFeature.mockRejectedValue(refused);
      repo.findById.mockResolvedValue(subject());

      await expect(
        service.create(HA, { code: 'CSC10004', name: 'Cấu trúc dữ liệu' }),
      ).rejects.toMatchObject({ code: 'PLAN_FEATURE_REQUIRED' });
      expect(plans.requireAccountFeature).toHaveBeenCalledWith(
        HA.id,
        'SUBJECTS',
        true,
      );
      // Chưa đủ gói thì không tạo không gian cá nhân.
      expect(repo.create).not.toHaveBeenCalled();
      await expect(
        service.update(HA, subject().id, { archived: true }),
      ).rejects.toMatchObject({ code: 'PLAN_FEATURE_REQUIRED' });
      expect(repo.update).not.toHaveBeenCalled();
      await expect(service.get(HA, subject().id)).resolves.toBeDefined();
    });

    it('lưu trữ môn đặt archivedAt theo giờ máy chủ, không đụng lớp hay quiz', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(subject());
      repo.update.mockResolvedValue(subject({ archivedAt: NOW }));

      await expect(
        service.update(HA, subject().id, { archived: true }),
      ).resolves.toMatchObject({ archived: true });
      expect(repo.update).toHaveBeenCalledWith(subject().id, {
        archivedAt: NOW,
      });
    });

    it('giảng viên khác không xem hoặc sửa được môn của người sở hữu khác', async () => {
      const { service, repo } = await setup();
      const otherTeacher: AuthUser = {
        ...HA,
        kind: 'REGULAR',
        id: '44444444-4444-4444-8444-444444444444',
      };
      repo.findById.mockResolvedValue(subject());

      await expect(
        service.get(otherTeacher, subject().id),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      await expect(
        service.update(otherTeacher, subject().id, { name: 'Môn khác' }),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(repo.update).not.toHaveBeenCalled();
    });
  });

  describe('kho quiz (F10)', () => {
    it('chỉ thêm quiz của tôi; quiz đã có thì bỏ qua (RB-55)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(subject());
      repo.findOwnedQuizIds.mockResolvedValue(['q-owned']);

      await expect(
        service.addQuizzes(HA, subject().id, {
          quizIds: ['q-owned', 'q-owned', 'q-other'],
        }),
      ).resolves.toMatchObject({ id: subject().id });
      expect(repo.findOwnedQuizIds).toHaveBeenCalledWith(HA.id, [
        'q-owned',
        'q-other',
      ]);
      expect(repo.addQuizzes).toHaveBeenCalledWith(subject().id, ['q-owned']);
    });

    it('môn lưu trữ thì SUBJECT_ARCHIVED', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(subject({ archivedAt: NOW }));

      await expect(
        service.addQuizzes(HA, subject().id, { quizIds: ['q-owned'] }),
      ).rejects.toMatchObject({ code: 'SUBJECT_ARCHIVED' });
      expect(repo.addQuizzes).not.toHaveBeenCalled();
    });
  });

  describe('lớp của môn (F10)', () => {
    it('tạo lớp có học kỳ, năm học, sinh mã lớp; chép form live từ lớp cũ cùng môn', async () => {
      const { service, repo } = await setup();
      const form = { fields: [{ id: 'name', type: 'TEXT' }] };
      const source = {
        id: '55555555-5555-4555-8555-555555555555',
        orgId: ORG_ID,
        ownerId: HA.id,
        subjectId: subject().id,
        liveForm: form,
      };
      const created = {
        ...source,
        id: '66666666-6666-4666-8666-666666666666',
        name: '24CLC03',
        code: 'K7M2QX',
        semester: 'HK2' as const,
        academicYear: '2026-2027',
        archivedAt: null,
        createdAt: NOW,
      };
      repo.findById.mockResolvedValue(subject());
      repo.findClassById.mockResolvedValue(source);
      repo.createClass.mockResolvedValue(created);

      await expect(
        service.createClass(HA, subject().id, {
          name: '24CLC03',
          semester: 'HK2',
          academicYear: '2026-2027',
          copyLiveFormFromClassId: source.id,
        }),
      ).resolves.toMatchObject({
        name: '24CLC03',
        semester: 'HK2',
        academicYear: '2026-2027',
      });
      expect(repo.createClass).toHaveBeenCalledWith(
        expect.objectContaining({
          // Môn cũ nằm trong tổ chức, lớp mới vẫn vào không gian cá nhân (RB-122, RB-135).
          orgId: SPACE_ID,
          subjectId: subject().id,
          semester: 'HK2',
          academicYear: '2026-2027',
          liveForm: form,
        }),
      );
    });

    it('xếp lớp "Chưa phân loại" vào môn; lớp của người khác thì NOT_OWNER', async () => {
      const { service, repo } = await setup();
      const unclassified = {
        id: '77777777-7777-4777-8777-777777777777',
        orgId: ORG_ID,
        ownerId: HA.id,
        subjectId: null,
        liveForm: null,
      };
      const assigned = {
        ...unclassified,
        subjectId: subject().id,
        name: '24CLC03',
        code: 'A2B3C4',
        semester: 'HK1' as const,
        academicYear: '2026-2027',
        archivedAt: null,
        createdAt: NOW,
        org: { name: 'HCMUS', kind: 'ENTERPRISE' as const },
        _count: { members: 37 },
        subject: { id: subject().id, code: 'CSC10004' },
      };
      repo.findById.mockResolvedValue(subject());
      repo.findClassById.mockResolvedValue(unclassified);
      repo.assignClass.mockResolvedValue(assigned);

      // memberCount là số người đang học do repository đếm, không phải 0 cố định.
      await expect(
        service.assignClass(HA, subject().id, unclassified.id, {
          semester: 'HK1',
          academicYear: '2026-2027',
        }),
      ).resolves.toMatchObject({
        subjectId: subject().id,
        subjectCode: 'CSC10004',
        memberCount: 37,
        orgName: 'HCMUS',
      });

      repo.findClassById.mockResolvedValue({
        ...unclassified,
        ownerId: LEARNER.id,
      });
      await expect(
        service.assignClass(HA, subject().id, unclassified.id, {
          semester: 'HK1',
          academicYear: '2026-2027',
        }),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    });
  });
});
