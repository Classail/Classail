import { render } from '@testing-library/react';
import { AuthSeason, seasonOf } from './AuthSeason';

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

describe('AuthSeason: lớp icon nền cột form', () => {
  beforeEach(() => jest.useFakeTimers({ now: vn('2026-12-12T09:00:00') }));
  afterEach(() => jest.useRealTimers());

  it('12 icon mùa hiện tại, ẩn với trình đọc màn hình, 6 icon xa ẩn được khi cột hẹp', () => {
    const { container } = render(<AuthSeason />);
    const layer = container.querySelector('.auth-season');
    expect(layer).toHaveClass('season-dong');
    expect(layer).toHaveAttribute('aria-hidden', 'true');
    expect(layer?.querySelectorAll('svg.si')).toHaveLength(12);
    expect(layer?.querySelectorAll('svg.si.far')).toHaveLength(6);
    expect(layer?.querySelectorAll('svg.lucide-snowflake')).toHaveLength(3);
  });

  it('mỗi bên form 6 icon, đặt ngoài vùng form 400px', () => {
    const { container } = render(<AuthSeason />);
    const icons = [...container.querySelectorAll<SVGElement>('svg.si')];
    const left = icons.filter((i) => i.style.right);
    const right = icons.filter((i) => i.style.left);
    expect(left).toHaveLength(6);
    expect(right).toHaveLength(6);
    // jsdom gộp `calc(50% + 200px + Npx)` thành `calc(50% + Mpx)`: M = nửa form (200) + khoảng cách tới mép form.
    for (const i of icons) {
      const m = /^calc\(50% \+ (\d+)px\)$/.exec(i.style.right || i.style.left);
      expect(Number(m?.[1])).toBeGreaterThanOrEqual(200 + 24);
    }
  });

  it('đổi tháng thì đổi bộ icon', () => {
    jest.setSystemTime(vn('2027-06-15T09:00:00'));
    const { container } = render(<AuthSeason />);
    expect(container.querySelector('.auth-season')).toHaveClass('season-ha');
    expect(container.querySelectorAll('svg.lucide-sun')).toHaveLength(3);
  });
});
