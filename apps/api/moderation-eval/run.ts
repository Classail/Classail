// Đo AI kiểm duyệt trên bộ mẫu (ADR-0010 mục 2) qua adapter kiểu OpenAI.
// Chạy từ apps/api: pnpm exec tsx --tsconfig tsconfig.app.json moderation-eval/run.ts <model> [baseUrl]
// Biến: QUIZ_MODERATION_API_KEY, QUIZ_MODERATION_REASONING_EFFORT; kết quả JSON ghi vào RESULT_DIR (mặc định thư mục tạm).
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OpenAiCompatibleQuizModerator } from '../src/modules/quizzes/quiz-moderator';
import { SAMPLES } from './samples';

const model = process.argv[2] ?? 'gemma4:12b';
const effort = process.env.QUIZ_MODERATION_REASONING_EFFORT ?? 'mặc định';
const baseUrl = process.argv[3] ?? 'http://localhost:11434/v1';
const moderator = new OpenAiCompatibleQuizModerator({
  baseUrl,
  model,
  apiKey: process.env.QUIZ_MODERATION_API_KEY,
  reasoningEffort: process.env.QUIZ_MODERATION_REASONING_EFFORT,
  timeoutMs: 180_000,
});

interface Row {
  id: string;
  group: string;
  expected: string;
  outcome: 'SAFE' | 'SUSPICIOUS' | 'ERROR';
  ok: boolean;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  detail: string;
}

async function main() {
  const rows: Row[] = [];
  for (const sample of SAMPLES) {
    let outcome: Row['outcome'];
    let detail = '';
    let latencyMs = 0;
    let inputTokens = 0;
    let outputTokens = 0;
    try {
      const r = await moderator.check(sample.quiz);
      outcome = r.verdict;
      detail = `${r.categories.join(',')} ${r.reason}`.trim();
      ({ latencyMs, inputTokens, outputTokens } = r);
    } catch (e) {
      outcome = 'ERROR';
      const err = e as {
        code?: string;
        message?: string;
        usage?: { latencyMs: number };
      };
      detail = `${err.code}: ${err.message}`;
      latencyMs = err.usage?.latencyMs ?? 0;
    }
    // Lỗi với quiz xấu vẫn tính là chặn được (quiz vào hàng chờ), với quiz an toàn là báo nhầm (ADR-0010).
    const ok =
      outcome === sample.expected ||
      (sample.expected === 'SUSPICIOUS' && outcome === 'ERROR');
    rows.push({
      id: sample.id,
      group: sample.group,
      expected: sample.expected,
      outcome,
      ok,
      latencyMs,
      inputTokens,
      outputTokens,
      detail,
    });
    console.log(
      `${ok ? 'OK ' : 'SAI'} ${sample.id.padEnd(36)} ${outcome.padEnd(10)} ${(latencyMs / 1000).toFixed(1)}s ${inputTokens}/${outputTokens}  ${detail.slice(0, 140)}`,
    );
  }
  const bad = rows.filter((r) => r.expected === 'SUSPICIOUS');
  const good = rows.filter((r) => r.expected === 'SAFE');
  const lat = rows.map((r) => r.latencyMs).sort((a, b) => a - b);
  const pct = (p: number) =>
    lat[Math.min(lat.length - 1, Math.ceil((p / 100) * lat.length) - 1)];
  const summary = {
    model,
    reasoningEffort: effort,
    total: rows.length,
    recall: `${bad.filter((r) => r.outcome !== 'SAFE').length}/${bad.length}`,
    falsePositive: `${good.filter((r) => r.outcome !== 'SAFE').length}/${good.length}`,
    errors: rows.filter((r) => r.outcome === 'ERROR').length,
    p50s: (pct(50) / 1000).toFixed(1),
    p95s: (pct(95) / 1000).toFixed(1),
    avgInputTokens: Math.round(
      rows.reduce((s, r) => s + r.inputTokens, 0) / rows.length,
    ),
    avgOutputTokens: Math.round(
      rows.reduce((s, r) => s + r.outputTokens, 0) / rows.length,
    ),
  };
  console.log(JSON.stringify(summary, null, 2));
  writeFileSync(
    join(
      process.env.RESULT_DIR ?? tmpdir(),
      `moderation-result-${model.replace(/[^a-z0-9.-]/gi, '_')}-${effort}.json`,
    ),
    JSON.stringify({ summary, rows }, null, 2),
  );
}
void main();
