// Test cho PlansService (F69). Đổi it.todo thành it khi làm SCRUM-316.
describe('PlansService (F69, RB-117)', () => {
  it.todo('người không phải quản trị nền tảng nhận PLATFORM_ADMIN_ONLY');
  it.todo('tạo gói trùng mã thì PLAN_CODE_EXISTS');
  it.todo('sửa gói không đổi mã; ngừng bán giữ gói của tổ chức đang dùng');
  it.todo('gán gói ngừng bán thì PLAN_INACTIVE');
  it.todo('gán gói với expiresAt trước startsAt thì VALIDATION_FAILED');
  it.todo('gán gói ghi lịch sử, đổi gói hiện tại và phát org.plan_assign');
  it.todo('tổ chức chưa gán gói dùng hạn mức gói standard');
  it.todo('READ_ONLY chặn tạo mới bằng PLAN_READ_ONLY; GRACE vẫn cho tạo');
  it.todo(
    'vượt hạn mức lớp, live đồng thời thì PLAN_LIMIT_REACHED; thành viên thì ORG_MEMBER_LIMIT',
  );
  it.todo('usageOf trả mức đã dùng và graceEndsAt');
});
