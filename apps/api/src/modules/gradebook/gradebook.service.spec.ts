import { Workbook } from 'exceljs';
import { AvatarImageStore } from '../accounts/avatar.image-store';
import { PlansService } from '../platform-system/plans.service';
import { GradebookPrismaRepository } from './gradebook.prisma-repository';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { Test } from '@nestjs/testing';
import { AppError } from '../../common/errors/app-error';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  average10,
  toClassGradebook,
  toGradebookCell,
} from './gradebook.mapper';
import {
  GRADEBOOK_REPOSITORY,
  type GradebookRepository,
} from './gradebook.repository';
import { GradebookService } from './gradebook.service';

/** Cột ảnh đại diện của tài khoản chưa có ảnh (RB-150). */
const NO_AVATAR = {
  avatarChoice: 'PROVIDER' as const,
  avatarPreset: null,
  avatarImagePath: null,
  providerAvatarPath: null,
};

const ORG_ID = '99999999-9999-4999-8999-999999999999';
const HA: AuthUser = {
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: ORG_ID,
  memberships: [{ orgId: ORG_ID, role: 'TEACHER' }],
};
const CLASS = {
  id: '44444444-4444-4444-8444-444444444444',
  name: 'CSC10004 · Nhóm 2',
  ownerId: HA.id,
  orgId: ORG_ID,
  members: [],
};
const students = [
  {
    accountId: 'a',
    name: 'Trần Minh',
    avatar: NO_AVATAR,
    studentId: '20120001',
    activated: true,
    left: false,
  },
  {
    accountId: 'b',
    name: 'Lê Hoa',
    avatar: NO_AVATAR,
    studentId: '20120002',
    activated: false,
    left: false,
  },
];
const activities = [
  {
    activityId: 'live',
    type: 'LIVE' as const,
    title: 'Live tuần 3',
    publishedAt: new Date('2026-11-20T08:00:00.000Z'),
    questionCount: 4,
    results: [{ accountId: 'a', correctCount: 3 }],
  },
  {
    activityId: 'hw',
    type: 'ASSIGNMENT' as const,
    title: 'Bài tuần 2',
    publishedAt: new Date('2026-11-10T08:00:00.000Z'),
    questionCount: 5,
    results: [
      { accountId: 'a', correctCount: 5 },
      { accountId: 'b', correctCount: 2 },
    ],
  },
];

const HA_AS_A = { ...HA, id: 'a' };

async function setup() {
  const repo = {
    findClass: jest.fn(),
    listStudents: jest.fn(),
    listPublishedActivities: jest.fn(),
    listMyPublishedActivities: jest.fn(),
    listMyClasses: jest.fn(),
  } satisfies Record<keyof GradebookRepository, jest.Mock>;
  // Gói của chỗ chứa (RB-134): mặc định có đủ tính năng; test chặn đặt mockRejectedValue.
  const plans = {
    requireFeature: jest.fn().mockResolvedValue(undefined),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      GradebookService,
      { provide: GRADEBOOK_REPOSITORY, useValue: repo },
      { provide: PlansService, useValue: plans },
      {
        provide: AvatarImageStore,
        useValue: {
          views: (accounts: unknown[]) =>
            Promise.resolve(
              accounts.map((_, i) => ({
                kind: 'PRESET',
                preset: `avatar-0${i + 1}`,
              })),
            ),
        },
      },
    ],
  }).compile();
  return { service: moduleRef.get(GradebookService), repo, plans };
}

describe('GradebookService', () => {
  it('dòng của ai kèm ảnh đại diện của người đó (RB-150)', async () => {
    const { service, repo } = await setup();
    repo.findClass.mockResolvedValue(CLASS);
    // Người đã rời lớp đứng đầu danh sách nhưng xếp cuối bảng điểm: ảnh phải theo đúng người.
    repo.listStudents.mockResolvedValue([
      { ...students[0], left: true },
      students[1],
    ]);
    repo.listPublishedActivities.mockResolvedValue(activities);
    const { rows } = await service.getClassGradebook(HA, CLASS.id);
    expect(rows.map((r) => [r.accountId, r.avatar])).toEqual([
      ['b', { kind: 'PRESET', preset: 'avatar-02' }],
      ['a', { kind: 'PRESET', preset: 'avatar-01' }],
    ]);
  });

  it('tính thang 10 theo số câu có chấm, không theo tổng câu có POLL/OPEN_ENDED', () => {
    expect(toGradebookCell(2, 5, 3)).toEqual({
      correctCount: 2,
      score: 200,
      grade10: 6.67,
    });
    expect(toGradebookCell(0, 2, 0).grade10).toBe(0);
  });

  it('dựng bảng điểm: cột theo mốc công bố, ô trống không tính 0 (RB-60, mẫu đã làm)', () => {
    const gb = toClassGradebook(CLASS, students, activities);
    expect(gb.columns.map((c) => c.activityId)).toEqual(['hw', 'live']);
    expect(gb.rows[0]).toMatchObject({
      studentId: '20120001',
      average10: 8.75,
    });
    expect(gb.rows[0].cells).toEqual([
      { correctCount: 5, score: 500, grade10: 10 },
      { correctCount: 3, score: 300, grade10: 7.5 },
    ]);
    expect(gb.rows[1]).toMatchObject({
      activated: false,
      average10: 4,
      cells: [{ grade10: 4 }, null],
    });
    expect(average10([null, null])).toBeNull();
  });

  it('gói không có Bảng điểm thì chặn, hỏi quyền xem để gói Pro đã hết ân hạn vẫn đọc được (RB-126, RB-134)', async () => {
    const { service, repo, plans } = await setup();
    repo.findClass.mockResolvedValue(CLASS);
    plans.requireFeature.mockRejectedValueOnce(
      new AppError('PLAN_FEATURE_REQUIRED', 'Cần gói Cá nhân Pro.'),
    );
    await expect(service.getClassGradebook(HA, CLASS.id)).rejects.toMatchObject(
      { code: 'PLAN_FEATURE_REQUIRED' },
    );
    expect(plans.requireFeature).toHaveBeenCalledWith(
      CLASS.orgId,
      'GRADEBOOK',
      'read',
    );
    expect(repo.listStudents).not.toHaveBeenCalled();
  });

  it('chỉ chủ lớp xem bảng điểm, kể cả khi đã mất vai trò Giảng viên (RB-19, RB-46, AC-73)', async () => {
    const { service, repo } = await setup();
    repo.findClass.mockResolvedValue(CLASS);
    repo.listStudents.mockResolvedValue([]);
    repo.listPublishedActivities.mockResolvedValue([]);
    const learner = {
      ...HA,
      memberships: [{ orgId: ORG_ID, role: 'LEARNER' as const }],
    };
    await expect(
      service.getClassGradebook(learner, CLASS.id),
    ).resolves.toBeDefined();
    await expect(
      service.getClassGradebook({ ...HA, suspendedOrgIds: [ORG_ID] }, CLASS.id),
    ).rejects.toMatchObject({ code: 'ORG_SUSPENDED' });
    repo.findClass.mockResolvedValue({ ...CLASS, ownerId: 'nguoi-khac' });
    await expect(service.getClassGradebook(HA, CLASS.id)).rejects.toMatchObject(
      { code: 'NOT_OWNER' },
    );
    // Admin của nhóm xem được, Admin đã bị loại thì không (RB-143, AC-78).
    for (const removedAt of [null, new Date('2026-12-01T00:00:00.000Z')]) {
      repo.findClass.mockResolvedValue({
        ...CLASS,
        ownerId: 'nguoi-khac',
        members: [{ accountId: HA.id, role: 'ADMIN', removedAt }],
      });
      const request = service.getClassGradebook(HA, CLASS.id);
      if (removedAt)
        await expect(request).rejects.toMatchObject({ code: 'NOT_OWNER' });
      else await expect(request).resolves.toBeDefined();
    }
    repo.findClass.mockResolvedValue(null);
    await expect(service.getClassGradebook(HA, CLASS.id)).rejects.toMatchObject(
      { code: 'CLASS_NOT_FOUND' },
    );
  });

  it('xuất Excel giữ MSSV dạng chữ, ô trống để trống', async () => {
    const { service, repo } = await setup();
    repo.findClass.mockResolvedValue(CLASS);
    repo.listStudents.mockResolvedValue([
      { ...students[1], studentId: '02120001' },
    ]);
    repo.listPublishedActivities.mockResolvedValue(activities);
    const workbook = new Workbook();
    await workbook.xlsx.load(
      (await service.exportClassGradebook(
        HA,
        CLASS.id,
      )) as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
    const sheet = workbook.worksheets[0];
    expect(sheet.getCell('B2').value).toBe('02120001');
    expect(sheet.getCell('B2').numFmt).toBe('@');
    expect(sheet.getCell('E2').value).toBe(4);
    expect(sheet.getCell('F2').value).toBeNull();
    expect(sheet.getCell('G2').value).toBe(4);
  });

  it('getMyGrades chỉ có điểm của người gọi, giữ null và xếp cột theo thời gian', async () => {
    const { service, repo } = await setup();
    repo.listMyClasses.mockResolvedValue([
      { classId: CLASS.id, className: CLASS.name, subjectCode: 'CSC10004' },
    ]);
    repo.listMyPublishedActivities.mockResolvedValue(
      activities.map((a) => ({ ...a, classId: CLASS.id })),
    );
    const result = await service.getMyGrades({ ...HA, id: 'b' });
    expect(repo.listMyClasses).toHaveBeenCalledWith('b');
    expect(result.classes[0]).toMatchObject({
      cells: [{ grade10: 4 }, null],
      average10: 4,
    });
    expect(result.classes[0].columns.map((c) => c.activityId)).toEqual([
      'hw',
      'live',
    ]);
    expect(JSON.stringify(result)).not.toMatch(/accountId|rows|Trần Minh/);
    repo.listMyClasses.mockResolvedValue([]);
    expect(await service.getMyGrades(HA)).toEqual({ classes: [] });
  });

  it('giữ dòng sinh viên đã rời lớp có điểm, nhãn left, xếp cuối; bỏ người rời lớp không có điểm (RB-60, G9)', () => {
    const roster = [
      {
        accountId: 'c',
        name: 'Phạm An',
        avatar: NO_AVATAR,
        studentId: '20120000',
        activated: true,
        left: true,
      },
      ...students,
      {
        accountId: 'd',
        name: 'Võ Bình',
        avatar: NO_AVATAR,
        studentId: '20120009',
        activated: true,
        left: true,
      },
    ];
    const gb = toClassGradebook(CLASS, roster, [
      {
        ...activities[1],
        results: [
          ...activities[1].results,
          { accountId: 'c', correctCount: 1 },
        ],
      },
    ]);
    expect(gb.rows.map((r) => [r.accountId, r.left])).toEqual([
      ['a', false],
      ['b', false],
      ['c', true],
    ]);
    expect(gb.rows[2]).toMatchObject({ average10: 2, cells: [{ grade10: 2 }] });
  });

  it('xuất Excel ghi "Đã rời lớp" ở cột trạng thái', async () => {
    const { service, repo } = await setup();
    repo.findClass.mockResolvedValue(CLASS);
    repo.listStudents.mockResolvedValue([{ ...students[0], left: true }]);
    repo.listPublishedActivities.mockResolvedValue(activities);
    const workbook = new Workbook();
    await workbook.xlsx.load(
      (await service.exportClassGradebook(
        HA,
        CLASS.id,
      )) as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
    expect(workbook.worksheets[0].getCell('D2').value).toBe('Đã rời lớp');
  });

  it('getMyGrades tính ô như bảng điểm lớp: theo số câu có chấm và điểm tự luận đã duyệt', async () => {
    const { service, repo } = await setup();
    repo.listMyClasses.mockResolvedValue([
      { classId: CLASS.id, className: CLASS.name, subjectCode: 'CSC10004' },
    ]);
    repo.listMyPublishedActivities.mockResolvedValue([
      {
        classId: CLASS.id,
        activityId: 'live-poll',
        type: 'LIVE' as const,
        title: 'Live có câu khảo sát',
        publishedAt: new Date('2026-11-12T08:00:00.000Z'),
        questionCount: 5,
        gradedQuestionCount: 4,
        results: [{ accountId: 'a', correctCount: 2 }],
      },
      {
        classId: CLASS.id,
        activityId: 'essay',
        type: 'ESSAY_EXAM' as const,
        title: 'Tự luận giữa kỳ',
        publishedAt: new Date('2026-11-15T08:00:00.000Z'),
        questionCount: 2,
        results: [
          { accountId: 'a', correctCount: 0, points: 7.5, grade10: 7.5 },
        ],
      },
    ]);
    const result = await service.getMyGrades(HA_AS_A);
    expect(result.classes[0].cells).toEqual([
      { correctCount: 2, score: 200, grade10: 5 },
      { correctCount: 0, score: 7.5, grade10: 7.5 },
    ]);
    expect(result.classes[0].average10).toBe(6.25);
  });

  it('hoạt động không có câu chấm điểm (chỉ khảo sát) không thành cột, không kéo trung bình (RB-60, SCRUM-285)', async () => {
    const pollOnly = {
      activityId: 'poll',
      type: 'LIVE' as const,
      title: 'Live khảo sát CSC10004',
      publishedAt: new Date('2026-11-25T08:00:00.000Z'),
      questionCount: 0,
      results: [{ accountId: 'a', correctCount: 0 }],
    };
    const gb = toClassGradebook(CLASS, students, [...activities, pollOnly]);
    expect(gb.columns.map((c) => c.activityId)).toEqual(['hw', 'live']);
    expect(gb.rows[0]).toMatchObject({ average10: 8.75 });
    expect(gb.rows[0].cells).toHaveLength(2);

    const { service, repo } = await setup();
    repo.listMyClasses.mockResolvedValue([
      { classId: CLASS.id, className: CLASS.name, subjectCode: 'CSC10004' },
    ]);
    repo.listMyPublishedActivities.mockResolvedValue(
      [...activities, pollOnly].map((a) => ({ ...a, classId: CLASS.id })),
    );
    const mine = await service.getMyGrades(HA_AS_A);
    expect(mine.classes[0].columns.map((c) => c.activityId)).toEqual([
      'hw',
      'live',
    ]);
    expect(mine.classes[0].average10).toBe(8.75);
  });

  it('getMyGrades tải một lần cho mọi lớp, chỉ bài làm của người gọi, chia cột đúng lớp (SCRUM-285)', async () => {
    const { service, repo } = await setup();
    const OTHER = '55555555-5555-4555-8555-555555555555';
    repo.listMyClasses.mockResolvedValue([
      { classId: CLASS.id, className: CLASS.name, subjectCode: 'CSC10004' },
      {
        classId: OTHER,
        className: 'CSC10006 · Nhóm 1',
        subjectCode: 'CSC10006',
      },
    ]);
    repo.listMyPublishedActivities.mockResolvedValue([
      { ...activities[0], classId: CLASS.id },
      {
        ...activities[1],
        activityId: 'hw-other',
        classId: OTHER,
        results: [{ accountId: 'b', correctCount: 5 }],
      },
    ]);
    const result = await service.getMyGrades({ ...HA, id: 'b' });
    expect(repo.listMyPublishedActivities).toHaveBeenCalledTimes(1);
    expect(repo.listMyPublishedActivities).toHaveBeenCalledWith('b', [
      CLASS.id,
      OTHER,
    ]);
    expect(repo.listPublishedActivities).not.toHaveBeenCalled();
    expect(
      result.classes.map((c) => c.columns.map((x) => x.activityId)),
    ).toEqual([['live'], ['hw-other']]);
    expect(result.classes.map((c) => c.cells)).toEqual([
      [null],
      [{ correctCount: 5, score: 500, grade10: 10 }],
    ]);
    expect(result.classes[1].average10).toBe(10);
  });

  it('xuất Excel kiểm tra quyền trước khi đọc kết quả', async () => {
    const { service, repo } = await setup();
    repo.findClass.mockResolvedValue({ ...CLASS, ownerId: 'khac' });
    await expect(
      service.exportClassGradebook(HA, CLASS.id),
    ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    expect(repo.listPublishedActivities).not.toHaveBeenCalled();
  });
});

describe('GradebookPrismaRepository', () => {
  function setupRepo() {
    const db = {
      classroom: { findUnique: jest.fn().mockResolvedValue({ orgId: ORG_ID }) },
      classMember: { findMany: jest.fn().mockResolvedValue([]) },
      assignment: { findMany: jest.fn().mockResolvedValue([]) },
      liveSession: { findMany: jest.fn().mockResolvedValue([]) },
      paperExam: { findMany: jest.fn().mockResolvedValue([]) },
      essayExam: { findMany: jest.fn().mockResolvedValue([]) },
    };
    return {
      db,
      repo: new GradebookPrismaRepository({ db } as unknown as PrismaService),
    };
  }

  it('roster gồm cả người đã rời lớp (left); danh bạ chỉ cho MSSV, không quyết định còn học hay không (RB-46)', async () => {
    const { db, repo } = setupRepo();
    db.classMember.findMany.mockResolvedValue([
      {
        accountId: 'b',
        removedAt: new Date('2026-11-20T00:00:00.000Z'),
        account: { ...NO_AVATAR, name: 'Lê Hoa', memberships: [] },
      },
      {
        accountId: 'a',
        removedAt: null,
        account: {
          ...NO_AVATAR,
          name: 'Trần Minh',
          memberships: [{ studentId: '02120001', status: 'JOINED' }],
        },
      },
      {
        accountId: 'c',
        removedAt: null,
        account: {
          ...NO_AVATAR,
          name: 'Phạm Lan',
          memberships: [
            {
              studentId: '20120003',
              status: 'JOINED',
              removedAt: new Date('2026-11-21T00:00:00.000Z'),
            },
          ],
        },
      },
    ]);
    expect(await repo.listStudents(CLASS.id)).toEqual([
      { ...students[0], studentId: '02120001' },
      {
        accountId: 'c',
        name: 'Phạm Lan',
        avatar: NO_AVATAR,
        studentId: '20120003',
        activated: true,
        left: false,
      },
      { ...students[1], studentId: null, activated: true, left: true },
    ]);
    expect(db.classMember.findMany.mock.calls[0][0].where).toEqual({
      classId: CLASS.id,
    });
    expect(db.classMember.findMany.mock.calls[0][0]).toMatchObject({
      include: {
        account: { select: { memberships: { where: { orgId: ORG_ID } } } },
      },
    });
    db.classMember.findMany.mockResolvedValue([
      {
        classroom: {
          id: CLASS.id,
          name: CLASS.name,
          subject: { code: 'CSC10004' },
        },
      },
    ]);
    expect(await repo.listMyClasses('a')).toEqual([
      { classId: CLASS.id, className: CLASS.name, subjectCode: 'CSC10004' },
    ]);
    expect(db.classMember.findMany.mock.calls[1][0]).toMatchObject({
      where: { accountId: 'a', removedAt: null, role: 'MEMBER' },
    });
  });

  it('Admin không còn là người học: left true nên chỉ hiện khi có điểm cũ (RB-142)', async () => {
    const { db, repo } = setupRepo();
    db.classMember.findMany.mockResolvedValue([
      {
        accountId: 'a',
        role: 'ADMIN',
        removedAt: null,
        account: { ...NO_AVATAR, name: 'Trần Minh', memberships: [] },
      },
    ]);
    expect(await repo.listStudents(CLASS.id)).toMatchObject([
      { accountId: 'a', left: true },
    ]);
  });

  it('gom bốn nguồn công bố, chấm response lẫn choice cũ, bỏ câu không chấm', async () => {
    const { db, repo } = setupRepo();
    const questions = [
      { text: 'CSC10004', options: ['A', 'B', 'C', 'D'], correctIndex: 0 },
      {
        type: 'MULTIPLE_CHOICE',
        text: 'CSC10004',
        options: ['A', 'B', 'C', 'D'],
        correctIndexes: [0, 2],
      },
      { type: 'POLL', text: 'Khảo sát', options: ['A', 'B'] },
    ];
    const at = new Date('2026-11-20T00:00:00Z');
    db.assignment.findMany.mockResolvedValue([
      {
        id: 'hw',
        title: 'Bài CSC10004',
        questions,
        closedAt: at,
        openedAt: at,
        attempts: [
          {
            accountId: 'a',
            answers: [
              { questionIndex: 0, choice: 0, response: null },
              { questionIndex: 1, choice: null, response: { choices: [0, 2] } },
            ],
          },
        ],
      },
    ]);
    db.liveSession.findMany.mockResolvedValue([
      {
        id: 'live',
        title: 'Live CSC10004',
        questions,
        endedAt: at,
        createdAt: at,
        participants: [
          {
            linkedAccountId: 'a',
            answers: [
              { questionIndex: 0, correct: true },
              { questionIndex: 2, correct: true },
            ],
          },
        ],
      },
    ]);
    db.paperExam.findMany.mockResolvedValue([
      {
        id: 'paper',
        title: 'Kiểm tra CSC10004',
        questions: questions.slice(0, 2),
        publishedAt: at,
        createdAt: at,
        sheets: [{ accountId: 'a', result: { correctCount: 1 } }],
      },
    ]);
    const results = await repo.listPublishedActivities(CLASS.id);
    expect(results.map((a) => [a.type, a.questionCount, a.results])).toEqual([
      ['ASSIGNMENT', 2, [{ accountId: 'a', correctCount: 2 }]],
      ['LIVE', 2, [{ accountId: 'a', correctCount: 1 }]],
      ['PAPER_EXAM', 2, [{ accountId: 'a', correctCount: 1 }]],
    ]);
    expect(db.assignment.findMany.mock.calls[0][0]).toMatchObject({
      where: { classId: CLASS.id, status: 'CLOSED' },
      include: {
        attempts: { where: { status: { in: ['SUBMITTED', 'AUTO_CLOSED'] } } },
      },
    });
    expect(db.liveSession.findMany.mock.calls[0][0]).toMatchObject({
      where: { classId: CLASS.id, kind: 'CLASS', status: 'ENDED' },
      include: {
        // Người bị mời ra khỏi phiên không có ô điểm.
        participants: {
          where: { linkedAccountId: { not: null }, kickedAt: null },
        },
      },
    });
    expect(db.paperExam.findMany.mock.calls[0][0]).toMatchObject({
      where: { classId: CLASS.id, status: 'PUBLISHED' },
      include: {
        sheets: { where: { status: 'CONFIRMED', accountId: { not: null } } },
      },
    });
  });

  it('gom cả bài tự luận đã công bố: bài làm APPROVED có accountId, points là tổng điểm đã duyệt, grade10 của bài làm (RB-82)', async () => {
    const { db, repo } = setupRepo();
    const at = new Date('2026-11-25T00:00:00Z');
    db.essayExam.findMany.mockResolvedValue([
      {
        id: 'essay',
        classId: CLASS.id,
        title: 'Tự luận CSC10004',
        publishedAt: at,
        createdAt: new Date('2026-11-01T00:00:00Z'),
        _count: { questions: 2 },
        scripts: [
          {
            accountId: 'a',
            grade10: 7.5,
            answers: [
              {
                finalScores: [
                  { criterion: 0, points: 2 },
                  { criterion: 1, points: 1.5 },
                ],
              },
              { finalScores: [{ criterion: 0, points: 4 }] },
              { finalScores: null },
            ],
          },
        ],
      },
    ]);
    const results = await repo.listPublishedActivities(CLASS.id);
    expect(results).toEqual([
      {
        classId: CLASS.id,
        activityId: 'essay',
        type: 'ESSAY_EXAM',
        title: 'Tự luận CSC10004',
        publishedAt: at,
        questionCount: 2,
        results: [
          { accountId: 'a', correctCount: 0, points: 7.5, grade10: 7.5 },
        ],
      },
    ]);
    expect(db.essayExam.findMany.mock.calls[0][0]).toMatchObject({
      where: { classId: CLASS.id, status: 'PUBLISHED' },
      include: {
        _count: { select: { questions: true } },
        scripts: { where: { status: 'APPROVED', accountId: { not: null } } },
      },
    });
  });

  it('live chỉ tính người chơi chưa bị mời ra khỏi phòng (RB-41, SCRUM-285)', async () => {
    const { db, repo } = setupRepo();
    await repo.listPublishedActivities(CLASS.id);
    expect(db.liveSession.findMany.mock.calls[0][0]).toMatchObject({
      include: {
        participants: {
          where: { linkedAccountId: { not: null }, kickedAt: null },
        },
      },
    });
  });

  it('listMyPublishedActivities gộp mọi lớp vào một truy vấn mỗi nguồn, chỉ tải bài làm của người học (SCRUM-285)', async () => {
    const { db, repo } = setupRepo();
    const OTHER = '55555555-5555-4555-8555-555555555555';
    const at = new Date('2026-11-20T00:00:00Z');
    const questions = [
      { text: 'CSC10004', options: ['A', 'B'], correctIndex: 0 },
    ];
    db.assignment.findMany.mockResolvedValue([
      {
        id: 'hw',
        classId: OTHER,
        title: 'Bài CSC10006',
        questions,
        closedAt: at,
        openedAt: at,
        attempts: [
          {
            accountId: 'a',
            answers: [{ questionIndex: 0, choice: 0, response: null }],
          },
        ],
      },
    ]);
    db.liveSession.findMany.mockResolvedValue([
      {
        id: 'live',
        classId: CLASS.id,
        title: 'Live CSC10004',
        questions,
        endedAt: at,
        createdAt: at,
        participants: [],
      },
    ]);
    const result = await repo.listMyPublishedActivities('a', [CLASS.id, OTHER]);
    expect(result.map((x) => [x.classId, x.activityId, x.results])).toEqual([
      [OTHER, 'hw', [{ accountId: 'a', correctCount: 1 }]],
      [CLASS.id, 'live', []],
    ]);
    const classIds = { in: [CLASS.id, OTHER] };
    expect(db.assignment.findMany).toHaveBeenCalledTimes(1);
    expect(db.assignment.findMany.mock.calls[0][0]).toMatchObject({
      where: { classId: classIds, status: 'CLOSED' },
      include: {
        attempts: {
          where: {
            status: { in: ['SUBMITTED', 'AUTO_CLOSED'] },
            accountId: 'a',
          },
        },
      },
    });
    expect(db.liveSession.findMany.mock.calls[0][0]).toMatchObject({
      where: { classId: classIds, kind: 'CLASS', status: 'ENDED' },
      include: {
        participants: { where: { linkedAccountId: 'a', kickedAt: null } },
      },
    });
    expect(db.paperExam.findMany.mock.calls[0][0]).toMatchObject({
      where: { classId: classIds, status: 'PUBLISHED' },
      include: { sheets: { where: { status: 'CONFIRMED', accountId: 'a' } } },
    });
    expect(db.essayExam.findMany.mock.calls[0][0]).toMatchObject({
      where: { classId: classIds, status: 'PUBLISHED' },
      include: { scripts: { where: { status: 'APPROVED', accountId: 'a' } } },
    });
    db.assignment.findMany.mockClear();
    expect(await repo.listMyPublishedActivities('a', [])).toEqual([]);
    expect(db.assignment.findMany).not.toHaveBeenCalled();
  });
});
