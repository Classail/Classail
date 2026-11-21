import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { PAPER_SHEET_IMAGE_STORE } from './paper-exams.image-store';
import { PAPER_EXAM_PDF } from './paper-exams.pdf';
import { PaperExamsPolicy } from './paper-exams.policy';
import { SHEET_RECOGNIZER } from './paper-exams.recognizer';
import {
  PAPER_EXAMS_REPOSITORY,
  type PaperExamsRepository,
  type PaperExamWithVersions,
  type PaperSheetWithExam,
} from './paper-exams.repository';
import { PaperExamsService } from './paper-exams.service';
import { PaperSheetsService } from './paper-sheets.service';

const NOW = new Date('2026-11-21T08:00:00.000Z');
const ORG_ID = '99999999-9999-4999-8999-999999999999';
const HA: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nguyen@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: ORG_ID,
  memberships: [{ orgId: ORG_ID, role: 'TEACHER' }],
};
const OTHER: AuthUser = {
  ...HA,
  id: '22222222-2222-4222-8222-222222222222',
  email: 'huy.pham@hcmus.edu.vn',
  name: 'Phạm Quang Huy',
};

const exam = (
  patch: Partial<PaperExamWithVersions> = {},
): PaperExamWithVersions => ({
  id: '33333333-3333-4333-8333-333333333333',
  ownerId: HA.id,
  classId: '44444444-4444-4444-8444-444444444444',
  quizId: '55555555-5555-4555-8555-555555555555',
  title: 'Kiểm tra giữa kỳ CSC10004',
  status: 'DRAFT',
  layout: 'Q20',
  versionCount: 1,
  shuffleQuestions: false,
  shuffleOptions: false,
  questions: [
    { text: 'Câu 1', options: ['A', 'B', 'C', 'D'], correctIndex: 0 },
  ],
  excluded: [],
  createdAt: NOW,
  lockedAt: null,
  publishedAt: null,
  classroom: { name: 'CSC10004 · Nhóm 2' },
  _count: { versions: 1, sheets: 0 },
  needsReviewCount: 0,
  versions: [
    {
      id: '66666666-6666-4666-8666-666666666666',
      examId: '33333333-3333-4333-8333-333333333333',
      code: '101',
      questionOrder: [0],
      optionOrders: [[0, 1, 2, 3]],
    },
  ],
  ...patch,
});

async function setup() {
  const repo = {
    listExams: jest.fn(),
    findExamById: jest.fn(),
    findQuizForPaper: jest.fn(),
    findClassById: jest.fn(),
    createExam: jest.fn(),
    updateExam: jest.fn(),
    deleteExam: jest.fn(),
    listRoster: jest.fn(),
    listSheets: jest.fn(),
    listAllSheets: jest.fn(),
    findSheetById: jest.fn(),
    findSheetsByStudentId: jest.fn(),
    createSheet: jest.fn(),
    updateSheet: jest.fn(),
    updateSheetResults: jest.fn(),
    deleteSheet: jest.fn(),
  } satisfies Record<keyof PaperExamsRepository, jest.Mock>;
  const moduleRef = await Test.createTestingModule({
    providers: [
      PaperExamsService,
      PaperSheetsService,
      PaperExamsPolicy,
      { provide: PAPER_EXAMS_REPOSITORY, useValue: repo },
      { provide: PAPER_EXAM_PDF, useValue: {} },
      { provide: SHEET_RECOGNIZER, useValue: {} },
      { provide: PAPER_SHEET_IMAGE_STORE, useValue: {} },
      { provide: ClockService, useValue: { now: () => NOW } },
    ],
  }).compile();
  return {
    exams: moduleRef.get(PaperExamsService),
    sheets: moduleRef.get(PaperSheetsService),
    repo,
  };
}

describe('PaperExamsService', () => {
  describe('khung dựng sẵn', () => {
    it('list chỉ lấy bài của người gọi, mới tạo trước (mẫu đã làm)', async () => {
      const { exams, repo } = await setup();
      repo.listExams.mockResolvedValue({ items: [exam()], total: 1 });
      const page = await exams.list(HA, { classId: exam().classId });
      expect(repo.listExams).toHaveBeenCalledWith(
        expect.objectContaining({
          ownerId: HA.id,
          classId: exam().classId,
          orderBy: { createdAt: 'desc' },
        }),
      );
      expect(page.data[0]).toMatchObject({
        title: 'Kiểm tra giữa kỳ CSC10004',
        className: 'CSC10004 · Nhóm 2',
        questionCount: 1,
      });
    });

    it('get trả PAPER_EXAM_NOT_FOUND khi không có bài (mẫu đã làm)', async () => {
      const { exams, repo } = await setup();
      repo.findExamById.mockResolvedValue(null);
      await expect(exams.get(HA, exam().id)).rejects.toMatchObject({
        code: 'PAPER_EXAM_NOT_FOUND',
      });
    });

    it('giảng viên khác nhận NOT_OWNER (RB-19, mẫu đã làm)', async () => {
      const { exams, repo } = await setup();
      repo.findExamById.mockResolvedValue(exam());
      await expect(exams.get(OTHER, exam().id)).rejects.toMatchObject({
        code: 'NOT_OWNER',
      });
    });

    it('get trả mã đề cho chủ bài (mẫu đã làm)', async () => {
      const { exams, repo } = await setup();
      repo.findExamById.mockResolvedValue(exam());
      const detail = await exams.get(HA, exam().id);
      expect(detail.versions).toEqual([
        { code: '101', questionOrder: [0], optionOrders: [[0, 1, 2, 3]] },
      ]);
    });
  });

  describe('create (F21)', () => {
    it.todo(
      'cần vai trò Giảng viên trong tổ chức của lớp và là chủ lớp (RB-46)',
    );
    it.todo(
      'lớp lưu trữ thì CLASS_ARCHIVED; quiz chưa xuất bản thì QUIZ_NOT_PUBLISHED (RB-03)',
    );
    it.todo('loại câu không in được vào excluded, giữ thứ tự quiz (RB-47)');
    it.todo('không còn câu in được thì PAPER_EXAM_NO_QUESTIONS');
    it.todo('quá sức chứa bố cục thì PAPER_EXAM_TOO_MANY_QUESTIONS');
    it.todo('tên mặc định là tên quiz; trạng thái DRAFT');
  });

  describe('buildVersions (F21)', () => {
    it.todo('mã đề 101, 102… theo thứ tự');
    it.todo('không trộn thì giữ thứ tự gốc');
    it.todo(
      'mỗi mã đề là hoán vị đủ câu; lựa chọn của mỗi câu là hoán vị đủ lựa chọn',
    );
    it.todo('TRUE_FALSE không trộn lựa chọn');
  });

  describe('update, lock, remove, pdf (F21)', () => {
    it.todo('đổi bố cục, số mã đề sau khi chốt thì PAPER_EXAM_LOCKED (RB-48)');
    it.todo(
      'lock chuyển DRAFT sang SCANNING theo giờ máy chủ; gọi lặp cùng kết quả',
    );
    it.todo('xoá bài đã có phiếu thì PAPER_EXAM_LOCKED');
    it.todo('pdf kind=exam thiếu mã đề thì VALIDATION_FAILED');
  });

  describe('updateAnswerKey, results, publish (F23)', () => {
    it.todo('sửa đáp án chấm lại mọi phiếu (RB-52)');
    it.todo(
      'kết quả chỉ tính phiếu CONFIRMED; missingStudents là sinh viên chưa có phiếu',
    );
    it.todo(
      'còn phiếu NEEDS_REVIEW thì không công bố được (PAPER_SHEETS_NEED_REVIEW)',
    );
    it.todo('công bố chuyển sang PUBLISHED, gọi lặp cùng kết quả');
  });
});

describe('PaperSheetsService', () => {
  it('list chỉ cho chủ bài, mới quét trước (mẫu đã làm)', async () => {
    const { sheets, repo } = await setup();
    repo.findExamById.mockResolvedValue(exam({ status: 'SCANNING' }));
    const sheet = {
      id: '77777777-7777-4777-8777-777777777777',
      examId: exam().id,
      versionId: exam().versions[0].id,
      studentId: '20120001',
      accountId: null,
      source: 'CAMERA',
      imagePath: `${exam().id}/a.jpg`,
      status: 'NEEDS_REVIEW',
      recognition: {},
      marks: [[0]],
      result: null,
      issues: ['NOT_IN_ROSTER'],
      scannedAt: NOW,
      reviewedAt: null,
      reviewedBy: null,
      exam: exam({ status: 'SCANNING' }),
      account: null,
    } satisfies PaperSheetWithExam;
    repo.listSheets.mockResolvedValue({ items: [sheet], total: 1 });
    const page = await sheets.list(HA, exam().id, { status: 'NEEDS_REVIEW' });
    expect(repo.listSheets).toHaveBeenCalledWith(
      expect.objectContaining({
        examId: exam().id,
        orderBy: { scannedAt: 'desc' },
      }),
    );
    expect(page.data[0]).toMatchObject({
      versionCode: '101',
      issues: ['NOT_IN_ROSTER'],
    });
    await expect(sheets.list(OTHER, exam().id, {})).rejects.toMatchObject({
      code: 'NOT_OWNER',
    });
  });

  describe('upload (F22)', () => {
    it.todo(
      'bài DRAFT thì PAPER_EXAM_NOT_LOCKED; PUBLISHED thì PAPER_EXAM_PUBLISHED',
    );
    it.todo('ảnh sai định dạng hoặc quá 10 MB thì PAPER_SHEET_IMAGE_INVALID');
    it.todo('không thấy mốc góc thì PAPER_SHEET_UNREADABLE, không lưu ảnh');
    it.todo(
      'MSSV không có trong lớp thì NOT_IN_ROSTER; trùng phiếu khác thì DUPLICATE_STUDENT',
    );
    it.todo('câu một đáp án tô hai ô thì MULTIPLE_MARKS và chấm sai câu đó');
    it.todo('không có issue thì CONFIRMED và có kết quả theo mã đề');
  });

  describe('update (F22)', () => {
    it.todo('sửa MSSV, mã đề, ô tô thì tính lại issues và chấm lại');
    it.todo('REJECTED không tính điểm; ghi reviewedAt, reviewedBy');
  });
});
