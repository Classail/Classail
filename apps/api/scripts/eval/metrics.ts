// Phép đo thuần cho F31 (BRD v0.9 NFR-15, RB-50, RISK-10): so kết quả nhận dạng và gợi ý AI với đáp án chấm tay.
// Không đọc tệp, không gọi mạng; paper-eval.ts và essay-eval.ts dùng lại, metrics.spec.ts kiểm.

/** Chuẩn hoá chữ trước khi so: Unicode NFC, gộp khoảng trắng, bỏ khoảng trắng đầu cuối, chữ thường. */
export function normalizeText(s: string): string {
  return s.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Khoảng cách Levenshtein theo ký tự (code point), bộ nhớ O(min). */
export function levenshtein(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  if (x.length < y.length) return levenshtein(b, a);
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++)
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1),
      );
    prev = cur;
  }
  return prev[y.length];
}

/**
 * Tỷ lệ lỗi ký tự (CER) của chữ AI chép so với chữ chuẩn: số sửa tối thiểu chia độ dài chữ chuẩn, sau chuẩn hoá.
 * Chữ chuẩn rỗng: 0 nếu chép cũng rỗng, 1 nếu không.
 */
export function characterErrorRate(truth: string, guess: string): number {
  const t = normalizeText(truth);
  const g = normalizeText(guess);
  if (!t.length) return g.length ? 1 : 0;
  return levenshtein(t, g) / [...t].length;
}

/** Đếm của một phiếu trắc nghiệm: mỗi ô là một lần đoán tô hay không. */
export interface BubbleCounts {
  total: number;
  correct: number;
  /** Ô tô mà máy không thấy. */
  missed: number;
  /** Ô trống mà máy thấy tô. */
  falseMarks: number;
  /** Ô máy không chắc (vào hàng xem lại, RB-50). */
  ambiguous: number;
  /** Ô sai mà phiếu không bị đánh dấu xem lại: lỗi "im lặng", nguy hiểm nhất. */
  silentErrors: number;
}

export const emptyBubbleCounts = (): BubbleCounts => ({
  total: 0,
  correct: 0,
  missed: 0,
  falseMarks: 0,
  ambiguous: 0,
  silentErrors: 0,
});

/**
 * So ô tô đọc được với đáp án chuẩn của một phiếu. `marks[p]` là các ô tô ở câu p; `choices` là số ô mỗi câu;
 * `flagged` là phiếu đã bị đánh dấu xem lại (có issue). Ô mờ đếm vào `ambiguous`, không tính là đúng.
 */
export function compareBubbles(
  truth: number[][],
  read: { marks: number[][]; ambiguous: boolean[][] },
  choices: number,
  flagged: boolean,
): BubbleCounts {
  const c = emptyBubbleCounts();
  truth.forEach((want, p) => {
    for (let j = 0; j < choices; j++) {
      c.total++;
      const t = want.includes(j);
      if (read.ambiguous[p]?.[j]) {
        c.ambiguous++;
        continue;
      }
      const g = read.marks[p]?.includes(j) ?? false;
      if (g === t) {
        c.correct++;
        continue;
      }
      if (t) c.missed++;
      else c.falseMarks++;
      if (!flagged) c.silentErrors++;
    }
  });
  return c;
}

export function addCounts(a: BubbleCounts, b: BubbleCounts): BubbleCounts {
  return {
    total: a.total + b.total,
    correct: a.correct + b.correct,
    missed: a.missed + b.missed,
    falseMarks: a.falseMarks + b.falseMarks,
    ambiguous: a.ambiguous + b.ambiguous,
    silentErrors: a.silentErrors + b.silentErrors,
  };
}

/** Thống kê độ lệch điểm AI so với điểm chấm tay. */
export interface DeviationStats {
  n: number;
  /** Sai số tuyệt đối trung bình. */
  mae: number;
  /** Độ lệch trung bình có dấu: dương là AI chấm cao hơn. */
  bias: number;
  maxAbs: number;
  /** Tỷ lệ lệch không quá 0,25 và 0,5 điểm. */
  within025: number;
  within05: number;
}

export function deviationStats(
  pairs: { truth: number; guess: number }[],
): DeviationStats {
  const n = pairs.length;
  if (!n)
    return { n: 0, mae: 0, bias: 0, maxAbs: 0, within025: 0, within05: 0 };
  const diffs = pairs.map((p) => p.guess - p.truth);
  const abs = diffs.map(Math.abs);
  const eps = 1e-9;
  return {
    n,
    mae: abs.reduce((s, d) => s + d, 0) / n,
    bias: diffs.reduce((s, d) => s + d, 0) / n,
    maxAbs: Math.max(...abs),
    within025: abs.filter((d) => d <= 0.25 + eps).length / n,
    within05: abs.filter((d) => d <= 0.5 + eps).length / n,
  };
}

export const mean = (xs: number[]) =>
  xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0;

/** Phần trăm kiểu Việt Nam: 99,87%. */
export const pct = (x: number, digits = 1) =>
  `${(x * 100).toFixed(digits).replace('.', ',')}%`;

/** Nhóm theo khoá (điện thoại, ánh sáng, người viết) để báo cáo từng nhóm. */
export function groupBy<T>(
  items: T[],
  key: (t: T) => string,
): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    m.set(k, [...(m.get(k) ?? []), it]);
  }
  return m;
}
