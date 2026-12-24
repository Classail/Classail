import type { MyPlan } from '@classail/contracts';
import { ePlan } from '../lib/i18n/messages/e-plan';

const { proName, freeName } = ePlan.vi;

const PRO_FEATURES: MyPlan['features'] = [
  'SUBJECTS',
  'ROSTER_IMPORT',
  'CLASS_LIVE',
  'GRADEBOOK',
  'ANTI_CHEAT',
  'LMS',
];

/** Gói cá nhân cho test, hạn mức như seed của API (RB-125). `EXPIRED`: Pro đã hết ân hạn, về Miễn phí. */
export function plan(
  kind: 'FREE' | 'PRO' | 'EXPIRED',
  over: Partial<MyPlan> = {},
): MyPlan {
  const pro = kind === 'PRO';
  const past = '2026-12-01T00:00:00.000Z';
  return {
    code: pro ? 'personal-pro' : 'personal-free',
    name: pro ? proName : freeName,
    state: pro ? 'ACTIVE' : kind === 'FREE' ? 'NONE' : 'READ_ONLY',
    assignedPlanName: kind === 'FREE' ? null : proName,
    expiresAt: kind === 'EXPIRED' ? past : null,
    graceEndsAt: kind === 'EXPIRED' ? '2026-12-08T00:00:00.000Z' : null,
    features: pro ? PRO_FEATURES : [],
    readOnlyFeatures: kind === 'EXPIRED' ? ['GRADEBOOK'] : [],
    limits: pro
      ? {
          maxClasses: 30,
          maxLearners: 500,
          maxConcurrentLive: 3,
          aiCallsPerMonth: 500,
          maxLms: 3,
        }
      : {
          maxClasses: 3,
          maxLearners: 50,
          maxConcurrentLive: 0,
          aiCallsPerMonth: 0,
          maxLms: 0,
        },
    used: { classes: 2, learners: 34, concurrentLive: 0, aiCallsThisMonth: 0 },
    ...over,
  };
}
