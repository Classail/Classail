import { SEASON_BOOT_SCRIPT, pageSeason, seasonOf } from './season';

/** Một thời điểm theo giờ Việt Nam (UTC+7). */
const vn = (iso: string) => new Date(`${iso}+07:00`);

describe('seasonOf: mùa theo tháng dương lịch, giờ Việt Nam', () => {
  it.each([
    ['2027-01-31T23:59:59', 'dong'],
    ['2027-02-01T00:00:00', 'xuan'],
    ['2027-04-30T23:59:59', 'xuan'],
    ['2027-05-01T00:00:00', 'ha'],
    ['2027-07-31T23:59:59', 'ha'],
    ['2027-08-01T00:00:00', 'thu'],
    ['2027-10-31T23:59:59', 'thu'],
    ['2026-11-01T00:00:00', 'dong'],
    ['2026-12-12T12:00:00', 'dong'],
  ])('%s → %s', (iso, season) => {
    expect(seasonOf(vn(iso))).toBe(season);
  });

  it('tính theo giờ Việt Nam, không theo múi giờ của máy', () => {
    // 17:00 UTC ngày 31/1 là 0:00 ngày 1/2 ở Việt Nam: đã sang Xuân.
    expect(seasonOf(new Date('2027-01-31T17:00:00Z'))).toBe('xuan');
    expect(seasonOf(new Date('2027-01-31T16:59:59Z'))).toBe('dong');
  });
});

describe('SEASON_BOOT_SCRIPT, pageSeason: mùa tính một lần cho cả trang', () => {
  afterEach(() => {
    jest.useRealTimers();
    delete document.documentElement.dataset.season;
  });

  it.each([
    ['2027-03-15T10:00:00', 'xuan'],
    ['2027-06-15T10:00:00', 'ha'],
    ['2027-09-15T10:00:00', 'thu'],
    ['2026-12-12T10:00:00', 'dong'],
  ])(
    'script đầu trang đặt data-season trên <html> bằng seasonOf (%s → %s)',
    (iso, season) => {
      jest.useFakeTimers({ now: vn(iso) });
      new Function(SEASON_BOOT_SCRIPT)();
      expect(document.documentElement.dataset.season).toBe(season);
      expect(pageSeason()).toBe(season);
    },
  );

  it('pageSeason đọc mùa trên <html>; chưa có hoặc sai thì tính bằng seasonOf', () => {
    jest.useFakeTimers({ now: vn('2027-06-15T10:00:00') });
    expect(pageSeason()).toBe('ha');
    document.documentElement.dataset.season = 'thu';
    expect(pageSeason()).toBe('thu');
    document.documentElement.dataset.season = 'mua-mua';
    expect(pageSeason()).toBe('ha');
  });
});
