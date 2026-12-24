'use client';

import { Navigate } from '@classail/web-core/router';
import { ErrorState } from '@classail/ui';
import { P } from '../../routes';
import { useMe } from '@classail/web-core/session';
import type { QueryState } from '@classail/web-core/query';
import { ApiError, errorMessage, isApiError } from '@classail/web-core/api';
import { useT } from '@classail/web-core/i18n';
import { dTeacherShared } from '../../lib/i18n/messages/d-teacher-shared';

/**
 * Trang Không có quyền ứng với lỗi 403 của API: thiếu vai trò Giảng viên trong tổ chức (ORG_ROLE_REQUIRED, RB-46)
 * thì báo cần vai trò Giảng viên như lối vào lớp (RequireOrgTeacher); lỗi 403 khác (NOT_OWNER, RB-19) sang trang chung.
 */
export function forbiddenPath(e: ApiError) {
  return e.code === 'ORG_ROLE_REQUIRED'
    ? P.forbiddenNeed('teacher')
    : P.forbiddenGeneric;
}

/**
 * Chọn thân trang theo trạng thái truy vấn: đang tải, lỗi, rỗng hoặc có dữ liệu.
 * Truyền `apiError` (q.error) để lỗi 403 sang trang Không có quyền và lỗi nghiệp vụ hiện câu của máy chủ;
 * chỉ lỗi mạng hay máy chủ không phản hồi mới báo "kiểm tra mạng rồi Thử lại".
 */
export function Gate({
  state,
  apiError,
  retry,
  loading,
  empty,
  error,
  children,
}: {
  state: QueryState;
  apiError?: ApiError | null;
  retry: () => void;
  loading: React.ReactNode;
  empty?: React.ReactNode;
  error?: { title: string; text?: string };
  children: React.ReactNode;
}) {
  const t = useT(dTeacherShared);
  if (state === 'loading') return <>{loading}</>;
  if (state === 'error') {
    // Tổ chức bị tạm khoá (RB-116), gói chưa có tính năng (RB-134): hiện câu của máy chủ tại chỗ, không sang trang
    // Không có quyền chung.
    const inPlace = isApiError(
      apiError,
      'ORG_SUSPENDED',
      'PLAN_FEATURE_REQUIRED',
    );
    if (apiError?.status === 403 && !inPlace)
      return <Navigate to={forbiddenPath(apiError)} replace />;
    // Lỗi mạng (status 0), 5xx: máy chủ không phản hồi. Lỗi 4xx: máy chủ đã trả lời, hiện câu của máy chủ.
    const serverText =
      apiError && apiError.status > 0 && apiError.status < 500
        ? errorMessage(apiError)
        : undefined;
    return (
      <ErrorState
        title={error?.title}
        text={
          (inPlace ? serverText : error?.text) ??
          serverText ??
          t('gate.errorText')
        }
        onRetry={retry}
      />
    );
  }
  if (state === 'empty' && empty) return <>{empty}</>;
  return <>{children}</>;
}

/** Chỉ chủ sở hữu thấy dữ liệu: người khác sang trang Không có quyền (RB-19). */
export function useIsOwner(ownerId: string | undefined) {
  const me = useMe();
  return !!me && ownerId === me.id;
}

/**
 * Sang trang Không có quyền theo mã lỗi API: thiếu vai trò Giảng viên trong tổ chức (ORG_ROLE_REQUIRED, RB-46)
 * thì báo cần vai trò; còn lại là nội dung của giảng viên khác (NOT_OWNER, RB-19): `class` cho màn lớp,
 * `generic` cho bài giao, báo cáo.
 */
export function Forbidden({
  error,
  kind = 'generic',
}: {
  error?: unknown;
  kind?: 'class' | 'generic';
}) {
  const to = isApiError(error, 'ORG_ROLE_REQUIRED')
    ? P.forbiddenNeed('teacher')
    : kind === 'class'
      ? P.forbiddenClass
      : P.forbiddenGeneric;
  return <Navigate to={to} replace />;
}
