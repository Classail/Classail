import { POINTS_PER_CORRECT } from '@classail/contracts';
import type { Attempt, LiveSession, Question } from './types';

/** RB-17: mỗi câu đúng POINTS_PER_CORRECT (100) điểm, dùng chung với backend; độ chính xác = đúng / tổng số câu × 100, làm tròn 2 chữ số. */
export type Score = {
  total: number;
  correct: number;
  wrong: number;
  blank: number;
  points: number;
  accuracy: number;
};

export function scoreAnswers(
  questions: Question[],
  get: (i: number) => number | null | undefined,
): Score {
  let correct = 0;
  let wrong = 0;
  let blank = 0;
  questions.forEach((qn, i) => {
    const v = get(i);
    if (v === null || v === undefined) blank++;
    else if (v === qn.correct) correct++;
    else wrong++;
  });
  const total = questions.length;
  return {
    total,
    correct,
    wrong,
    blank,
    points: correct * POINTS_PER_CORRECT,
    accuracy: total ? Math.round((correct / total) * 10000) / 100 : 0,
  };
}

export const scoreAttempt = (questions: Question[], a: Attempt) =>
  scoreAnswers(questions, (i) => a.answers[i]);

export const scoreParticipant = (s: LiveSession, pid: string) =>
  scoreAnswers(s.questions, (i) => s.answers[pid]?.[i]);

export type BoardRow = {
  id: string;
  name: string;
  rank: number;
  score: Score;
  avatar: LiveSession['participants'][number]['avatar'];
  accountId?: string;
};

/** RB-28: điểm giảm dần, đồng hạng 1,1,3; không dùng thời gian phá hoà. */
export function leaderboard(s: LiveSession): BoardRow[] {
  const rows = s.participants
    .filter((p) => !p.kicked)
    .map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      accountId: p.accountId,
      score: scoreParticipant(s, p.id),
    }))
    .sort((a, b) => b.score.points - a.score.points);
  let rank = 0;
  return rows.map((r, i) => {
    if (i === 0 || r.score.points !== rows[i - 1].score.points) rank = i + 1;
    return { ...r, rank };
  });
}

/** Tỷ lệ đúng từng câu, mẫu số là tổng lượt đã được chốt (RB-30). */
export function questionStats(
  questions: Question[],
  rows: { get: (i: number) => number | null | undefined }[],
) {
  return questions.map((qn, i) => {
    let right = 0;
    let wrong = 0;
    let blank = 0;
    rows.forEach((r) => {
      const v = r.get(i);
      if (v === null || v === undefined) blank++;
      else if (v === qn.correct) right++;
      else wrong++;
    });
    const n = rows.length;
    return {
      index: i,
      question: qn,
      right,
      wrong,
      blank,
      n,
      rate: n ? (right / n) * 100 : null,
    };
  });
}

export const fmtPct = (v: number) =>
  `${(Math.round(v * 100) / 100).toLocaleString('vi-VN')}%`;
