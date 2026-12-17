import { useLocale, type Locale } from '@classail/web-core/i18n';

/**
 * Lỗi kiểm tra từ `@classail/contracts` (validateGame, validateRoom, validateExamClock, groupCount) viết sẵn tiếng
 * Việt và dùng chung với máy chủ nên không sửa ở contracts. Bản tiếng Việt giữ nguyên câu; bản tiếng Anh dịch theo
 * mẫu câu, câu không khớp mẫu nào thì giữ nguyên.
 */
type Rule = [RegExp, (...g: string[]) => string];

const RULES: Rule[] = [
  // games.ts (validateGame)
  [
    /^Tên trò chơi từ 1 đến (\d+) ký tự\.$/,
    (n) => `Game name must be 1 to ${n} characters.`,
  ],
  [/^Nhập câu hỏi\.$/, () => 'Enter a question.'],
  [
    /^Câu hỏi tối đa (\d+) ký tự\.$/,
    (n) => `Questions can be up to ${n} characters.`,
  ],
  [
    /^Từ khoá từ (\d+) đến (\d+) chữ cái hoặc chữ số \(không tính dấu và khoảng trắng\)\.$/,
    (a, b) =>
      `The keyword must have ${a} to ${b} letters or digits (accents and spaces don't count).`,
  ],
  [
    /^Gợi ý tối đa (\d+) ký tự\.$/,
    (n) => `The hint can be up to ${n} characters.`,
  ],
  [
    /^Từ khoá "(.*)" có (\d+) chữ nên cần đúng (\d+) hàng \(đang có (\d+)\)\.$/,
    (k, n, r, c) =>
      `Keyword "${k}" has ${n} letters, so it needs exactly ${r} rows (now ${c}).`,
  ],
  [
    /^Đáp án tối đa (\d+) ký tự khi nhập\.$/,
    (n) => `Answers can be up to ${n} characters as typed.`,
  ],
  [
    /^Đáp án từ (\d+) đến (\d+) chữ cái hoặc chữ số\.$/,
    (a, b) => `Answers must have ${a} to ${b} letters or digits.`,
  ],
  [
    /^Đáp án hàng (\d+) phải chứa chữ "(.*)" của từ khoá\.$/,
    (i, l) => `The row ${i} answer must contain the keyword letter "${l}".`,
  ],
  [
    /^Từ khoá của bức tranh từ 1 đến (\d+) ký tự\.$/,
    (n) => `The picture keyword must be 1 to ${n} characters.`,
  ],
  [/^Tối đa (\d+) cách viết khác\.$/, (n) => `Up to ${n} other spellings.`],
  [
    /^Cách viết khác từ 1 đến (\d+) ký tự\.$/,
    (n) => `Other spellings must be 1 to ${n} characters.`,
  ],
  [
    /^Lưới (\d+)×(\d+) cần đúng (\d+) câu\.$/,
    (r, c, n) => `A ${r}×${c} grid needs exactly ${n} questions.`,
  ],
  [
    /^Đáp án từ 1 đến (\d+) ký tự\.$/,
    (n) => `Answers must be 1 to ${n} characters.`,
  ],
  [/^Tải ảnh cho bức tranh\.$/, () => 'Upload an image for the picture.'],
  // exam-seating.ts (validateRoom)
  [
    /^Tên phòng từ 1 đến (\d+) ký tự\.$/,
    (n) => `Room name must be 1 to ${n} characters.`,
  ],
  [
    /^Lưới từ (\d+)×(\d+) đến (\d+)×(\d+) ô\.$/,
    (a, b, c, d) => `The grid must be ${a}×${b} to ${c}×${d}.`,
  ],
  [
    /^Số ô không khớp kích thước lưới\.$/,
    () => "The cell count doesn't match the grid size.",
  ],
  [/^Loại ô không hợp lệ\.$/, () => 'Invalid cell type.'],
  [/^Sơ đồ cần ít nhất một ghế\.$/, () => 'The plan needs at least one seat.'],
  [
    /^Nhãn ghế tối đa (\d+) ký tự\.$/,
    (n) => `Seat labels can be up to ${n} characters.`,
  ],
  [
    /^Nhãn "(.*)" trùng với ghế khác\.$/,
    (l) => `Label "${l}" is already used by another seat.`,
  ],
  // exam-clock.ts (validateExamClock)
  [
    /^Tên bài tối đa (\d+) ký tự\.$/,
    (n) => `Exam name can be up to ${n} characters.`,
  ],
  [
    /^Tên phòng tối đa (\d+) ký tự\.$/,
    (n) => `Room name can be up to ${n} characters.`,
  ],
  [
    /^Thời lượng từ (\d+) đến (\d+) phút\.$/,
    (a, b) => `Duration must be ${a} to ${b} minutes.`,
  ],
  [
    /^Tối đa (\d+) mốc, mỗi mốc là số phút còn lại, nhỏ hơn thời lượng\.$/,
    (n) =>
      `Up to ${n} reminders, each in minutes remaining and less than the duration.`,
  ],
  // classroom-tools.ts (groupCount)
  [
    /^Số nhóm phải từ (\d+) đến (\d+)\.$/,
    (a, b) => `The number of groups must be ${a} to ${b}.`,
  ],
  [
    /^Số người mỗi nhóm phải từ (\d+) đến (\d+)\.$/,
    (a, b) => `Group size must be ${a} to ${b}.`,
  ],
  [
    /^Cần ít nhất 2 người để chia nhóm\.$/,
    () => 'At least 2 people are needed to make groups.',
  ],
  [
    /^Chỉ có (\d+) người, không chia được (\d+) nhóm\.$/,
    (p, g) => `Only ${p} people; can't make ${g} groups.`,
  ],
  [
    /^Số người mỗi nhóm lớn quá, chỉ ra được một nhóm\.$/,
    () => 'Group size is too large; that makes only one group.',
  ],
];

/** Dịch một câu lỗi của contracts sang ngôn ngữ đang dùng (ngoài component). */
export function contractMessage(
  message: string,
  locale: Locale = useLocale.getState().locale,
): string {
  if (locale === 'vi') return message;
  for (const [re, en] of RULES) {
    const m = re.exec(message);
    if (m) return en(...m.slice(1));
  }
  return message;
}

/** Như contractMessage, trong component (vẽ lại khi đổi ngôn ngữ); nhận cả undefined để dùng thẳng cho `error`. */
export function useContractMessage() {
  const locale = useLocale((s) => s.locale);
  return <T extends string | undefined>(message: T): T =>
    (message === undefined ? message : contractMessage(message, locale)) as T;
}
