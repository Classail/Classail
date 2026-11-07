import { Injectable, NotImplementedException } from '@nestjs/common';
import type { AssignmentRecipient } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  AssignmentListFilter,
  AssignmentListItem,
  AssignmentRecord,
  AssignmentsRepository,
  AssignmentWithProgress,
  AttemptWithAnswers,
  AttemptWithAssignment,
  ClassWithRoster,
  MyAssignmentItem,
  NewAssignment,
  NewAttempt,
  QuizForSnapshot,
  SavedAnswer,
} from './assignments.repository';

// Gợi ý include dùng chung khi viết thân hàm:
//   classroom: { select: { name: true, orgId: true } }
//   attempts: { include: { answers: true } }
// Giao dịch: this.prisma.db.$transaction(async (tx) => { … }). Ghi có điều kiện: updateMany(where …) rồi xem count.

@Injectable()
export class AssignmentsPrismaRepository implements AssignmentsRepository {
  // protected (không phải private) chỉ để tsc (noUnusedLocals) không báo lỗi khi mọi thân hàm còn TODO.
  constructor(protected readonly prisma: PrismaService) {}

  findQuizForSnapshot(quizId: string): Promise<QuizForSnapshot | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): quiz.findUnique quiz ${quizId}, select id, ownerId, title, status, kèm questions orderBy position asc`,
    );
  }

  findClassWithRoster(classId: string): Promise<ClassWithRoster | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): classroom.findUnique lớp ${classId}, select id, orgId, ownerId, name, archivedAt, kèm members where removedAt null (select accountId, account.name)`,
    );
  }

  create(data: NewAssignment): Promise<AssignmentWithProgress> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): assignment.create cho quiz ${data.quizId} của ${data.ownerId} (lớp ${data.classId ?? 'link'}, tên "${data.title}", ${data.questions.length} câu chụp vào questions, openedAt ${data.openedAt.toISOString()}) kèm nested recipients.createMany ${data.recipients.length} người; include classroom, recipients, attempts.answers`,
    );
  }

  listByOwner(
    filter: AssignmentListFilter,
  ): Promise<{ items: AssignmentListItem[]; total: number }> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): trong $transaction([findMany, count]) lọc ownerId ${filter.ownerId}, classId ${filter.classId ?? 'mọi lớp'}, status ${filter.status ?? 'mọi trạng thái'}, title contains "${filter.q ?? ''}" (insensitive); orderBy ${JSON.stringify(filter.orderBy)}, skip ${filter.skip}, take ${filter.take}; include classroom và _count { recipients, attempts where status in [SUBMITTED, AUTO_CLOSED] }`,
    );
  }

  findById(id: string): Promise<AssignmentRecord | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): assignment.findUnique bài ${id}, include classroom { name, orgId }`,
    );
  }

  findWithProgress(id: string): Promise<AssignmentWithProgress | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): assignment.findUnique bài ${id}, include classroom, recipients orderBy name, attempts include answers`,
    );
  }

  closeWithAttempts(
    assignmentId: string,
    at: Date,
  ): Promise<AssignmentWithProgress | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): trong một giao dịch, assignment.updateMany where id ${assignmentId} và status OPEN → CLOSED, closedAt ${at.toISOString()} (count 0 thì trả null); attempt.updateMany where assignmentId ${assignmentId} và status IN_PROGRESS → AUTO_CLOSED, closedAt ${at.toISOString()}, version increment 1; rồi đọc lại như findWithProgress`,
    );
  }

  listForRecipient(accountId: string): Promise<MyAssignmentItem[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): assignment.findMany where recipients some accountId ${accountId}, orderBy openedAt desc, include classroom và attempts where accountId ${accountId} include answers`,
    );
  }

  findRecipient(
    assignmentId: string,
    accountId: string,
  ): Promise<AssignmentRecipient | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): assignmentRecipient.findUnique where assignmentId_accountId { ${assignmentId}, ${accountId} }`,
    );
  }

  findAttemptOf(
    assignmentId: string,
    accountId: string,
  ): Promise<AttemptWithAnswers | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): attempt.findUnique where assignmentId_accountId { ${assignmentId}, ${accountId} }, include answers`,
    );
  }

  startAttempt(data: NewAttempt): Promise<AttemptWithAnswers | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): trong một giao dịch, khoá dòng bài ${data.assignmentId} (SELECT … FOR UPDATE qua tx.$queryRaw), status khác OPEN thì trả null; addRecipient = ${data.addRecipient} thì upsert recipient { ${data.accountId}, "${data.name}" }; attempt.create { ${data.accountId}, startedAt ${data.startedAt.toISOString()} } include answers; lỗi P2002 (trùng khoá) thì trả lượt đã có`,
    );
  }

  findAttemptById(attemptId: string): Promise<AttemptWithAssignment | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): attempt.findUnique lượt ${attemptId}, include answers và assignment include classroom { name, orgId }`,
    );
  }

  saveAnswerIfVersion(
    attemptId: string,
    questionIndex: number,
    choice: number | null,
    expectedVersion: number,
    at: Date,
  ): Promise<SavedAnswer | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): trong một giao dịch, attempt.updateMany where id ${attemptId}, version ${expectedVersion}, status IN_PROGRESS, assignment.status OPEN → version increment 1 (count 0 thì trả null); attemptAnswer.upsert { ${attemptId}, câu ${questionIndex} } choice ${choice ?? 'null'}, updatedAt ${at.toISOString()}; trả { version: ${expectedVersion + 1}, savedAt }`,
    );
  }

  setCurrentIndex(attemptId: string, currentIndex: number): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): attempt.updateMany where id ${attemptId} và status IN_PROGRESS → currentIndex ${currentIndex}, không tăng version`,
    );
  }

  submitIfInProgress(
    attemptId: string,
    at: Date,
  ): Promise<AttemptWithAssignment | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-93): trong một giao dịch, attempt.updateMany where id ${attemptId}, status IN_PROGRESS, assignment.status OPEN → SUBMITTED, submittedAt ${at.toISOString()}, version increment 1 (count 0 thì trả null); rồi đọc lại như findAttemptById`,
    );
  }
}
