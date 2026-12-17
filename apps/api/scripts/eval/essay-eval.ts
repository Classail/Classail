// Đo đọc trang tự luận và gợi ý điểm của AI trên bộ trang viết tay thật (F31, BRD v0.9 NFR-15, RISK-10; F28 đọc trang,
// F29 GeminiEssayGrader).
// Chạy: pnpm nx run api:eval-essay -- --dataset <thư mục> [--grade] [--out báo-cáo.json]
// - Không có --grade: chỉ đo đọc trang (mốc góc, QR, số trang, MSSV) và cắt vùng câu; không gọi AI, không tốn tiền.
// - Có --grade: gọi Gemini cho từng vùng câu (cần GEMINI_API_KEY trong môi trường hoặc apps/api/.env), đo độ đúng khi
//   chép chữ (CER) và độ lệch điểm so với chấm tay. Mỗi vùng một lần gọi; script in chi phí ước tính khi xong.
// Thư mục có truth.json (mẫu: scripts/eval/samples/essay-truth.example.json) và các ảnh. Ảnh chữ viết thật để ngoài
// repo (eval-data/ trong .gitignore); chỉ dùng chữ của người đã đồng ý (docs/testing/do-chinh-xac-nhan-dang.md).
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  ESSAY_LIMITS,
  essayLayout,
  type EssayCriterionScore,
  type EssayQuestionInput,
} from '@classail/contracts';
import { GeminiEssayGrader } from '../../src/modules/essay-exams/essay-exams.grader';
import { SharpEssayPageReader } from '../../src/modules/essay-exams/essay-exams.page-reader';
import { argValue, hasFlag } from './args';
import {
  characterErrorRate,
  deviationStats,
  groupBy,
  mean,
  pct,
} from './metrics';

export interface EssayTruthAnswer {
  /** Chữ chuẩn do người chấm gõ lại từ bài viết. */
  transcript: string;
  /** Điểm chấm tay từng tiêu chí. */
  scores: EssayCriterionScore[];
}

export interface EssayTruthPage {
  image: string;
  studentId: string;
  page: number;
  writer?: string;
  phone?: string;
  light?: string;
  /** Khoá là vị trí câu (0 là câu 1), chỉ các câu nằm trên trang này. */
  answers: Record<string, EssayTruthAnswer>;
}

export interface EssayTruth {
  /** Mã bài in trong QR của phiếu đã chụp. */
  examId: string;
  questions: EssayQuestionInput[];
  pages: EssayTruthPage[];
}

interface AnswerResult {
  page: EssayTruthPage;
  questionIndex: number;
  cropped: boolean;
  cer?: number;
  truthPoints: number;
  aiPoints?: number;
  criterionPairs: { truth: number; guess: number }[];
  confidence?: number;
  needsManual?: boolean;
  costUsd?: number;
  ms?: number;
  error?: string;
}

interface PageResult {
  page: EssayTruthPage;
  readable: boolean;
  pageOk: boolean;
  studentIdOk: boolean;
}

async function main() {
  const dataset = argValue('--dataset');
  if (!dataset) {
    console.error('Thiếu --dataset <thư mục có truth.json>.');
    process.exit(2);
  }
  if (existsSync('.env')) process.loadEnvFile('.env');
  const grade = hasFlag('--grade');
  const truth = JSON.parse(
    await readFile(join(dataset, 'truth.json'), 'utf-8'),
  ) as EssayTruth;
  const regions = essayLayout(
    truth.questions.map((q) => q.answerLines),
  ).regions;
  const reader = new SharpEssayPageReader();
  const grader = new GeminiEssayGrader({
    get: (key: string) => process.env[key],
  } as never);
  if (grade && !grader.configured) {
    console.error('Có --grade nhưng chưa có GEMINI_API_KEY.');
    process.exit(2);
  }

  const pages: PageResult[] = [];
  const answers: AnswerResult[] = [];
  for (const page of truth.pages) {
    const image = await readFile(join(dataset, page.image));
    let read: Awaited<ReturnType<SharpEssayPageReader['read']>> | null = null;
    try {
      read = await reader.read(image, truth.examId, regions);
    } catch {
      read = null;
    }
    pages.push({
      page,
      readable: read !== null,
      pageOk: read?.reading.page === page.page,
      studentIdOk: read?.reading.studentId === page.studentId,
    });
    // Đo chấm trên vùng cắt theo số trang chuẩn, để lỗi đọc QR không lẫn vào số đo của AI.
    const crops = read
      ? read.reading.page === page.page
        ? read.crops
        : (await reader.read(image, truth.examId, regions, page.page)).crops
      : [];

    for (const [key, want] of Object.entries(page.answers)) {
      const qi = Number(key);
      const q = truth.questions[qi];
      const crop = crops.find((c) => c.questionIndex === qi);
      const result: AnswerResult = {
        page,
        questionIndex: qi,
        cropped: Boolean(crop),
        truthPoints: want.scores.reduce((s, x) => s + x.points, 0),
        criterionPairs: [],
      };
      if (grade && crop && q) {
        const started = Date.now();
        try {
          const s = await grader.suggest({
            questionText: q.text,
            sampleAnswer: q.sampleAnswer,
            rubric: q.rubric,
            answerImage: crop.image,
          });
          result.cer = characterErrorRate(want.transcript, s.transcript);
          result.aiPoints = s.scores.reduce((sum, x) => sum + x.points, 0);
          result.criterionPairs = want.scores.map((w) => ({
            truth: w.points,
            guess:
              s.scores.find((x) => x.criterion === w.criterion)?.points ?? 0,
          }));
          result.confidence = s.confidence;
          result.needsManual =
            !s.legible || s.confidence < ESSAY_LIMITS.confidenceThreshold;
          result.costUsd = s.usage.costUsd;
          result.ms = Date.now() - started;
        } catch (error) {
          result.error = error instanceof Error ? error.message : String(error);
          result.needsManual = true;
          result.costUsd =
            (error as { usage?: { costUsd?: number } }).usage?.costUsd ?? 0;
        }
      }
      answers.push(result);
    }
  }

  const report = summarize(pages, answers, grade, truth.questions);
  console.log(toMarkdown(report));
  const out = argValue('--out');
  if (out) await writeFile(out, JSON.stringify(report, null, 2));
}

function gradeSummary(rs: AnswerResult[]) {
  const graded = rs.filter((r) => r.aiPoints !== undefined);
  const confident = graded.filter((r) => !r.needsManual);
  return {
    answers: rs.length,
    cropped: rs.filter((r) => r.cropped).length,
    graded: graded.length,
    errors: rs.filter((r) => r.error).length,
    meanCer: mean(graded.map((r) => r.cer ?? 0)),
    question: deviationStats(
      graded.map((r) => ({ truth: r.truthPoints, guess: r.aiPoints ?? 0 })),
    ),
    criterion: deviationStats(graded.flatMap((r) => r.criterionPairs)),
    /** Chỉ các câu AI tự tin (sẽ được duyệt hàng loạt): độ lệch ở đây quan trọng nhất. */
    confidentQuestion: deviationStats(
      confident.map((r) => ({ truth: r.truthPoints, guess: r.aiPoints ?? 0 })),
    ),
    needsManualRate: graded.length
      ? rs.filter((r) => r.needsManual).length / rs.length
      : 0,
    costUsd: rs.reduce((s, r) => s + (r.costUsd ?? 0), 0),
  };
}

/**
 * NFR-15 theo bài làm (một sinh viên): điểm AI thang 10 lệch chấm tay không quá 1 điểm ở ít nhất 80% bài, và mọi bài
 * lệch hơn đều có câu "Cần chấm tay". Thời gian: tổng thời gian gọi AI chia 2 (hàng đợi chạy 2 bài cùng lúc), quy
 * về 20 bài.
 */
function scriptSummary(
  answers: AnswerResult[],
  questions: EssayQuestionInput[],
) {
  const total = questions.reduce((s, q) => s + q.maxPoints, 0) || 1;
  const scripts = [...groupBy(answers, (r) => r.page.studentId)].map(
    ([studentId, rs]) => {
      const truth10 = (rs.reduce((s, r) => s + r.truthPoints, 0) / total) * 10;
      const ai10 = (rs.reduce((s, r) => s + (r.aiPoints ?? 0), 0) / total) * 10;
      return {
        studentId,
        complete: rs.every((r) => r.aiPoints !== undefined || r.error),
        diff10: Math.abs(ai10 - truth10),
        flagged: rs.some((r) => r.needsManual),
        ms: rs.reduce((s, r) => s + (r.ms ?? 0), 0),
      };
    },
  );
  const n = scripts.length || 1;
  const within1 = scripts.filter((x) => x.diff10 <= 1 + 1e-9).length / n;
  const unflaggedOver = scripts
    .filter((x) => x.diff10 > 1 + 1e-9 && !x.flagged)
    .map((x) => x.studentId);
  const minutesFor20 = (mean(scripts.map((x) => x.ms)) * 20) / 2 / 60_000;
  return {
    scripts: scripts.length,
    within1,
    unflaggedOver,
    minutesFor20,
    pass: within1 >= 0.8 && unflaggedOver.length === 0 && minutesFor20 <= 10,
  };
}

function summarize(
  pages: PageResult[],
  answers: AnswerResult[],
  grade: boolean,
  questions: EssayQuestionInput[],
) {
  const by = (key: (r: AnswerResult) => string) =>
    Object.fromEntries(
      [...groupBy(answers, key)].map(([k, v]) => [k, gradeSummary(v)]),
    );
  return {
    pages: {
      total: pages.length,
      readableRate:
        pages.filter((p) => p.readable).length / (pages.length || 1),
      pageRate: pages.filter((p) => p.pageOk).length / (pages.length || 1),
      studentIdRate:
        pages.filter((p) => p.studentIdOk).length / (pages.length || 1),
      unreadable: pages.filter((p) => !p.readable).map((p) => p.page.image),
    },
    graded: grade,
    overall: gradeSummary(answers),
    nfr15: scriptSummary(answers, questions),
    byWriter: by((r) => r.page.writer ?? 'không ghi'),
    byPhone: by((r) => r.page.phone ?? 'không ghi'),
  };
}

type GradeSummary = ReturnType<typeof gradeSummary>;

const pts = (n: number) => n.toFixed(2).replace('.', ',');

function gradeRow(name: string, s: GradeSummary) {
  return `| ${name} | ${s.graded}/${s.answers} | ${pct(s.meanCer)} | ${pts(s.question.mae)} | ${pts(s.question.bias)} | ${pct(s.question.within05)} | ${pts(s.criterion.mae)} | ${pct(s.needsManualRate)} | ${pts(s.confidentQuestion.mae)} | ${s.costUsd.toFixed(4)} |`;
}

function toMarkdown(r: ReturnType<typeof summarize>) {
  const lines = [
    '## Đọc trang tự luận',
    '',
    `${r.pages.total} trang: thấy mốc góc ${pct(r.pages.readableRate)}, đúng số trang ${pct(r.pages.pageRate)}, đúng MSSV ${pct(r.pages.studentIdRate)}.`,
  ];
  if (r.pages.unreadable.length)
    lines.push(`Không thấy mốc góc: ${r.pages.unreadable.join(', ')}.`);
  if (!r.graded) {
    lines.push('', 'Chưa chạy --grade: không có số đo của AI.');
    return lines.join('\n');
  }
  lines.push(
    '',
    '## Gợi ý điểm của AI',
    '',
    '| Nhóm | Câu đã gợi ý | CER | MAE câu | Lệch TB | Lệch ≤ 0,5 | MAE tiêu chí | Cần chấm tay | MAE câu tự tin | USD |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    gradeRow('Tất cả', r.overall),
    ...Object.entries(r.byWriter).map(([k, s]) =>
      gradeRow(`Người viết: ${k}`, s),
    ),
    ...Object.entries(r.byPhone).map(([k, s]) => gradeRow(`Máy: ${k}`, s)),
    '',
    `NFR-15: ${r.nfr15.scripts} bài; lệch thang 10 không quá 1 điểm ở ${pct(r.nfr15.within1)} bài (cần ≥ 80%); bài lệch hơn mà không có câu cần chấm tay: ${r.nfr15.unflaggedOver.join(', ') || 'không có'}; ước tính gợi ý 20 bài mất ${r.nfr15.minutesFor20.toFixed(1).replace('.', ',')} phút (cần ≤ 10) → ${r.nfr15.pass ? 'ĐẠT' : 'CHƯA ĐẠT'}.`,
  );
  return lines.join('\n');
}

void main();
