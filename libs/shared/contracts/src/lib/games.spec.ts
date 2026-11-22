import {
  answerMatches,
  blankGameContent,
  keywordLayout,
  keywordPoints,
  normalizeAnswer,
  validateGame,
  type KeywordGameContent,
  type PictureGameContent,
} from './games';

const hashmap = (): KeywordGameContent => ({
  kind: 'KEYWORD',
  keyword: 'Hash map',
  hint: 'Cấu trúc dữ liệu tra cứu theo khoá',
  rows: [
    {
      question: 'Hàm biến khoá thành chỉ số',
      answer: 'hàm băm',
      keyIndex: null,
    }, // H
    { question: 'Mảng các ô của bảng băm', answer: 'mảng', keyIndex: null }, // A
    { question: 'Tập hợp không trùng phần tử', answer: 'set', keyIndex: null }, // S
    { question: 'Mã băm của khoá', answer: 'hash', keyIndex: 3 }, // H (lần thứ hai)
    {
      question: 'Cấu trúc lưu cặp khoá – giá trị',
      answer: 'map',
      keyIndex: null,
    }, // M
    {
      question: 'Thứ tự duyệt theo chiều rộng',
      answer: 'BFS duyệt rộng',
      keyIndex: null,
    }, // A? sửa dưới
    { question: 'Tổ chức tra cứu theo khoá', answer: 'Lookup', keyIndex: null }, // P
  ],
});

describe('normalizeAnswer, answerMatches (RB-83)', () => {
  it('viết hoa, bỏ dấu, Đ thành D, bỏ khoảng trắng và ký tự lạ', () => {
    expect(normalizeAnswer(' Hà Nội ')).toBe('HANOI');
    expect(normalizeAnswer('Đà Lạt')).toBe('DALAT');
    expect(normalizeAnswer('c++ / C#')).toBe('CC');
    expect(answerMatches('ha noi', ['Hà Nội'])).toBe(true);
    expect(answerMatches('  ', ['Hà Nội'])).toBe(false);
  });
});

describe('validateGame Ô chữ (RB-84)', () => {
  it('báo hàng có đáp án không chứa chữ từ khoá và số hàng sai', () => {
    const c = hashmap();
    const issues = validateGame('Ôn tập CSC10004', c);
    // Hàng 6 "BFSDUYETRONG" không có chữ A.
    expect(issues).toEqual([
      {
        path: 'rows.5.answer',
        message: 'Đáp án hàng 6 phải chứa chữ "A" của từ khoá.',
      },
    ]);
    c.rows[5].answer = 'Mảng băm';
    expect(validateGame('Ôn tập CSC10004', c)).toEqual([]);
    c.rows.pop();
    expect(validateGame('Ôn tập CSC10004', c)[0]).toMatchObject({
      path: 'rows',
    });
  });

  it('từ khoá ngoài 3 đến 15 chữ và đáp án quá ngắn bị báo', () => {
    const c: KeywordGameContent = {
      kind: 'KEYWORD',
      keyword: 'AB',
      hint: '',
      rows: [
        { question: 'x', answer: 'A', keyIndex: null },
        { question: 'y', answer: 'BB', keyIndex: null },
      ],
    };
    const paths = validateGame('T', c).map((i) => i.path);
    expect(paths).toContain('keyword');
    expect(paths).toContain('rows.0.answer');
  });
});

describe('keywordLayout (RB-84)', () => {
  it('căn các hàng để chữ từ khoá cùng một cột, theo keyIndex giảng viên chọn', () => {
    const c = hashmap();
    c.rows[5].answer = 'Mảng băm';
    const layout = keywordLayout(c);
    expect(layout.rows[0]).toMatchObject({ keyIndex: 0 }); // HAMBAM
    expect(layout.rows[3]).toMatchObject({ keyIndex: 3 }); // HASH, chữ H thứ hai
    // Mọi hàng: offset + keyIndex = cột từ khoá.
    for (const r of layout.rows)
      expect(r.offset + r.keyIndex).toBe(layout.keyColumn);
    const word = layout.rows.map((r) => r.letters[r.keyIndex]).join('');
    expect(word).toBe('HASHMAP');
    expect(layout.columns).toBeGreaterThanOrEqual(
      Math.max(...layout.rows.map((r) => r.offset + r.letters.length)),
    );
  });
});

describe('validateGame Lật tranh (RB-85)', () => {
  const picture = (): PictureGameContent => ({
    kind: 'PICTURE',
    keyword: 'Cây nhị phân',
    alternatives: ['binary tree'],
    rows: 2,
    cols: 2,
    tiles: [
      { question: 'Nút không có con gọi là?', answer: 'lá' },
      { question: 'Nút trên cùng?', answer: 'gốc' },
      { question: 'Duyệt trái, gốc, phải?', answer: 'trung thứ tự' },
      { question: 'Mỗi nút có tối đa mấy con?', answer: '2' },
    ],
  });

  it('hợp lệ khi đủ ô và đã có ảnh; thiếu ảnh hay sai số ô thì báo', () => {
    expect(validateGame('Cây', picture(), { hasImage: true })).toEqual([]);
    expect(
      validateGame('Cây', picture(), { hasImage: false }).map((i) => i.path),
    ).toEqual(['image']);
    const c = picture();
    c.rows = 3;
    expect(validateGame('Cây', c, { hasImage: true })[0]).toMatchObject({
      path: 'tiles',
    });
    c.rows = 6;
    expect(validateGame('Cây', c, { hasImage: true })[0]).toMatchObject({
      path: 'grid',
    });
  });

  it('nội dung trống ban đầu chưa hợp lệ', () => {
    expect(
      validateGame('Mới', blankGameContent('PICTURE'), { hasImage: false })
        .length,
    ).toBeGreaterThan(0);
    expect(blankGameContent('KEYWORD')).toMatchObject({ kind: 'KEYWORD' });
  });
});

describe('keywordPoints (RB-86)', () => {
  it('đoán sớm được nhiều điểm hơn', () => {
    expect(keywordPoints(0)).toBe(20);
    expect(keywordPoints(5)).toBe(70);
  });
});
