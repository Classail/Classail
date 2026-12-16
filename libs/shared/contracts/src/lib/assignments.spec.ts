import { aggregateViolationCounts } from './assignments';

describe('aggregateViolationCounts gom vi phạm theo lượt và loại (RB-108)', () => {
  it('loại tính giới hạn chỉ đếm dòng counted, loại chỉ ghi nhận đếm hết', () => {
    const byAttempt = aggregateViolationCounts([
      { attemptId: 'a1', type: 'LEAVE_PAGE', counted: true, count: 2 },
      // Trùng trong khoảng chống đếm lặp: không đội số
      { attemptId: 'a1', type: 'LEAVE_PAGE', counted: false, count: 5 },
      { attemptId: 'a1', type: 'COPY', counted: false, count: 3 },
      { attemptId: 'a2', type: 'FULLSCREEN_EXIT', counted: true, count: 1 },
      { attemptId: 'a2', type: 'SCREENSHOT_KEY', counted: false, count: 4 },
    ]);

    expect(byAttempt.get('a1')).toEqual({ LEAVE_PAGE: 2, COPY: 3 });
    expect(byAttempt.get('a2')).toEqual({ FULLSCREEN_EXIT: 1 });
  });

  it('lượt không có vi phạm thì không có trong kết quả', () => {
    const byAttempt = aggregateViolationCounts([
      { attemptId: 'a1', type: 'PASTE', counted: false, count: 1 },
    ]);

    expect(byAttempt.has('a2')).toBe(false);
  });
});
