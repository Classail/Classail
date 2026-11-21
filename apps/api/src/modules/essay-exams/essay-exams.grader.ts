import { Injectable, NotImplementedException } from '@nestjs/common';
import type { EssayCriterion, EssayCriterionScore } from '@aquora/contracts';

/** Đầu vào gợi ý điểm một câu (RB-78, RB-80): chỉ ảnh vùng trả lời và nội dung câu, không danh tính sinh viên. */
export interface EssayGradeInput {
  questionText: string;
  sampleAnswer: string;
  rubric: EssayCriterion[];
  /** JPEG vùng trả lời đã cắt, không có họ tên hay MSSV. */
  answerImage: Buffer;
}

export interface EssayGradeSuggestion {
  transcript: string;
  scores: EssayCriterionScore[];
  comment: string;
  /** 0 đến 1. */
  confidence: number;
  usage: { model: string; units: number; costUsd: number };
}

export const ESSAY_GRADER = Symbol('ESSAY_GRADER');

/**
 * Cổng tới nhà cung cấp AI (Adapter, F29). Service không biết mô hình nào; F29 thử 2 đến 3 mô hình, ghi ADR rồi cài
 * đặt lớp thật và đổi provider ở essay-exams.module.ts. Khoá AI chỉ ở máy chủ (RB-80).
 */
export interface EssayGrader {
  suggest(input: EssayGradeInput): Promise<EssayGradeSuggestion>;
}

/** Cài đặt tạm khi chưa chọn nhà cung cấp: báo chưa làm, câu chuyển "Cần chấm tay" (RB-79). */
@Injectable()
export class NotConfiguredEssayGrader implements EssayGrader {
  suggest(input: EssayGradeInput): Promise<EssayGradeSuggestion> {
    throw new NotImplementedException(
      `TODO(SCRUM-165): gọi mô hình AI chép chữ và chấm theo rubric ${input.rubric.length} tiêu chí, ảnh ${input.answerImage.length} byte`,
    );
  }
}
