import type { AnyQuestionForPlayer } from '@classail/contracts';
import {
  OUTCOME_RETRY_LIMIT,
  correctAnswerText,
  nextRetryDelay,
} from './outcome';

const labels = { true: 'Đúng', false: 'Sai' };

describe('đáp án đúng trên máy người chơi khi câu khoá (AC-58)', () => {
  it('câu một đáp án hiện chữ cái và nội dung lựa chọn', () => {
    const question: AnyQuestionForPlayer = {
      index: 0,
      text: 'Từ khoá nào khai báo hằng số trong C++?',
      options: ['const', 'final', 'static', 'let'],
    };
    expect(correctAnswerText(question, { choice: 0 }, labels)).toBe('A. const');
  });

  it('câu Đúng/Sai hiện nhãn theo ngôn ngữ', () => {
    const question: AnyQuestionForPlayer = {
      index: 1,
      type: 'TRUE_FALSE',
      text: 'Ngăn xếp hoạt động theo LIFO',
    };
    expect(correctAnswerText(question, { choice: 0 }, labels)).toBe('Đúng');
    expect(correctAnswerText(question, { choice: 1 }, labels)).toBe('Sai');
  });

  it('câu nhiều đáp án, điền, sắp xếp, ghép cặp dùng chỉ số theo thứ tự hiển thị', () => {
    expect(
      correctAnswerText(
        {
          index: 2,
          type: 'MULTIPLE_CHOICE',
          text: 'Cấu trúc tuyến tính',
          options: ['Mảng', 'Cây', 'Danh sách', 'Đồ thị'],
        },
        { choices: [0, 2] },
        labels,
      ),
    ).toBe('A. Mảng; C. Danh sách');
    expect(
      correctAnswerText(
        { index: 3, type: 'FILL_IN', text: '7 / 2 = ?', numeric: true },
        { acceptedAnswers: ['3', 'ba'] },
        labels,
      ),
    ).toBe('3 / ba');
    expect(
      correctAnswerText(
        {
          index: 4,
          type: 'ORDERING',
          text: 'Xếp theo độ phức tạp tăng dần',
          items: ['O(n)', 'O(1)', 'O(log n)'],
        },
        { order: [1, 2, 0] },
        labels,
      ),
    ).toBe('O(1) → O(log n) → O(n)');
    expect(
      correctAnswerText(
        {
          index: 5,
          type: 'MATCHING',
          text: 'Ghép cấu trúc với thao tác',
          left: ['Ngăn xếp', 'Hàng đợi'],
          right: ['FIFO', 'LIFO'],
        },
        { matches: [1, 0] },
        labels,
      ),
    ).toBe('Ngăn xếp – LIFO; Hàng đợi – FIFO');
  });
});

describe('gọi lại trạng thái tới khi máy chủ khoá câu (RB-26, AC-58)', () => {
  const endsAt = '2026-11-07T08:00:30.000Z';
  const at = (iso: string) => Date.parse(iso);

  it('chờ tới mốc hết giờ theo giờ máy chủ cộng 300 ms đệm', () => {
    expect(nextRetryDelay(at('2026-11-07T08:00:29.000Z'), endsAt, 0)).toBe(
      1300,
    );
    expect(nextRetryDelay(at('2026-11-07T08:00:29.900Z'), endsAt, 1)).toBe(400);
  });

  it('kẹp trong khoảng 300 ms đến 3 giây', () => {
    expect(nextRetryDelay(at('2026-11-07T08:00:30.500Z'), endsAt, 0)).toBe(300);
    expect(nextRetryDelay(at('2026-11-07T08:00:00.000Z'), endsAt, 0)).toBe(
      3000,
    );
  });

  it('thôi gọi lại sau OUTCOME_RETRY_LIMIT lần hoặc khi giờ không hợp lệ', () => {
    expect(
      nextRetryDelay(
        at('2026-11-07T08:00:29.000Z'),
        endsAt,
        OUTCOME_RETRY_LIMIT,
      ),
    ).toBeNull();
    expect(
      nextRetryDelay(at('2026-11-07T08:00:29.000Z'), 'không phải giờ', 0),
    ).toBeNull();
    expect(nextRetryDelay(Number.NaN, endsAt, 0)).toBeNull();
  });
});
