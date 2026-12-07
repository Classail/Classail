// Test cho OrgAdminService (F68). Đổi it.todo thành it khi làm SCRUM-315.
describe('OrgAdminService (F68, RB-116)', () => {
  it.todo('người không phải quản trị nền tảng nhận PLATFORM_ADMIN_ONLY');
  it.todo(
    'danh sách lọc theo tên, tên miền, gói, trạng thái khoá, trạng thái gói',
  );
  it.todo('chi tiết chỉ có số đếm, không có danh sách thành viên hay điểm');
  it.todo('khoá kèm lý do ghi suspendedAt và phát org.suspend');
  it.todo('khoá tổ chức đang khoá thì không ghi nhật ký lần hai');
  it.todo('mở khoá xoá suspendedAt, suspendReason và phát org.unsuspend');
  it.todo('tổ chức không tồn tại thì ORGANIZATION_NOT_FOUND');
});
