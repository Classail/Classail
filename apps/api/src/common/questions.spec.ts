import {
  gradeAnswer,
  type AnyQuestionInput,
  type QuestionDraft,
} from '@classail/contracts';
import {
  appendFillInAcceptedAnswer,
  mediaOf,
  questionImageIds,
  shuffledIndexes,
  toOwnerMedia,
  toPlayerMedia,
  toQuestionData,
  toQuestionDraft,
  toQuestionForPlayer,
  toQuestionInput,
  toQuestionSnapshot,
  type QuestionImageMap,
  type QuestionRow,
} from './questions';

/** Lưu xuống rồi đọc lên như repository: QuestionData → QuestionRow. */
const roundTrip = (input: QuestionDraft): QuestionRow => {
  const data = toQuestionData(input);
  return {
    ...data,
    details: data.details as QuestionRow['details'],
    media: data.media as QuestionRow['media'],
  };
};

// "Ngẫu nhiên" cố định: luôn chọn 0 → hoán vị xoay vòng, đủ để kiểm tra thứ tự hiện khác thứ tự đúng.
const fixedRandom = () => 0;

describe('common/questions', () => {
  it('trộn lại nếu lần đầu vẫn giữ nguyên thứ tự gốc', () => {
    const random = jest
      .fn(() => 0)
      .mockReturnValueOnce(2)
      .mockReturnValueOnce(1);
    const order = shuffledIndexes(3, random);
    expect(order).not.toEqual([0, 1, 2]);
    expect([...order].sort()).toEqual([0, 1, 2]);
    expect(random).toHaveBeenCalledTimes(4);
  });
  it.each([0, 1])('không trộn lại vô hạn với %i phần tử', (size) => {
    const random = jest.fn(() => 0);
    expect(shuffledIndexes(size, random)).toEqual(
      Array.from({ length: size }, (_, index) => index),
    );
    expect(random).not.toHaveBeenCalled();
  });
  const inputs: AnyQuestionInput[] = [
    {
      type: 'SINGLE_CHOICE',
      text: 'Câu một đáp án',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 2,
    },
    {
      type: 'MULTIPLE_CHOICE',
      text: 'Nhiều đáp án',
      options: ['A', 'B', 'C', 'D'],
      correctIndexes: [3, 0],
    },
    { type: 'TRUE_FALSE', text: 'Đúng hay sai', correct: false },
    {
      type: 'FILL_IN',
      text: 'Điền',
      acceptedAnswers: ['Hà Nội', 'HN'],
      caseSensitive: false,
      ignoreDiacritics: true,
      ignoreWhitespace: false,
      numeric: false,
    },
    { type: 'ORDERING', text: 'Sắp xếp', items: ['Một', 'Hai', 'Ba'] },
    {
      type: 'MATCHING',
      text: 'Ghép',
      pairs: [
        { left: 'CSC10001', right: 'Nhập môn lập trình' },
        { left: 'CSC10004', right: 'Cấu trúc dữ liệu' },
        { left: 'CSC10006', right: 'Cơ sở dữ liệu' },
      ],
    },
    { type: 'POLL', text: 'Khảo sát', options: ['Có', 'Không'] },
    { type: 'OPEN_ENDED', text: 'Cảm nhận', maxLength: 300 },
  ];

  it.each(inputs.map((i) => [i.type, i] as const))(
    '%s: lưu rồi đọc lại ra đúng nội dung soạn',
    (_type, input) => {
      const back = toQuestionInput(roundTrip(input));
      if (input.type === 'MULTIPLE_CHOICE')
        expect(back).toEqual({ ...input, correctIndexes: [0, 3] });
      else expect(back).toEqual(input);
    },
  );

  it('câu cũ (SINGLE_CHOICE, details null) chụp ra đúng dạng QuestionSnapshot cũ, không thêm type', () => {
    const row: QuestionRow = {
      type: 'SINGLE_CHOICE',
      text: 'Chiều cao cây AVL?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
      correctIndex: 1,
      details: null,
    };
    expect(toQuestionSnapshot(row)).toEqual({
      text: 'Chiều cao cây AVL?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
      correctIndex: 1,
    });
  });

  it('lưu, chụp và trả giải thích; không gửi giải thích cho người làm', () => {
    const input: AnyQuestionInput = {
      type: 'SINGLE_CHOICE',
      text: 'Câu hỏi có giải thích',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 1,
      explanation: '  Vì đáp án B đúng.  ',
    };
    const row = roundTrip(input);
    const snapshot = toQuestionSnapshot(row, fixedRandom);
    const player = toQuestionForPlayer(snapshot, 0);

    expect(row.explanation).toBe('Vì đáp án B đúng.');
    expect(snapshot.explanation).toBe('Vì đáp án B đúng.');
    expect(player).not.toHaveProperty('explanation');
  });

  it('câu gửi người làm không có đáp án ở mọi dạng (RB-16)', () => {
    for (const input of inputs) {
      const player = toQuestionForPlayer(
        toQuestionSnapshot(roundTrip(input), fixedRandom),
        0,
      );
      const json = JSON.stringify(player);
      expect(json).not.toMatch(
        /correct|accepted|displayOrder|rightOrder|rights/i,
      );
    }
  });

  it('sắp xếp: người làm thấy thứ tự đã trộn, trả lời đúng theo vị trí trên màn hình thì CORRECT', () => {
    const snapshot = toQuestionSnapshot(roundTrip(inputs[4]), fixedRandom);
    const player = toQuestionForPlayer(snapshot, 4);
    if (player.type !== 'ORDERING') throw new Error('sai dạng');
    expect(player.items).not.toEqual(['Một', 'Hai', 'Ba']);
    const order = ['Một', 'Hai', 'Ba'].map((item) =>
      player.items.indexOf(item),
    );
    expect(gradeAnswer(snapshot, { order })).toBe('CORRECT');
  });

  it('ghép cặp: vế phải đã trộn, ghép đúng theo vị trí trên màn hình thì CORRECT', () => {
    const snapshot = toQuestionSnapshot(roundTrip(inputs[5]), fixedRandom);
    const player = toQuestionForPlayer(snapshot, 5);
    if (player.type !== 'MATCHING') throw new Error('sai dạng');
    const matches = [
      'Nhập môn lập trình',
      'Cấu trúc dữ liệu',
      'Cơ sở dữ liệu',
    ].map((right) => player.right.indexOf(right));
    expect(gradeAnswer(snapshot, { matches })).toBe('CORRECT');
  });

  it('shuffledIndexes trả một hoán vị đủ phần tử', () => {
    const order = shuffledIndexes(6);
    expect([...order].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  describe('ảnh của câu (RB-155 đến RB-157)', () => {
    const CAU = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const LUA_CHON = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const signed = (name: string) => ({
      url: `https://storage.test/question-images/${name}.webp?token=t`,
      urlExpiresAt: '2027-01-04T05:00:00.000Z',
      width: 1600,
      height: 900,
    });
    const images: QuestionImageMap = new Map([
      [CAU, signed('cau')],
      [LUA_CHON, signed('lua-chon')],
    ]);
    const image = { imageId: CAU, alt: 'Cây AVL sau khi thêm 5' };
    const optionImages = [
      null,
      { imageId: LUA_CHON, alt: 'Cây lệch' },
      null,
      null,
    ];

    it('toQuestionData chỉ giữ imageId, alt đã trim; không ảnh nào thì media null', () => {
      const data = toQuestionData({
        ...inputs[0],
        image: { ...signed('cau'), imageId: CAU.toUpperCase(), alt: '  Cây  ' },
        optionImages: [null, { imageId: LUA_CHON, alt: '' }, null, null],
      } as QuestionDraft);
      expect(data.media).toEqual({
        image: { imageId: CAU, alt: 'Cây' },
        optionImages: [null, { imageId: LUA_CHON, alt: '' }, null, null],
      });
      for (const none of [
        {},
        { image: null, optionImages: null },
        { optionImages: [null, null, null, null] },
      ])
        expect(toQuestionData({ ...inputs[0], ...none }).media).toBeNull();
    });

    it('ảnh lựa chọn chỉ lưu ở câu một đáp án, nhiều đáp án', () => {
      for (const input of inputs) {
        const media = mediaOf(roundTrip({ ...input, image, optionImages }));
        expect(media.image).toEqual(image);
        expect(media.optionImages).toEqual(
          ['SINGLE_CHOICE', 'MULTIPLE_CHOICE'].includes(input.type ?? '')
            ? optionImages
            : undefined,
        );
      }
    });

    it.each(inputs.map((i) => [i.type, i] as const))(
      '%s: bản chụp giữ ảnh của câu, câu gửi người làm chỉ có ảnh khi ghép riêng và không lộ imageId (RB-16)',
      (_type, input) => {
        const row = roundTrip({ ...input, image });
        const snapshot = toQuestionSnapshot(row, fixedRandom);
        expect(snapshot).toEqual({
          ...toQuestionSnapshot(roundTrip(input), fixedRandom),
          image,
        });
        expect(toQuestionInput(row)).not.toHaveProperty('image');
        expect(toQuestionForPlayer(snapshot, 0)).not.toHaveProperty('image');
        const player = {
          ...toQuestionForPlayer(snapshot, 0),
          ...toPlayerMedia(snapshot, images),
        };
        expect(player.image).toEqual({ ...signed('cau'), alt: image.alt });
        expect(JSON.stringify(player)).not.toMatch(/imageId|media/);
        expect(JSON.stringify(player)).not.toContain(CAU);
      },
    );

    it('ghép ảnh cho chủ quiz có imageId, đúng vị trí lựa chọn, đọc được cả hàng và bản chụp', () => {
      const row = roundTrip({ ...inputs[0], image, optionImages });
      const expected = {
        image: { ...signed('cau'), ...image },
        optionImages: [
          null,
          { ...signed('lua-chon'), ...optionImages[1] },
          null,
          null,
        ],
      };
      expect(toOwnerMedia(row, images)).toEqual(expected);
      expect(toOwnerMedia(toQuestionSnapshot(row), images)).toEqual(expected);
      expect(questionImageIds([row, toQuestionSnapshot(row)])).toEqual([
        CAU,
        LUA_CHON,
      ]);
      expect(toQuestionData(toQuestionDraft(row)).media).toEqual(row.media);
    });

    it('ảnh thiếu trong Map: chủ quiz vẫn có imageId, alt; người làm vẫn có mô tả', () => {
      const row = roundTrip({ ...inputs[0], image });
      expect(toOwnerMedia(row, new Map()).image).toMatchObject({
        ...image,
        url: 'about:invalid',
      });
      expect(toPlayerMedia(row, new Map()).image?.alt).toBe(image.alt);
    });

    it('câu và bản chụp cũ không có ảnh: không thêm trường nào (TC-16)', () => {
      const row: QuestionRow = {
        type: 'POLL',
        text: 'Khảo sát',
        options: ['Có', 'Không'],
        correctIndex: null,
        details: null,
      };
      for (const source of [row, { ...row, media: null }]) {
        const snapshot = toQuestionSnapshot(source);
        expect(Object.keys(snapshot).sort()).toEqual([
          'options',
          'text',
          'type',
        ]);
        expect(toPlayerMedia(snapshot, images)).toEqual({});
        expect(toOwnerMedia(source, images)).toEqual({});
        expect(questionImageIds([source, snapshot])).toEqual([]);
      }
    });

    it('thêm đáp án chấp nhận cho câu điền: bản chụp còn ảnh (RB-104, TC-24)', () => {
      const snapshot = toQuestionSnapshot(roundTrip({ ...inputs[3], image }));
      const { updated, nextQuestions } = appendFillInAcceptedAnswer(
        [snapshot],
        0,
        'Thủ đô',
      );
      expect(updated.acceptedAnswers).toContain('Thủ đô');
      expect(mediaOf(updated)).toEqual({ image });
      expect(mediaOf(nextQuestions[0])).toEqual({ image });
    });
  });
});
