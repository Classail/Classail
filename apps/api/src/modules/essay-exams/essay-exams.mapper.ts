import {
  essayLayout,
  type EssayAnswerView,
  type EssayCriterion,
  type EssayCriterionScore,
  type EssayExamDetail,
  type EssayExamSummary,
  type EssayPageIssue,
  type EssayPageView,
  type EssayQuestionView,
  type EssayScriptView,
  type MyEssayResult,
} from '@classail/contracts';
import type { EssayPage, EssayQuestion } from '../../generated/prisma/client';
import type {
  EssayExamWithQuestions,
  EssayScriptFull,
  EssayScriptRow,
} from './essay-exams.repository';

export function toEssayQuestionView(q: EssayQuestion): EssayQuestionView {
  return {
    index: q.position,
    text: q.text,
    maxPoints: q.maxPoints,
    sampleAnswer: q.sampleAnswer,
    rubric: q.rubric as unknown as EssayCriterion[],
    answerLines: q.answerLines,
  };
}

export function toEssayExamSummary(
  e: EssayExamWithQuestions,
): EssayExamSummary {
  return {
    id: e.id,
    title: e.title,
    classId: e.classId,
    className: e.classroom.name,
    status: e.status,
    questionCount: e.questions.length,
    totalPoints: e.questions.reduce((sum, q) => sum + q.maxPoints, 0),
    pageCount: e.pageCount,
    aiEnabled: e.aiEnabled,
    scriptCount: e._count.scripts,
    createdAt: e.createdAt.toISOString(),
    lockedAt: e.lockedAt?.toISOString() ?? null,
    publishedAt: e.publishedAt?.toISOString() ?? null,
  };
}

export function toEssayExamDetail(e: EssayExamWithQuestions): EssayExamDetail {
  return {
    ...toEssayExamSummary(e),
    questions: e.questions.map(toEssayQuestionView),
    regions: essayLayout(e.questions.map((q) => q.answerLines)).regions,
  };
}

// ---------- Bài làm (F30) ----------

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Tổng điểm một bộ điểm tiêu chí. */
export const sumScores = (scores: readonly EssayCriterionScore[]) =>
  scores.reduce((sum, s) => sum + s.points, 0);

/** Điểm thang 10, làm tròn hai chữ số (RB-51, RB-82). */
export const toGrade10 = (points: number, totalPoints: number) =>
  totalPoints > 0 ? round2((points / totalPoints) * 10) : 0;

const scoresOf = (json: unknown): EssayCriterionScore[] | null =>
  Array.isArray(json) ? (json as EssayCriterionScore[]) : null;

export function toEssayScriptView(
  s: EssayScriptRow,
  rosterName: string | null,
): EssayScriptView {
  return {
    id: s.id,
    examId: s.examId,
    studentId: s.studentId,
    accountId: s.accountId,
    studentName: s.account?.name ?? rosterName,
    status: s.status,
    pagesReceived: new Set(s.pages.map((p) => p.pageNumber)).size,
    grade10: s.grade10,
    approvedAt: s.approvedAt?.toISOString() ?? null,
  };
}

/** Mỗi câu của bài một dòng, kể cả câu chưa có ảnh (thiếu trang). */
export function toEssayAnswerViews(s: EssayScriptFull): EssayAnswerView[] {
  return s.exam.questions.map((q) => {
    const a = s.answers.find((x) => x.questionIndex === q.position);
    return {
      questionIndex: q.position,
      transcript: a?.transcript ?? null,
      aiScores: scoresOf(a?.aiScores),
      aiComment: a?.aiComment ?? null,
      aiConfidence: a?.aiConfidence ?? null,
      needsManual: a ? a.needsManual : true,
      manualReason: a?.needsManual ? a.manualReason : null,
      finalScores: scoresOf(a?.finalScores),
      finalComment: a?.finalComment ?? null,
      reviewedAt: a?.reviewedAt?.toISOString() ?? null,
      history: s.scoreEvents
        .filter((e) => e.questionIndex === q.position)
        .map((e) => ({
          kind: e.kind,
          scores: scoresOf(e.scores),
          comment: e.comment,
          confidence: e.confidence,
          reason: e.reason,
          actorName: e.actor?.name ?? null,
          at: e.at.toISOString(),
        })),
    };
  });
}

export function toEssayPageView(
  p: EssayPage,
  imageUrl: string | null,
): EssayPageView {
  return {
    id: p.id,
    scriptId: p.scriptId,
    studentId: p.studentIdRead,
    page: p.pageNumber,
    status: p.status,
    issues: p.issues as EssayPageIssue[],
    scannedAt: p.scannedAt.toISOString(),
    imageUrl,
  };
}

/** Kết quả của sinh viên: chỉ điểm và nhận xét giảng viên đã duyệt (RB-78). */
export function toMyEssayResult(s: EssayScriptFull): MyEssayResult {
  const exam = s.exam;
  const questions = exam.questions.map((q) => {
    const a = s.answers.find((x) => x.questionIndex === q.position);
    const final = scoresOf(a?.finalScores) ?? [];
    const rubric = q.rubric as unknown as EssayCriterion[];
    return {
      index: q.position,
      text: q.text,
      maxPoints: q.maxPoints,
      points: sumScores(final),
      rubric: rubric.map((c, i) => ({
        ...c,
        awarded: final.find((f) => f.criterion === i)?.points ?? 0,
      })),
      comment: a?.finalComment ?? null,
    };
  });
  const totalPoints = exam.questions.reduce((sum, q) => sum + q.maxPoints, 0);
  const points = questions.reduce((sum, q) => sum + q.points, 0);
  return {
    examId: exam.id,
    title: exam.title,
    classId: exam.classId,
    className: exam.classroom.name,
    publishedAt: (exam.publishedAt as Date).toISOString(),
    totalPoints,
    points,
    grade10: s.grade10 ?? toGrade10(points, totalPoints),
    questions,
  };
}
