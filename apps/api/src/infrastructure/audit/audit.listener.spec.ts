import { AuditListener } from './audit.listener';

// Unit test của nhật ký thao tác (F38, SCRUM-176). Prisma và Clock là đối tượng giả.

describe('AuditListener', () => {
  it('được khai báo', () => {
    expect(AuditListener).toBeDefined();
  });

  it.todo('ghi một dòng audit_logs với at theo clock.now() (RB-69)');
  it.todo('không ghi email, tên hay dữ liệu ngoài AuditActionEvent');
  it.todo('database chưa nối thì bỏ qua, không ném lỗi');
  it.todo('ghi lỗi thì chỉ log, không ném lỗi ra ngoài');
});
