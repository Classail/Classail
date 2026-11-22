import {
  examClock,
  formatClockDuration,
  validateExamClock,
  type ExamClockConfig,
} from './exam-clock';

const START = Date.parse('2026-12-28T01:30:00.000Z'); // 08:30 giờ Việt Nam
const MIN = 60_000;
const cfg = (patch: Partial<ExamClockConfig> = {}): ExamClockConfig => ({
  title: 'Giữa kỳ CSC10004',
  room: 'I.42',
  startAt: START,
  durationMin: 60,
  extraMin: 0,
  alerts: [15, 5],
  ...patch,
});

describe('examClock (RB-93)', () => {
  it('trước giờ thi đếm tới giờ bắt đầu; đang thi đếm tới giờ thu bài; qua giờ thì hết giờ', () => {
    expect(examClock(START - 2 * MIN, cfg())).toMatchObject({
      phase: 'BEFORE',
      remainingMs: 2 * MIN,
    });
    expect(examClock(START + 20 * MIN, cfg())).toMatchObject({
      phase: 'RUNNING',
      remainingMs: 40 * MIN,
      endAt: START + 60 * MIN,
      alert: null,
    });
    expect(examClock(START + 60 * MIN, cfg())).toMatchObject({
      phase: 'ENDED',
      remainingMs: 0,
      progress: 1,
    });
  });

  it('nhắc ở mốc 15 và 5 phút trong 60 giây sau khi qua mốc', () => {
    expect(examClock(START + 45 * MIN, cfg()).alert).toBe(15);
    expect(examClock(START + 45 * MIN + 59_000, cfg()).alert).toBe(15);
    expect(examClock(START + 46 * MIN, cfg()).alert).toBeNull();
    expect(examClock(START + 55 * MIN + 1000, cfg()).alert).toBe(5);
  });

  it('cộng thêm 10 phút thì giờ thu bài lùi 10 phút', () => {
    const s = examClock(START + 59 * MIN, cfg({ extraMin: 10 }));
    expect(s).toMatchObject({ phase: 'RUNNING', remainingMs: 11 * MIN });
    expect(s.endAt).toBe(START + 70 * MIN);
  });
});

describe('formatClockDuration', () => {
  it('hiện giờ khi từ một giờ trở lên, làm tròn lên tới giây', () => {
    expect(formatClockDuration(45 * MIN + 9000)).toBe('45:09');
    expect(formatClockDuration(65 * MIN + 9000)).toBe('1:05:09');
    expect(formatClockDuration(400)).toBe('0:01');
    expect(formatClockDuration(-5)).toBe('0:00');
  });
});

describe('validateExamClock', () => {
  it('báo lỗi thời lượng và mốc nhắc', () => {
    expect(validateExamClock(cfg())).toEqual({});
    expect(validateExamClock(cfg({ durationMin: 3 })).durationMin).toBe(
      'Thời lượng từ 5 đến 300 phút.',
    );
    expect(validateExamClock(cfg({ alerts: [60] })).alerts).toMatch(
      /nhỏ hơn thời lượng/,
    );
  });
});
