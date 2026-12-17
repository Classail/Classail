import type {
  AnyQuestionSnapshot,
  PaperExamDetail,
  PaperExamSummary,
  PaperExamVersionView,
  PaperRecognition,
  PaperScore,
  PaperSheetDetail,
  PaperSheetIssue,
  PaperSheetView,
} from '@classail/contracts';
import type { PaperExamVersion } from '../../generated/prisma/client';
import type {
  PaperExamListItem,
  PaperExamWithVersions,
  PaperSheetWithExam,
} from './paper-exams.repository';

// Đổi bản ghi database sang response ở @classail/contracts. Không trả thẳng bản ghi Prisma ra ngoài.
// Làm sẵn vì chỉ chép trường. Đáp án (questions) chỉ có trong PaperExamDetail, chỉ chủ bài đọc được.

export function toPaperExamVersionView(
  version: PaperExamVersion,
): PaperExamVersionView {
  return {
    code: version.code,
    questionOrder: version.questionOrder,
    optionOrders: version.optionOrders as number[][],
  };
}

export function toPaperExamSummary(exam: PaperExamListItem): PaperExamSummary {
  return {
    id: exam.id,
    title: exam.title,
    classId: exam.classId,
    className: exam.classroom.name,
    quizId: exam.quizId,
    status: exam.status,
    layout: exam.layout,
    versionCount: exam.versionCount,
    questionCount: (exam.questions as unknown[]).length,
    sheetCount: exam._count.sheets,
    needsReviewCount: exam.needsReviewCount,
    createdAt: exam.createdAt.toISOString(),
    lockedAt: exam.lockedAt?.toISOString() ?? null,
    publishedAt: exam.publishedAt?.toISOString() ?? null,
  };
}

export function toPaperExamDetail(
  exam: PaperExamWithVersions,
): PaperExamDetail {
  return {
    ...toPaperExamSummary(exam),
    questions: exam.questions as unknown as AnyQuestionSnapshot[],
    excludedQuestions: exam.excluded as PaperExamDetail['excludedQuestions'],
    versions: exam.versions.map(toPaperExamVersionView),
  };
}

export function toPaperSheetView(sheet: PaperSheetWithExam): PaperSheetView {
  const version = sheet.exam.versions.find((v) => v.id === sheet.versionId);
  return {
    id: sheet.id,
    examId: sheet.examId,
    status: sheet.status,
    source: sheet.source,
    studentId: sheet.studentId,
    accountId: sheet.accountId,
    studentName: sheet.account?.name ?? null,
    versionCode: version?.code ?? null,
    result: (sheet.result as PaperScore | null) ?? null,
    issues: sheet.issues as PaperSheetIssue[],
    scannedAt: sheet.scannedAt.toISOString(),
    reviewedAt: sheet.reviewedAt?.toISOString() ?? null,
  };
}

/** `image` do PaperSheetImageStore.signedUrl trả về; URL có hạn, không lưu vào database (RB-53). */
export function toPaperSheetDetail(
  sheet: PaperSheetWithExam,
  image: { url: string; expiresAt: Date } | null,
): PaperSheetDetail {
  return {
    ...toPaperSheetView(sheet),
    imageUrl: image?.url ?? null,
    imageUrlExpiresAt: image?.expiresAt.toISOString() ?? null,
    recognition: sheet.recognition as unknown as PaperRecognition,
    marks: sheet.marks as number[][],
  };
}
