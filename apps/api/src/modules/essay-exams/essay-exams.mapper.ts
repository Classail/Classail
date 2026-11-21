import {
  essayLayout,
  type EssayCriterion,
  type EssayExamDetail,
  type EssayExamSummary,
  type EssayQuestionView,
} from '@aquora/contracts';
import type { EssayQuestion } from '../../generated/prisma/client';
import type { EssayExamWithQuestions } from './essay-exams.repository';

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
