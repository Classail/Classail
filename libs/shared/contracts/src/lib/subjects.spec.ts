import { isAcademicYear } from './subjects';

describe('subjects', () => {
  it('năm học có dạng 2026-2027, năm sau bằng năm trước cộng 1 (RB-55)', () => {
    expect(isAcademicYear('2026-2027')).toBe(true);
    expect(isAcademicYear('2026-2028')).toBe(false);
    expect(isAcademicYear('26-27')).toBe(false);
  });
});
