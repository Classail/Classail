import { classMeta } from './format';
import { signInErrorMessage } from './auth-messages';

describe('classMeta', () => {
  it('ghép mã môn, học kỳ, năm học', () => {
    expect(
      classMeta({
        subjectCode: 'CSC10004',
        semester: 'HK1',
        academicYear: '2026-2027',
      }),
    ).toBe('CSC10004 · HK1 2026-2027');
  });

  it('HK3 là học kỳ hè; bỏ phần trống', () => {
    expect(classMeta({ semester: 'HK3', academicYear: null })).toBe('HK hè');
    expect(classMeta({})).toBe('');
  });
});

describe('signInErrorMessage', () => {
  it('đổi lỗi Supabase sang tiếng Việt', () => {
    expect(signInErrorMessage('Invalid login credentials')).toBe(
      'Email hoặc mật khẩu không đúng.',
    );
    expect(signInErrorMessage('Email not confirmed')).toContain(
      'chưa được xác minh',
    );
    expect(signInErrorMessage(undefined)).toContain('không thành công');
  });
});
