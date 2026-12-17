// Logic thuần cho thao tác thêm đáp án chấp nhận cho câu điền rồi chấm lại (BR-25, RB-104, AC-43).
// Máy chủ mới là nơi quyết định đáp án trùng, giới hạn và quyền; ở đây chỉ chặn sớm những gì chắc chắn sai.
import {
  QUESTION_LIMITS,
  normalizeFillIn,
  type ActivityType,
  type QuestionStat,
} from '@classail/contracts';

/** Một câu trả lời khác nhau của người học ở câu điền, kèm số lượt. */
export type DistinctAnswer = { label: string; count: number };

const BASE: Record<ActivityType, string> = {
  LIVE: '/live-sessions',
  ASSIGNMENT: '/assignments',
};

/** Đường dẫn POST thêm đáp án chấp nhận theo loại hoạt động (docs/backend/rest-api.md, RB-104). */
export function acceptedAnswersPath(
  type: ActivityType,
  activityId: string,
  questionIndex: number,
): string {
  return `${BASE[type]}/${encodeURIComponent(activityId)}/questions/${questionIndex}/accepted-answers`;
}

/**
 * So khớp chặt nhất (giữ hoa thường, giữ dấu, chỉ gộp khoảng trắng): UI không biết cách so của câu nên không được
 * coi hai đáp án là trùng khi máy chủ có thể coi là khác. Trùng theo cách so của câu thì máy chủ trả
 * ACCEPTED_ANSWER_EXISTS.
 */
const strictKey = (value: string) =>
  normalizeFillIn(value, {
    caseSensitive: true,
    ignoreDiacritics: false,
    ignoreWhitespace: false,
  });

/** Câu điền (RB-02d): chỉ câu này mới thêm được đáp án chấp nhận. */
export const isFillInStat = (s: QuestionStat) => s.type === 'FILL_IN';

/**
 * Các câu trả lời khác nhau của câu điền lấy từ `answerDistribution` (nếu API trả), bỏ nhãn rỗng, gộp nhãn trùng
 * theo so khớp chặt, sắp nhiều lượt trước.
 */
export function distinctAnswers(s: QuestionStat): DistinctAnswer[] {
  const merged = new Map<string, DistinctAnswer>();
  for (const { label, count } of s.answerDistribution ?? []) {
    const key = strictKey(label);
    if (!key) continue;
    const found = merged.get(key);
    if (found) found.count += count;
    else merged.set(key, { label: label.trim(), count });
  }
  return [...merged.values()].sort((a, b) => b.count - a.count);
}

/** Câu trả lời chưa nằm trong danh sách đáp án đang chấp nhận (danh sách chưa biết thì giữ tất cả). */
export function unacceptedAnswers(
  answers: readonly DistinctAnswer[],
  accepted: readonly string[] | undefined,
): DistinctAnswer[] {
  if (!accepted?.length) return [...answers];
  const keys = new Set(accepted.map(strictKey));
  return answers.filter((a) => !keys.has(strictKey(a.label)));
}

/** Còn thêm được đáp án không: chưa biết số hiện có thì để máy chủ quyết (VALIDATION_FAILED khi đủ 10). */
export function canAddMore(accepted: readonly string[] | undefined): boolean {
  return !accepted || accepted.length < QUESTION_LIMITS.fillInAnswers.max;
}

export type NewAnswerProblem = 'empty' | 'tooLong' | 'duplicate' | 'limit';

/** Kiểm tra trước khi gửi; null là gửi được. Trùng chỉ xét theo so khớp chặt, phần còn lại do máy chủ. */
export function checkNewAnswer(
  value: string,
  accepted: readonly string[] | undefined,
): NewAnswerProblem | null {
  const text = value.trim();
  if (!text) return 'empty';
  if (text.length > QUESTION_LIMITS.fillInAnswers.maxLength) return 'tooLong';
  if (!canAddMore(accepted)) return 'limit';
  if (accepted?.some((a) => strictKey(a) === strictKey(text)))
    return 'duplicate';
  return null;
}
