import type {
  AuditAction,
  AuditLogEntry,
  ModerationQueueItem,
  PlatformQuizView,
  QuizModerationCategory,
  QuizReportReason,
  ReportQueueItem,
} from '@classail/contracts';
import {
  toOwnerMedia,
  toQuestionInput,
  type QuestionImageMap,
} from '../../common/questions';
import type { AuditLog } from '../../generated/prisma/client';
import type {
  PendingModerationRow,
  PlatformQuizRecord,
  ReportQueueRow,
} from './platform-admin.repository';

// Đổi bản ghi database sang response ở @classail/contracts. Không trả thẳng bản ghi Prisma ra ngoài.

const categories = (values: string[]) => values as QuizModerationCategory[];

export function toModerationQueueItem(
  row: PendingModerationRow,
): ModerationQueueItem {
  return {
    moderationId: row.id,
    quizId: row.quizId,
    quizTitle: row.quiz.title,
    ownerName: row.quiz.owner.name,
    visibility: row.quiz.visibility,
    trigger: row.trigger,
    // Hàng chờ chỉ có lần kiểm PENDING do AI tạo nên luôn có verdict; null chỉ ở dòng ẩn, bỏ ẩn.
    verdict: row.verdict ?? 'ERROR',
    categories: categories(row.categories),
    aiReason: row.aiReason,
    checkedAt: row.checkedAt.toISOString(),
    questionCount: row.quiz._count.questions,
  };
}

export function toReportQueueItem(row: ReportQueueRow): ReportQueueItem {
  const reasons: Partial<Record<QuizReportReason, number>> = {};
  let last = 0;
  for (const r of row.reports) {
    reasons[r.reason] = (reasons[r.reason] ?? 0) + 1;
    last = Math.max(last, r.createdAt.getTime());
  }
  return {
    quizId: row.quiz.id,
    quizTitle: row.quiz.title,
    ownerName: row.quiz.owner.name,
    visibility: row.quiz.visibility,
    hidden: row.quiz.publicHiddenAt !== null,
    openReports: row.reports.length,
    reasons,
    lastReportedAt: new Date(last).toISOString(),
  };
}

/**
 * Không có danh tính người báo cáo (RB-67). `images` là kết quả QuestionImagesService.resolve cho ảnh của mọi câu; ảnh
 * trả như QuizDetail vì không qua AI, quản trị xem ở đây khi xét báo cáo (RB-155).
 */
export function toPlatformQuizView(
  q: PlatformQuizRecord,
  images: QuestionImageMap,
): PlatformQuizView {
  return {
    id: q.id,
    title: q.title,
    description: q.description,
    ownerName: q.owner.name,
    visibility: q.visibility,
    hiddenAt: q.publicHiddenAt?.toISOString() ?? null,
    version: q.version,
    publishedAt: q.publishedAt?.toISOString() ?? null,
    questions: q.questions.map((question) => ({
      id: question.id,
      ...toQuestionInput(question),
      ...toOwnerMedia(question, images),
    })),
    moderations: q.moderations.map((m) => ({
      id: m.id,
      trigger: m.trigger,
      verdict: m.verdict,
      categories: categories(m.categories),
      aiReason: m.aiReason,
      aiModel: m.aiModel,
      checkedAt: m.checkedAt.toISOString(),
      status: m.status,
      decidedByName: m.decidedByName,
      decidedAt: m.decidedAt?.toISOString() ?? null,
      decisionReason: m.decisionReason,
    })),
    reports: q.reports.map((r) => ({
      reason: r.reason,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
      resolved: r.resolvedAt !== null,
    })),
  };
}

/** Một dòng nhật ký (RB-69): chỉ id và hành động, không có email, tên, đáp án hay token. */
export function toAuditLogEntry(row: AuditLog): AuditLogEntry {
  return {
    id: row.id,
    actorId: row.actorId,
    action: row.action as AuditAction,
    targetId: row.targetId,
    orgId: row.orgId,
    at: row.at.toISOString(),
  };
}
