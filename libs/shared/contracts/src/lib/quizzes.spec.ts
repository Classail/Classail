import { QUIZ_RATING_MIN_COUNT_TO_SHOW, displayRatingAverage } from './quizzes';

describe('displayRatingAverage (RB-102)', () => {
  it('dưới ngưỡng số lượt thì trả null để web hiện "Chưa đủ đánh giá"', () => {
    expect(displayRatingAverage(5, QUIZ_RATING_MIN_COUNT_TO_SHOW - 1)).toBe(
      null,
    );
    expect(displayRatingAverage(null, 10)).toBe(null);
  });

  it('đủ ngưỡng thì làm tròn 1 chữ số thập phân', () => {
    expect(displayRatingAverage(4.25, 3)).toBe(4.3);
    expect(displayRatingAverage(13 / 3, 3)).toBe(4.3);
    expect(displayRatingAverage(4, 12)).toBe(4);
  });
});
