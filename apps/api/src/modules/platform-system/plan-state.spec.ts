import { AppError } from '../../common/errors/app-error';
import type { AuthUser } from '../../common/auth/auth-user';
import { assertPlatformAdmin, graceEndsAt, planStateOf } from './plan-state';

const NOW = new Date('2026-12-07T05:00:00.000Z');
const day = (n: number) => new Date(NOW.getTime() + n * 24 * 60 * 60 * 1000);
const PLAN = 'a0000000-0000-4000-8000-000000000002';

describe('planStateOf (RB-117)', () => {
  it('chưa gán gói thì NONE', () => {
    expect(planStateOf({ planId: null, planExpiresAt: null }, NOW)).toBe(
      'NONE',
    );
  });

  it('không hết hạn thì ACTIVE', () => {
    expect(planStateOf({ planId: PLAN, planExpiresAt: null }, NOW)).toBe(
      'ACTIVE',
    );
  });

  it('còn hơn 7 ngày là ACTIVE, còn 7 ngày trở xuống là EXPIRING', () => {
    expect(planStateOf({ planId: PLAN, planExpiresAt: day(8) }, NOW)).toBe(
      'ACTIVE',
    );
    expect(planStateOf({ planId: PLAN, planExpiresAt: day(7) }, NOW)).toBe(
      'EXPIRING',
    );
    expect(
      planStateOf(
        { planId: PLAN, planExpiresAt: new Date(NOW.getTime() + 1) },
        NOW,
      ),
    ).toBe('EXPIRING');
  });

  it('quá hạn dưới 7 ngày là GRACE, từ 7 ngày là READ_ONLY', () => {
    expect(planStateOf({ planId: PLAN, planExpiresAt: NOW }, NOW)).toBe(
      'GRACE',
    );
    expect(planStateOf({ planId: PLAN, planExpiresAt: day(-6) }, NOW)).toBe(
      'GRACE',
    );
    expect(planStateOf({ planId: PLAN, planExpiresAt: day(-7) }, NOW)).toBe(
      'READ_ONLY',
    );
  });

  it('graceEndsAt cộng 7 ngày, null khi không hết hạn', () => {
    expect(graceEndsAt(NOW)).toEqual(day(7));
    expect(graceEndsAt(null)).toBeNull();
  });
});

describe('assertPlatformAdmin (RB-98)', () => {
  const base: AuthUser = {
    kind: 'REGULAR',
    id: '11111111-1111-4111-8111-111111111111',
    email: 'vanhanh@hcmus.edu.vn',
    name: 'Đội vận hành',
    activeOrgId: null,
    memberships: [],
  };

  it('quản trị nền tảng thì qua', () => {
    expect(() =>
      assertPlatformAdmin({ ...base, isPlatformAdmin: true }),
    ).not.toThrow();
  });

  it('người khác nhận PLATFORM_ADMIN_ONLY', () => {
    expect(() => assertPlatformAdmin(base)).toThrow(AppError);
    try {
      assertPlatformAdmin(base);
    } catch (e) {
      expect((e as AppError).code).toBe('PLATFORM_ADMIN_ONLY');
    }
  });
});
