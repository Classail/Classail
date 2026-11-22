import { Test } from '@nestjs/testing';
import { paperSheetQrPayload, type PaperRecognition } from '@aquora/contracts';
import type { UploadedSheetFile } from './paper-exams.dto';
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
  imagesPurgedAt: null,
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
    findSheetByClientUploadId: jest.fn(),
    findSheetsByStudentId: jest.fn(),
    createSheet: jest.fn(),
    updateSheet: jest.fn(),
    updateSheetResults: jest.fn(),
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
  const moduleRef = await Test.createTestingModule({
    providers: [
      PaperExamsService,
      PaperSheetsService,
      PaperExamsPolicy,
      { provide: PAPER_EXAMS_REPOSITORY, useValue: repo },
      { provide: PAPER_EXAM_PDF, useValue: {} },
      { provide: SHEET_RECOGNIZER, useValue: recognizer },
      { provide: PAPER_SHEET_IMAGE_STORE, useValue: images },
      { provide: ClockService, useValue: { now: () => NOW } },
    ],
  }).compile();
  return {
    exams: moduleRef.get(PaperExamsService),
    sheets: moduleRef.get(PaperSheetsService),
    repo,
    recognizer,
    images,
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
    return { ...ctx, e };
  }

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
