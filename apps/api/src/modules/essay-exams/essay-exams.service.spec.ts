import { Test } from '@nestjs/testing';
import { AppError } from '../../common/errors/app-error';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { PlansService } from '../platform-system/plans.service';
import type { EssayQuestionDto } from './essay-exams.dto';
import { PAPER_SHEET_IMAGE_STORE } from '../paper-exams/paper-exams.image-store';
import { EssayGradingQueue } from './essay-exams.grading';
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
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: HCMUS,
  memberships: [{ orgId: HCMUS, role: 'TEACHER' }],
};
const HUY: AuthUser = {
  ...HA,
  kind: 'REGULAR',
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
  imagesPurgedAt: null,
  aiBudgetNotifiedAt: null,
  classroom: { name: 'CSC10004 · Nhóm 2', orgId: HCMUS },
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
    findPageByClientUploadId: jest.fn(),
    findOrCreateScript: jest.fn(),
    createPage: jest.fn(),
    upsertAnswerRegion: jest.fn(),
    countMatchedPages: jest.fn(),
    findMatchedPage: jest.fn().mockResolvedValue(null),
    setScriptStatus: jest.fn(),
    findScriptForGrading: jest.fn(),
    saveSuggestion: jest.fn(),
    markManual: jest.fn(),
    recordAiCall: jest.fn(),
    markBudgetNotified: jest.fn(),
    sumAiCost: jest.fn(),
    sumAiCostSince: jest.fn(),
    listScriptsToGrade: jest.fn(),
    claimScript: jest.fn(),
    renewScript: jest.fn(),
    finishGrading: jest.fn(),
    resetSuggestions: jest.fn().mockResolvedValue([]),
    listScripts: jest.fn(),
    findScriptById: jest.fn(),
    findScriptByAccount: jest.fn(),
    listScriptsForApproval: jest.fn(),
    saveReview: jest.fn().mockResolvedValue(undefined),
    countPending: jest.fn(),
    listPages: jest.fn(),
    findPageById: jest.fn(),
    updatePage: jest.fn(),
    listExamsToPurge: jest.fn(),
    listImagePaths: jest.fn(),
    markImagesPurged: jest.fn(),
    clearAnswerRegions: jest.fn().mockResolvedValue([]),
    deleteScriptIfEmpty: jest.fn().mockResolvedValue(false),
    resetFinalScores: jest.fn().mockResolvedValue([]),
  };
  const reader = { read: jest.fn() };
  const images = {
    put: jest.fn().mockResolvedValue('exam/anh.jpg'),
    signedUrl: jest.fn(),
    remove: jest.fn().mockResolvedValue(undefined),
    get: jest.fn(),
  };
  const grading = { enqueue: jest.fn() };
  const pdf = { render: jest.fn().mockResolvedValue(Buffer.from('%PDF')) };
  // Gói của chỗ chứa (RB-134): mặc định có đủ tính năng; test chặn đặt mockRejectedValue.
  const plans = {
    requireFeature: jest.fn().mockResolvedValue(undefined),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      EssayExamsService,
      EssayExamsPolicy,
      { provide: ESSAY_EXAMS_REPOSITORY, useValue: repo },
      { provide: ESSAY_SHEET_PDF, useValue: pdf },
      { provide: ESSAY_PAGE_READER, useValue: reader },
      { provide: PAPER_SHEET_IMAGE_STORE, useValue: images },
      { provide: EssayGradingQueue, useValue: grading },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: PlansService, useValue: plans },
    ],
  }).compile();
  return {
    service: moduleRef.get(EssayExamsService),
    repo,
    pdf,
    reader,
    images,
    grading,
    plans,
  };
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
  it('chủ bài đã mất vai trò Giảng viên vẫn mở được (RB-46, AC-73)', async () => {
    const { service, repo } = await setup();
    repo.findExamById.mockResolvedValue(examRow());
    const learner = {
      ...HA,
      memberships: [{ orgId: HCMUS, role: 'LEARNER' as const }],
    };
    await expect(service.get(learner, EXAM_ID)).resolves.toMatchObject({
      id: EXAM_ID,
    });
  });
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

    it('gói của chỗ chứa lớp không có Kiểm tra giấy thì PLAN_FEATURE_REQUIRED (RB-134)', async () => {
      const { service, repo, plans } = await setup();
      repo.findClassById.mockResolvedValue(classroom());
      plans.requireFeature.mockRejectedValueOnce(
        new AppError('PLAN_FEATURE_REQUIRED', 'Cần gói Cá nhân Pro.'),
      );
      await expect(
        service.create(HA, {
          classId: CLASS_ID,
          title: 'Bài',
          questions: [question()],
        }),
      ).rejects.toMatchObject({ code: 'PLAN_FEATURE_REQUIRED' });
      expect(plans.requireFeature).toHaveBeenCalledWith(
        (classroom() as { orgId: string }).orgId,
        'PAPER_EXAMS',
      );
      expect(repo.createExam).not.toHaveBeenCalled();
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

  describe('uploadPage (F29)', () => {
    const jpeg = {
      buffer: Buffer.from('anh'),
      mimetype: 'image/jpeg',
      size: 1000,
      originalname: 'trang.jpg',
    };
    const collecting = () => examRow({ status: 'COLLECTING', pageCount: 1 });
    const reading = (patch = {}) => ({
      reading: {
        spec: 1,
        qrPayload: 'qr',
        examId: EXAM_ID,
        page: 1,
        studentId: '20120001',
        questionIndexes: [0],
        ...patch,
      },
      issues: [] as string[],
      crops: [
        { questionIndex: 0, image: Buffer.from('vung'), width: 10, height: 10 },
      ],
    });
    const pageRow = (patch = {}) => ({
      id: 'p1',
      scriptId: 's1',
      studentIdRead: '20120001',
      pageNumber: 1,
      status: 'MATCHED',
      ...patch,
    });

    it('bài chưa chốt đề thì ESSAY_EXAM_NOT_LOCKED', async () => {
      const { service, repo } = await setup();
      repo.findExamById.mockResolvedValue(examRow());
      await expect(
        service.uploadPage(HA, EXAM_ID, jpeg, {}),
      ).rejects.toMatchObject({ code: 'ESSAY_EXAM_NOT_LOCKED' });
    });

    it('gửi lại cùng clientUploadId trả trang đã có, không đọc ảnh lần nữa', async () => {
      const { service, repo, reader } = await setup();
      repo.findExamById.mockResolvedValue(collecting());
      repo.findPageByClientUploadId.mockResolvedValue(pageRow() as never);
      const r = await service.uploadPage(HA, EXAM_ID, jpeg, {
        clientUploadId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      });
      expect(r).toMatchObject({ pageId: 'p1', status: 'MATCHED' });
      expect(reader.read).not.toHaveBeenCalled();
    });

    it('trang khớp: gắn sinh viên theo MSSV, lưu vùng trả lời; đủ trang thì xếp hàng gợi ý (RB-76)', async () => {
      const { service, repo, reader, images, grading } = await setup();
      repo.findExamById.mockResolvedValue(collecting());
      reader.read.mockResolvedValue(reading());
      repo.listRoster.mockResolvedValue([
        { accountId: 'sv-1', name: 'Trần Minh', studentId: '20120001' },
      ]);
      repo.findOrCreateScript.mockResolvedValue({ id: 's1' } as never);
      repo.createPage.mockResolvedValue(pageRow() as never);
      repo.upsertAnswerRegion.mockResolvedValue(null);
      repo.countMatchedPages.mockResolvedValue(1);
      const r = await service.uploadPage(HA, EXAM_ID, jpeg, {});
      expect(repo.findOrCreateScript).toHaveBeenCalledWith(
        EXAM_ID,
        '20120001',
        'sv-1',
      );
      expect(repo.createPage).toHaveBeenCalledWith(
        expect.objectContaining({
          scriptId: 's1',
          status: 'MATCHED',
          pageNumber: 1,
        }),
      );
      expect(images.put).toHaveBeenCalledTimes(2);
      expect(repo.upsertAnswerRegion).toHaveBeenCalledWith(
        's1',
        0,
        'exam/anh.jpg',
      );
      expect(repo.setScriptStatus).toHaveBeenCalledWith('s1', 'AI_PENDING');
      expect(grading.enqueue).toHaveBeenCalledWith('s1');
      expect(r.status).toBe('MATCHED');
    });

    it('trang của bài khác: chờ xem lại, không tạo bài làm hay cắt vùng (RB-77)', async () => {
      const { service, repo, reader, grading } = await setup();
      repo.findExamById.mockResolvedValue(collecting());
      reader.read.mockResolvedValue({
        ...reading({ page: null }),
        issues: ['WRONG_EXAM'],
        crops: [],
      });
      repo.createPage.mockResolvedValue(
        pageRow({ scriptId: null, status: 'NEEDS_REVIEW' }) as never,
      );
      const r = await service.uploadPage(HA, EXAM_ID, jpeg, {});
      expect(repo.findOrCreateScript).not.toHaveBeenCalled();
      expect(repo.createPage).toHaveBeenCalledWith(
        expect.objectContaining({ scriptId: null, status: 'NEEDS_REVIEW' }),
      );
      expect(grading.enqueue).not.toHaveBeenCalled();
      expect(r.status).toBe('NEEDS_REVIEW');
    });

    it('chưa đủ trang thì chưa gợi ý', async () => {
      const { service, repo, reader, grading } = await setup();
      repo.findExamById.mockResolvedValue(
        examRow({ status: 'COLLECTING', pageCount: 2 }),
      );
      reader.read.mockResolvedValue(reading());
      repo.listRoster.mockResolvedValue([
        { accountId: 'sv-1', name: 'Trần Minh', studentId: '20120001' },
      ]);
      repo.findOrCreateScript.mockResolvedValue({ id: 's1' } as never);
      repo.createPage.mockResolvedValue(pageRow() as never);
      repo.upsertAnswerRegion.mockResolvedValue(null);
      repo.countMatchedPages.mockResolvedValue(1);
      await service.uploadPage(HA, EXAM_ID, jpeg, {});
      expect(repo.findOrCreateScript).toHaveBeenCalledWith(
        EXAM_ID,
        '20120001',
        'sv-1',
      );
      expect(grading.enqueue).not.toHaveBeenCalled();
    });

    it('đổi rubric khi đang nhận bài thì gợi ý lại các bài chưa duyệt (RB-75)', async () => {
      const { service, repo, grading } = await setup();
      repo.findExamById.mockResolvedValue(examRow({ status: 'COLLECTING' }));
      repo.updateExam.mockResolvedValue(examRow({ status: 'COLLECTING' }));
      repo.resetSuggestions.mockResolvedValue(['s1', 's2']);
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
      expect(repo.resetSuggestions).toHaveBeenCalledWith(EXAM_ID);
      expect(grading.enqueue).toHaveBeenCalledTimes(2);
    });
  });

  describe('F30: duyệt, công bố', () => {
    const SCRIPT_ID = '0e000000-0000-4000-8000-000000000001';
    const PAGE_ID = '0c000000-0000-4000-8000-000000000001';
    const STUDENT = '22120001';
    const collecting = (patch: Partial<EssayExamWithQuestions> = {}) =>
      examRow({
        status: 'COLLECTING',
        _count: { scripts: 1, pages: 1 },
        ...patch,
      });
    const answer = (patch: Record<string, unknown> = {}) => ({
      id: 'a0',
      scriptId: SCRIPT_ID,
      questionIndex: 0,
      regionPath: 'exam/q0.jpg',
      transcript: 'Dò tuyến tính tìm ô kế tiếp.',
      aiScores: [
        { criterion: 0, points: 2 },
        { criterion: 1, points: 0.5 },
      ],
      aiComment: 'Thiếu ví dụ đầy đủ.',
      aiConfidence: 0.9,
      needsManual: false,
      manualReason: null,
      finalScores: null,
      finalComment: null,
      reviewedBy: null,
      reviewedAt: null,
      ...patch,
    });
    const script = (patch: Record<string, unknown> = {}, exam = collecting()) =>
      ({
        id: SCRIPT_ID,
        examId: EXAM_ID,
        studentId: STUDENT,
        accountId: 'acc-1',
        status: 'NEEDS_REVIEW',
        grade10: null,
        approvedBy: null,
        approvedAt: null,
        createdAt: NOW,
        account: { name: 'Trần Minh Khoa' },
        pages: [{ pageNumber: 1 }],
        exam,
        answers: [answer()],
        scoreEvents: [],
        ...patch,
      }) as never;

    it('listScripts: tên lấy từ tài khoản hoặc danh sách lớp, đếm trang khác nhau', async () => {
      const { service, repo } = await setup();
      repo.findExamById.mockResolvedValue(collecting());
      repo.listScripts.mockResolvedValue([
        script({ pages: [{ pageNumber: 1 }, { pageNumber: 1 }] }),
        script({
          id: 's2',
          studentId: '22120002',
          accountId: null,
          account: null,
          pages: [],
        }),
      ]);
      repo.listRoster.mockResolvedValue([
        { accountId: 'acc-2', name: 'Lê Thảo Vy', studentId: '22120002' },
      ]);
      const list = await service.listScripts(HA, EXAM_ID);
      expect(list.map((s) => [s.studentName, s.pagesReceived])).toEqual([
        ['Trần Minh Khoa', 1],
        ['Lê Thảo Vy', 0],
      ]);
    });

    it('getScript: không phải chủ bài thì NOT_OWNER; có URL ảnh vùng trả lời', async () => {
      const { service, repo, images } = await setup();
      repo.findScriptById.mockResolvedValue(script());
      images.signedUrl.mockResolvedValue({
        url: 'https://ky/q0',
        expiresAt: NOW,
      });
      await expect(service.getScript(HUY, SCRIPT_ID)).rejects.toMatchObject({
        code: 'NOT_OWNER',
      });
      const detail = await service.getScript(HA, SCRIPT_ID);
      expect(detail.answerImageUrls).toEqual(['https://ky/q0']);
      expect(detail.answers[0]).toMatchObject({
        aiConfidence: 0.9,
        needsManual: false,
        manualReason: null,
        history: [],
      });
    });

    it('getScript: trả lý do chấm tay và lịch sử điểm từng câu, cũ trước (RB-79, RB-82, SCRUM-182)', async () => {
      const { service, repo, images } = await setup();
      images.signedUrl.mockResolvedValue({
        url: 'https://ky/q0',
        expiresAt: NOW,
      });
      const t = (m: number) => new Date(NOW.getTime() + m * 60_000);
      repo.findScriptById.mockResolvedValue(
        script({
          answers: [answer({ needsManual: true, manualReason: 'BUDGET' })],
          scoreEvents: [
            {
              questionIndex: 0,
              kind: 'AI_SUGGESTED',
              scores: [{ criterion: 0, points: 2 }],
              comment: 'Thiếu ví dụ đầy đủ.',
              confidence: 0.9,
              reason: null,
              actor: null,
              at: t(0),
            },
            {
              questionIndex: 0,
              kind: 'LECTURER_SCORED',
              scores: [
                { criterion: 0, points: 2 },
                { criterion: 1, points: 1 },
              ],
              comment: 'Tốt',
              confidence: null,
              reason: null,
              actor: { name: 'Nguyễn Thu Hà' },
              at: t(5),
            },
            {
              questionIndex: 1,
              kind: 'MANUAL_REQUIRED',
              scores: null,
              comment: null,
              confidence: null,
              reason: 'BUDGET',
              actor: null,
              at: t(6),
            },
          ],
        }),
      );
      const detail = await service.getScript(HA, SCRIPT_ID);
      expect(detail.answers[0].manualReason).toBe('BUDGET');
      expect(detail.answers[0].history).toEqual([
        expect.objectContaining({ kind: 'AI_SUGGESTED', actorName: null }),
        {
          kind: 'LECTURER_SCORED',
          scores: [
            { criterion: 0, points: 2 },
            { criterion: 1, points: 1 },
          ],
          comment: 'Tốt',
          confidence: null,
          reason: null,
          actorName: 'Nguyễn Thu Hà',
          at: t(5).toISOString(),
        },
      ]);
    });

    it('reviewScript: điểm vượt điểm tiêu chí hoặc thiếu tiêu chí thì ESSAY_SCORES_INVALID', async () => {
      const { service, repo } = await setup();
      repo.findScriptById.mockResolvedValue(script());
      await expect(
        service.reviewScript(HA, SCRIPT_ID, {
          answers: [
            {
              questionIndex: 0,
              scores: [
                { criterion: 0, points: 2.5 },
                { criterion: 1, points: 1 },
              ],
            },
          ],
        }),
      ).rejects.toMatchObject({ code: 'ESSAY_SCORES_INVALID' });
      await expect(
        service.reviewScript(HA, SCRIPT_ID, {
          answers: [
            { questionIndex: 0, scores: [{ criterion: 0, points: 2 }] },
          ],
        }),
      ).rejects.toMatchObject({ code: 'ESSAY_SCORES_INVALID' });
      expect(repo.saveReview).not.toHaveBeenCalled();
    });

    it('reviewScript: sửa một câu rồi duyệt ghi người duyệt, thời điểm, điểm thang 10 (RB-78, RB-82)', async () => {
      const { service, repo, images } = await setup();
      repo.findScriptById.mockResolvedValue(script());
      images.signedUrl.mockResolvedValue({ url: 'u', expiresAt: NOW });
      await service.reviewScript(HA, SCRIPT_ID, {
        answers: [
          {
            questionIndex: 0,
            scores: [
              { criterion: 1, points: 1 },
              { criterion: 0, points: 1.5 },
            ],
            comment: 'Ví dụ tốt.',
          },
        ],
        approve: true,
      });
      expect(repo.saveReview).toHaveBeenCalledWith(SCRIPT_ID, {
        answers: [
          {
            questionIndex: 0,
            finalScores: [
              { criterion: 0, points: 1.5 },
              { criterion: 1, points: 1 },
            ],
            finalComment: 'Ví dụ tốt.',
          },
        ],
        reviewerId: HA.id,
        at: NOW,
        status: 'APPROVED',
        approval: { grade10: 8.33 },
      });
    });

    it('reviewScript: duyệt nhận điểm AI cho câu chưa sửa; câu cần chấm tay chưa có điểm thì chặn (RB-79)', async () => {
      const { service, repo, images } = await setup();
      images.signedUrl.mockResolvedValue({ url: 'u', expiresAt: NOW });
      repo.findScriptById.mockResolvedValue(script());
      await service.reviewScript(HA, SCRIPT_ID, { approve: true });
      expect(repo.saveReview).toHaveBeenCalledWith(
        SCRIPT_ID,
        expect.objectContaining({
          answers: [
            {
              questionIndex: 0,
              finalScores: answer().aiScores,
              finalComment: 'Thiếu ví dụ đầy đủ.',
            },
          ],
          approval: { grade10: 8.33 },
        }),
      );

      repo.findScriptById.mockResolvedValue(
        script({ answers: [answer({ needsManual: true })] }),
      );
      await expect(
        service.reviewScript(HA, SCRIPT_ID, { approve: true }),
      ).rejects.toMatchObject({ code: 'ESSAY_SCORES_INVALID' });
    });

    it('reviewScript: đang chờ AI thì ESSAY_SCRIPT_NOT_READY; đã công bố thì ESSAY_EXAM_PUBLISHED', async () => {
      const { service, repo } = await setup();
      repo.findScriptById.mockResolvedValue(script({ status: 'AI_PENDING' }));
      await expect(
        service.reviewScript(HA, SCRIPT_ID, { approve: true }),
      ).rejects.toMatchObject({ code: 'ESSAY_SCRIPT_NOT_READY' });
      repo.findScriptById.mockResolvedValue(
        script({}, collecting({ status: 'PUBLISHED' })),
      );
      await expect(
        service.reviewScript(HA, SCRIPT_ID, { approve: true }),
      ).rejects.toMatchObject({ code: 'ESSAY_EXAM_PUBLISHED' });
    });

    it('reviewScript: sửa điểm bài đã duyệt mà không duyệt lại thì quay về chờ duyệt', async () => {
      const { service, repo, images } = await setup();
      images.signedUrl.mockResolvedValue({ url: 'u', expiresAt: NOW });
      repo.findScriptById.mockResolvedValue(
        script({ status: 'APPROVED', grade10: 8.33 }),
      );
      await service.reviewScript(HA, SCRIPT_ID, {
        answers: [
          {
            questionIndex: 0,
            scores: [
              { criterion: 0, points: 2 },
              { criterion: 1, points: 1 },
            ],
          },
        ],
      });
      expect(repo.saveReview).toHaveBeenCalledWith(
        SCRIPT_ID,
        expect.objectContaining({ status: 'NEEDS_REVIEW', approval: null }),
      );
    });

    it('approveConfident: bỏ qua bài có câu cần chấm tay hoặc dưới ngưỡng (RB-79)', async () => {
      const { service, repo } = await setup();
      repo.findExamById.mockResolvedValue(collecting());
      repo.listScriptsForApproval.mockResolvedValue([
        script(),
        script({ id: 's2', answers: [answer({ needsManual: true })] }),
        script({ id: 's3', answers: [answer({ aiConfidence: 0.5 })] }),
        script({ id: 's4', answers: [] }),
      ]);
      await expect(service.approveConfident(HA, EXAM_ID)).resolves.toEqual({
        approvedCount: 1,
        skippedCount: 3,
      });
      expect(repo.saveReview).toHaveBeenCalledTimes(1);
      expect(repo.saveReview).toHaveBeenCalledWith(
        SCRIPT_ID,
        expect.objectContaining({
          status: 'APPROVED',
          approval: { grade10: 8.33 },
        }),
      );
    });

    it('publish: còn bài chưa duyệt hoặc trang chờ thì ESSAY_SCRIPTS_NEED_REVIEW', async () => {
      const { service, repo } = await setup();
      repo.findExamById.mockResolvedValue(collecting());
      repo.countPending.mockResolvedValue({ scripts: 2, pages: 1 });
      await expect(service.publish(HA, EXAM_ID)).rejects.toMatchObject({
        code: 'ESSAY_SCRIPTS_NEED_REVIEW',
        message:
          'Còn 2 bài làm chưa duyệt và 1 trang chờ xử lý. Xử lý hết rồi công bố.',
      });
      repo.findExamById.mockResolvedValue(
        collecting({ _count: { scripts: 0, pages: 0 } }),
      );
      await expect(service.publish(HA, EXAM_ID)).rejects.toMatchObject({
        code: 'ESSAY_SCRIPTS_NEED_REVIEW',
      });
      expect(repo.updateExam).not.toHaveBeenCalled();
    });

    it('publish: duyệt hết thì PUBLISHED, ghi mốc công bố (RB-82)', async () => {
      const { service, repo } = await setup();
      repo.findExamById.mockResolvedValue(collecting());
      repo.countPending.mockResolvedValue({ scripts: 0, pages: 0 });
      repo.updateExam.mockResolvedValue(
        collecting({ status: 'PUBLISHED', publishedAt: NOW }),
      );
      const exam = await service.publish(HA, EXAM_ID);
      expect(repo.updateExam).toHaveBeenCalledWith(EXAM_ID, {
        status: 'PUBLISHED',
        publishedAt: NOW,
      });
      expect(exam.status).toBe('PUBLISHED');
    });

    describe('resolvePage (RB-77)', () => {
      const page = (patch: Record<string, unknown> = {}) =>
        ({
          id: PAGE_ID,
          examId: EXAM_ID,
          scriptId: null,
          pageNumber: null,
          imagePath: 'exam/trang.jpg',
          qrPayload: null,
          studentIdRead: null,
          status: 'NEEDS_REVIEW',
          issues: ['QR_UNREADABLE', 'STUDENT_ID_UNREADABLE'],
          clientUploadId: null,
          scannedAt: NOW,
          exam: collecting(),
          ...patch,
        }) as never;

      it('bỏ trang thì REJECTED', async () => {
        const { service, repo, images } = await setup();
        repo.findPageById.mockResolvedValue(page());
        repo.updatePage.mockImplementation(
          async (_id, data) =>
            ({
              ...(page() as object),
              ...data,
            }) as never,
        );
        images.signedUrl.mockResolvedValue({ url: 'u', expiresAt: NOW });
        const view = await service.resolvePage(HA, PAGE_ID, { reject: true });
        expect(view.status).toBe('REJECTED');
      });

      it('bỏ trang chờ còn gắn bài làm rỗng (dữ liệu cũ): xoá bài làm để không chặn công bố', async () => {
        const { service, repo, images } = await setup();
        repo.findPageById.mockResolvedValue(page({ scriptId: 's-stuck' }));
        repo.deleteScriptIfEmpty.mockResolvedValue(true);
        repo.updatePage.mockImplementation(
          async (_id, data) => ({ ...(page() as object), ...data }) as never,
        );
        images.signedUrl.mockResolvedValue({ url: 'u', expiresAt: NOW });
        const view = await service.resolvePage(HA, PAGE_ID, { reject: true });
        expect(view.status).toBe('REJECTED');
        expect(repo.updatePage).toHaveBeenCalledWith(
          PAGE_ID,
          expect.objectContaining({ scriptId: null, status: 'REJECTED' }),
        );
        expect(repo.deleteScriptIfEmpty).toHaveBeenCalledWith('s-stuck');
        expect(repo.clearAnswerRegions).not.toHaveBeenCalled();
        expect(repo.setScriptStatus).not.toHaveBeenCalled();
      });

      it('gán trang chờ còn gắn bài làm rỗng sang sinh viên khác: xoá bài làm cũ', async () => {
        const { service, repo, reader, images } = await setup();
        repo.findPageById.mockResolvedValue(page({ scriptId: 's-stuck' }));
        repo.listRoster.mockResolvedValue([
          { accountId: 'acc-1', name: 'Trần Minh Khoa', studentId: STUDENT },
        ]);
        repo.findOrCreateScript.mockResolvedValue({
          id: SCRIPT_ID,
          status: 'INCOMPLETE',
        } as never);
        repo.deleteScriptIfEmpty.mockResolvedValue(true);
        images.get.mockResolvedValue(Buffer.from('anh'));
        images.signedUrl.mockResolvedValue({ url: 'u', expiresAt: NOW });
        reader.read.mockResolvedValue({ reading: {}, issues: [], crops: [] });
        repo.updatePage.mockImplementation(
          async (_id, data) => ({ ...(page() as object), ...data }) as never,
        );
        repo.countMatchedPages.mockResolvedValue(1);
        const view = await service.resolvePage(HA, PAGE_ID, {
          studentId: STUDENT,
          page: 1,
        });
        expect(view).toMatchObject({ status: 'MATCHED', scriptId: SCRIPT_ID });
        expect(repo.deleteScriptIfEmpty).toHaveBeenCalledWith('s-stuck');
        expect(repo.clearAnswerRegions).not.toHaveBeenCalled();
      });

      it('MSSV ngoài danh sách lớp hoặc trang vượt số trang in thì VALIDATION_FAILED', async () => {
        const { service, repo } = await setup();
        repo.findPageById.mockResolvedValue(page());
        repo.listRoster.mockResolvedValue([
          { accountId: 'acc-1', name: 'Trần Minh Khoa', studentId: STUDENT },
        ]);
        await expect(
          service.resolvePage(HA, PAGE_ID, { studentId: '99999999', page: 1 }),
        ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
        await expect(
          service.resolvePage(HA, PAGE_ID, { studentId: STUDENT, page: 2 }),
        ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      });

      it('gán trang: cắt vùng câu theo trang đã gán, đủ trang thì xếp hàng gợi ý', async () => {
        const { service, repo, reader, images, grading } = await setup();
        repo.findPageById.mockResolvedValue(page());
        repo.listRoster.mockResolvedValue([
          { accountId: 'acc-1', name: 'Trần Minh Khoa', studentId: STUDENT },
        ]);
        repo.findOrCreateScript.mockResolvedValue({
          id: SCRIPT_ID,
          status: 'INCOMPLETE',
        } as never);
        images.get.mockResolvedValue(Buffer.from('anh'));
        images.signedUrl.mockResolvedValue({ url: 'u', expiresAt: NOW });
        reader.read.mockResolvedValue({
          reading: {},
          issues: [],
          crops: [{ questionIndex: 0, image: Buffer.from('q0') }],
        });
        repo.updatePage.mockImplementation(
          async (_id, data) =>
            ({
              ...(page() as object),
              ...data,
            }) as never,
        );
        repo.upsertAnswerRegion.mockResolvedValue(null);
        repo.countMatchedPages.mockResolvedValue(1);
        const view = await service.resolvePage(HA, PAGE_ID, {
          studentId: STUDENT,
          page: 1,
        });
        expect(reader.read).toHaveBeenCalledWith(
          expect.any(Buffer),
          EXAM_ID,
          expect.any(Array),
          1,
        );
        expect(repo.findOrCreateScript).toHaveBeenCalledWith(
          EXAM_ID,
          STUDENT,
          'acc-1',
        );
        expect(view).toMatchObject({ status: 'MATCHED', page: 1 });
        expect(repo.setScriptStatus).toHaveBeenCalledWith(
          SCRIPT_ID,
          'AI_PENDING',
        );
        expect(grading.enqueue).toHaveBeenCalledWith(SCRIPT_ID);
      });
    });

    it('myResult: bài chưa công bố thì ESSAY_EXAM_NOT_FOUND; trả điểm, nhận xét đã duyệt, không có độ tin cậy', async () => {
      const { service, repo } = await setup();
      const student: AuthUser = {
        ...HA,
        kind: 'REGULAR',
        id: 'acc-1',
        email: 'khoa.tm@hcmus.edu.vn',
        memberships: [{ orgId: HCMUS, role: 'LEARNER' }],
      } as AuthUser;
      repo.findExamById.mockResolvedValue(collecting());
      await expect(service.myResult(student, EXAM_ID)).rejects.toMatchObject({
        code: 'ESSAY_EXAM_NOT_FOUND',
      });
      const published = collecting({ status: 'PUBLISHED', publishedAt: NOW });
      repo.findExamById.mockResolvedValue(published);
      repo.findScriptByAccount.mockResolvedValue(
        script(
          {
            status: 'APPROVED',
            grade10: 8.33,
            answers: [
              answer({
                finalScores: [
                  { criterion: 0, points: 1.5 },
                  { criterion: 1, points: 1 },
                ],
                finalComment: 'Ví dụ tốt.',
              }),
            ],
          },
          published,
        ),
      );
      const result = await service.myResult(student, EXAM_ID);
      expect(result).toMatchObject({
        points: 2.5,
        grade10: 8.33,
        totalPoints: 3,
      });
      expect(result.questions[0]).toMatchObject({
        comment: 'Ví dụ tốt.',
        rubric: [
          expect.objectContaining({ awarded: 1.5 }),
          expect.objectContaining({ awarded: 1 }),
        ],
      });
      expect(JSON.stringify(result)).not.toContain('aiConfidence');
      expect(repo.findScriptByAccount).toHaveBeenCalledWith(EXAM_ID, 'acc-1');
    });
  });

  describe('SCRUM-181: gom trang, trạng thái duyệt, rubric đổi', () => {
    const jpeg = {
      buffer: Buffer.from('anh'),
      mimetype: 'image/jpeg',
      size: 1000,
      originalname: 'trang.jpg',
    };
    const collecting = (patch: Partial<EssayExamWithQuestions> = {}) =>
      examRow({ status: 'COLLECTING', pageCount: 1, ...patch });
    const reading = (patch = {}, issues: string[] = []) => ({
      reading: {
        spec: 1,
        qrPayload: 'qr',
        examId: EXAM_ID,
        page: 1,
        studentId: '22120001',
        questionIndexes: [0],
        ...patch,
      },
      issues,
      crops: [
        { questionIndex: 0, image: Buffer.from('vung'), width: 10, height: 10 },
      ],
    });
    const roster = [
      { accountId: 'sv-1', name: 'Trần Minh Khoa', studentId: '22120001' },
    ];
    const echoPage = (repo: Awaited<ReturnType<typeof setup>>['repo']) =>
      repo.createPage.mockImplementation(
        async (data) => ({ id: 'p1', ...data }) as never,
      );

    it('MSSV không có trong danh sách lớp: trang chờ xử lý NOT_IN_ROSTER, không tạo bài làm (RB-77)', async () => {
      const { service, repo, reader, images } = await setup();
      repo.findExamById.mockResolvedValue(collecting());
      reader.read.mockResolvedValue(reading({ studentId: '22129999' }));
      repo.listRoster.mockResolvedValue(roster);
      echoPage(repo);
      const r = await service.uploadPage(HA, EXAM_ID, jpeg, {});
      expect(r).toMatchObject({ status: 'NEEDS_REVIEW', scriptId: null });
      expect(repo.findOrCreateScript).not.toHaveBeenCalled();
      expect(repo.createPage).toHaveBeenCalledWith(
        expect.objectContaining({ issues: ['NOT_IN_ROSTER'] }),
      );
      expect(repo.upsertAnswerRegion).not.toHaveBeenCalled();
      expect(images.put).toHaveBeenCalledTimes(1);
    });

    it('QR không đọc được (chưa rõ số trang) dù đọc được MSSV: trang chờ xử lý, không tạo bài làm rỗng chặn công bố', async () => {
      const { service, repo, reader, grading } = await setup();
      repo.findExamById.mockResolvedValue(collecting());
      reader.read.mockResolvedValue({
        ...reading({ page: null, qrPayload: null }, ['QR_UNREADABLE']),
        crops: [],
      });
      repo.listRoster.mockResolvedValue(roster);
      echoPage(repo);
      const r = await service.uploadPage(HA, EXAM_ID, jpeg, {});
      expect(r).toMatchObject({
        status: 'NEEDS_REVIEW',
        scriptId: null,
        page: null,
      });
      expect(repo.findOrCreateScript).not.toHaveBeenCalled();
      expect(repo.createPage).toHaveBeenCalledWith(
        expect.objectContaining({
          scriptId: null,
          pageNumber: null,
          studentIdRead: '22120001',
          status: 'NEEDS_REVIEW',
        }),
      );
      expect(grading.enqueue).not.toHaveBeenCalled();
    });

    it('ô MSSV tô mờ (LOW_CONFIDENCE): không gom, trang chờ xử lý', async () => {
      const { service, repo, reader } = await setup();
      repo.findExamById.mockResolvedValue(collecting());
      reader.read.mockResolvedValue(reading({}, ['LOW_CONFIDENCE']));
      repo.listRoster.mockResolvedValue(roster);
      echoPage(repo);
      const r = await service.uploadPage(HA, EXAM_ID, jpeg, {});
      expect(r).toMatchObject({ status: 'NEEDS_REVIEW', scriptId: null });
      expect(repo.findOrCreateScript).not.toHaveBeenCalled();
    });

    it('trang của bài làm đã duyệt: không thay ảnh vùng, không bỏ duyệt; trang chờ xử lý SCRIPT_APPROVED', async () => {
      const { service, repo, reader, grading } = await setup();
      repo.findExamById.mockResolvedValue(collecting());
      reader.read.mockResolvedValue(reading());
      repo.listRoster.mockResolvedValue(roster);
      repo.findOrCreateScript.mockResolvedValue({
        id: 's1',
        status: 'APPROVED',
      } as never);
      echoPage(repo);
      const r = await service.uploadPage(HA, EXAM_ID, jpeg, {});
      expect(r).toMatchObject({ status: 'NEEDS_REVIEW', scriptId: null });
      expect(repo.createPage).toHaveBeenCalledWith(
        expect.objectContaining({ issues: ['SCRIPT_APPROVED'] }),
      );
      expect(repo.upsertAnswerRegion).not.toHaveBeenCalled();
      expect(repo.setScriptStatus).not.toHaveBeenCalled();
      expect(grading.enqueue).not.toHaveBeenCalled();
    });

    describe('resolvePage chuyển trang đã khớp', () => {
      const matchedPage = (patch: Record<string, unknown> = {}) =>
        ({
          id: 'p1',
          examId: EXAM_ID,
          scriptId: 's-old',
          pageNumber: 1,
          imagePath: 'exam/trang.jpg',
          qrPayload: null,
          studentIdRead: '22129999',
          status: 'MATCHED',
          issues: [],
          clientUploadId: null,
          scannedAt: NOW,
          exam: collecting(),
          ...patch,
        }) as never;

      it('gán sang đúng sinh viên: gỡ vùng trả lời khỏi bài cũ, xoá bài cũ rỗng, cắt vùng cho bài mới', async () => {
        const { service, repo, reader, images, grading } = await setup();
        repo.findPageById.mockResolvedValue(matchedPage());
        repo.findScriptById.mockResolvedValue({
          id: 's-old',
          status: 'NEEDS_REVIEW',
        } as never);
        repo.listRoster.mockResolvedValue(roster);
        repo.findOrCreateScript.mockResolvedValue({
          id: 's-new',
          status: 'INCOMPLETE',
        } as never);
        repo.clearAnswerRegions.mockResolvedValue(['exam/vung-cu.jpg']);
        repo.deleteScriptIfEmpty.mockResolvedValue(true);
        images.get.mockResolvedValue(Buffer.from('anh'));
        images.signedUrl.mockResolvedValue({ url: 'u', expiresAt: NOW });
        reader.read.mockResolvedValue(reading());
        repo.updatePage.mockImplementation(
          async (_id, data) =>
            ({ ...(matchedPage() as object), ...data }) as never,
        );
        repo.upsertAnswerRegion.mockResolvedValue(null);
        repo.countMatchedPages.mockResolvedValue(1);
        const view = await service.resolvePage(HA, 'p1', {
          studentId: '22120001',
          page: 1,
        });
        expect(repo.clearAnswerRegions).toHaveBeenCalledWith('s-old', [0]);
        expect(images.remove).toHaveBeenCalledWith(['exam/vung-cu.jpg']);
        expect(repo.deleteScriptIfEmpty).toHaveBeenCalledWith('s-old');
        expect(repo.upsertAnswerRegion).toHaveBeenCalledWith(
          's-new',
          0,
          'exam/anh.jpg',
        );
        expect(grading.enqueue).toHaveBeenCalledWith('s-new');
        expect(view).toMatchObject({
          status: 'MATCHED',
          studentId: '22120001',
        });
      });

      it('bỏ trang đã khớp: gỡ khỏi bài làm, bài còn trang thì về thiếu trang', async () => {
        const { service, repo, images } = await setup();
        repo.findPageById.mockResolvedValue(matchedPage({ scriptId: 's1' }));
        repo.findScriptById.mockResolvedValue({
          id: 's1',
          status: 'NEEDS_REVIEW',
        } as never);
        repo.clearAnswerRegions.mockResolvedValue([]);
        repo.deleteScriptIfEmpty.mockResolvedValue(false);
        repo.countMatchedPages.mockResolvedValue(0);
        images.signedUrl.mockResolvedValue({ url: 'u', expiresAt: NOW });
        repo.updatePage.mockImplementation(
          async (_id, data) =>
            ({ ...(matchedPage() as object), ...data }) as never,
        );
        const view = await service.resolvePage(HA, 'p1', { reject: true });
        expect(view.status).toBe('REJECTED');
        expect(repo.clearAnswerRegions).toHaveBeenCalledWith('s1', [0]);
        expect(repo.setScriptStatus).toHaveBeenCalledWith('s1', 'INCOMPLETE');
      });

      it('bỏ một trong hai ảnh cùng số trang (chụp lại): cắt lại vùng trả lời từ ảnh còn lại, không bỏ trống câu', async () => {
        const { service, repo, reader, images, grading } = await setup();
        repo.findPageById.mockResolvedValue(matchedPage({ scriptId: 's1' }));
        repo.findScriptById.mockResolvedValue({
          id: 's1',
          status: 'NEEDS_REVIEW',
        } as never);
        repo.findMatchedPage.mockResolvedValue({
          id: 'p2',
          imagePath: 'exam/trang-2.jpg',
        } as never);
        images.get.mockResolvedValue(Buffer.from('anh-2'));
        images.signedUrl.mockResolvedValue({ url: 'u', expiresAt: NOW });
        reader.read.mockResolvedValue(reading());
        repo.updatePage.mockImplementation(
          async (_id, data) =>
            ({ ...(matchedPage() as object), ...data }) as never,
        );
        repo.upsertAnswerRegion.mockResolvedValue('exam/vung-cu.jpg');
        repo.countMatchedPages.mockResolvedValue(1);
        const view = await service.resolvePage(HA, 'p1', { reject: true });
        expect(view.status).toBe('REJECTED');
        expect(repo.findMatchedPage).toHaveBeenCalledWith('s1', 1);
        expect(images.get).toHaveBeenCalledWith('exam/trang-2.jpg');
        expect(reader.read).toHaveBeenCalledWith(
          Buffer.from('anh-2'),
          EXAM_ID,
          expect.any(Array),
          1,
        );
        expect(repo.upsertAnswerRegion).toHaveBeenCalledWith(
          's1',
          0,
          'exam/anh.jpg',
        );
        expect(images.remove).toHaveBeenCalledWith(['exam/vung-cu.jpg']);
        expect(repo.clearAnswerRegions).not.toHaveBeenCalled();
        expect(repo.deleteScriptIfEmpty).not.toHaveBeenCalled();
        expect(repo.setScriptStatus).toHaveBeenCalledWith('s1', 'AI_PENDING');
        expect(grading.enqueue).toHaveBeenCalledWith('s1');
      });

      it('trang thuộc bài đã duyệt thì không chuyển được (ESSAY_SCRIPT_NOT_READY)', async () => {
        const { service, repo } = await setup();
        repo.findPageById.mockResolvedValue(matchedPage());
        repo.findScriptById.mockResolvedValue({
          id: 's-old',
          status: 'APPROVED',
        } as never);
        await expect(
          service.resolvePage(HA, 'p1', { reject: true }),
        ).rejects.toMatchObject({ code: 'ESSAY_SCRIPT_NOT_READY' });
        expect(repo.updatePage).not.toHaveBeenCalled();
      });
    });

    it('đổi điểm tiêu chí của rubric khi đang nhận bài: xoá điểm chốt câu đó ở mọi bài chưa công bố, rồi gợi ý lại (RB-75)', async () => {
      const { service, repo, grading } = await setup();
      repo.findExamById.mockResolvedValue(collecting());
      repo.updateExam.mockResolvedValue(collecting());
      repo.resetFinalScores.mockResolvedValue(['s-approved']);
      repo.resetSuggestions.mockResolvedValue(['s-approved', 's2']);
      await service.update(HA, EXAM_ID, {
        questions: [
          question({
            rubric: [
              { description: 'Nêu đúng ý tưởng dò tuyến tính', points: 1 },
              { description: 'Có ví dụ minh hoạ', points: 2 },
            ],
          }),
        ],
      });
      expect(repo.resetFinalScores).toHaveBeenCalledWith(EXAM_ID, [0]);
      expect(repo.resetFinalScores.mock.invocationCallOrder[0]).toBeLessThan(
        repo.resetSuggestions.mock.invocationCallOrder[0],
      );
      expect(grading.enqueue).toHaveBeenCalledWith('s-approved');
    });

    it('chỉ sửa mô tả tiêu chí: giữ điểm chốt', async () => {
      const { service, repo } = await setup();
      repo.findExamById.mockResolvedValue(collecting());
      repo.updateExam.mockResolvedValue(collecting());
      await service.update(HA, EXAM_ID, {
        questions: [
          question({
            rubric: [
              { description: 'Ý tưởng dò tuyến tính', points: 2 },
              { description: 'Ví dụ', points: 1 },
            ],
          }),
        ],
      });
      expect(repo.resetFinalScores).not.toHaveBeenCalled();
    });

    it('duyệt: điểm chốt không khớp rubric hiện tại thì phải chấm lại (ESSAY_SCORES_INVALID)', async () => {
      const { service, repo } = await setup();
      repo.findScriptById.mockResolvedValue({
        id: 's1',
        examId: EXAM_ID,
        studentId: '22120001',
        accountId: 'sv-1',
        status: 'NEEDS_REVIEW',
        grade10: null,
        approvedBy: null,
        approvedAt: null,
        createdAt: NOW,
        account: { name: 'Trần Minh Khoa' },
        pages: [{ pageNumber: 1 }],
        exam: collecting(),
        answers: [
          {
            id: 'a0',
            scriptId: 's1',
            questionIndex: 0,
            regionPath: 'exam/q0.jpg',
            transcript: 'x',
            aiScores: null,
            aiComment: null,
            aiConfidence: null,
            needsManual: true,
            // Chốt theo rubric cũ [1, 2]: tiêu chí 1 được 2 điểm, vượt tối đa 1 của rubric hiện tại.
            finalScores: [
              { criterion: 0, points: 1 },
              { criterion: 1, points: 2 },
            ],
            finalComment: null,
            reviewedBy: HA.id,
            reviewedAt: NOW,
          },
        ],
      } as never);
      await expect(
        service.reviewScript(HA, 's1', { approve: true }),
      ).rejects.toMatchObject({ code: 'ESSAY_SCORES_INVALID' });
      expect(repo.saveReview).not.toHaveBeenCalled();
    });
  });
});
