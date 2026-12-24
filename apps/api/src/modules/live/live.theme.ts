import {
  LIVE_THEME_AUTO,
  LIVE_THEMES_RELEASED,
  isLiveTheme,
} from '@classail/contracts';
import type { LiveTheme, LiveThemeChoice } from '@classail/contracts';
import type { LiveSession } from '../../generated/prisma/client';

// Chủ đề Phòng Live (BRD mục 7.11, BR-45, RB-139, RB-140). Hàm thuần: chỉ tính từ lựa chọn và thời điểm.

/** Giờ Việt Nam là UTC+7 quanh năm, không có giờ mùa hè. */
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Ngày dương lịch của các mốc âm lịch, theo lịch Việt Nam (UTC+7). Thêm năm mới thì đối chiếu với lịch Việt Nam, không
 * lấy từ lịch `chinese` của Intl: lịch đó theo giờ Bắc Kinh nên lệch một ngày ở Tết 2027 và Trung thu 2034.
 */
const LUNAR_DATES: Record<
  number,
  {
    /** 23 tháng Chạp trước Tết của năm này. */
    kitchenGods: string;
    /** Mùng 1 tháng Giêng. */
    newYear: string;
    /** Mùng 10 tháng 3. */
    hungKings: string;
    /** Rằm tháng 8. */
    midAutumn: string;
  }
> = {
  2027: {
    kitchenGods: '01-30',
    newYear: '02-06',
    hungKings: '04-16',
    midAutumn: '09-15',
  },
  2028: {
    kitchenGods: '01-19',
    newYear: '01-26',
    hungKings: '04-04',
    midAutumn: '10-03',
  },
  2029: {
    kitchenGods: '02-06',
    newYear: '02-13',
    hungKings: '04-23',
    midAutumn: '09-22',
  },
  2030: {
    kitchenGods: '01-26',
    newYear: '02-02',
    hungKings: '04-12',
    midAutumn: '09-12',
  },
  2031: {
    kitchenGods: '01-16',
    newYear: '01-23',
    hungKings: '04-01',
    midAutumn: '10-01',
  },
  2032: {
    kitchenGods: '02-04',
    newYear: '02-11',
    hungKings: '04-19',
    midAutumn: '09-19',
  },
  2033: {
    kitchenGods: '01-23',
    newYear: '01-31',
    hungKings: '04-09',
    midAutumn: '09-08',
  },
  2034: {
    kitchenGods: '02-11',
    newYear: '02-19',
    hungKings: '04-28',
    midAutumn: '09-26',
  },
  2035: {
    kitchenGods: '01-31',
    newYear: '02-08',
    hungKings: '04-17',
    midAutumn: '09-16',
  },
};

/** Dịp cố định theo dương lịch, tính cả ngày đầu và ngày cuối. */
const FIXED_HOLIDAYS: readonly [LiveTheme, string, string][] = [
  ['WOMENS_DAY', '03-06', '03-08'],
  ['NATIONAL_DAYS', '04-28', '05-02'],
  ['CHILDRENS_DAY', '05-30', '06-01'],
  ['NATIONAL_DAYS', '08-31', '09-03'],
  ['WOMENS_DAY', '10-18', '10-20'],
  ['HALLOWEEN', '10-25', '10-31'],
  ['TEACHERS_DAY', '11-13', '11-20'],
  ['CHRISTMAS', '12-15', '12-26'],
];

interface Holiday {
  theme: LiveTheme;
  /** Số ngày tính từ epoch, theo lịch Việt Nam. */
  first: number;
  last: number;
}

/** Số ngày từ epoch của một ngày trên lịch. */
const dayOf = (year: number, monthDay: string) =>
  Date.parse(`${year}-${monthDay}T00:00:00Z`) / DAY_MS;

/** Mọi dịp chạm vào một năm dương lịch, gồm dịp Năm mới bắt đầu từ cuối năm trước. */
function holidaysOf(year: number): Holiday[] {
  const holidays: Holiday[] = FIXED_HOLIDAYS.map(([theme, first, last]) => ({
    theme,
    first: dayOf(year, first),
    last: dayOf(year, last),
  }));
  for (const from of [year - 1, year])
    holidays.push({
      theme: 'NEW_YEAR',
      first: dayOf(from, '12-27'),
      last: dayOf(from + 1, '01-03'),
    });
  const lunar = LUNAR_DATES[year];
  if (lunar) {
    const hungKings = dayOf(year, lunar.hungKings);
    const midAutumn = dayOf(year, lunar.midAutumn);
    holidays.push(
      {
        theme: 'TET',
        first: dayOf(year, lunar.kitchenGods),
        last: dayOf(year, lunar.newYear) + 6,
      },
      { theme: 'HUNG_KINGS', first: hungKings - 2, last: hungKings },
      { theme: 'MID_AUTUMN', first: midAutumn - 7, last: midAutumn },
    );
  }
  return holidays;
}

/** Xuân tháng 2 đến 4, Hạ 5 đến 7, Thu 8 đến 10, Đông 11 đến 1. */
function seasonOf(month: number): LiveTheme {
  if (month >= 2 && month <= 4) return 'SPRING';
  if (month >= 5 && month <= 7) return 'SUMMER';
  if (month >= 8 && month <= 10) return 'AUTUMN';
  return 'WINTER';
}

/**
 * Chủ đề tự động tại một thời điểm, theo ngày ở Việt Nam (RB-140). Hai dịp trùng ngày thì dùng dịp bắt đầu trước cho tới
 * khi hết. Dịp có chủ đề chưa phát hành, hoặc năm chưa có trong bảng âm lịch, thì dùng chủ đề của mùa.
 */
export function autoLiveTheme(
  at: Date,
  released: readonly LiveTheme[] = LIVE_THEMES_RELEASED,
): LiveTheme {
  const local = new Date(at.getTime() + VIETNAM_OFFSET_MS);
  const today = Math.floor(local.getTime() / DAY_MS);
  const holiday = holidaysOf(local.getUTCFullYear())
    .filter(({ first, last }) => first <= today && today <= last)
    .sort((a, b) => a.first - b.first)[0];
  return holiday && released.includes(holiday.theme)
    ? holiday.theme
    : seasonOf(local.getUTCMonth() + 1);
}

/**
 * Chủ đề của phiên: lựa chọn đã lưu và chủ đề đang dùng. Phòng còn CHỜ tính theo `now`; từ lúc bắt đầu tính theo
 * startedAt nên không đổi nữa, kể cả khi phiên chạy qua nửa đêm (RB-140). Phiên kết thúc khi chưa bắt đầu tính theo
 * endedAt. Mã không còn trong danh sách (đã gỡ, hoặc bản ghi cũ còn trong cache) coi như tự động.
 */
export function sessionTheme(
  session: Pick<LiveSession, 'themeChoice' | 'startedAt' | 'endedAt'>,
  now: Date,
): { themeChoice: LiveThemeChoice; theme: LiveTheme } {
  if (isLiveTheme(session.themeChoice))
    return { themeChoice: session.themeChoice, theme: session.themeChoice };
  return {
    themeChoice: LIVE_THEME_AUTO,
    theme: autoLiveTheme(session.startedAt ?? session.endedAt ?? now),
  };
}
