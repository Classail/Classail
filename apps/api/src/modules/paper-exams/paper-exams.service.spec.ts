import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import * as ExcelJS from 'exceljs';
import {
  paperSheetQrPayload,
  type PaperRecognition,
} from '@classail/contracts';
import { PlansService } from '../platform-system/plans.service';
import type { UploadedSheetFile } from './paper-exams.dto';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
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

// Tách ảnh trang PDF được giả lập: spec này không dựng PDF thật.
jest.mock('./paper-exams.scan-pdf', () => ({ extractScannedPages: jest.fn() }));
const { extractScannedPages } = jest.requireMock('./paper-exams.scan-pdf') as {
  extractScannedPages: jest.Mock;
};

const NOW = new Date('2026-11-21T08:00:00.000Z');
const ORG_ID = '99999999-9999-4999-8999-999999999999';
const HA: AuthUser = {
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nguyen@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: ORG_ID,
  memberships: [{ orgId: ORG_ID, role: 'TEACHER' }],
};
const OTHER: AuthUser = {
  ...HA,
  kind: 'REGULAR',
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
  imagesPurgedAt: null,
  classroom: { name: 'CSC10004 · Nhóm 2', orgId: ORG_ID },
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

const VERSION_ID = '66666666-6666-4666-8666-666666666666';
const OTHER_EXAM = '88888888-8888-4888-8888-888888888888';
/** Bài 3 câu: một đáp án (đúng C), nhiều đáp án (đúng A, D), Đúng/Sai (đúng Sai); mã 101 giữ thứ tự gốc. */
const scanningExam = (patch: Partial<PaperExamWithVersions> = {}) =>
  exam({
    status: 'SCANNING',
    questions: [
      { text: 'Câu 1', options: ['A', 'B', 'C', 'D'], correctIndex: 2 },
      {
        type: 'MULTIPLE_CHOICE',
        text: 'Câu 2',
        options: ['A', 'B', 'C', 'D'],
        correctIndexes: [0, 3],
      },
      { type: 'TRUE_FALSE', text: 'Câu 3', correct: false },
    ],
    versions: [
      {
        id: VERSION_ID,
        examId: exam().id,
        code: '101',
        questionOrder: [0, 1, 2],
        optionOrders: [
          [0, 1, 2, 3],
          [0, 1, 2, 3],
          [0, 1],
        ],
      },
    ],
    ...patch,
  });
const recognition = (
  patch: Partial<PaperRecognition> = {},
): PaperRecognition => ({
  spec: 1,
  studentId: '20120001',
  versionCode: '101',
  qrPayload: null,
  marks: [[2], [0, 3], [1]],
  fill: [
    [0, 0, 0.9, 0, 0],
    [0.9, 0, 0, 0.9, 0],
    [0, 0.9, 0, 0, 0],
  ],
  confidence: 0.9,
  issues: [],
  ...patch,
});
const jpeg: UploadedSheetFile = {
  buffer: Buffer.from('anh'),
  mimetype: 'image/jpeg',
  size: 1000,
  originalname: 'phieu.jpg',
};
const sheetRow = (
  patch: Partial<PaperSheetWithExam> = {},
): PaperSheetWithExam => ({
  id: '77777777-7777-4777-8777-777777777777',
  examId: exam().id,
  versionId: VERSION_ID,
  studentId: '20120001',
  accountId: null,
  source: 'CAMERA',
  imagePath: `${exam().id}/a.jpg`,
  status: 'NEEDS_REVIEW',
  recognition: recognition() as never,
  marks: [[2], [0, 3], [1]],
  result: null,
  issues: ['NOT_IN_ROSTER'],
  scannedAt: NOW,
  reviewedAt: null,
  reviewedBy: null,
  clientUploadId: null,
  exam: scanningExam(),
  account: null,
  ...patch,
});

async function scanning(patch: Partial<PaperExamWithVersions> = {}) {
  const ctx = await setup();
  const e = scanningExam(patch);
  ctx.repo.findExamById.mockResolvedValue(e);
  ctx.repo.listRoster.mockResolvedValue([
    { accountId: 'sv-1', name: 'Trần Minh', studentId: '20120001' },
  ]);
  ctx.repo.findSheetsByStudentId.mockResolvedValue([]);
  ctx.repo.createSheet.mockImplementation(async (data) =>
    sheetRow({ ...data, exam: e } as never),
  );
  ctx.repo.updateSheet.mockImplementation(async (_id, data) =>
    sheetRow({ ...data, exam: e } as never),
  );
  return { ...ctx, exam: e, e };
}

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
    listSeatAssignments: jest.fn().mockResolvedValue([]),
    listSheets: jest.fn(),
    listAllSheets: jest.fn(),
    findSheetById: jest.fn(),
    findSheetByClientUploadId: jest.fn(),
    findSheetsByStudentId: jest.fn(),
    createSheet: jest.fn(),
    updateSheet: jest.fn(),
    updateSheetResults: jest.fn(),
    regradeExam: jest.fn(),
    deleteSheet: jest.fn(),
    listExamsToPurge: jest.fn().mockResolvedValue([]),
    listSheetImagePaths: jest.fn(),
    markImagesPurged: jest.fn(),
  } satisfies Record<keyof PaperExamsRepository, jest.Mock>;
  const recognizer = { recognize: jest.fn() };
  const images = {
    put: jest.fn().mockResolvedValue(`exam/anh.jpg`),
    signedUrl: jest
      .fn()
      .mockResolvedValue({ url: 'https://kho-anh/ky', expiresAt: NOW }),
    remove: jest.fn().mockResolvedValue(undefined),
  };
  const pdf = {
    renderExam: jest.fn().mockResolvedValue(Buffer.from('%PDF-exam')),
    renderSheets: jest.fn().mockResolvedValue(Buffer.from('%PDF-sheet')),
  };
  const events = { emit: jest.fn() };
  // Gói của chỗ chứa (RB-134): mặc định có đủ tính năng; test chặn đặt mockRejectedValue.
  const plans = {
    requireFeature: jest.fn().mockResolvedValue(undefined),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      { provide: EventEmitter2, useValue: events },
      PaperExamsService,
      PaperSheetsService,
      PaperExamsPolicy,
      { provide: PAPER_EXAMS_REPOSITORY, useValue: repo },
      { provide: PAPER_EXAM_PDF, useValue: pdf },
      { provide: SHEET_RECOGNIZER, useValue: recognizer },
      { provide: PAPER_SHEET_IMAGE_STORE, useValue: images },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: PlansService, useValue: plans },
    ],
  }).compile();
  return {
    exams: moduleRef.get(PaperExamsService),
    sheets: moduleRef.get(PaperSheetsService),
    repo,
    recognizer,
    images,
    pdf,
    events,
    plans,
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

    it('chủ bài đã mất vai trò Giảng viên vẫn mở được (RB-46, AC-73)', async () => {
      const { exams, repo } = await setup();
      repo.findExamById.mockResolvedValue(exam());
      const learner = {
        ...HA,
        memberships: [{ orgId: ORG_ID, role: 'LEARNER' as const }],
      };
      await expect(exams.get(learner, exam().id)).resolves.toMatchObject({
        id: exam().id,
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

  const mockClass = (patch = {}) => ({
    id: exam().classId,
    orgId: ORG_ID,
    ownerId: HA.id,
    name: 'CSC10004 · Nhóm 2',
    subjectId: null,
    semester: null,
    academicYear: null,
    liveForm: null,
    code: 'CLASS1',
    archivedAt: null,
    createdAt: NOW,
    ...patch,
  });

  const mockQuiz = (patch = {}) => ({
    id: exam().quizId,
    ownerId: HA.id,
    title: 'Kiểm tra giữa kỳ CSC10004',
    status: 'PUBLISHED' as const,
    questions: [
      {
        id: 'q1',
        quizId: exam().quizId,
        position: 0,
        type: 'SINGLE_CHOICE' as const,
        text: 'Câu 1',
        options: ['A', 'B', 'C', 'D'],
        correctIndex: 0,
        details: null,
      },
    ],
    ...patch,
  });

  describe('create (F21)', () => {
    it('chỉ chủ lớp, không xét vai trò trong tổ chức (RB-46)', async () => {
      const { plans, exams, repo } = await setup();
      repo.findClassById.mockResolvedValue(mockClass());
      repo.findQuizForPaper.mockResolvedValue(mockQuiz());

      // Không phải chủ lớp, là người học trong tổ chức của lớp
      const studentUser: AuthUser = {
        ...OTHER,
        kind: 'REGULAR',
        memberships: [{ orgId: ORG_ID, role: 'LEARNER' }],
      };
      await expect(
        exams.create(studentUser, {
          classId: mockClass().id,
          quizId: mockQuiz().id,
          layout: 'Q20',
          versionCount: 1,
          shuffleQuestions: false,
          shuffleOptions: false,
        }),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });

      // Không phải chủ lớp, là giảng viên
      repo.findClassById.mockResolvedValue(mockClass({ ownerId: OTHER.id }));
      await expect(
        exams.create(HA, {
          classId: mockClass().id,
          quizId: mockQuiz().id,
          layout: 'Q20',
          versionCount: 1,
          shuffleQuestions: false,
          shuffleOptions: false,
        }),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });

      // Gói của chỗ chứa lớp không có Kiểm tra giấy (RB-134)
      repo.findClassById.mockResolvedValue(mockClass({ ownerId: HA.id }));
      plans.requireFeature.mockRejectedValueOnce(
        new AppError('PLAN_FEATURE_REQUIRED', 'Cần gói Cá nhân Pro.'),
      );
      await expect(
        exams.create(HA, {
          classId: mockClass().id,
          quizId: mockQuiz().id,
          layout: 'Q20',
          versionCount: 1,
          shuffleQuestions: false,
          shuffleOptions: false,
        }),
      ).rejects.toMatchObject({ code: 'PLAN_FEATURE_REQUIRED' });
      expect(plans.requireFeature).toHaveBeenCalledWith(
        mockClass().orgId,
        'PAPER_EXAMS',
      );

      // Không phải chủ quiz
      repo.findClassById.mockResolvedValue(mockClass({ ownerId: HA.id }));
      repo.findQuizForPaper.mockResolvedValue(mockQuiz({ ownerId: OTHER.id }));
      await expect(
        exams.create(HA, {
          classId: mockClass().id,
          quizId: mockQuiz().id,
          layout: 'Q20',
          versionCount: 1,
          shuffleQuestions: false,
          shuffleOptions: false,
        }),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    });

    it('lớp lưu trữ thì CLASS_ARCHIVED; quiz chưa xuất bản thì QUIZ_NOT_PUBLISHED (RB-03)', async () => {
      const { exams, repo } = await setup();
      repo.findClassById.mockResolvedValue(mockClass({ archivedAt: NOW }));
      repo.findQuizForPaper.mockResolvedValue(mockQuiz());

      await expect(
        exams.create(HA, {
          classId: mockClass().id,
          quizId: mockQuiz().id,
          layout: 'Q20',
          versionCount: 1,
          shuffleQuestions: false,
          shuffleOptions: false,
        }),
      ).rejects.toMatchObject({ code: 'CLASS_ARCHIVED' });

      repo.findClassById.mockResolvedValue(mockClass());
      repo.findQuizForPaper.mockResolvedValue(mockQuiz({ status: 'DRAFT' }));

      await expect(
        exams.create(HA, {
          classId: mockClass().id,
          quizId: mockQuiz().id,
          layout: 'Q20',
          versionCount: 1,
          shuffleQuestions: false,
          shuffleOptions: false,
        }),
      ).rejects.toMatchObject({ code: 'QUIZ_NOT_PUBLISHED' });
    });

    it('loại câu không in được vào excluded, giữ thứ tự quiz (RB-47)', async () => {
      const { exams, repo } = await setup();
      repo.findClassById.mockResolvedValue(mockClass());
      repo.findQuizForPaper.mockResolvedValue(
        mockQuiz({
          questions: [
            {
              id: 'q1',
              quizId: exam().quizId,
              position: 0,
              type: 'SINGLE_CHOICE',
              text: 'Câu 1',
              options: ['A', 'B', 'C', 'D'],
              correctIndex: 0,
              details: null,
            },
            {
              id: 'q2',
              quizId: exam().quizId,
              position: 1,
              type: 'POLL',
              text: 'Khảo sát',
              options: ['X', 'Y'],
              correctIndex: null,
              details: null,
            },
            {
              id: 'q3',
              quizId: exam().quizId,
              position: 2,
              type: 'MULTIPLE_CHOICE',
              text: 'Câu 2',
              options: ['A', 'B', 'C', 'D'],
              correctIndex: null,
              details: { correctIndexes: [0, 1] },
            },
            {
              id: 'q4',
              quizId: exam().quizId,
              position: 3,
              type: 'FILL_IN',
              text: 'Điền từ',
              options: [],
              correctIndex: null,
              details: { acceptedAnswers: ['test'] },
            },
            {
              id: 'q5',
              quizId: exam().quizId,
              position: 4,
              type: 'TRUE_FALSE',
              text: 'Câu 3',
              options: [],
              correctIndex: null,
              details: { correct: true },
            },
          ],
        }),
      );
      repo.createExam.mockResolvedValue(exam());

      await exams.create(HA, {
        classId: mockClass().id,
        quizId: mockQuiz().id,
        layout: 'Q20',
        versionCount: 1,
        shuffleQuestions: false,
        shuffleOptions: false,
      });

      expect(repo.createExam).toHaveBeenCalledWith(
        expect.objectContaining({
          questions: expect.arrayContaining([
            expect.objectContaining({ text: 'Câu 1' }),
            expect.objectContaining({ text: 'Câu 2' }),
            expect.objectContaining({ text: 'Câu 3' }),
          ]),
          excluded: [
            { quizIndex: 1, type: 'POLL', text: 'Khảo sát' },
            { quizIndex: 3, type: 'FILL_IN', text: 'Điền từ' },
          ],
        }),
      );
    });

    it('không còn câu in được thì PAPER_EXAM_NO_QUESTIONS', async () => {
      const { exams, repo } = await setup();
      repo.findClassById.mockResolvedValue(mockClass());
      repo.findQuizForPaper.mockResolvedValue(
        mockQuiz({
          questions: [
            {
              id: 'q1',
              quizId: exam().quizId,
              position: 0,
              type: 'POLL',
              text: 'Khảo sát',
              options: ['A', 'B'],
              correctIndex: null,
              details: null,
            },
          ],
        }),
      );

      await expect(
        exams.create(HA, {
          classId: mockClass().id,
          quizId: mockQuiz().id,
          layout: 'Q20',
          versionCount: 1,
          shuffleQuestions: false,
          shuffleOptions: false,
        }),
      ).rejects.toMatchObject({ code: 'PAPER_EXAM_NO_QUESTIONS' });
    });

    describe('câu có ảnh (SCRUM-178, TC-17)', () => {
      const ref = {
        imageId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        alt: 'Cây AVL',
      };
      const choice = (text: string, media: unknown = null) => ({
        ...mockQuiz().questions[0],
        text,
        media,
      });
      const withImages = [
        choice('Câu có ảnh', { image: ref }),
        {
          ...choice('Lựa chọn có ảnh', {
            optionImages: [null, null, ref, null],
          }),
          options: ['A', 'B', '', 'D'],
        },
      ];
      const dto = {
        classId: mockClass().id,
        quizId: mockQuiz().id,
        layout: 'Q20' as const,
        versionCount: 1,
        shuffleQuestions: false,
        shuffleOptions: false,
      };

      it('vào excluded như câu không in được, bản chụp không có ảnh', async () => {
        const { exams, repo } = await setup();
        repo.findClassById.mockResolvedValue(mockClass());
        repo.findQuizForPaper.mockResolvedValue(
          mockQuiz({
            questions: [choice('Câu chữ'), ...withImages, choice('Câu cuối')],
          }),
        );
        repo.createExam.mockResolvedValue(exam());

        await exams.create(HA, dto);
        const { questions, excluded, versions } =
          repo.createExam.mock.calls[0][0];
        expect(questions).toEqual([
          { text: 'Câu chữ', options: ['A', 'B', 'C', 'D'], correctIndex: 0 },
          { text: 'Câu cuối', options: ['A', 'B', 'C', 'D'], correctIndex: 0 },
        ]);
        expect(excluded).toEqual([
          { quizIndex: 1, type: 'SINGLE_CHOICE', text: 'Câu có ảnh' },
          { quizIndex: 2, type: 'SINGLE_CHOICE', text: 'Lựa chọn có ảnh' },
        ]);
        expect(versions[0].questionOrder).toEqual([0, 1]);
      });

      it('chỉ còn câu có ảnh thì PAPER_EXAM_NO_QUESTIONS nói đúng nguyên nhân', async () => {
        const { exams, repo } = await setup();
        repo.findClassById.mockResolvedValue(mockClass());
        repo.findQuizForPaper.mockResolvedValue(
          mockQuiz({ questions: withImages }),
        );
        await expect(exams.create(HA, dto)).rejects.toMatchObject({
          code: 'PAPER_EXAM_NO_QUESTIONS',
          message: expect.stringContaining('có ảnh'),
        });

        // Không câu nào bị loại vì ảnh thì thông báo không nhắc tới ảnh.
        repo.findQuizForPaper.mockResolvedValue(
          mockQuiz({
            questions: [
              { ...choice('Khảo sát', { image: ref }), type: 'POLL' },
            ],
          }),
        );
        await expect(exams.create(HA, dto)).rejects.toMatchObject({
          code: 'PAPER_EXAM_NO_QUESTIONS',
          message: expect.not.stringContaining('có ảnh'),
        });
        expect(repo.createExam).not.toHaveBeenCalled();
      });
    });

    it('quá sức chứa bố cục thì PAPER_EXAM_TOO_MANY_QUESTIONS', async () => {
      const { exams, repo } = await setup();
      repo.findClassById.mockResolvedValue(mockClass());
      const questions21 = Array.from({ length: 21 }, (_, i) => ({
        id: `q${i}`,
        quizId: exam().quizId,
        position: i,
        type: 'SINGLE_CHOICE' as const,
        text: `Câu ${i + 1}`,
        options: ['A', 'B', 'C', 'D'],
        correctIndex: 0,
        details: null,
      }));
      repo.findQuizForPaper.mockResolvedValue(
        mockQuiz({ questions: questions21 }),
      );

      await expect(
        exams.create(HA, {
          classId: mockClass().id,
          quizId: mockQuiz().id,
          layout: 'Q20',
          versionCount: 1,
          shuffleQuestions: false,
          shuffleOptions: false,
        }),
      ).rejects.toMatchObject({ code: 'PAPER_EXAM_TOO_MANY_QUESTIONS' });
    });

    it('tên mặc định là tên quiz; trạng thái DRAFT', async () => {
      const { exams, repo } = await setup();
      repo.findClassById.mockResolvedValue(mockClass());
      repo.findQuizForPaper.mockResolvedValue(mockQuiz());
      repo.createExam.mockResolvedValue(exam());

      await exams.create(HA, {
        classId: mockClass().id,
        quizId: mockQuiz().id,
        layout: 'Q20',
        versionCount: 1,
        shuffleQuestions: false,
        shuffleOptions: false,
      });

      expect(repo.createExam).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Kiểm tra giữa kỳ CSC10004',
          layout: 'Q20',
          versionCount: 1,
        }),
      );
    });
  });

  describe('buildVersions (F21)', () => {
    const q1 = {
      text: 'Câu 1',
      options: ['A', 'B', 'C', 'D'] as [string, string, string, string],
      correctIndex: 0,
    };
    const q2 = {
      type: 'TRUE_FALSE' as const,
      text: 'Câu 2',
      correct: true,
    };
    const q3 = {
      type: 'MULTIPLE_CHOICE' as const,
      text: 'Câu 3',
      options: ['A', 'B', 'C', 'D'] as [string, string, string, string],
      correctIndexes: [0, 2],
    };

    it('mã đề 101, 102… theo thứ tự', async () => {
      const { exams } = await setup();
      const versions = exams.buildVersions([q1], 3, false, false);
      expect(versions.map((v) => v.code)).toEqual(['101', '102', '103']);
    });

    it('không trộn thì giữ thứ tự gốc', async () => {
      const { exams } = await setup();
      const versions = exams.buildVersions([q1, q2, q3], 2, false, false);
      expect(versions[0]).toEqual({
        code: '101',
        questionOrder: [0, 1, 2],
        optionOrders: [
          [0, 1, 2, 3],
          [0, 1],
          [0, 1, 2, 3],
        ],
      });
      expect(versions[1].questionOrder).toEqual([0, 1, 2]);
    });

    it('mỗi mã đề là hoán vị đủ câu; lựa chọn của mỗi câu là hoán vị đủ lựa chọn', async () => {
      const { exams } = await setup();
      const versions = exams.buildVersions([q1, q2, q3], 2, true, true);
      for (const v of versions) {
        expect([...v.questionOrder].sort()).toEqual([0, 1, 2]);
        v.questionOrder.forEach((qIdx, p) => {
          if (qIdx === 0 || qIdx === 2) {
            expect([...v.optionOrders[p]].sort()).toEqual([0, 1, 2, 3]);
          } else if (qIdx === 1) {
            expect(v.optionOrders[p]).toEqual([0, 1]);
          }
        });
      }
    });

    it('TRUE_FALSE không trộn lựa chọn', async () => {
      const { exams } = await setup();
      const versions = exams.buildVersions([q2], 4, true, true);
      versions.forEach((v) => {
        expect(v.optionOrders[0]).toEqual([0, 1]);
      });
    });
  });

  describe('update, lock, remove, pdf (F21)', () => {
    it('đổi bố cục, số mã đề sau khi chốt thì PAPER_EXAM_LOCKED (RB-48)', async () => {
      const { exams, repo } = await setup();
      repo.findExamById.mockResolvedValue(exam({ status: 'SCANNING' }));

      await expect(
        exams.update(HA, exam().id, { layout: 'Q40' }),
      ).rejects.toMatchObject({ code: 'PAPER_EXAM_LOCKED' });

      await expect(
        exams.update(HA, exam().id, { versionCount: 2 }),
      ).rejects.toMatchObject({ code: 'PAPER_EXAM_LOCKED' });

      // Đổi tên thì được khi đang SCANNING
      repo.updateExam.mockResolvedValue(
        exam({ status: 'SCANNING', title: 'Tên mới' }),
      );
      const updated = await exams.update(HA, exam().id, { title: 'Tên mới' });
      expect(updated.title).toBe('Tên mới');

      // Đã PUBLISHED thì không đổi được kể cả tên
      repo.findExamById.mockResolvedValue(exam({ status: 'PUBLISHED' }));
      await expect(
        exams.update(HA, exam().id, { title: 'Tên mới hơn' }),
      ).rejects.toMatchObject({ code: 'PAPER_EXAM_PUBLISHED' });
    });

    it('lock chuyển DRAFT sang SCANNING theo giờ máy chủ; gọi lặp cùng kết quả', async () => {
      const { exams, repo } = await setup();
      repo.findExamById.mockResolvedValue(exam({ status: 'DRAFT' }));
      repo.updateExam.mockResolvedValue(
        exam({ status: 'SCANNING', lockedAt: NOW }),
      );

      const locked = await exams.lock(HA, exam().id);
      expect(repo.updateExam).toHaveBeenCalledWith(exam().id, {
        status: 'SCANNING',
        lockedAt: NOW,
      });
      expect(locked.status).toBe('SCANNING');

      // Gọi lặp khi đã SCANNING trả cùng kết quả, không ghi lại
      repo.findExamById.mockResolvedValue(
        exam({ status: 'SCANNING', lockedAt: NOW }),
      );
      repo.updateExam.mockClear();
      const lockedAgain = await exams.lock(HA, exam().id);
      expect(repo.updateExam).not.toHaveBeenCalled();
      expect(lockedAgain.status).toBe('SCANNING');
    });

    it('xoá bài đã có phiếu thì PAPER_EXAM_LOCKED', async () => {
      const { exams, repo } = await setup();
      repo.findExamById.mockResolvedValue(
        exam({ _count: { sheets: 1, versions: 1 } }),
      );

      await expect(exams.remove(HA, exam().id)).rejects.toMatchObject({
        code: 'PAPER_EXAM_LOCKED',
      });

      repo.findExamById.mockResolvedValue(
        exam({ _count: { sheets: 0, versions: 1 } }),
      );
      await exams.remove(HA, exam().id);
      expect(repo.deleteExam).toHaveBeenCalledWith(exam().id);
    });

    it('pdf kind=exam thiếu mã đề thì VALIDATION_FAILED', async () => {
      const { exams, repo, pdf } = await setup();
      repo.findExamById.mockResolvedValue(exam());

      await expect(
        exams.pdf(HA, exam().id, { kind: 'exam' }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });

      await expect(
        exams.pdf(HA, exam().id, { kind: 'exam', version: '999' }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });

      const examPdf = await exams.pdf(HA, exam().id, {
        kind: 'exam',
        version: '101',
      });
      expect(pdf.renderExam).toHaveBeenCalled();
      expect(examPdf).toEqual(Buffer.from('%PDF-exam'));

      const sheetPdf = await exams.pdf(HA, exam().id, { kind: 'sheet' });
      expect(pdf.renderSheets).toHaveBeenCalledWith(expect.anything(), null);
      expect(sheetPdf).toEqual(Buffer.from('%PDF-sheet'));

      repo.listRoster.mockResolvedValue([
        { accountId: 'acc1', name: 'Nguyễn Văn A', studentId: '20120001' },
      ]);
      const rosterPdf = await exams.pdf(HA, exam().id, {
        kind: 'roster-sheets',
      });
      expect(repo.listRoster).toHaveBeenCalledWith(exam().classId);
      expect(pdf.renderSheets).toHaveBeenCalledWith(
        expect.anything(),
        expect.arrayContaining([
          expect.objectContaining({ studentId: '20120001' }),
        ]),
      );
      expect(rosterPdf).toEqual(Buffer.from('%PDF-sheet'));
    });

    it('roster-sheets của bài gắn buổi thi ghi phòng, ghế, mã đề và xếp theo chỗ', async () => {
      const { exams, repo, pdf } = await setup();
      repo.findExamById.mockResolvedValue(exam());
      repo.listRoster.mockResolvedValue([
        { accountId: 'acc-a', name: 'Nguyễn Văn An', studentId: '23120001' },
        { accountId: 'acc-b', name: 'Lê Thị Bình', studentId: '23120002' },
        { accountId: 'acc-c', name: 'Trần Văn Cường', studentId: '23120003' },
      ]);
      // Hàng A: ghế, lối đi, ghế; hàng B: hai ghế, ghế cuối đặt nhãn riêng
      const layout = {
        rows: 2,
        cols: 3,
        cells: ['SEAT', 'AISLE', 'SEAT', 'SEAT', 'SEAT', 'SEAT'],
        labels: [null, null, null, null, null, 'VIP'],
        board: 'TOP',
      };
      repo.listSeatAssignments.mockResolvedValue([
        {
          accountId: 'acc-c',
          seatingId: 's1',
          roomName: 'E201',
          layout,
          seatIndex: 2,
          versionCode: '101',
        },
        {
          accountId: 'acc-a',
          seatingId: 's1',
          roomName: 'E201',
          layout,
          seatIndex: 5,
          versionCode: '102',
        },
      ]);

      await exams.pdf(HA, exam().id, { kind: 'roster-sheets' });

      expect(repo.listSeatAssignments).toHaveBeenCalledWith(exam().id);
      const students = pdf.renderSheets.mock.calls.at(-1)?.[1];
      expect(students).toEqual([
        expect.objectContaining({
          accountId: 'acc-c',
          room: 'E201',
          seat: 'A2',
          versionCode: '101',
        }),
        expect.objectContaining({
          accountId: 'acc-a',
          room: 'E201',
          seat: 'VIP',
          versionCode: '102',
        }),
        { accountId: 'acc-b', name: 'Lê Thị Bình', studentId: '23120002' },
      ]);
    });
  });

  describe('updateAnswerKey, results, publish (F23)', () => {
    it('bài chưa chốt đề thì PAPER_EXAM_NOT_LOCKED; đã công bố thì PAPER_EXAM_PUBLISHED', async () => {
      const { exams, repo } = await setup();
      repo.findExamById.mockResolvedValueOnce(exam({ status: 'DRAFT' }));
      await expect(
        exams.updateAnswerKey(HA, exam().id, 0, { correctIndex: 1 }),
      ).rejects.toMatchObject({ code: 'PAPER_EXAM_NOT_LOCKED' });

      repo.findExamById.mockResolvedValueOnce(exam({ status: 'PUBLISHED' }));
      await expect(
        exams.updateAnswerKey(HA, exam().id, 0, { correctIndex: 1 }),
      ).rejects.toMatchObject({ code: 'PAPER_EXAM_PUBLISHED' });
    });

    it('index ngoài khoảng thì NOT_FOUND; trường không đúng dạng câu thì VALIDATION_FAILED', async () => {
      const { exams } = await scanning();
      await expect(
        exams.updateAnswerKey(HA, exam().id, -1, { correctIndex: 1 }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(
        exams.updateAnswerKey(HA, exam().id, 99, { correctIndex: 1 }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });

      // Câu 0 là SINGLE_CHOICE: truyền thiếu correctIndex hoặc truyền ngoài khoảng
      await expect(
        exams.updateAnswerKey(HA, exam().id, 0, { correctIndexes: [0, 1] }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      await expect(
        exams.updateAnswerKey(HA, exam().id, 0, { correctIndex: 5 }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });

      // Câu 1 là MULTIPLE_CHOICE: truyền thiếu correctIndexes hoặc rỗng
      await expect(
        exams.updateAnswerKey(HA, exam().id, 1, { correctIndex: 0 }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      await expect(
        exams.updateAnswerKey(HA, exam().id, 1, { correctIndexes: [] }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });

      // Câu 2 là TRUE_FALSE: truyền không phải boolean
      await expect(
        exams.updateAnswerKey(HA, exam().id, 2, { correctIndex: 0 }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    });

    it('sửa đáp án chấm lại mọi phiếu trong một giao dịch, ô tô đọc trong giao dịch (RB-52)', async () => {
      const { exams, repo } = await scanning();
      const graded: unknown[] = [];
      repo.regradeExam.mockImplementation(async (_id, questions, grade) => {
        // Ô tô đọc ngay trong giao dịch: câu 0 chọn 2 (C), lúc đầu correctIndex là 2 -> đúng.
        graded.push(
          grade({
            marks: [[2], [0, 3], [1]],
            version: scanningExam().versions[0],
          }),
        );
        // Phiếu chưa có mã đề thì chưa chấm.
        graded.push(grade({ marks: [[2]], version: null }));
        return scanningExam({ questions: questions as never });
      });

      // Đổi đáp án câu 0 từ 2 (C) sang 0 (A)
      const detail = await exams.updateAnswerKey(HA, exam().id, 0, {
        correctIndex: 0,
      });

      expect(repo.regradeExam).toHaveBeenCalledWith(
        exam().id,
        expect.arrayContaining([expect.objectContaining({ correctIndex: 0 })]),
        expect.any(Function),
      );
      // Phiếu chọn C giờ thành sai ở câu 0 -> correctCount = 2 (câu 1 và 2 vẫn đúng)
      expect(graded[0]).toMatchObject({
        correctCount: 2,
        wrongCount: 1,
        blankCount: 0,
      });
      expect(graded[1]).toBeNull();
      // Không còn hai lệnh ghi tách rời (đáp án mới mà phiếu chưa chấm lại, hay ngược lại).
      expect(repo.updateExam).not.toHaveBeenCalled();
      expect(repo.updateSheetResults).not.toHaveBeenCalled();
      expect(repo.listAllSheets).not.toHaveBeenCalled();
      expect(detail.questions[0]).toMatchObject({ correctIndex: 0 });
    });

    it('kết quả chỉ tính phiếu CONFIRMED; missingStudents là sinh viên chưa có phiếu; thống kê câu và lựa chọn', async () => {
      const { exams, repo } = await scanning();
      const s1 = sheetRow({
        id: 's1',
        status: 'CONFIRMED',
        studentId: '20120001',
        accountId: 'sv-1',
        account: { name: 'Trần Minh' },
        marks: [[2], [0, 3], [1]], // Đúng cả 3 câu
        result: {
          questionCount: 3,
          correctCount: 3,
          wrongCount: 0,
          blankCount: 0,
          score: 300,
          accuracy: 1,
          grade10: 10,
        } as never,
      });
      const s2 = sheetRow({
        id: 's2',
        status: 'NEEDS_REVIEW',
        studentId: '20120002',
        accountId: 'sv-2',
        account: { name: 'Lê Hoa' },
        marks: [[0], [0], [0]],
        result: null,
      });
      repo.listAllSheets.mockResolvedValue([s1, s2]);
      repo.listRoster.mockResolvedValue([
        { accountId: 'sv-1', name: 'Trần Minh', studentId: '20120001' },
        { accountId: 'sv-2', name: 'Lê Hoa', studentId: '20120002' },
      ]);

      const res = await exams.results(HA, exam().id);

      expect(res.sheetCount).toBe(2);
      expect(res.confirmedCount).toBe(1);
      expect(res.averageGrade10).toBe(10);
      expect(res.averageAccuracy).toBe(1);
      expect(res.rows).toHaveLength(1);
      expect(res.rows[0].studentId).toBe('20120001');
      expect(res.rows[0].duplicate).toBe(false);

      // missingStudents chứa sv-2 (chưa có phiếu CONFIRMED)
      expect(res.missingStudents).toEqual([
        { accountId: 'sv-2', name: 'Lê Hoa', studentId: '20120002' },
      ]);

      // Thống kê câu hỏi
      expect(res.questions).toHaveLength(3);
      expect(res.questions[0]).toMatchObject({
        index: 0,
        answeredCount: 1,
        correctCount: 1,
        accuracy: 1,
        optionCounts: [0, 0, 1, 0], // chọn phương án 2 (C)
        mostChosenWrong: null,
      });
    });

    it('results phát hiện trùng MSSV và đánh dấu duplicate: true (G6)', async () => {
      const { exams, repo } = await scanning();
      const s1 = sheetRow({
        id: 's1',
        status: 'CONFIRMED',
        studentId: '20120001',
        accountId: 'sv-1',
        result: { grade10: 8, accuracy: 0.8 } as never,
      });
      const s2 = sheetRow({
        id: 's2',
        status: 'CONFIRMED',
        studentId: '20120001',
        accountId: 'sv-1',
        result: { grade10: 9, accuracy: 0.9 } as never,
      });
      repo.listAllSheets.mockResolvedValue([s1, s2]);
      repo.listRoster.mockResolvedValue([
        { accountId: 'sv-1', name: 'Trần Minh', studentId: '20120001' },
      ]);

      const res = await exams.results(HA, exam().id);
      expect(res.rows).toHaveLength(2);
      expect(res.rows[0].duplicate).toBe(true);
      expect(res.rows[1].duplicate).toBe(true);
    });

    it('xuất Excel kết quả đủ cột, MSSV kiểu chữ giữ số 0 đầu', async () => {
      const { exams, repo } = await scanning();
      const s1 = sheetRow({
        id: 's1',
        status: 'CONFIRMED',
        studentId: '08120001',
        accountId: 'sv-1',
        account: { name: 'Nguyễn Văn A' },
        result: { correctCount: 3, grade10: 10 } as never,
      });
      repo.listAllSheets.mockResolvedValue([s1]);
      repo.listRoster.mockResolvedValue([]);

      const buffer = await exams.exportResults(HA, exam().id);
      expect(Buffer.isBuffer(buffer)).toBe(true);

      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
      const sheet = workbook.getWorksheet('Kết quả');
      expect(sheet).toBeDefined();
      expect(sheet?.getColumn(1).numFmt).toBe('@');
      expect(sheet?.getRow(1).values).toEqual(
        expect.arrayContaining([
          'MSSV',
          'Họ tên',
          'Mã đề',
          'Số câu đúng',
          'Điểm (thang 10)',
        ]),
      );
      const row2 = sheet?.getRow(2);
      expect(row2?.getCell(1).value).toBe('08120001');
      expect(row2?.getCell(2).value).toBe('Nguyễn Văn A');
    });

    it('công bố: chưa có phiếu CONFIRMED thì PAPER_SHEETS_NEED_REVIEW (G15)', async () => {
      const { exams, repo } = await scanning();
      repo.listAllSheets.mockResolvedValue([sheetRow({ status: 'REJECTED' })]);
      await expect(exams.publish(HA, exam().id)).rejects.toMatchObject({
        code: 'PAPER_SHEETS_NEED_REVIEW',
      });
    });

    it('còn phiếu NEEDS_REVIEW thì không công bố được (PAPER_SHEETS_NEED_REVIEW)', async () => {
      const { exams, repo } = await scanning();
      repo.listAllSheets.mockResolvedValue([
        sheetRow({ id: 's1', status: 'CONFIRMED' }),
        sheetRow({ id: 's2', status: 'NEEDS_REVIEW' }),
      ]);
      await expect(exams.publish(HA, exam().id)).rejects.toMatchObject({
        code: 'PAPER_SHEETS_NEED_REVIEW',
        fieldErrors: [{ field: 's2' }],
      });
    });

    it('còn hai phiếu không bị loại cùng MSSV thì chặn công bố (G6)', async () => {
      const { exams, repo } = await scanning();
      repo.listAllSheets.mockResolvedValue([
        sheetRow({ id: 's1', status: 'CONFIRMED', studentId: '20120001' }),
        sheetRow({ id: 's2', status: 'CONFIRMED', studentId: '20120001' }),
      ]);
      await expect(exams.publish(HA, exam().id)).rejects.toMatchObject({
        code: 'PAPER_SHEETS_NEED_REVIEW',
      });
    });

    it('công bố chuyển sang PUBLISHED, gọi lặp cùng kết quả', async () => {
      const { exams, repo, events } = await scanning();
      const s1 = sheetRow({
        id: 's1',
        status: 'CONFIRMED',
        accountId: 'sv-1',
        studentId: '20120001',
      });
      repo.listAllSheets.mockResolvedValue([s1]);

      const res = await exams.publish(HA, exam().id);
      expect(res).toEqual({
        publishedAt: NOW.toISOString(),
        gradedCount: 1,
      });
      expect(repo.updateExam).toHaveBeenCalledWith(exam().id, {
        status: 'PUBLISHED',
        publishedAt: NOW,
      });

      // Gọi lặp lại khi đã PUBLISHED
      repo.findExamById.mockResolvedValue(
        scanningExam({ status: 'PUBLISHED', publishedAt: NOW }),
      );
      const res2 = await exams.publish(HA, exam().id);
      expect(res2).toEqual({
        publishedAt: NOW.toISOString(),
        gradedCount: 1,
      });
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'paper_exam.publish',
        targetId: exam().id,
        orgId: ORG_ID,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });
  });
});

describe('PaperSheetsService', () => {
  it('list chỉ cho chủ bài, mới quét trước (mẫu đã làm)', async () => {
    const { sheets, repo } = await scanning();
    repo.listSheets.mockResolvedValue({ items: [sheetRow()], total: 1 });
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
    await expect(
      sheets.list({ ...HA, suspendedOrgIds: [ORG_ID] }, exam().id, {}),
    ).rejects.toMatchObject({ code: 'ORG_SUSPENDED' });
  });

  describe('upload', () => {
    it('bài chưa chốt đề thì PAPER_EXAM_NOT_LOCKED; đã công bố thì PAPER_EXAM_PUBLISHED', async () => {
      const { sheets, repo } = await setup();
      repo.findExamById.mockResolvedValueOnce(exam({ status: 'DRAFT' }));
      await expect(
        sheets.upload(HA, exam().id, jpeg, { source: 'CAMERA' }),
      ).rejects.toMatchObject({
        code: 'PAPER_EXAM_NOT_LOCKED',
      });
      repo.findExamById.mockResolvedValueOnce(exam({ status: 'PUBLISHED' }));
      await expect(
        sheets.upload(HA, exam().id, jpeg, { source: 'CAMERA' }),
      ).rejects.toMatchObject({
        code: 'PAPER_EXAM_PUBLISHED',
      });
    });

    it('gửi lại cùng clientUploadId thì trả phiếu đã có, không nhận dạng hay lưu ảnh lần nữa (RB-73)', async () => {
      const { sheets, repo, recognizer, images } = await scanning();
      const clientUploadId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
      repo.findSheetByClientUploadId.mockResolvedValue(
        sheetRow({ clientUploadId }),
      );
      const view = await sheets.upload(HA, exam().id, jpeg, {
        source: 'CAMERA',
        clientUploadId,
      });
      expect(view.id).toBe(sheetRow().id);
      expect(repo.findSheetByClientUploadId).toHaveBeenCalledWith(
        exam().id,
        clientUploadId,
      );
      expect(recognizer.recognize).not.toHaveBeenCalled();
      expect(images.put).not.toHaveBeenCalled();
      expect(repo.createSheet).not.toHaveBeenCalled();
    });

    it('hai lần gửi cùng mã chạy song song: lần thua xoá ảnh vừa lưu và trả phiếu của lần thắng', async () => {
      const { sheets, repo, recognizer, images } = await scanning();
      const clientUploadId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
      recognizer.recognize.mockResolvedValue(recognition());
      repo.findSheetByClientUploadId
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(sheetRow({ clientUploadId }));
      repo.createSheet.mockRejectedValueOnce(
        Object.assign(new Error('Unique constraint'), { code: 'P2002' }),
      );
      const view = await sheets.upload(HA, exam().id, jpeg, {
        source: 'CAMERA',
        clientUploadId,
      });
      expect(view.id).toBe(sheetRow().id);
      expect(images.remove).toHaveBeenCalledWith(['exam/anh.jpg']);
    });

    it('lỗi khác khi lưu phiếu vẫn ném ra, không nuốt lỗi', async () => {
      const { sheets, repo, recognizer } = await scanning();
      recognizer.recognize.mockResolvedValue(recognition());
      repo.createSheet.mockRejectedValueOnce(new Error('mất kết nối'));
      await expect(
        sheets.upload(HA, exam().id, jpeg, {
          source: 'CAMERA',
          clientUploadId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        }),
      ).rejects.toThrow('mất kết nối');
    });

    it('ảnh không phải JPEG, PNG hoặc quá 10 MB thì PAPER_SHEET_IMAGE_INVALID, không nhận dạng', async () => {
      const { sheets, recognizer } = await scanning();
      for (const file of [
        undefined,
        { ...jpeg, mimetype: 'image/gif' },
        { ...jpeg, size: 11 * 1024 * 1024 },
      ])
        await expect(
          sheets.upload(HA, exam().id, file, { source: 'UPLOAD' }),
        ).rejects.toMatchObject({
          code: 'PAPER_SHEET_IMAGE_INVALID',
        });
      expect(recognizer.recognize).not.toHaveBeenCalled();
    });

    it('phiếu rõ, MSSV trong lớp: CONFIRMED, chấm theo mã đề, lưu ảnh', async () => {
      const { sheets, repo, recognizer, images } = await scanning();
      recognizer.recognize.mockResolvedValue(recognition());
      const view = await sheets.upload(HA, exam().id, jpeg, {
        source: 'CAMERA',
      });
      expect(recognizer.recognize).toHaveBeenCalledWith(jpeg.buffer, 'Q20', 3);
      expect(images.put).toHaveBeenCalledWith(exam().id, jpeg.buffer);
      expect(repo.createSheet).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'CONFIRMED',
          accountId: 'sv-1',
          versionId: VERSION_ID,
          issues: [],
          scannedAt: NOW,
        }),
      );
      expect(view.result).toMatchObject({ correctCount: 3, grade10: 10 });
    });

    it('MSSV ngoài lớp và trùng phiếu khác: NEEDS_REVIEW kèm NOT_IN_ROSTER, DUPLICATE_STUDENT (RB-49)', async () => {
      const { sheets, repo, recognizer } = await scanning();
      recognizer.recognize.mockResolvedValue(
        recognition({ studentId: '20129999' }),
      );
      repo.findSheetsByStudentId.mockResolvedValue([sheetRow()]);
      const view = await sheets.upload(HA, exam().id, jpeg, {
        source: 'CAMERA',
      });
      expect(view.status).toBe('NEEDS_REVIEW');
      expect(view.issues).toEqual(
        expect.arrayContaining(['NOT_IN_ROSTER', 'DUPLICATE_STUDENT']),
      );
    });

    it('câu một đáp án tô hai ô: MULTIPLE_MARKS, chấm sai; ô thừa ngoài 2 ô của Đúng/Sai bị bỏ (RB-50)', async () => {
      const { sheets, recognizer } = await scanning();
      recognizer.recognize.mockResolvedValue(
        recognition({
          marks: [
            [1, 2],
            [0, 3],
            [1, 3],
          ],
        }),
      );
      const view = await sheets.upload(HA, exam().id, jpeg, {
        source: 'CAMERA',
      });
      expect(view.issues).toContain('MULTIPLE_MARKS');
      expect(view.result).toMatchObject({ correctCount: 2, wrongCount: 1 });
    });

    it('ô mờ trong các ô có nghĩa: LOW_CONFIDENCE', async () => {
      const { sheets, recognizer } = await scanning();
      recognizer.recognize.mockResolvedValue(
        recognition({
          fill: [
            [0, 0.3, 0.9, 0, 0],
            [0.9, 0, 0, 0.9, 0],
            [0, 0.9, 0, 0, 0.35],
          ],
        }),
      );
      const view = await sheets.upload(HA, exam().id, jpeg, {
        source: 'CAMERA',
      });
      expect(view.issues).toEqual(['LOW_CONFIDENCE']);
    });

    it('bài một mã đề, vùng mã đề trống: dùng mã duy nhất; QR in sẵn MSSV bù cho vùng MSSV không đọc được', async () => {
      const { sheets, recognizer } = await scanning();
      recognizer.recognize.mockResolvedValue(
        recognition({
          studentId: null,
          versionCode: null,
          issues: ['STUDENT_ID_UNREADABLE', 'VERSION_UNREADABLE'],
          qrPayload: paperSheetQrPayload(exam().id, '20120001'),
        }),
      );
      const view = await sheets.upload(HA, exam().id, jpeg, {
        source: 'CAMERA',
      });
      expect(view).toMatchObject({
        status: 'CONFIRMED',
        studentId: '20120001',
        versionCode: '101',
      });
    });

    it('QR của bài khác: WRONG_EXAM', async () => {
      const { sheets, recognizer } = await scanning();
      recognizer.recognize.mockResolvedValue(
        recognition({ qrPayload: paperSheetQrPayload(OTHER_EXAM) }),
      );
      const view = await sheets.upload(HA, exam().id, jpeg, {
        source: 'CAMERA',
      });
      expect(view.issues).toContain('WRONG_EXAM');
    });

    it('mã đề không thuộc bài: VERSION_UNREADABLE, chưa chấm', async () => {
      const { sheets, recognizer } = await scanning();
      recognizer.recognize.mockResolvedValue(
        recognition({ versionCode: '109' }),
      );
      const view = await sheets.upload(HA, exam().id, jpeg, {
        source: 'CAMERA',
      });
      expect(view.issues).toContain('VERSION_UNREADABLE');
      expect(view.result).toBeNull();
    });
  });

  describe('uploadPdf', () => {
    const pdf: UploadedSheetFile = {
      buffer: Buffer.from('%PDF-1.4 phieu'),
      mimetype: 'application/pdf',
      size: 100,
      originalname: 'phieu.pdf',
    };
    const UUID =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/;

    it('trang lỗi khi lưu ghi lỗi vào kết quả trang đó, trang còn lại vẫn lưu; gửi lại cùng tệp không tạo phiếu trùng', async () => {
      const { sheets, repo, recognizer, images } = await scanning();
      extractScannedPages.mockResolvedValue([
        Buffer.from('trang-1'),
        Buffer.from('trang-2'),
      ]);
      recognizer.recognize.mockResolvedValue(recognition());
      repo.findSheetByClientUploadId.mockResolvedValue(null);
      repo.createSheet.mockRejectedValueOnce(new Error('mất kết nối'));

      const first = await sheets.uploadPdf(HA, exam().id, pdf);
      expect(first).toHaveLength(2);
      expect(first[0]).toMatchObject({
        page: 1,
        sheet: null,
        error: { code: 'INTERNAL_ERROR' },
      });
      expect(first[1]).toMatchObject({ page: 2, error: null });
      expect(first[1].sheet?.id).toBe(sheetRow().id);
      // Ảnh của trang không lưu được bị xoá khỏi kho.
      expect(images.remove).toHaveBeenCalledWith(['exam/anh.jpg']);
      const id1 = repo.createSheet.mock.calls[0][0].clientUploadId as string;
      const id2 = repo.createSheet.mock.calls[1][0].clientUploadId as string;
      expect(id1).toMatch(UUID);
      expect(id2).toMatch(UUID);
      expect(id1).not.toBe(id2);

      // Gửi lại cùng tệp: trang 2 đã có phiếu (cùng mã) thì trả lại, không nhận dạng; trang 1 làm lại với cùng mã.
      repo.findSheetByClientUploadId.mockImplementation(async (_e, id) =>
        id === id2 ? sheetRow({ clientUploadId: id2 }) : null,
      );
      recognizer.recognize.mockClear();
      const again = await sheets.uploadPdf(HA, exam().id, pdf);
      expect(recognizer.recognize).toHaveBeenCalledTimes(1);
      expect(again[0]).toMatchObject({ page: 1, error: null });
      expect(again[1]).toMatchObject({ page: 2, error: null });
      expect(repo.createSheet).toHaveBeenCalledTimes(3);
      expect(repo.createSheet.mock.calls[2][0].clientUploadId).toBe(id1);
    });

    it('lỗi kho ảnh (AppError) ở một trang giữ mã lỗi; trang không đọc được vẫn tạo phiếu NEEDS_REVIEW', async () => {
      const { sheets, repo, recognizer, images } = await scanning();
      extractScannedPages.mockResolvedValue([
        Buffer.from('trang-1'),
        Buffer.from('trang-2'),
      ]);
      recognizer.recognize
        .mockRejectedValueOnce(
          new AppError('PAPER_SHEET_UNREADABLE', 'Không thấy mốc góc.'),
        )
        .mockResolvedValueOnce(recognition());
      repo.findSheetByClientUploadId.mockResolvedValue(null);
      images.put
        .mockResolvedValueOnce('exam/anh.jpg')
        .mockRejectedValueOnce(
          new AppError('FILE_STORAGE_UNAVAILABLE', 'Chưa lưu được ảnh phiếu.'),
        );
      const r = await sheets.uploadPdf(HA, exam().id, pdf);
      expect(r[0].sheet?.status).toBe('NEEDS_REVIEW');
      expect(repo.createSheet).toHaveBeenCalledTimes(1);
      expect(r[1]).toMatchObject({
        page: 2,
        sheet: null,
        error: {
          code: 'FILE_STORAGE_UNAVAILABLE',
          message: 'Chưa lưu được ảnh phiếu.',
        },
      });
    });
  });

  describe('update', () => {
    it('xác nhận khi chưa có mã đề thì VALIDATION_FAILED', async () => {
      const { sheets, repo } = await scanning({ versions: [] });
      repo.findSheetById.mockResolvedValue(
        sheetRow({ versionId: null, exam: scanningExam({ versions: [] }) }),
      );
      await expect(
        sheets.update(HA, sheetRow().id, { status: 'CONFIRMED' }),
      ).rejects.toMatchObject({
        code: 'VALIDATION_FAILED',
      });
    });

    it('sửa MSSV và ô tô rồi xác nhận: chấm lại, bỏ ô mờ, ghi người xem (RB-50)', async () => {
      const { sheets, repo } = await scanning();
      repo.findSheetById.mockResolvedValue(
        sheetRow({
          studentId: null,
          issues: ['STUDENT_ID_UNREADABLE', 'LOW_CONFIDENCE'],
        }),
      );
      await sheets.update(HA, sheetRow().id, {
        studentId: '20120001',
        marks: [[2], [0], [1]],
        status: 'CONFIRMED',
      });
      expect(repo.updateSheet).toHaveBeenCalledWith(
        sheetRow().id,
        expect.objectContaining({
          studentId: '20120001',
          accountId: 'sv-1',
          status: 'CONFIRMED',
          issues: [],
          reviewedAt: NOW,
          reviewedBy: HA.id,
          result: expect.objectContaining({ correctCount: 2 }),
        }),
      );
    });

    it('ô tô ngoài 0 đến 4 hoặc nhiều câu hơn đề thì VALIDATION_FAILED', async () => {
      const { sheets, repo } = await scanning();
      repo.findSheetById.mockResolvedValue(sheetRow());
      await expect(
        sheets.update(HA, sheetRow().id, { marks: [[7]] }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      await expect(
        sheets.update(HA, sheetRow().id, { marks: [[0], [0], [0], [0]] }),
      ).rejects.toMatchObject({
        code: 'VALIDATION_FAILED',
      });
    });

    it('phiếu của bài khác (WRONG_EXAM) không xác nhận được, chỉ loại (RB-50, SCRUM-184)', async () => {
      const { sheets, repo } = await scanning();
      repo.findSheetById.mockResolvedValue(
        sheetRow({
          recognition: recognition({
            qrPayload: paperSheetQrPayload(OTHER_EXAM),
          }) as never,
          issues: ['WRONG_EXAM'],
        }),
      );
      await expect(
        sheets.update(HA, sheetRow().id, { status: 'CONFIRMED' }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      expect(repo.updateSheet).not.toHaveBeenCalled();
      await sheets.update(HA, sheetRow().id, { status: 'REJECTED' });
      expect(repo.updateSheet).toHaveBeenCalledWith(
        sheetRow().id,
        expect.objectContaining({ status: 'REJECTED' }),
      );
    });

    it('trùng MSSV với phiếu khác (DUPLICATE_STUDENT) thì không xác nhận được (RB-49)', async () => {
      const { sheets, repo } = await scanning();
      repo.findSheetById.mockResolvedValue(sheetRow());
      repo.findSheetsByStudentId.mockResolvedValue([
        { id: 'phieu-khac', status: 'CONFIRMED' } as never,
      ]);
      await expect(
        sheets.update(HA, sheetRow().id, { status: 'CONFIRMED' }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    });

    it('loại phiếu: REJECTED', async () => {
      const { sheets, repo } = await scanning();
      repo.findSheetById.mockResolvedValue(sheetRow());
      await sheets.update(HA, sheetRow().id, { status: 'REJECTED' });
      expect(repo.updateSheet).toHaveBeenCalledWith(
        sheetRow().id,
        expect.objectContaining({ status: 'REJECTED' }),
      );
    });
  });

  describe('xoá ảnh 30 ngày sau khi công bố (RB-53, SCRUM-184)', () => {
    it('xoá ảnh mọi phiếu của bài công bố quá 30 ngày, giữ điểm, ghi mốc đã xoá', async () => {
      const { sheets, repo, images } = await setup();
      repo.listExamsToPurge.mockResolvedValue([exam().id]);
      repo.listSheetImagePaths.mockResolvedValue(['e/a.jpg', 'e/b.jpg']);
      await expect(sheets.purgeExpiredImages()).resolves.toBe(1);
      expect(repo.listExamsToPurge).toHaveBeenCalledWith(
        new Date(NOW.getTime() - 30 * 24 * 60 * 60 * 1000),
      );
      expect(images.remove).toHaveBeenCalledWith(['e/a.jpg', 'e/b.jpg']);
      expect(repo.markImagesPurged).toHaveBeenCalledWith(exam().id, NOW);
    });

    it('ảnh đã xoá thì phiếu trả imageUrl null, không ký URL', async () => {
      const { sheets, repo, images } = await setup();
      repo.findSheetById.mockResolvedValue(
        sheetRow({
          exam: scanningExam({
            status: 'PUBLISHED',
            publishedAt: NOW,
            imagesPurgedAt: NOW,
          }),
        }),
      );
      repo.findExamById.mockResolvedValue(scanningExam());
      const detail = await sheets.get(HA, sheetRow().id);
      expect(detail.imageUrl).toBeNull();
      expect(images.signedUrl).not.toHaveBeenCalled();
    });

    it('onModuleInit hẹn giờ dọn ảnh, onModuleDestroy huỷ hẹn giờ', async () => {
      const { sheets, repo } = await setup();
      await sheets.onModuleInit();
      expect(repo.listExamsToPurge).toHaveBeenCalled();
      sheets.onModuleDestroy();
    });
  });

  it('get trả URL ảnh có hạn; remove xoá phiếu rồi xoá ảnh', async () => {
    const { sheets, repo, images } = await scanning();
    repo.findSheetById.mockResolvedValue(sheetRow());
    expect((await sheets.get(HA, sheetRow().id)).imageUrl).toBe(
      'https://kho-anh/ky',
    );
    await sheets.remove(HA, sheetRow().id);
    expect(repo.deleteSheet).toHaveBeenCalledWith(sheetRow().id);
    expect(images.remove).toHaveBeenCalledWith([sheetRow().imagePath]);
    repo.findSheetById.mockResolvedValue(
      sheetRow({ exam: scanningExam({ status: 'PUBLISHED' }) }),
    );
    await expect(sheets.remove(HA, sheetRow().id)).rejects.toMatchObject({
      code: 'PAPER_EXAM_PUBLISHED',
    });
  });
});
