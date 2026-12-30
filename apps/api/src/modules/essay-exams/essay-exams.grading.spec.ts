import {
  EssayGraderError,
  type EssayGradeSuggestion,
} from './essay-exams.grader';
import {
  EssayGradingQueue,
  describeError,
  vnMonthStart,
} from './essay-exams.grading';
import type { ScriptForGrading } from './essay-exams.repository';

// Hàng đợi gợi ý điểm (F29): repository, kho ảnh và bộ chấm là đối tượng giả; không gọi AI thật.

const NOW = new Date('2026-11-21T08:00:00.000Z');
const EXAM_ID = '0f000000-0000-4000-8000-000000000001';
const OWNER_ID = 'gv-1';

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
      ownerId: OWNER_ID,
      classroom: { orgId: 'org-1' },
      title: 'Giữa kỳ CSC10004',
      aiEnabled,
      aiBudgetNotifiedAt: null,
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
  usage: {
    model: 'gemini-4-hydrogen',
    units: 1200,
    costUsd: 0.02,
    attempts: 1,
    inputTokens: 900,
    outputTokens: 300,
    latencyMs: 900,
  },
  ...patch,
});

function setup(
  opts: { configured?: boolean; spent?: number; spentMonth?: number } = {},
) {
  const repo = {
    findScriptForGrading: jest.fn(),
    markManual: jest.fn(),
    claimScript: jest.fn().mockResolvedValue(true),
    renewScript: jest.fn().mockResolvedValue(true),
    finishGrading: jest.fn(),
    saveSuggestion: jest.fn(),
    recordAiCall: jest.fn(),
    sumAiCost: jest.fn().mockResolvedValue(opts.spent ?? 0),
    sumAiCostSince: jest.fn().mockResolvedValue(opts.spentMonth ?? 0),
    markBudgetNotified: jest.fn(),
    listScriptsToGrade: jest.fn().mockResolvedValue([]),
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
  const events = { emit: jest.fn() };
  // Gói của lớp (RB-134): mặc định có AI và còn lượt.
  const plans = { aiGradingAccess: jest.fn().mockResolvedValue('OK') };
  const queue = new EssayGradingQueue(
    repo as never,
    grader as never,
    images as never,
    { now: () => NOW } as never,
    config as never,
    plans as never,
    events as never,
  );
  return { queue, repo, grader, images, events, plans };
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
      expect.objectContaining({
        needsManual: false,
        manualReason: null,
        aiConfidence: 0.9,
      }),
    );
    // Ghi chủ bài, token vào, token ra, thời gian phản hồi (RB-119); tổ chức do repository lấy theo lớp.
    expect(repo.recordAiCall).toHaveBeenCalledWith({
      examId: EXAM_ID,
      questionIndex: 0,
      model: 'gemini-4-hydrogen',
      units: 1200,
      costUsd: 0.02,
      ok: true,
      errorCode: null,
      attempts: 1,
      accountId: OWNER_ID,
      inputTokens: 900,
      outputTokens: 300,
      latencyMs: 900,
      at: NOW,
    });
    expect(repo.finishGrading).toHaveBeenCalledWith('s1', expect.any(String));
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
      expect.objectContaining({
        needsManual: true,
        manualReason: 'LOW_CONFIDENCE',
      }),
    );
    expect(repo.saveSuggestion).toHaveBeenNthCalledWith(
      2,
      'a1',
      expect.objectContaining({ needsManual: true, manualReason: 'ILLEGIBLE' }),
    );
  });

  it('AI tắt cho bài hoặc chưa có khoá: không gọi AI, mọi câu chấm tay (NFR-14)', async () => {
    for (const s of [setup(), setup({ configured: false })]) {
      s.repo.findScriptForGrading.mockResolvedValue(
        script({}, s.grader.configured ? false : true),
      );
      await s.queue.gradeScript('s1');
      expect(s.grader.suggest).not.toHaveBeenCalled();
      expect(s.repo.markManual).toHaveBeenCalledWith(
        ['a0', 'a1'],
        'AI_DISABLED',
      );
      expect(s.repo.finishGrading).toHaveBeenCalledWith(
        's1',
        expect.any(String),
      );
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
          attempts: 1,
          inputTokens: 225,
          outputTokens: 75,
          latencyMs: 900,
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
        accountId: OWNER_ID,
        inputTokens: 225,
        outputTokens: 75,
        latencyMs: 900,
      }),
    );
    expect(repo.markManual).toHaveBeenCalledWith(['a0'], 'AI_ERROR');
    expect(repo.saveSuggestion).toHaveBeenCalledWith('a1', expect.anything());
  });

  it('gói không có AI thì chấm tay như AI tắt; hết lượt tháng thì BUDGET, báo scope MONTH (RB-117, RB-134)', async () => {
    const none = setup();
    none.plans.aiGradingAccess.mockResolvedValue('NO_FEATURE');
    none.repo.findScriptForGrading.mockResolvedValue(script());
    await none.queue.gradeScript('s1');
    expect(none.grader.suggest).not.toHaveBeenCalled();
    expect(none.repo.markManual).toHaveBeenCalledWith(
      ['a0', 'a1'],
      'AI_DISABLED',
    );

    const out = setup();
    out.plans.aiGradingAccess.mockResolvedValue('NO_QUOTA');
    out.repo.findScriptForGrading.mockResolvedValue(script());
    await out.queue.gradeScript('s1');
    expect(out.grader.suggest).not.toHaveBeenCalled();
    expect(out.repo.markManual).toHaveBeenCalledWith(['a0', 'a1'], 'BUDGET');
    expect(out.events.emit).toHaveBeenCalledWith(
      'essay.ai-budget-reached',
      expect.objectContaining({ scope: 'MONTH' }),
    );
  });

  it('chạm hạn mức chi phí của bài thì dừng, câu còn lại chấm tay, không gọi AI (RB-81)', async () => {
    const { queue, repo, grader } = setup({ spent: 5 });
    repo.findScriptForGrading.mockResolvedValue(script());
    await queue.gradeScript('s1');
    expect(grader.suggest).not.toHaveBeenCalled();
    expect(repo.markManual).toHaveBeenCalledWith(['a0', 'a1'], 'BUDGET');
    expect(repo.finishGrading).toHaveBeenCalledWith('s1', expect.any(String));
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
    repo.listScriptsToGrade.mockResolvedValue(['s1']);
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
    expect(repo.markManual).toHaveBeenCalledWith(['a1'], 'AI_DISABLED');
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
  });
});

describe('EssayGradingQueue, SCRUM-182', () => {
  it('chạm hạn mức của bài: câu còn lại chấm tay lý do BUDGET, báo chủ bài một lần (RB-81)', async () => {
    const { queue, repo, events } = setup({ spent: 5 });
    repo.findScriptForGrading.mockResolvedValue(script());
    await queue.gradeScript('s1');
    expect(repo.markBudgetNotified).toHaveBeenCalledWith(EXAM_ID, NOW);
    expect(events.emit).toHaveBeenCalledWith('essay.ai-budget-reached', {
      accountId: 'gv-1',
      examId: EXAM_ID,
      examTitle: 'Giữa kỳ CSC10004',
      scope: 'EXAM',
    });
  });

  it('chạm hạn mức tháng giữa chừng: câu đã gợi ý giữ nguyên, câu sau chấm tay, báo scope MONTH', async () => {
    const { queue, repo, grader, events } = setup();
    repo.findScriptForGrading.mockResolvedValue(script());
    grader.suggest.mockResolvedValue(suggestion());
    repo.sumAiCostSince.mockResolvedValueOnce(0).mockResolvedValue(100);
    await queue.gradeScript('s1');
    expect(grader.suggest).toHaveBeenCalledTimes(1);
    expect(repo.saveSuggestion).toHaveBeenCalledWith('a0', expect.anything());
    expect(repo.markManual).toHaveBeenCalledWith(['a1'], 'BUDGET');
    expect(events.emit).toHaveBeenCalledWith(
      'essay.ai-budget-reached',
      expect.objectContaining({ scope: 'MONTH' }),
    );
  });

  it('đã báo trong tháng này thì không báo lại; báo từ tháng trước thì báo lại', async () => {
    for (const [notifiedAt, expected] of [
      [new Date('2026-11-05T00:00:00.000Z'), 0],
      [new Date('2026-10-31T16:59:00.000Z'), 1], // 23:59 ngày 31/10 giờ Việt Nam
    ] as const) {
      const { queue, repo, events } = setup({ spent: 5 });
      const s = script();
      (s.exam as { aiBudgetNotifiedAt: Date | null }).aiBudgetNotifiedAt =
        notifiedAt;
      repo.findScriptForGrading.mockResolvedValue(s);
      await queue.gradeScript('s1');
      expect(events.emit).toHaveBeenCalledTimes(expected);
      expect(repo.markManual).toHaveBeenCalledWith(['a0', 'a1'], 'BUDGET');
    }
  });

  it('hạn mức tháng tính từ 00:00 ngày 1 giờ Việt Nam', async () => {
    expect(vnMonthStart(new Date('2026-11-21T08:00:00.000Z'))).toEqual(
      new Date('2026-10-31T17:00:00.000Z'),
    );
    // 18:00 UTC ngày 30/11 đã là 01:00 ngày 1/12 giờ Việt Nam.
    expect(vnMonthStart(new Date('2026-11-30T18:00:00.000Z'))).toEqual(
      new Date('2026-11-30T17:00:00.000Z'),
    );
    const { queue, repo } = setup();
    repo.findScriptForGrading.mockResolvedValue(script());
    await queue.gradeScript('s1').catch(() => undefined);
    expect(repo.sumAiCostSince).toHaveBeenCalledWith(
      new Date('2026-10-31T17:00:00.000Z'),
    );
  });

  it('nhật ký ghi số lần gửi, kể cả khi lỗi sau các lần thử lại (RB-81)', async () => {
    const { queue, repo, grader } = setup();
    repo.findScriptForGrading.mockResolvedValue(script());
    grader.suggest
      .mockResolvedValueOnce(
        suggestion({
          usage: {
            model: 'gemini-4-hydrogen',
            units: 1200,
            costUsd: 0.02,
            attempts: 2,
            inputTokens: 900,
            outputTokens: 300,
            latencyMs: 900,
          },
        }),
      )
      .mockRejectedValueOnce(
        new EssayGraderError('API_ERROR', '503', {
          model: 'gemini-4-hydrogen',
          units: 0,
          costUsd: 0,
          attempts: 3,
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: 900,
        }),
      );
    await queue.gradeScript('s1');
    expect(repo.recordAiCall).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ ok: true, attempts: 2 }),
    );
    expect(repo.recordAiCall).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        ok: false,
        errorCode: 'API_ERROR',
        attempts: 3,
      }),
    );
  });
});

describe('describeError: log khi gọi AI lỗi', () => {
  it('ghi mã lỗi, mã HTTP và số lần gửi, không có nội dung bài làm', () => {
    const usage = {
      model: 'gemini-4-hydrogen',
      units: 0,
      costUsd: 0,
      attempts: 3,
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: 900,
    };
    expect(
      describeError(
        new EssayGraderError('API_ERROR', '503 quá tải', usage, 503),
      ),
    ).toBe('API_ERROR, HTTP 503, 3 lần gửi');
    expect(
      describeError(new EssayGraderError('API_ERROR', 'fetch failed', usage)),
    ).toBe('API_ERROR, 3 lần gửi');
    expect(describeError(new EssayGraderError('REFUSAL', 'chặn'))).toBe(
      'REFUSAL',
    );
    expect(describeError(new Error('x'))).toBe('INTERNAL');
  });
});

describe('EssayGradingQueue: hai bản API chạy cùng lúc (SCRUM-290)', () => {
  const flush = async () => {
    for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  };

  /** Database giả dùng chung giữa các bản API: một bài làm hai câu, có lượt chấm (lease) như essay_scripts. */
  function sharedDb() {
    const row = {
      status: 'AI_PENDING',
      lease: null as string | null,
      until: null as Date | null,
      answers: ['a0', 'a1'].map((id, questionIndex) => ({
        id,
        questionIndex,
        regionPath: `exam/${id}.jpg`,
        transcript: null as string | null,
        needsManual: false,
      })),
    };
    const clock = { now: NOW };
    const held = (lease: string) =>
      row.lease === lease && row.status === 'AI_PENDING';
    const repo = {
      findScriptForGrading: jest.fn(async () =>
        script({
          status: row.status as never,
          answers: row.answers.map((a) => ({ ...a })) as never,
        }),
      ),
      claimScript: jest.fn(
        async (_id: string, lease: string, now: Date, until: Date) => {
          if (row.status !== 'AI_PENDING') return false;
          if (row.until && row.until >= now) return false;
          Object.assign(row, { lease, until });
          return true;
        },
      ),
      renewScript: jest.fn(async (_id: string, lease: string, until: Date) => {
        if (!held(lease)) return false;
        row.until = until;
        return true;
      }),
      finishGrading: jest.fn(async (_id: string, lease: string) => {
        if (!held(lease)) return;
        if (row.answers.every((a) => a.transcript !== null || a.needsManual))
          row.status = 'NEEDS_REVIEW';
        Object.assign(row, { lease: null, until: null });
      }),
      saveSuggestion: jest.fn(async (id: string, d: { transcript: string }) => {
        const a = row.answers.find((x) => x.id === id);
        if (a) a.transcript = d.transcript;
      }),
      markManual: jest.fn(async (ids: string[]) => {
        for (const a of row.answers)
          if (ids.includes(a.id)) a.needsManual = true;
      }),
      recordAiCall: jest.fn(),
      sumAiCost: jest.fn().mockResolvedValue(0),
      sumAiCostSince: jest.fn().mockResolvedValue(0),
      listScriptsToGrade: jest.fn(async (now: Date) =>
        row.status === 'AI_PENDING' && !(row.until && row.until >= now)
          ? ['s1']
          : [],
      ),
      listExamsToPurge: jest.fn().mockResolvedValue([]),
    };
    const grader = { configured: true, suggest: jest.fn() };
    const instance = () =>
      new EssayGradingQueue(
        repo as never,
        grader as never,
        { get: jest.fn().mockResolvedValue(Buffer.from('vung')) } as never,
        { now: () => clock.now } as never,
        { get: jest.fn().mockReturnValue(undefined) } as never,
        { aiGradingAccess: jest.fn().mockResolvedValue('OK') } as never,
      );
    /** Như resetSuggestions khi giảng viên sửa rubric: xoá gợi ý, thu hồi lượt chấm. */
    const resetSuggestions = () => {
      for (const a of row.answers)
        Object.assign(a, { transcript: null, needsManual: false });
      Object.assign(row, { status: 'AI_PENDING', lease: null, until: null });
    };
    return { row, clock, repo, grader, instance, resetSuggestions };
  }

  it('hai bản cùng nhặt một bài: mỗi câu chỉ gọi AI một lần', async () => {
    const { row, grader, instance } = sharedDb();
    grader.suggest.mockImplementation(async () => {
      await new Promise((r) => setImmediate(r));
      return suggestion();
    });
    await Promise.all([
      instance().gradeScript('s1'),
      instance().gradeScript('s1'),
    ]);
    expect(grader.suggest).toHaveBeenCalledTimes(2);
    expect(row).toMatchObject({ status: 'NEEDS_REVIEW', lease: null });
  });

  it('rubric đổi khi đang chấm câu sau: bài vẫn chờ gợi ý, lượt sau chấm lại cả câu đã xoá gợi ý', async () => {
    const { row, grader, instance, resetSuggestions } = sharedDb();
    grader.suggest
      .mockResolvedValueOnce(suggestion())
      .mockImplementationOnce(async () => {
        resetSuggestions();
        return suggestion();
      })
      .mockResolvedValue(suggestion());
    const queue = instance();
    await queue.gradeScript('s1');
    expect(row.status).toBe('AI_PENDING');
    expect(row.answers.map((a) => a.transcript)).toEqual([null, null]);
    await queue.gradeScript('s1');
    expect(row.status).toBe('NEEDS_REVIEW');
    expect(row.answers.every((a) => a.transcript !== null)).toBe(true);
  });

  it('lượt chấm bị thu hồi khi AI báo lỗi: không đánh dấu chấm tay lên câu bản khác đang chấm', async () => {
    const { repo, grader, instance, resetSuggestions } = sharedDb();
    grader.suggest.mockImplementationOnce(async () => {
      resetSuggestions();
      throw new EssayGraderError('API_ERROR', '503');
    });
    await instance().gradeScript('s1');
    expect(grader.suggest).toHaveBeenCalledTimes(1);
    expect(repo.recordAiCall).toHaveBeenCalledTimes(1);
    expect(repo.markManual).not.toHaveBeenCalled();
  });

  it('bản cũ tắt giữa chừng: bản mới chờ lượt chấm hết hạn rồi nhặt lại bài', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate'] });
    try {
      const { row, clock, grader, instance } = sharedDb();
      Object.assign(row, {
        lease: 'ban-cu',
        until: new Date(NOW.getTime() + 60_000),
      });
      grader.suggest.mockResolvedValue(suggestion());
      const queue = instance();
      await queue.onModuleInit();
      await flush();
      expect(grader.suggest).not.toHaveBeenCalled();

      clock.now = new Date(NOW.getTime() + 61_000);
      jest.advanceTimersByTime(60_000);
      await flush();
      expect(grader.suggest).toHaveBeenCalledTimes(2);
      expect(row.status).toBe('NEEDS_REVIEW');
      queue.onModuleDestroy();
    } finally {
      jest.useRealTimers();
    }
  });
});
