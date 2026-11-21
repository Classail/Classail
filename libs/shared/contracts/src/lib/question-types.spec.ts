import {
  correctAnswerOf,
  gradeAnswer,
  normalizeFillIn,
  parseNumericAnswer,
  questionTypeOf,
  type AnyQuestionSnapshot,
  type FillInSnapshot,
} from './question-types';

const fillIn = (over: Partial<FillInSnapshot> = {}): FillInSnapshot => ({
  type: 'FILL_IN',
  text: 'Thủ đô của Việt Nam?',
  acceptedAnswers: ['Hà Nội'],
  caseSensitive: false,
  ignoreDiacritics: false,
  ignoreWhitespace: false,
  numeric: false,
  ...over,
});

describe('question types', () => {
  it('coi câu không có type là trắc nghiệm một đáp án (bản chụp cũ vẫn đọc được)', () => {
    expect(questionTypeOf({})).toBe('SINGLE_CHOICE');
    const legacy: AnyQuestionSnapshot = {
      text: '1 + 1 = ?',
      options: ['1', '2', '3', '4'],
      correctIndex: 1,
    };
    expect(gradeAnswer(legacy, { choice: 1 })).toBe('CORRECT');
    expect(gradeAnswer(legacy, { choice: 2 })).toBe('WRONG');
    expect(gradeAnswer(legacy, null)).toBe('BLANK');
  });

  it('Đúng/Sai: lựa chọn 0 là Đúng, 1 là Sai', () => {
    const q: AnyQuestionSnapshot = {
      type: 'TRUE_FALSE',
      text: 'Trái Đất quay quanh Mặt Trời',
      correct: true,
    };
    expect(gradeAnswer(q, { choice: 0 })).toBe('CORRECT');
    expect(gradeAnswer(q, { choice: 1 })).toBe('WRONG');
    expect(correctAnswerOf(q)).toEqual({ choice: 0 });
  });

  it('nhiều đáp án: đúng khi chọn đủ và không thừa, không có điểm từng phần (RB-02b)', () => {
    const q: AnyQuestionSnapshot = {
      type: 'MULTIPLE_CHOICE',
      text: 'Số nguyên tố?',
      options: ['2', '3', '4', '5'],
      correctIndexes: [0, 1, 3],
    };
    expect(gradeAnswer(q, { choices: [3, 0, 1] })).toBe('CORRECT');
    expect(gradeAnswer(q, { choices: [0, 1] })).toBe('WRONG');
    expect(gradeAnswer(q, { choices: [0, 1, 2, 3] })).toBe('WRONG');
    expect(gradeAnswer(q, { choices: [0, 0, 1, 3] })).toBe('WRONG');
    expect(gradeAnswer(q, { choices: [] })).toBe('BLANK');
    expect(gradeAnswer(q, { choice: 0 })).toBe('WRONG');
  });

  it('điền đáp án: mặc định không phân biệt hoa thường, gộp khoảng trắng', () => {
    const q = fillIn();
    expect(gradeAnswer(q, { text: '  hà   nội ' })).toBe('CORRECT');
    expect(gradeAnswer(q, { text: 'Ha Noi' })).toBe('WRONG');
    expect(gradeAnswer(q, { text: '   ' })).toBe('BLANK');
  });

  it('điền đáp án: tuỳ chọn bỏ dấu, phân biệt hoa thường, bỏ khoảng trắng', () => {
    expect(
      gradeAnswer(fillIn({ ignoreDiacritics: true }), { text: 'ha noi' }),
    ).toBe('CORRECT');
    expect(
      gradeAnswer(
        fillIn({ ignoreDiacritics: true, acceptedAnswers: ['Đà Lạt'] }),
        { text: 'da lat' },
      ),
    ).toBe('CORRECT');
    expect(
      gradeAnswer(fillIn({ caseSensitive: true }), { text: 'hà nội' }),
    ).toBe('WRONG');
    expect(
      gradeAnswer(fillIn({ ignoreWhitespace: true }), { text: 'HàNội' }),
    ).toBe('CORRECT');
  });

  it('điền số: so theo giá trị, chấp nhận dấu phẩy thập phân', () => {
    const q = fillIn({ numeric: true, acceptedAnswers: ['0.5'] });
    expect(gradeAnswer(q, { text: '0,50' })).toBe('CORRECT');
    expect(gradeAnswer(q, { text: '.5' })).toBe('CORRECT');
    expect(gradeAnswer(q, { text: 'nửa' })).toBe('WRONG');
    expect(parseNumericAnswer('1e3')).toBe(1000);
    expect(parseNumericAnswer('1.2.3')).toBeNull();
  });

  it('chuẩn hoá giữ nguyên chữ khi không bật tuỳ chọn nào', () => {
    expect(
      normalizeFillIn(' Đà  Lạt ', {
        caseSensitive: true,
        ignoreDiacritics: false,
        ignoreWhitespace: false,
      }),
    ).toBe('Đà Lạt');
  });

  it('sắp xếp: đúng khi đúng toàn bộ thứ tự, tính theo vị trí trên màn hình', () => {
    const q: AnyQuestionSnapshot = {
      type: 'ORDERING',
      text: 'Xếp theo thứ tự tăng dần',
      items: ['1', '2', '3'],
      // Màn hình hiện: '3', '1', '2'
      displayOrder: [2, 0, 1],
    };
    expect(gradeAnswer(q, { order: [1, 2, 0] })).toBe('CORRECT');
    expect(gradeAnswer(q, { order: [0, 1, 2] })).toBe('WRONG');
    expect(gradeAnswer(q, { order: [1, 2] })).toBe('WRONG');
    expect(gradeAnswer(q, { order: [] })).toBe('BLANK');
    expect(correctAnswerOf(q)).toEqual({ order: [1, 2, 0] });
  });

  it('ghép cặp: đúng khi mọi vế trái ghép đúng vế phải', () => {
    const q: AnyQuestionSnapshot = {
      type: 'MATCHING',
      text: 'Ghép thủ đô',
      pairs: [
        { left: 'Pháp', right: 'Paris' },
        { left: 'Nhật', right: 'Tokyo' },
        { left: 'Ý', right: 'Rome' },
      ],
      // Vế phải trên màn hình: Rome, Paris, Tokyo
      rightOrder: [2, 0, 1],
    };
    expect(gradeAnswer(q, { matches: [1, 2, 0] })).toBe('CORRECT');
    expect(gradeAnswer(q, { matches: [1, 0, 2] })).toBe('WRONG');
    expect(gradeAnswer(q, { matches: [1, 2, null] })).toBe('WRONG');
    expect(gradeAnswer(q, { matches: [null, null, null] })).toBe('BLANK');
    expect(correctAnswerOf(q)).toEqual({ matches: [1, 2, 0] });
  });

  it('khảo sát và trả lời mở không chấm (RB-17a)', () => {
    expect(
      gradeAnswer(
        { type: 'POLL', text: 'Bạn thích môn nào?', options: ['A', 'B'] },
        { choice: 0 },
      ),
    ).toBe('UNGRADED');
    expect(
      gradeAnswer(
        { type: 'OPEN_ENDED', text: 'Cảm nhận', maxLength: 500 },
        null,
      ),
    ).toBe('UNGRADED');
    expect(
      correctAnswerOf({ type: 'POLL', text: 'x', options: ['A', 'B'] }),
    ).toBeNull();
  });
});
