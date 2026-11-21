import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { average10, toClassGradebook } from './gradebook.mapper';
import {
  GRADEBOOK_REPOSITORY,
  type GradebookRepository,
} from './gradebook.repository';
import { GradebookService } from './gradebook.service';

const ORG_ID = '99999999-9999-4999-8999-999999999999';
const HA: AuthUser = {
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
};
const students = [
  { accountId: 'a', name: 'Trần Minh', studentId: '20120001', activated: true },
  { accountId: 'b', name: 'Lê Hoa', studentId: '20120002', activated: false },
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

async function setup() {
  const repo = {
    findClass: jest.fn(),
    listStudents: jest.fn(),
    listPublishedActivities: jest.fn(),
    listMyClasses: jest.fn(),
  } satisfies Record<keyof GradebookRepository, jest.Mock>;
  const moduleRef = await Test.createTestingModule({
    providers: [
      GradebookService,
      { provide: GRADEBOOK_REPOSITORY, useValue: repo },
    ],
  }).compile();
  return { service: moduleRef.get(GradebookService), repo };
}

describe('GradebookService', () => {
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

  it('chỉ chủ lớp xem bảng điểm (NOT_OWNER, RB-19, mẫu đã làm)', async () => {
    const { service, repo } = await setup();
    repo.findClass.mockResolvedValue({ ...CLASS, ownerId: 'nguoi-khac' });
    await expect(service.getClassGradebook(HA, CLASS.id)).rejects.toMatchObject(
      { code: 'NOT_OWNER' },
    );
    repo.findClass.mockResolvedValue(null);
    await expect(service.getClassGradebook(HA, CLASS.id)).rejects.toMatchObject(
      { code: 'CLASS_NOT_FOUND' },
    );
  });

  it.todo(
    'listPublishedActivities: chỉ bài đã đóng, live lớp đã kết thúc (theo linkedAccountId), kiểm tra giấy đã công bố',
  );
  it.todo('xuất Excel giữ MSSV dạng chữ, ô trống để trống');
  it.todo('getMyGrades chỉ có dòng của người gọi ở mọi lớp (RB-60)');
});
