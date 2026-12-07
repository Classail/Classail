import { safeReturnTo } from './return-to';

/** SCRUM-284: returnTo sau đăng nhập chỉ được là đường dẫn tương đối cùng origin. */
describe('safeReturnTo', () => {
  it.each([
    ['/\\evil.com'],
    ['//evil.com'],
    ['\\\\evil.com'],
    ['https://evil.com'],
    ['HTTPS://evil.com'],
    ['javascript:alert(1)'],
    ['/\t/evil.com'],
    ['/\n/evil.com'],
    [' /teacher'],
    ['\u0000/teacher'],
    ['/.//evil.com'],
    ['/a/..//evil.com'],
    ['teacher/quizzes'],
    [''],
  ])('từ chối %j', (raw) => {
    expect(safeReturnTo(raw)).toBeNull();
  });

  it('từ chối null', () => {
    expect(safeReturnTo(null)).toBeNull();
  });

  it('giữ đường dẫn hợp lệ kèm query và hash', () => {
    expect(safeReturnTo('/teacher/quizzes?tab=mine#x')).toBe(
      '/teacher/quizzes?tab=mine#x',
    );
    expect(safeReturnTo('/')).toBe('/');
  });

  it('dấu gạch ngược đã mã hoá vẫn là đường dẫn cùng origin', () => {
    expect(safeReturnTo('/%5Cevil.com')).toBe('/%5Cevil.com');
  });
});
