import type { AttemptResult } from '@classail/contracts';

type ResultItem = AttemptResult['items'][number];

/** Chỉ số các lựa chọn trong một câu trả lời hoặc đáp án đúng; rỗng khi không phải dạng chọn. */
export function chosenOptions(
  answer: ResultItem['answer'] | ResultItem['correctAnswer'] | number,
  choice?: number | null,
): number[] {
  if (typeof answer === 'number') return [answer];
  if (answer && 'choice' in answer) return [answer.choice];
  if (answer && 'choices' in answer) return answer.choices;
  return answer || typeof choice !== 'number' ? [] : [choice];
}

const letter = (index: number) => String.fromCharCode(65 + index);

/**
 * Chữ "Bạn trả lời …" của một câu ở màn kết quả (S-07). Câu Đúng/Sai và khảo sát được lưu bằng chỉ số lựa chọn nên
 * API trả `answer` là số trần (không phải `{ choice }`): đọc cả hai dạng, không dùng toán tử `in` trên số.
 */
export function resultAnswerText(
  item: ResultItem,
  labels: { true: string; false: string },
): string {
  const answer = item.answer as ResultItem['answer'] | number | undefined;
  const choice =
    typeof answer === 'number'
      ? answer
      : answer && 'choice' in answer
        ? answer.choice
        : answer === undefined || answer === null
          ? (item.choice ?? null)
          : null;
  if (choice !== null && choice !== undefined)
    return item.type === 'TRUE_FALSE'
      ? choice === 0
        ? labels.true
        : labels.false
      : letter(choice);
  if (!answer || typeof answer !== 'object') return '—';
  if ('text' in answer) return answer.text;
  if ('choices' in answer) return answer.choices.map(letter).join(', ');
  if ('order' in answer)
    return answer.order.map((item) => item + 1).join(' → ');
  if ('matches' in answer)
    return answer.matches
      .map((match) => (match === null ? '—' : match + 1))
      .join(', ');
  return '—';
}
