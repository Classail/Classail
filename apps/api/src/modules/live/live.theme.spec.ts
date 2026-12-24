import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { LIVE_THEMES, LIVE_THEMES_RELEASED } from '@classail/contracts';
import type { LiveTheme } from '@classail/contracts';
import { UpdateLiveDto } from './live.dto';
import { autoLiveTheme, sessionTheme } from './live.theme';

/** Thời điểm theo giờ Việt Nam. */
const vn = (day: string, time = '12:00:00') => new Date(`${day}T${time}+07:00`);
/** Chủ đề tự động khi mọi chủ đề đã phát hành: kiểm đúng bảng ngày của BRD. */
const auto = (day: string, time?: string) =>
  autoLiveTheme(vn(day, time), LIVE_THEMES);

describe('autoLiveTheme: ngày đầu, ngày cuối của mỗi dịp (RB-140, BRD mục 7.11)', () => {
  // [chủ đề, ngày trước dịp, chủ đề ngày đó, ngày đầu, ngày cuối, ngày sau dịp, chủ đề ngày đó]
  it.each<[LiveTheme, string, LiveTheme, string, string, string, LiveTheme]>([
    [
      'TET',
      '2027-01-29',
      'WINTER',
      '2027-01-30',
      '2027-02-12',
      '2027-02-13',
      'SPRING',
    ],
    [
      'TET',
      '2028-01-18',
      'WINTER',
      '2028-01-19',
      '2028-02-01',
      '2028-02-02',
      'SPRING',
    ],
    [
      'WOMENS_DAY',
      '2027-03-05',
      'SPRING',
      '2027-03-06',
      '2027-03-08',
      '2027-03-09',
      'SPRING',
    ],
    [
      'HUNG_KINGS',
      '2027-04-13',
      'SPRING',
      '2027-04-14',
      '2027-04-16',
      '2027-04-17',
      'SPRING',
    ],
    [
      'NATIONAL_DAYS',
      '2027-04-27',
      'SPRING',
      '2027-04-28',
      '2027-05-02',
      '2027-05-03',
      'SUMMER',
    ],
    [
      'CHILDRENS_DAY',
      '2027-05-29',
      'SUMMER',
      '2027-05-30',
      '2027-06-01',
      '2027-06-02',
      'SUMMER',
    ],
    [
      'NATIONAL_DAYS',
      '2027-08-30',
      'AUTUMN',
      '2027-08-31',
      '2027-09-03',
      '2027-09-04',
      'AUTUMN',
    ],
    [
      'MID_AUTUMN',
      '2027-09-07',
      'AUTUMN',
      '2027-09-08',
      '2027-09-15',
      '2027-09-16',
      'AUTUMN',
    ],
    [
      'WOMENS_DAY',
      '2027-10-17',
      'AUTUMN',
      '2027-10-18',
      '2027-10-20',
      '2027-10-21',
      'AUTUMN',
    ],
    [
      'HALLOWEEN',
      '2027-10-24',
      'AUTUMN',
      '2027-10-25',
      '2027-10-31',
      '2027-11-01',
      'WINTER',
    ],
    [
      'TEACHERS_DAY',
      '2027-11-12',
      'WINTER',
      '2027-11-13',
      '2027-11-20',
      '2027-11-21',
      'WINTER',
    ],
    [
      'CHRISTMAS',
      '2026-12-14',
      'WINTER',
      '2026-12-15',
      '2026-12-26',
      '2026-12-27',
      'NEW_YEAR',
    ],
    [
      'NEW_YEAR',
      '2026-12-26',
      'CHRISTMAS',
      '2026-12-27',
      '2027-01-03',
      '2027-01-04',
      'WINTER',
    ],
  ])(
    '%s (từ sau %s)',
    (theme, before, beforeTheme, first, last, after, afterTheme) => {
      expect(auto(before, '23:59:59')).toBe(beforeTheme);
      expect(auto(first, '00:00:00')).toBe(theme);
      expect(auto(last, '23:59:59')).toBe(theme);
      expect(auto(after, '00:00:00')).toBe(afterTheme);
    },
  );

  it('giao thừa dương lịch: hai bên nửa đêm đều là Năm mới', () => {
    expect(auto('2026-12-31', '23:59:59')).toBe('NEW_YEAR');
    expect(auto('2027-01-01', '00:00:00')).toBe('NEW_YEAR');
  });

  it('ngày đổi theo giờ Việt Nam, không theo UTC', () => {
    // 17:00 UTC ngày 26/12 là 0:00 ngày 27/12 ở Việt Nam.
    expect(autoLiveTheme(new Date('2026-12-26T16:59:59Z'), LIVE_THEMES)).toBe(
      'CHRISTMAS',
    );
    expect(autoLiveTheme(new Date('2026-12-26T17:00:00Z'), LIVE_THEMES)).toBe(
      'NEW_YEAR',
    );
  });

  it.each([
    // 2034: Giỗ Tổ 26/4 đến 28/4, Mừng đại lễ từ 28/4.
    ['2034-04-28', 'HUNG_KINGS'],
    ['2034-04-29', 'NATIONAL_DAYS'],
    // 2033: Mừng đại lễ 31/8 đến 3/9, Trung thu từ 1/9.
    ['2033-09-03', 'NATIONAL_DAYS'],
    ['2033-09-04', 'MID_AUTUMN'],
  ])(
    'hai dịp trùng ngày, dịp bắt đầu trước giữ tới khi hết: %s là %s',
    (day, theme) => {
      expect(auto(day)).toBe(theme);
    },
  );

  it.each([
    [1, 'WINTER'],
    [2, 'SPRING'],
    [4, 'SPRING'],
    [5, 'SUMMER'],
    [7, 'SUMMER'],
    [8, 'AUTUMN'],
    [10, 'AUTUMN'],
    [11, 'WINTER'],
    [12, 'WINTER'],
  ])('ngày thường tháng %s là %s', (month, theme) => {
    // Ngày 10: không trúng dịp cố định nào; năm 2050 chưa có trong bảng âm lịch.
    expect(auto(`2050-${String(month).padStart(2, '0')}-10`)).toBe(theme);
  });

  it('năm chưa có trong bảng âm lịch: bỏ qua lễ âm lịch, vẫn giữ lễ dương lịch', () => {
    // Tết 2050 là 23/1.
    expect(auto('2050-01-23')).toBe('WINTER');
    expect(auto('2050-12-24')).toBe('CHRISTMAS');
  });

  it('bảng âm lịch 2027 đến 2035: Tết dài 14 hoặc 15 ngày, trong khoảng 13/1 đến 27/2', () => {
    for (let year = 2027; year <= 2035; year++) {
      const days = Array.from({ length: 80 }, (_, i) =>
        new Date(Date.UTC(year, 0, 1 + i)).toISOString().slice(0, 10),
      ).filter((day) => auto(day) === 'TET');
      expect([14, 15]).toContain(days.length);
      expect(days[0] >= `${year}-01-13`).toBe(true);
      expect(days[days.length - 1] <= `${year}-02-27`).toBe(true);
    }
  });
});

describe('autoLiveTheme: chủ đề chưa phát hành', () => {
  it('dịp lễ chưa có giao diện thì dùng chủ đề của mùa', () => {
    expect(autoLiveTheme(vn('2026-12-24'), ['WINTER'])).toBe('WINTER');
    expect(autoLiveTheme(vn('2026-12-24'), ['WINTER', 'CHRISTMAS'])).toBe(
      'CHRISTMAS',
    );
  });

  it('bốn mùa luôn đã phát hành, nên chủ đề tự động luôn dùng được', () => {
    expect(LIVE_THEMES_RELEASED).toEqual(
      expect.arrayContaining(['SPRING', 'SUMMER', 'AUTUMN', 'WINTER']),
    );
  });
});

describe('sessionTheme: chốt lúc bắt đầu (RB-140)', () => {
  const row = (patch: Partial<Parameters<typeof sessionTheme>[0]> = {}) => ({
    themeChoice: 'AUTO',
    startedAt: null,
    endedAt: null,
    ...patch,
  });
  const late = vn('2027-01-03', '23:50:00');
  const afterMidnight = vn('2027-01-04', '00:10:00');

  it('phòng còn CHỜ: tính theo ngày đang xem', () => {
    expect(sessionTheme(row(), late).theme).toBe('NEW_YEAR');
    expect(sessionTheme(row(), afterMidnight).theme).toBe('WINTER');
  });

  it('đã bắt đầu: giữ chủ đề qua nửa đêm và cả khi xem lại sau này', () => {
    const started = row({ startedAt: late });
    expect(sessionTheme(started, afterMidnight)).toEqual({
      themeChoice: 'AUTO',
      theme: 'NEW_YEAR',
    });
    expect(
      sessionTheme({ ...started, endedAt: afterMidnight }, vn('2027-07-01'))
        .theme,
    ).toBe('NEW_YEAR');
  });

  it('kết thúc khi chưa bắt đầu: tính theo lúc kết thúc', () => {
    expect(sessionTheme(row({ endedAt: late }), vn('2027-07-01')).theme).toBe(
      'NEW_YEAR',
    );
  });

  it('chủ phòng chọn chủ đề cụ thể thì không theo ngày', () => {
    expect(sessionTheme(row({ themeChoice: 'DEEP_SEA' }), late)).toEqual({
      themeChoice: 'DEEP_SEA',
      theme: 'DEEP_SEA',
    });
  });

  it('mã đã gỡ hoặc bản ghi cũ trong cache chưa có trường này thì coi như tự động', () => {
    for (const themeChoice of ['MA_CU', undefined as unknown as string])
      expect(sessionTheme(row({ themeChoice }), late)).toEqual({
        themeChoice: 'AUTO',
        theme: 'NEW_YEAR',
      });
  });
});

describe('UpdateLiveDto.themeChoice (RB-139)', () => {
  const errors = (themeChoice: unknown) =>
    validate(plainToInstance(UpdateLiveDto, { themeChoice }));

  it.each(['AUTO', ...LIVE_THEMES_RELEASED])('nhận %s', async (choice) => {
    expect(await errors(choice)).toEqual([]);
  });

  it.each(['KHONG_CO', 'auto', '', null, 1, ['TET']])(
    'từ chối %p',
    async (choice) => {
      expect((await errors(choice)).map((e) => e.property)).toEqual([
        'themeChoice',
      ]);
    },
  );

  it('từ chối chủ đề chưa phát hành', async () => {
    for (const theme of LIVE_THEMES.filter(
      (t) => !LIVE_THEMES_RELEASED.includes(t),
    ))
      expect(await errors(theme)).toHaveLength(1);
  });
});
