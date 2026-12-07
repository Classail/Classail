// Test cho AccountAdminService (F70). Đổi it.todo thành it khi làm SCRUM-317.
describe('AccountAdminService (F70, RB-118)', () => {
  it.todo('người không phải quản trị nền tảng nhận PLATFORM_ADMIN_ONLY');
  it.todo('tra cứu theo email, tên; lỗi Supabase thì lastSignInAt null');
  it.todo('khoá ghi suspendedAt, cấm ở Supabase và phát account.suspend');
  it.todo('không khoá được quản trị nền tảng hay chính mình');
  it.todo('Supabase lỗi khi khoá vẫn trả thành công và ghi log');
  it.todo('mở khoá bỏ cấm ở Supabase và phát account.unsuspend');
  it.todo('tài khoản đã xoá hay không tồn tại thì ACCOUNT_NOT_FOUND');
});
