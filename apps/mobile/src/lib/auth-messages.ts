// Thông báo tiếng Việt cho lỗi đăng nhập của Supabase Auth (Supabase trả tiếng Anh).
export function signInErrorMessage(raw: string | undefined): string {
  const m = (raw ?? '').toLowerCase();
  if (m.includes('invalid login credentials'))
    return 'Email hoặc mật khẩu không đúng.';
  if (m.includes('email not confirmed'))
    return 'Email chưa được xác minh. Mở email xác minh của Classail rồi đăng nhập lại.';
  if (m.includes('rate limit') || m.includes('too many'))
    return 'Bạn thử đăng nhập quá nhiều lần. Đợi vài phút rồi thử lại.';
  if (m.includes('network') || m.includes('fetch'))
    return 'Không kết nối được máy chủ đăng nhập. Kiểm tra mạng rồi thử lại.';
  return 'Đăng nhập không thành công. Thử lại sau.';
}
