import {
  EssayGraderError,
  type EssayGradeSuggestion,
} from './essay-exams.grader';
import { EssayGradingQueue } from './essay-exams.grading';
import type { ScriptForGrading } from './essay-exams.repository';

// Hàng đợi gợi ý điểm (F29): repository, kho ảnh và bộ chấm là đối tượng giả; không gọi AI thật.

const NOW = new Date('2026-11-21T08:00:00.000Z');
const EXAM_ID = '0f000000-0000-4000-8000-000000000001';

const script = (
  patch: Partial<ScriptForGrading> = {},
  aiEnabled = true,
): ScriptForGrading =>
  ({
    id: 's1',
    examId: EXAM_ID,
    studentId: '20120001',
    accountId: 'sv-1',
    status: 'AI_PENDING',
    grade10: null,
    approvedBy: null,
    approvedAt: null,
    createdAt: NOW,
    exam: {
      id: EXAM_ID,
      aiEnabled,
      questions: [
        {
          position: 0,
          text: 'Trình bày dò tuyến tính.',
          maxPoints: 3,
          sampleAnswer: 'Tìm ô trống kế tiếp.',
          rubric: [
            { description: 'Ý tưởng', points: 2 },
            { description: 'Ví dụ', points: 1 },
          ],
        },
        {
          position: 1,
          text: 'So sánh AVL và BST.',
          maxPoints: 2,
          sampleAnswer: '',
          rubric: [{ description: 'So sánh', points: 2 }],
        },
      ],
    },
    answers: [
      {
        id: 'a0',
        questionIndex: 0,
        regionPath: 'exam/a0.jpg',
        transcript: null,
        needsManual: false,
      },
      {
        id: 'a1',
        questionIndex: 1,
        regionPath: 'exam/a1.jpg',
        transcript: null,
        needsManual: false,
      },
    ],
    ...patch,
  }) as unknown as ScriptForGrading;

const suggestion = (
  patch: Partial<EssayGradeSuggestion> = {},
): EssayGradeSuggestion => ({
  transcript: 'Dò tuyến tính tìm ô trống kế tiếp',
  scores: [
    { criterion: 0, points: 2 },
    { criterion: 1, points: 0.5 },
  ],
  comment: 'Nêu đúng ý tưởng, ví dụ chưa đủ.',
  confidence: 0.9,
  legible: true,
  usage: { model: 'gemini-4-hydrogen', units: 1200, costUsd: 0.02 },
  ...patch,
});

function setup(opts: { configured?: boolean; spent?: number } = {}) {
  const repo = {
    findScriptForGrading: jest.fn(),
    markManual: jest.fn(),
    setScriptStatus: jest.fn(),
    saveSuggestion: jest.fn(),
    recordAiCall: jest.fn(),
    sumAiCost: jest.fn().mockResolvedValue(opts.spent ?? 0),
    sumAiCostSince: jest.fn().mockResolvedValue(0),
    listScriptIdsByStatus: jest.fn().mockResolvedValue([]),
    listExamsToPurge: jest.fn().mockResolvedValue([]),
    listImagePaths: jest.fn(),
    markImagesPurged: jest.fn(),
  };
  const grader = { configured: opts.configured ?? true, suggest: jest.fn() };
  const images = {
    get: jest.fn().mockResolvedValue(Buffer.from('vung')),
    remove: jest.fn().mockResolvedValue(undefined),
  };
  const config = { get: jest.fn().mockReturnValue(undefined) };
  const queue = new EssayGradingQueue(
    repo as never,
    grader as never,
    images as never,
    { now: () => NOW } as never,
    config as never,
  );
  return { queue, repo, grader, images };
}

describe('EssayGradingQueue.gradeScript', () => {
  it('gợi ý từng câu, ghi nhật ký gọi AI, rồi chuyển bài sang chờ duyệt (RB-78, RB-81)', async () => {
    const { queue, repo, grader } = setup();
    repo.findScriptForGrading.mockResolvedValue(script());
    grader.suggest.mockResolvedValue(suggestion());
    await queue.gradeScript('s1');
    expect(grader.suggest).toHaveBeenCalledTimes(2);
    expect(grader.suggest.mock.calls[0][0]).toMatchObject({
      questionText: 'Trình bày dò tuyến tính.',
      rubric: [
        { description: 'Ý tưởng', points: 2 },
        { description: 'Ví dụ', points: 1 },
      ],
    });
    expect(repo.saveSuggestion).toHaveBeenCalledWith(
      'a0',
      expect.objectContaining({ needsManual: false, aiConfidence: 0.9 }),
    );
    expect(repo.recordAiCall).toHaveBeenCalledWith(
      expect.objectContaining({
        examId: EXAM_ID,
        questionIndex: 0,
        ok: true,
        costUsd: 0.02,
        at: NOW,
      }),
    );
    expect(repo.setScriptStatus).toHaveBeenCalledWith('s1', 'NEEDS_REVIEW');
  });

  it('độ tin cậy dưới ngưỡng hoặc không đọc được chữ thì cần chấm tay (RB-79)', async () => {
    const { queue, repo, grader } = setup();
    repo.findScriptForGrading.mockResolvedValue(script());
    grader.suggest
      .mockResolvedValueOnce(suggestion({ confidence: 0.5 }))
      .mockResolvedValueOnce(suggestion({ legible: false, confidence: 0 }));
    await queue.gradeScript('s1');
    expect(repo.saveSuggestion).toHaveBeenNthCalledWith(
      1,
      'a0',
      expect.objectContaining({ needsManual: true }),
    );
    expect(repo.saveSuggestion).toHaveBeenNthCalledWith(
      2,
      'a1',
      expect.objectContaining({ needsManual: true }),
    );
  });

  it('AI tắt cho bài hoặc chưa có khoá: không gọi AI, mọi câu chấm tay (NFR-14)', async () => {
    for (const s of [setup(), setup({ configured: false })]) {
      s.repo.findScriptForGrading.mockResolvedValue(
        script({}, s.grader.configured ? false : true),
      );
      await s.queue.gradeScript('s1');
      expect(s.grader.suggest).not.toHaveBeenCalled();
      expect(s.repo.markManual).toHaveBeenCalledWith(['a0', 'a1']);
      expect(s.repo.setScriptStatus).toHaveBeenCalledWith('s1', 'NEEDS_REVIEW');
    }
  });

  it('bị từ chối hay lỗi: ghi nhật ký kèm mã lỗi và chi phí đã tốn, câu chấm tay, câu sau vẫn chạy', async () => {
    const { queue, repo, grader } = setup();
    repo.findScriptForGrading.mockResolvedValue(script());
    grader.suggest
      .mockRejectedValueOnce(
        new EssayGraderError('REFUSAL', 'từ chối', {
          model: 'gemini-4-hydrogen',
          units: 300,
          costUsd: 0.004,
        }),
      )
      .mockResolvedValueOnce(suggestion());
    await queue.gradeScript('s1');
    expect(repo.recordAiCall).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        ok: false,
        errorCode: 'REFUSAL',
        costUsd: 0.004,
      }),
    );
    expect(repo.markManual).toHaveBeenCalledWith(['a0']);
    expect(repo.saveSuggestion).toHaveBeenCalledWith('a1', expect.anything());
  });

  it('chạm hạn mức chi phí của bài thì dừng, câu còn lại chấm tay, không gọi AI (RB-81)', async () => {
    const { queue, repo, grader } = setup({ spent: 5 });
    repo.findScriptForGrading.mockResolvedValue(script());
    await queue.gradeScript('s1');
    expect(grader.suggest).not.toHaveBeenCalled();
    expect(repo.markManual).toHaveBeenCalledWith(['a0', 'a1']);
    expect(repo.setScriptStatus).toHaveBeenCalledWith('s1', 'NEEDS_REVIEW');
  });

  it('bỏ qua bài không còn ở AI_PENDING và câu đã có gợi ý', async () => {
    const { queue, repo, grader } = setup();
    repo.findScriptForGrading.mockResolvedValueOnce(
      script({ status: 'NEEDS_REVIEW' }),
    );
    await queue.gradeScript('s1');
    expect(grader.suggest).not.toHaveBeenCalled();
    repo.findScriptForGrading.mockResolvedValueOnce(
      script({
        answers: [
          {
            id: 'a0',
            questionIndex: 0,
            regionPath: 'exam/a0.jpg',
            transcript: 'đã có',
            needsManual: false,
          },
        ] as never,
      }),
    );
    await queue.gradeScript('s1');
    expect(grader.suggest).not.toHaveBeenCalled();
  });

  it('khởi động lại thì nhặt lại các bài đang chờ gợi ý', async () => {
    const { queue, repo, grader } = setup();
    repo.listScriptIdsByStatus.mockResolvedValue(['s1']);
    repo.findScriptForGrading.mockResolvedValue(script());
    grader.suggest.mockResolvedValue(suggestion());
    await queue.onModuleInit();
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(repo.findScriptForGrading).toHaveBeenCalledWith('s1');
  });
});

describe('EssayGradingQueue.purgeExpiredImages (RB-53)', () => {
  it('xoá ảnh bài công bố quá 30 ngày, giữ điểm, ghi mốc đã xoá', async () => {
    const { queue, repo, images } = setup();
    repo.listExamsToPurge.mockResolvedValue([EXAM_ID]);
    repo.listImagePaths.mockResolvedValue(['e/trang.jpg', 'e/q0.jpg']);
    await expect(queue.purgeExpiredImages()).resolves.toBe(1);
    expect(repo.listExamsToPurge).toHaveBeenCalledWith(
      new Date(NOW.getTime() - 30 * 24 * 60 * 60 * 1000),
    );
    expect(images.remove).toHaveBeenCalledWith(['e/trang.jpg', 'e/q0.jpg']);
    expect(repo.markImagesPurged).toHaveBeenCalledWith(EXAM_ID, NOW);
  });

  it('onModuleInit hẹn giờ dọn ảnh, onModuleDestroy huỷ hẹn giờ', async () => {
    const { queue, repo } = setup();
    await queue.onModuleInit();
    expect(repo.listExamsToPurge).toHaveBeenCalled();
    queue.onModuleDestroy();
  });
});

describe('EssayGradingQueue, SCRUM-181', () => {
  const flush = () => new Promise((r) => setImmediate(r));

  it('xếp hàng lại bài đang chấm thì chấm thêm một lượt sau khi lượt hiện tại xong', async () => {
    const { queue } = setup();
    let finishFirst: () => void = () => undefined;
    const spy = jest
      .spyOn(queue, 'gradeScript')
      .mockImplementationOnce(() => new Promise<void>((r) => (finishFirst = r)))
      .mockResolvedValue(undefined);
    queue.enqueue('s1');
    await flush();
    queue.enqueue('s1'); // rubric đổi trong lúc đang chấm
    expect(spy).toHaveBeenCalledTimes(1);
    finishFirst();
    await flush();
    await flush();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('tắt AI giữa lúc đang chấm: không gọi AI cho câu còn lại, câu đó chấm tay (NFR-14, AC-28)', async () => {
    const { queue, repo, grader } = setup();
    let saved = false;
    repo.saveSuggestion.mockImplementation(async () => {
      saved = true;
    });
    repo.findScriptForGrading.mockImplementation(async () =>
      saved ? script({}, false) : script(),
    );
    grader.suggest.mockResolvedValue(suggestion());
    await queue.gradeScript('s1');
    expect(grader.suggest).toHaveBeenCalledTimes(1);
    expect(repo.markManual).toHaveBeenCalledWith(['a1']);
  });

  it('rubric đổi trong lúc AI đang chấm một câu: bỏ gợi ý theo rubric cũ, bài vẫn chờ gợi ý', async () => {
    const { queue, repo, grader } = setup();
    let calls = 0;
    grader.suggest.mockImplementation(async () => {
      calls++;
      return suggestion();
    });
    const changed = script();
    (changed.exam.questions[0] as { rubric: unknown }).rubric = [
      { description: 'Ý tưởng', points: 1 },
      { description: 'Ví dụ', points: 2 },
    ];
    repo.findScriptForGrading.mockImplementation(async () =>
      calls >= 1 ? changed : script(),
    );
    await queue.gradeScript('s1');
    const savedIds = repo.saveSuggestion.mock.calls.map((c) => c[0]);
    expect(savedIds).not.toContain('a0');
    expect(repo.setScriptStatus).not.toHaveBeenCalledWith('s1', 'NEEDS_REVIEW');
  });
});
