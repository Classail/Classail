import { plan } from '../test/plan';
import { daysLeft, planAllows, planReadOnly } from './plan';

describe('Khoá tính năng theo gói ở giao diện (RB-126, RB-134, RB-135)', () => {
  it('gói Miễn phí không có tính năng Pro, Cá nhân Pro thì có', () => {
    expect(planAllows(plan('FREE'), 'GRADEBOOK')).toBe(false);
    expect(planAllows(plan('PRO'), 'GRADEBOOK')).toBe(true);
  });

  it('lớp cũ của tổ chức không khoá theo gói cá nhân', () => {
    expect(planAllows(plan('FREE'), 'GRADEBOOK', { orgName: 'HCMUS' })).toBe(
      true,
    );
    expect(planAllows(plan('FREE'), 'GRADEBOOK', { orgName: null })).toBe(
      false,
    );
  });

  it('Pro hết hạn: bảng điểm chỉ xem, tính năng khác khoá hẳn', () => {
    const ended = plan('EXPIRED');
    expect(planReadOnly(ended, 'GRADEBOOK')).toBe(true);
    expect(planReadOnly(ended, 'ROSTER_IMPORT')).toBe(false);
    expect(planReadOnly(plan('PRO'), 'GRADEBOOK')).toBe(false);
  });

  it('nhóm có gói của Chủ nhóm thì không xét gói của Admin (RB-134)', () => {
    const shared = { orgName: null, features: plan('PRO').features };
    expect(planAllows(plan('FREE'), 'GRADEBOOK', shared)).toBe(true);
    const ended = {
      orgName: null,
      features: [],
      readOnlyFeatures: plan('EXPIRED').readOnlyFeatures,
    };
    expect(planAllows(plan('PRO'), 'GRADEBOOK', ended)).toBe(false);
    expect(planReadOnly(plan('PRO'), 'GRADEBOOK', ended)).toBe(true);
  });

  it('chưa có thông tin gói thì không khoá gì, để API quyết', () => {
    expect(planAllows(null, 'SUBJECTS')).toBe(true);
    expect(planReadOnly(null, 'GRADEBOOK')).toBe(false);
  });

  it('số ngày còn lại làm tròn lên, quá hạn là 0', () => {
    const now = Date.parse('2026-12-24T08:00:00Z');
    expect(daysLeft('2026-12-31T00:00:00Z', now)).toBe(7);
    expect(daysLeft('2026-12-24T07:00:00Z', now)).toBe(0);
  });
});
