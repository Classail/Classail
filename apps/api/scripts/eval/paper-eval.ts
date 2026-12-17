// Đo nhận dạng phiếu trắc nghiệm trên bộ ảnh chụp thật (F31, BRD v0.9 NFR-15, RB-50; F22 SharpSheetRecognizer).
// Chạy: pnpm nx run api:eval-paper -- --dataset <thư mục> [--out báo-cáo.json]
// Thư mục có truth.json (mẫu: scripts/eval/samples/paper-truth.example.json) và các ảnh nó nhắc tới.
// Bộ ảnh có chữ viết của người thật: để ngoài repo (thư mục eval-data/ đã nằm trong .gitignore).
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { paperSheetGeometry, type PaperSheetLayout } from '@classail/contracts';
import {
  isAmbiguous,
  SharpSheetRecognizer,
} from '../../src/modules/paper-exams/paper-exams.recognizer';
import {
  addCounts,
  compareBubbles,
  emptyBubbleCounts,
  groupBy,
  mean,
  pct,
  type BubbleCounts,
} from './metrics';
import { argValue } from './args';

export interface PaperTruthItem {
  image: string;
  layout: PaperSheetLayout;
  questionCount: number;
  studentId: string;
  versionCode: string;
  /** marks[p]: các ô tô ở câu in vị trí p (0 là A). */
  marks: number[][];
  phone?: string;
  light?: string;
}

interface ItemResult {
  item: PaperTruthItem;
  readable: boolean;
  studentIdOk: boolean;
  versionOk: boolean;
  flagged: boolean;
  bubbles: BubbleCounts;
  ms: number;
}

/** Chặn dưới của NFR-15 / Jira F31: đọc đúng ít nhất 98% ô tô. */
const TARGET_BUBBLE_ACCURACY = 0.98;

async function main() {
  const dataset = argValue('--dataset');
  if (!dataset) {
    console.error('Thiếu --dataset <thư mục có truth.json>.');
    process.exit(2);
  }
  const truth = JSON.parse(
    await readFile(join(dataset, 'truth.json'), 'utf-8'),
  ) as { items: PaperTruthItem[] };
  const recognizer = new SharpSheetRecognizer();
  const results: ItemResult[] = [];

  for (const item of truth.items) {
    const image = await readFile(join(dataset, item.image));
    const choices = paperSheetGeometry(item.layout).answers[0]?.length ?? 4;
    const started = Date.now();
    try {
      const r = await recognizer.recognize(
        image,
        item.layout,
        item.questionCount,
      );
      // Ô đáp án mờ do dịch vụ chấm đánh dấu xem lại (paper-sheets.service), nhận dạng chỉ báo qua độ đậm.
      const flagged =
        r.issues.length > 0 || r.fill.some((row) => row.some(isAmbiguous));
      results.push({
        item,
        readable: true,
        studentIdOk: r.studentId === item.studentId,
        versionOk: r.versionCode === item.versionCode,
        flagged,
        bubbles: compareBubbles(
          item.marks,
          {
            marks: r.marks,
            ambiguous: r.fill.map((row) => row.map(isAmbiguous)),
          },
          choices,
          flagged,
        ),
        ms: Date.now() - started,
      });
    } catch {
      // Không thấy mốc góc: app báo chụp lại, không chấm; mọi ô coi như chưa đọc được.
      const total = item.marks.length * choices;
      results.push({
        item,
        readable: false,
        studentIdOk: false,
        versionOk: false,
        flagged: true,
        bubbles: { ...emptyBubbleCounts(), total, ambiguous: total },
        ms: Date.now() - started,
      });
    }
  }

  const report = summarize(results);
  console.log(toMarkdown(report));
  const out = argValue('--out');
  if (out) await writeFile(out, JSON.stringify(report, null, 2));
  process.exit(report.overall.bubbleAccuracy >= TARGET_BUBBLE_ACCURACY ? 0 : 1);
}

function summarizeGroup(rs: ItemResult[]) {
  const b = rs.map((r) => r.bubbles).reduce(addCounts, emptyBubbleCounts());
  const readable = rs.filter((r) => r.readable);
  return {
    images: rs.length,
    readableRate: readable.length / (rs.length || 1),
    /** Trên ảnh đọc được mốc góc; ô mờ không tính là đúng. */
    bubbleAccuracy:
      readable.length === 0
        ? 0
        : readable.reduce((s, r) => s + r.bubbles.correct, 0) /
          readable.reduce((s, r) => s + r.bubbles.total, 0),
    ambiguousRate: b.total ? b.ambiguous / b.total : 0,
    missed: b.missed,
    falseMarks: b.falseMarks,
    silentErrors: b.silentErrors,
    studentIdRate:
      readable.filter((r) => r.studentIdOk).length / (readable.length || 1),
    versionRate:
      readable.filter((r) => r.versionOk).length / (readable.length || 1),
    flaggedRate:
      readable.filter((r) => r.flagged).length / (readable.length || 1),
    meanMs: Math.round(mean(rs.map((r) => r.ms))),
  };
}

function summarize(rs: ItemResult[]) {
  const by = (key: (r: ItemResult) => string) =>
    Object.fromEntries(
      [...groupBy(rs, key)].map(([k, v]) => [k, summarizeGroup(v)]),
    );
  return {
    overall: summarizeGroup(rs),
    byPhone: by((r) => r.item.phone ?? 'không ghi'),
    byLight: by((r) => r.item.light ?? 'không ghi'),
    failures: rs
      .filter((r) => !r.readable || r.bubbles.silentErrors > 0)
      .map((r) => ({
        image: r.item.image,
        readable: r.readable,
        silentErrors: r.bubbles.silentErrors,
      })),
  };
}

type Summary = ReturnType<typeof summarizeGroup>;

function row(name: string, s: Summary) {
  return `| ${name} | ${s.images} | ${pct(s.readableRate)} | ${pct(s.bubbleAccuracy, 2)} | ${pct(s.ambiguousRate, 2)} | ${s.silentErrors} | ${pct(s.studentIdRate)} | ${pct(s.versionRate)} | ${pct(s.flaggedRate)} | ${s.meanMs} |`;
}

function toMarkdown(r: ReturnType<typeof summarize>) {
  const head =
    '| Nhóm | Ảnh | Đọc được mốc góc | Ô đúng | Ô mờ (xem lại) | Lỗi im lặng | MSSV đúng | Mã đề đúng | Phiếu vào hàng xem lại | ms/ảnh |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |';
  const lines = [
    '## Nhận dạng phiếu trắc nghiệm',
    '',
    head,
    row('Tất cả', r.overall),
    ...Object.entries(r.byPhone).map(([k, s]) => row(`Máy: ${k}`, s)),
    ...Object.entries(r.byLight).map(([k, s]) => row(`Ánh sáng: ${k}`, s)),
    '',
    `Mục tiêu: ô đúng ≥ ${pct(TARGET_BUBBLE_ACCURACY, 0)} → ${r.overall.bubbleAccuracy >= TARGET_BUBBLE_ACCURACY ? 'ĐẠT' : 'CHƯA ĐẠT'}.`,
  ];
  if (r.failures.length)
    lines.push(
      '',
      'Ảnh cần xem: ' +
        r.failures
          .map((f) =>
            f.readable
              ? `${f.image} (${f.silentErrors} ô sai im lặng)`
              : `${f.image} (không thấy mốc góc)`,
          )
          .join(', '),
    );
  return lines.join('\n');
}

void main();
