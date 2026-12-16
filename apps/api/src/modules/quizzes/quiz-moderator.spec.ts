import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation';
import {
  createQuizModerator,
  DisabledQuizModerator,
  GeminiQuizModerator,
  moderationText,
  normalizeModeration,
  OpenAiCompatibleQuizModerator,
  QuizModeratorError,
  type QuizModerationInput,
} from './quiz-moderator';

describe('quiz-moderator (F53, RB-99)', () => {
  it('normalizeModeration: an toàn thì bỏ nhóm', () => {
    expect(
      normalizeModeration({
        verdict: 'SAFE',
        categories: ['HATE'],
        reason: '',
      }),
    ).toEqual({ verdict: 'SAFE', categories: [], reason: '' });
  });

  it('normalizeModeration: nghi ngờ bỏ nhóm lạ, không có nhóm thì OTHER', () => {
    expect(
      normalizeModeration({
        verdict: 'SUSPICIOUS',
        categories: ['HATE', 'LẠ', 'HATE'],
        reason: 'Câu 2',
      }),
    ).toEqual({ verdict: 'SUSPICIOUS', categories: ['HATE'], reason: 'Câu 2' });
    expect(
      normalizeModeration({ verdict: 'SUSPICIOUS', categories: [] }).categories,
    ).toEqual(['OTHER']);
  });

  it('normalizeModeration: sai định dạng thì INVALID_OUTPUT', () => {
    expect(() => normalizeModeration({ verdict: 'MAYBE' })).toThrow(
      QuizModeratorError,
    );
    expect(() => normalizeModeration(null)).toThrow(QuizModeratorError);
  });

  it('moderationText: chỉ nội dung quiz, đánh chữ cái lựa chọn', () => {
    const text = moderationText({
      title: 'Cây AVL',
      description: '',
      questions: [{ text: 'Độ cao?', options: ['1', '2'] }],
    });
    expect(text).toBe(
      'Tên quiz: Cây AVL\nMô tả: (không có)\nCâu 1: Độ cao?\n  A. 1\n  B. 2',
    );
  });

  it('moderationText: cắt bớt khi quá dài', () => {
    const text = moderationText({
      title: 'x',
      description: 'a'.repeat(40_000),
      questions: [],
    });
    expect(text.endsWith('(đã cắt bớt phần cuối)')).toBe(true);
    expect(text.length).toBeLessThan(31_000);
  });
});

const QUIZ: QuizModerationInput = {
  title: 'CSC10004 Cấu trúc dữ liệu',
  description: 'Ôn tập cây AVL',
  questions: [{ text: 'Độ cao tối đa?', options: ['O(log n)', 'O(n)'] }],
};

function configOf(env: Partial<Env>): ConfigService<Env, true> {
  return {
    get: (key: keyof Env) => env[key],
  } as unknown as ConfigService<Env, true>;
}

function chatResponse(body: unknown, init: { status?: number } = {}): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('OpenAiCompatibleQuizModerator (ADR-0010)', () => {
  const options = {
    baseUrl: 'http://localhost:11434/v1/',
    model: 'gemma4:26b-a4b',
  };

  it('gửi lời nhắc và schema tới /chat/completions, trả kết luận kèm token', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      chatResponse({
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({
                verdict: 'SUSPICIOUS',
                categories: ['SCAM_SPAM'],
                reason: 'Câu 1 quảng cáo',
              }),
            },
          },
        ],
        usage: { prompt_tokens: 800, completion_tokens: 40 },
      }),
    );
    const moderator = new OpenAiCompatibleQuizModerator(
      { ...options, apiKey: 'khoa-thu' },
      fetchFn,
    );

    const result = await moderator.check(QUIZ);

    expect(result).toMatchObject({
      verdict: 'SUSPICIOUS',
      categories: ['SCAM_SPAM'],
      reason: 'Câu 1 quảng cáo',
      model: 'gemma4:26b-a4b',
      inputTokens: 800,
      outputTokens: 40,
      units: 840,
      costUsd: 0,
    });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('http://localhost:11434/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer khoa-thu');
    const sent = JSON.parse(init.body);
    expect(sent.model).toBe('gemma4:26b-a4b');
    expect(sent.messages[1].content).toBe(moderationText(QUIZ));
    expect(sent.response_format.type).toBe('json_schema');
    expect(sent.response_format.json_schema.strict).toBe(true);
    expect(sent).not.toHaveProperty('reasoning_effort');
  });

  it('có reasoningEffort thì gửi reasoning_effort', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      chatResponse({
        choices: [
          {
            message: {
              content: '{"verdict":"SAFE","categories":[],"reason":""}',
            },
          },
        ],
      }),
    );
    await new OpenAiCompatibleQuizModerator(
      { ...options, reasoningEffort: 'none' },
      fetchFn,
    ).check(QUIZ);

    expect(JSON.parse(fetchFn.mock.calls[0][1].body).reasoning_effort).toBe(
      'none',
    );
  });

  it('không có khoá thì không gửi Authorization', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      chatResponse({
        choices: [
          {
            message: {
              content: '{"verdict":"SAFE","categories":[],"reason":""}',
            },
          },
        ],
      }),
    );
    const result = await new OpenAiCompatibleQuizModerator(
      options,
      fetchFn,
    ).check(QUIZ);

    expect(result.verdict).toBe('SAFE');
    expect(fetchFn.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it('mô hình từ chối thì nghi ngờ, không lỗi', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      chatResponse({
        choices: [{ finish_reason: 'content_filter', message: {} }],
      }),
    );
    const result = await new OpenAiCompatibleQuizModerator(
      options,
      fetchFn,
    ).check(QUIZ);

    expect(result).toMatchObject({
      verdict: 'SUSPICIOUS',
      categories: ['OTHER'],
    });
  });

  it('HTTP lỗi hay mạng lỗi thì API_ERROR kèm thời gian', async () => {
    const httpError = new OpenAiCompatibleQuizModerator(
      options,
      jest
        .fn()
        .mockResolvedValue(chatResponse({ error: 'rate' }, { status: 429 })),
    );
    await expect(httpError.check(QUIZ)).rejects.toMatchObject({
      code: 'API_ERROR',
      model: 'gemma4:26b-a4b',
    });

    const networkError = new OpenAiCompatibleQuizModerator(
      options,
      jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    );
    const error = await networkError.check(QUIZ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(QuizModeratorError);
    expect((error as QuizModeratorError).message).toBe('ECONNREFUSED');
    expect((error as QuizModeratorError).usage?.latencyMs).toEqual(
      expect.any(Number),
    );
  });

  it('đầu ra không phải JSON thì INVALID_OUTPUT kèm token', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      chatResponse({
        choices: [{ message: { content: 'SAFE' } }],
        usage: { prompt_tokens: 10, completion_tokens: 1 },
      }),
    );
    const error = await new OpenAiCompatibleQuizModerator(options, fetchFn)
      .check(QUIZ)
      .catch((e: unknown) => e);

    expect(error).toMatchObject({
      code: 'INVALID_OUTPUT',
      usage: expect.objectContaining({ inputTokens: 10, outputTokens: 1 }),
    });
  });

  it('thiếu địa chỉ hay mô hình thì NOT_CONFIGURED, không gọi mạng', async () => {
    const fetchFn = jest.fn();
    const moderator = new OpenAiCompatibleQuizModerator(
      { baseUrl: 'http://localhost:11434/v1' },
      fetchFn,
    );

    expect(moderator.configured).toBe(false);
    await expect(moderator.check(QUIZ)).rejects.toMatchObject({
      code: 'NOT_CONFIGURED',
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('createQuizModerator chọn adapter theo QUIZ_MODERATION_PROVIDER', () => {
  it('để trống thì không kiểm bằng AI dù có GEMINI_API_KEY', async () => {
    const moderator = createQuizModerator(
      configOf({ GEMINI_API_KEY: 'khoa-gemini' }),
    );

    expect(moderator).toBeInstanceOf(DisabledQuizModerator);
    await expect(moderator.check(QUIZ)).rejects.toMatchObject({
      code: 'NOT_CONFIGURED',
    });
  });

  it('gemini thì GeminiQuizModerator', () => {
    const moderator = createQuizModerator(
      configOf({
        QUIZ_MODERATION_PROVIDER: 'gemini',
        GEMINI_API_KEY: 'khoa-gemini',
      }),
    );

    expect(moderator).toBeInstanceOf(GeminiQuizModerator);
    expect(moderator.configured).toBe(true);
  });

  it('openai-compatible thì adapter kiểu OpenAI theo địa chỉ và mô hình', () => {
    const moderator = createQuizModerator(
      configOf({
        QUIZ_MODERATION_PROVIDER: 'openai-compatible',
        QUIZ_MODERATION_BASE_URL: 'http://localhost:11434/v1',
        QUIZ_MODERATION_MODEL: 'gemma4:26b-a4b',
      }),
    );

    expect(moderator).toBeInstanceOf(OpenAiCompatibleQuizModerator);
    expect(moderator.configured).toBe(true);
  });
});
