import { create } from 'zustand';
import type {
  ClassSummary,
  MeResponse,
  MyPlan,
  PlanFeature,
} from '@classail/contracts';
import { api } from '@classail/web-core/api';
import { useMe, useSession } from '@classail/web-core/session';

/**
 * Gói cá nhân ở giao diện (BRD mục 7.9, RB-125, RB-126, RB-134). Chỉ để hiện khoá, hạn mức và lời giới thiệu gói; API
 * mới là nơi chặn thật (PLAN_FEATURE_REQUIRED, PLAN_LIMIT_REACHED).
 */

/** Hạn mức hai gói lúc giới thiệu (RB-125, seed của API). Gói đang dùng thì đọc `me.plan.limits`, không đọc ở đây. */
export const PLAN_OFFER = {
  free: { classes: 3, learners: 50 },
  pro: { classes: 30, learners: 500, lms: 3 },
} as const;

/**
 * Lớp cũ của một tổ chức có `orgName`: tính năng theo gói của tổ chức đó, không theo gói cá nhân (RB-135). Nhóm có
 * `features` thì xét theo gói của Chủ nhóm, nên Admin không bị xét theo gói của mình (RB-134).
 */
type ClassOfPlan = Pick<
  ClassSummary,
  'orgName' | 'features' | 'readOnlyFeatures'
>;

/** `plan` null là tài khoản không có gói cá nhân (quản trị tổ chức): không khoá gì, để API quyết. */
export const planAllows = (
  plan: MyPlan | null | undefined,
  feature: PlanFeature,
  cls?: ClassOfPlan,
): boolean =>
  cls?.features
    ? cls.features.includes(feature)
    : !!cls?.orgName || !plan || plan.features.includes(feature);

/** Tính năng chỉ còn xem được sau khi Pro hết hạn (bảng điểm, RB-126). */
export const planReadOnly = (
  plan: MyPlan | null | undefined,
  feature: PlanFeature,
  cls?: ClassOfPlan,
): boolean =>
  !planAllows(plan, feature, cls) &&
  !!(cls?.features ? cls.readOnlyFeatures : plan?.readOnlyFeatures)?.includes(
    feature,
  );

/** Gói của người đang đăng nhập, kèm hai câu hỏi hay dùng nhất ở màn hình. */
export function usePlan() {
  const plan = useMe()?.plan ?? null;
  return {
    plan,
    allows: (feature: PlanFeature, cls?: ClassOfPlan) =>
      planAllows(plan, feature, cls),
    readOnly: (feature: PlanFeature, cls?: ClassOfPlan) =>
      planReadOnly(plan, feature, cls),
  };
}

/**
 * Tải lại mức đã dùng của gói sau khi tạo, lưu trữ lớp hay thêm, loại người học. Lỗi mạng thì giữ số cũ, không đụng
 * trạng thái phiên (`load()` của session báo lỗi cả trang).
 */
export async function refreshPlan(): Promise<void> {
  try {
    const next = await api<MeResponse>('/me');
    const { me } = useSession.getState();
    if (me?.id === next.id) useSession.setState({ me: next });
  } catch {
    /* giữ số cũ */
  }
}

/** Số ngày còn lại tới `iso`, làm tròn lên; đã qua thì 0. */
export const daysLeft = (iso: string, now = Date.now()) =>
  Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 86_400_000));

/** Tính năng có lời giới thiệu riêng trong hộp gói; các tính năng khác dùng lời giới thiệu chung. */
export const INTRO_FEATURES = [
  'GRADEBOOK',
  'ROSTER_IMPORT',
  'CLASS_LIVE',
  'SUBJECTS',
  'ANTI_CHEAT',
  'LMS',
] as const satisfies readonly PlanFeature[];
export type IntroFeature = (typeof INTRO_FEATURES)[number];

/** Hộp giới thiệu Cá nhân Pro (components/PlanDialog.tsx), gắn một lần ở Providers; `feature` null là đang đóng. */
export const usePlanDialog = create<{
  feature: IntroFeature | null;
  open: (feature: IntroFeature) => void;
  close: () => void;
}>((set) => ({
  feature: null,
  open: (feature) => set({ feature }),
  close: () => set({ feature: null }),
}));
