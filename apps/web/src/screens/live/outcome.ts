import type { AnyQuestionForPlayer, CorrectAnswer } from '@classail/contracts';

const letter = (index: number) => String.fromCharCode(65 + index);

/** Đáp án đúng viết bằng chữ trên màn người chơi: chỉ số trong CorrectAnswer theo thứ tự hiển thị (như AttemptResult). */
export function correctAnswerText(
  question: AnyQuestionForPlayer,
  answer: CorrectAnswer,
  labels: { true: string; false: string },
): string {
  const option = (index: number) => {
    const options = 'options' in question ? question.options : [];
    return [letter(index), options[index]].filter(Boolean).join('. ');
  };
  if ('choice' in answer)
    return question.type === 'TRUE_FALSE'
      ? answer.choice === 0
        ? labels.true
        : labels.false
      : option(answer.choice);
  if ('choices' in answer) return answer.choices.map(option).join('; ');
  if ('acceptedAnswers' in answer) return answer.acceptedAnswers.join(' / ');
  if ('order' in answer && question.type === 'ORDERING')
    return answer.order.map((index) => question.items[index]).join(' → ');
  if ('matches' in answer && question.type === 'MATCHING')
    return question.left
      .map((left, i) => {
        const right = answer.matches[i];
        return `${left} – ${right === undefined ? '' : question.right[right]}`;
      })
      .join('; ');
  return '';
}

/** Số lần tối đa gọi lại trạng thái sau mốc hết giờ để chờ lastResult (câu khoá theo giờ máy chủ, RB-26). */
export const OUTCOME_RETRY_LIMIT = 5;
const OUTCOME_RETRY_MIN_MS = 300;
const OUTCOME_RETRY_MAX_MS = 3000;

/**
 * Thời gian chờ (ms) trước lần gọi lại thứ `attempt` (đếm từ 0) khi máy chủ vẫn chưa coi câu là khoá: dựa trên
 * serverTime và questionEndsAt của phản hồi vừa nhận, cộng 300 ms đệm, kẹp trong [300, 3000] ms. null khi đã hết
 * OUTCOME_RETRY_LIMIT lần hoặc dữ liệu giờ không hợp lệ: thôi gọi lại, chờ tín hiệu realtime.
 */
export function nextRetryDelay(
  serverTime: number,
  questionEndsAt: string,
  attempt: number,
): number | null {
  if (attempt >= OUTCOME_RETRY_LIMIT) return null;
  const endsAt = Date.parse(questionEndsAt);
  if (!Number.isFinite(endsAt) || !Number.isFinite(serverTime)) return null;
  const delay = endsAt - serverTime + OUTCOME_RETRY_MIN_MS;
  return Math.min(OUTCOME_RETRY_MAX_MS, Math.max(OUTCOME_RETRY_MIN_MS, delay));
}
