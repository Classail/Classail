import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type { EssayQuestionDto } from './essay-exams.dto';
import { ESSAY_GRADER } from './essay-exams.grader';
import { ESSAY_PAGE_READER } from './essay-exams.page-reader';
import { ESSAY_SHEET_PDF } from './essay-exams.pdf';
import { EssayExamsPolicy } from './essay-exams.policy';
import {
  ESSAY_EXAMS_REPOSITORY,
  type EssayExamsRepository,
  type EssayExamWithQuestions,
} from './essay-exams.repository';
import { EssayExamsService } from './essay-exams.service';

const HCMUS = '44444444-4444-4444-8444-444444444444';
const CLASS_ID = '0d000000-0000-4000-8000-000000000001';
const EXAM_ID = '0f000000-0000-4000-8000-000000000001';
const NOW = new Date('2026-11-21T08:00:00.000Z');
const HA: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: HCMUS,
  memberships: [{ orgId: HCMUS, role: 'TEACHER' }],
};
const HUY: AuthUser = {
  ...HA,
  id: '33333333-3333-4333-8333-333333333333',
  email: 'huy.pq@hcmus.edu.vn',
};

const question = (patch: Partial<EssayQuestionDto> = {}): EssayQuestionDto => ({
  text: 'Trình bày cách xử lý đụng độ bằng dò tuyến tính.',
  maxPoints: 3,
  sampleAnswer: 'Tìm ô trống kế tiếp theo bước 1.',
  rubric: [
    { description: 'Nêu đúng ý tưởng dò tuyến tính', points: 2 },
    { description: 'Có ví dụ minh hoạ', points: 1 },
  ],
  answerLines: 8,
  ...patch,
});

const examRow = (
  patch: Partial<EssayExamWithQuestions> = {},
): EssayExamWithQuestions => ({
  id: EXAM_ID,
  ownerId: HA.id,
  classId: CLASS_ID,
  title: 'Kiểm tra giữa kỳ CSC10004 · tự luận',
  status: 'DRAFT',
  aiEnabled: true,
  pageCount: 1,
  createdAt: NOW,
  lockedAt: null,
  publishedAt: null,
  classroom: { name: 'CSC10004 · Nhóm 2' },
  questions: [
    {
      id: 'q0',
      examId: EXAM_ID,
      position: 0,
      text: question().text,
      maxPoints: 3,
      sampleAnswer: question().sampleAnswer,
      rubric: question().rubric as never,
      answerLines: 8,
    },
  ],
  _count: { scripts: 0, pages: 0 },
  ...patch,
});

async function setup() {
  const repo: jest.Mocked<EssayExamsRepository> = {
    listExams: jest.fn(),
    findExamById: jest.fn(),
    findClassById: jest.fn(),
    listRoster: jest.fn(),
    createExam: jest.fn(),
    updateExam: jest.fn(),
    deleteExam: jest.fn(),
  };
  const pdf = { render: jest.fn().mockResolvedValue(Buffer.from('%PDF')) };
  const moduleRef = await Test.createTestingModule({
    providers: [
      EssayExamsService,
      EssayExamsPolicy,
      { provide: ESSAY_EXAMS_REPOSITORY, useValue: repo },
      { provide: ESSAY_SHEET_PDF, useValue: pdf },
      { provide: ESSAY_PAGE_READER, useValue: { read: jest.fn() } },
      { provide: ESSAY_GRADER, useValue: { suggest: jest.fn() } },
      { provide: ClockService, useValue: { now: () => NOW } },
    ],
  }).compile();
  return { service: moduleRef.get(EssayExamsService), repo, pdf };
}

const classroom = (patch = {}) =>
  ({
    id: CLASS_ID,
    orgId: HCMUS,
    ownerId: HA.id,
    name: 'CSC10004 · Nhóm 2',
    archivedAt: null,
    ...patch,
  }) as never;

describe('EssayExamsService', () => {
  describe('create', () => {
    it('tạo bài cho lớp của mình, tính số trang theo bố cục phiếu (RB-75, RB-76)', async () => {
      const { service, repo } = await setup();
      repo.findClassById.mockResolvedValue(classroom());
      repo.createExam.mockResolvedValue(examRow({ pageCount: 2 }));
      await service.create(HA, {
        classId: CLASS_ID,
        title: 'Kiểm tra giữa kỳ CSC10004 · tự luận',
        questions: [question(), question(), question({ answerLines: 6 })],
      });
      expect(repo.createExam).toHaveBeenCalledWith(
        expect.objectContaining({
          ownerId: HA.id,
          classId: CLASS_ID,
          pageCount: 2,
        }),
      );
    });

    it('lớp của giảng viên khác thì NOT_OWNER; lớp lưu trữ thì CLASS_ARCHIVED', async () => {
      const { service, repo } = await setup();
      repo.findClassById.mockResolvedValueOnce(classroom({ ownerId: HUY.id }));
      await expect(
        service.create(HA, {
          classId: CLASS_ID,
          title: 'Bài',
          questions: [question()],
        }),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      repo.findClassById.mockResolvedValueOnce(classroom({ archivedAt: NOW }));
      await expect(
        service.create(HA, {
          classId: CLASS_ID,
          title: 'Bài',
          questions: [question()],
        }),
      ).rejects.toMatchObject({ code: 'CLASS_ARCHIVED' });
    });

    it('tổng điểm tiêu chí khác điểm tối đa hoặc lệch bước 0,25 thì ESSAY_RUBRIC_INVALID kèm từng trường', async () => {
      const { service, repo } = await setup();
      repo.findClassById.mockResolvedValue(classroom());
      await expect(
        service.create(HA, {
          classId: CLASS_ID,
          title: 'Bài',
          questions: [
            question({
              maxPoints: 2.3,
              rubric: [{ description: 'Ý chính', points: 2 }],
            }),
          ],
        }),
      ).rejects.toMatchObject({
        code: 'ESSAY_RUBRIC_INVALID',
        fieldErrors: expect.arrayContaining([
          expect.objectContaining({ field: 'questions[0].maxPoints' }),
          expect.objectContaining({ field: 'questions[0].rubric' }),
        ]),
      });
      expect(repo.createExam).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('đã chốt đề: sửa rubric được, đổi nội dung câu thì ESSAY_EXAM_LOCKED (RB-75)', async () => {
      const { service, repo } = await setup();
      repo.findExamById.mockResolvedValue(examRow({ status: 'COLLECTING' }));
      repo.updateExam.mockResolvedValue(examRow({ status: 'COLLECTING' }));
      await service.update(HA, EXAM_ID, {
        questions: [
          question({
            rubric: [
              { description: 'Ý tưởng', points: 1.5 },
              { description: 'Ví dụ', points: 1.5 },
            ],
          }),
        ],
      });
      expect(repo.updateExam).toHaveBeenCalledTimes(1);
      await expect(
        service.update(HA, EXAM_ID, {
          questions: [question({ text: 'Câu khác' })],
        }),
      ).rejects.toMatchObject({ code: 'ESSAY_EXAM_LOCKED' });
    });

    it('đã công bố thì không sửa được', async () => {
      const { service, repo } = await setup();
      repo.findExamById.mockResolvedValue(examRow({ status: 'PUBLISHED' }));
      await expect(
        service.update(HA, EXAM_ID, { title: 'Mới' }),
      ).rejects.toMatchObject({
        code: 'ESSAY_EXAM_PUBLISHED',
      });
    });

    it('bài của người khác thì NOT_OWNER; không có bài thì ESSAY_EXAM_NOT_FOUND', async () => {
      const { service, repo } = await setup();
      repo.findExamById.mockResolvedValueOnce(examRow({ ownerId: HUY.id }));
      await expect(service.get(HA, EXAM_ID)).rejects.toMatchObject({
        code: 'NOT_OWNER',
      });
      repo.findExamById.mockResolvedValueOnce(null);
      await expect(service.get(HA, EXAM_ID)).rejects.toMatchObject({
        code: 'ESSAY_EXAM_NOT_FOUND',
      });
    });
  });

  describe('lock, remove', () => {
    it('chốt đề ghi thời điểm theo clock; chốt lại không ghi thêm', async () => {
      const { service, repo } = await setup();
      repo.findExamById.mockResolvedValueOnce(examRow());
      repo.updateExam.mockResolvedValue(
        examRow({ status: 'COLLECTING', lockedAt: NOW }),
      );
      await service.lock(HA, EXAM_ID);
      expect(repo.updateExam).toHaveBeenCalledWith(EXAM_ID, {
        status: 'COLLECTING',
        lockedAt: NOW,
      });
      repo.findExamById.mockResolvedValueOnce(
        examRow({ status: 'COLLECTING', lockedAt: NOW }),
      );
      await service.lock(HA, EXAM_ID);
      expect(repo.updateExam).toHaveBeenCalledTimes(1);
    });

    it('chỉ xoá được bài nháp', async () => {
      const { service, repo } = await setup();
      repo.findExamById.mockResolvedValue(examRow({ status: 'COLLECTING' }));
      await expect(service.remove(HA, EXAM_ID)).rejects.toMatchObject({
        code: 'ESSAY_EXAM_LOCKED',
      });
      expect(repo.deleteExam).not.toHaveBeenCalled();
    });
  });

  describe('pdf', () => {
    it('in sẵn tên cả lớp: truyền danh sách sinh viên kèm MSSV cho bộ vẽ PDF', async () => {
      const { service, repo, pdf } = await setup();
      repo.findExamById.mockResolvedValue(examRow());
      repo.listRoster.mockResolvedValue([
        { accountId: 'sv-1', name: 'Trần Minh', studentId: '20120001' },
      ]);
      const file = await service.pdf(HA, EXAM_ID, { kind: 'roster-sheets' });
      expect(pdf.render).toHaveBeenCalledWith(
        expect.objectContaining({
          students: [{ name: 'Trần Minh', studentId: '20120001' }],
        }),
      );
      expect(file.filename).toMatch(/\.pdf$/);
    });
  });

  describe('F29, F30', () => {
    it.todo(
      'uploadPage: gửi lại cùng clientUploadId trả trang đã có (SCRUM-165)',
    );
    it.todo(
      'uploadPage: trang thiếu QR hoặc MSSV chờ xem lại, đủ trang thì xếp hàng gợi ý (SCRUM-165)',
    );
    it.todo(
      'gợi ý AI: độ tin cậy thấp thì cần chấm tay, ghi nhật ký mỗi lần gọi, chạm hạn mức thì dừng (SCRUM-165)',
    );
    it.todo(
      'reviewScript: điểm tiêu chí không vượt điểm tiêu chí, duyệt ghi người duyệt và thời điểm (SCRUM-166)',
    );
    it.todo('approveConfident: bỏ qua bài có câu cần chấm tay (SCRUM-166)');
    it.todo(
      'publish: còn bài chưa duyệt thì ESSAY_SCRIPTS_NEED_REVIEW (SCRUM-166)',
    );
  });
});
