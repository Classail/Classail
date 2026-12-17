import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { scrubBreadcrumb, scrubEvent } from './scrub';

// Theo dõi lỗi và crash của app (F32, BRD v0.9 NFR-13, RISK-12) bằng Sentry. Chỉ bật khi có EXPO_PUBLIC_SENTRY_DSN
// (DSN là khoá công khai, đặt trong biến môi trường của EAS) và không phải bản dev. Không gửi ảnh, MSSV, họ tên hay
// nội dung bài: tắt PII mặc định, làm sạch mọi sự kiện và breadcrumb (scrub.ts), không chụp màn hình, không replay.

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';

export const monitoringEnabled = Boolean(dsn) && !__DEV__;

export function initMonitoring(): void {
  if (!monitoringEnabled) return;
  Sentry.init({
    dsn,
    environment: Updates.channel || 'local',
    release: `vn.classail.teacher@${Constants.expoConfig?.version ?? '0.0.0'}`,
    dist: Updates.updateId ?? undefined,
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    enableAutoSessionTracking: true,
    tracesSampleRate: 0,
    maxBreadcrumbs: 50,
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
  });
}

/** Bọc component gốc để bắt lỗi render; không bật theo dõi thì trả nguyên component. */
export function withMonitoring<P extends object>(
  root: React.ComponentType<P>,
): React.ComponentType<P> {
  return monitoringEnabled
    ? (Sentry.wrap(
        root as React.ComponentType<Record<string, unknown>>,
      ) as unknown as React.ComponentType<P>)
    : root;
}

/** Ghi một lỗi đã bắt (ví dụ ảnh bị bỏ khỏi hàng đợi vì lỗi lạ) mà không làm app dừng. */
export function reportError(error: unknown): void {
  if (monitoringEnabled) Sentry.captureException(error);
}
