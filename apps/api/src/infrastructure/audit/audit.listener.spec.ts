import { Logger } from '@nestjs/common';
import { AUDIT_ACTIONS } from '@classail/contracts';
import type { AuditActionEvent } from '../../common/events';
import { ClockService } from '../clock/clock.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditListener } from './audit.listener';

const NOW = new Date('2026-11-28T08:00:00.000Z');
const event: AuditActionEvent = {
  actorId: '11111111-1111-4111-8111-111111111111',
  action: 'quiz.publish',
  targetId: '22222222-2222-4222-8222-222222222222',
  orgId: null,
};
function setup(isConfigured = true) {
  const create = jest.fn().mockResolvedValue({});
  const db = jest.fn(() => ({ auditLog: { create } }));
  const listener = new AuditListener(
    {
      isConfigured,
      get db() {
        return db();
      },
    } as unknown as PrismaService,
    { now: () => NOW } as ClockService,
  );
  return { listener, create, db };
}
describe('AuditListener', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each(AUDIT_ACTIONS)('ghi %s với thời điểm từ clock', async (action) => {
    const { listener, create } = setup();
    await listener.record({ ...event, action });
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      data: { ...event, action, at: NOW },
    });
  });

  it('chỉ lấy trường cho phép, kể cả khi payload có email/token/đáp án', async () => {
    const { listener, create } = setup();
    const payload = {
      ...event,
      email: 'secret@example.com',
      name: 'Tên riêng',
      token: 'secret',
      answers: [1],
      at: new Date(0),
    };
    await listener.record(payload);
    expect(create).toHaveBeenCalledWith({ data: { ...event, at: NOW } });
  });

  it('database chưa cấu hình thì không truy cập db', async () => {
    const { listener, db, create } = setup(false);
    await expect(listener.record(event)).resolves.toBeUndefined();
    expect(db).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('lỗi ghi chỉ log action, không ném hoặc lộ nội dung lỗi database', async () => {
    const { listener, create } = setup();
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    create.mockRejectedValue(new Error('secret@example.com token=private'));
    await expect(listener.record(event)).resolves.toBeUndefined();
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).toContain('quiz.publish');
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret|private/);
  });
});
