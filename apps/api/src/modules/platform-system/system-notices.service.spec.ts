// Test cho SystemNoticesService (F72). Đổi it.todo thành it khi làm SCRUM-319.
describe('SystemNoticesService (F72, RB-120)', () => {
  it.todo(
    'người không phải quản trị nền tảng nhận PLATFORM_ADMIN_ONLY khi quản lý thông báo',
  );
  it.todo('endsAt không sau startsAt thì VALIDATION_FAILED');
  it.todo('orgId không tồn tại thì ORGANIZATION_NOT_FOUND');
  it.todo('trạng thái SCHEDULED, ACTIVE, ENDED, REMOVED theo giờ hiện tại');
  it.todo('không sửa được thông báo đã gỡ hay đã kết thúc');
  it.todo(
    'active trả thông báo chung và của tổ chức người gọi, khách chỉ thấy thông báo chung',
  );
  it.todo('phát notice.create, notice.update, notice.remove');
});
