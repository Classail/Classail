import { useEffect, useState } from 'react';
import type { OrgRole } from '@classail/contracts';
import { useMe } from '@classail/web-core/session';
import { localeTag, tr } from '@classail/web-core/i18n';
import { cAdmin } from '@/lib/i18n/messages/c-admin';

/** Nhãn vai trò trong tổ chức (RB-31), dịch lúc vẽ theo ngôn ngữ đang chọn. */
export const orgRoleLabel = (role: OrgRole) => tr(cAdmin, `role.${role}`);

/**
 * Tổ chức mà tài khoản đang quản trị (RB-31, RB-43). Ưu tiên tổ chức đang làm việc nếu tài khoản là Quản trị ở đó;
 * không thì lấy tổ chức đầu tiên tài khoản là Quản trị (tài khoản quản trị chỉ có vai trò Quản trị, RB-44).
 * Quyền thật do API kiểm: gọi sai tổ chức thì API trả ADMIN_ACCOUNT_ONLY.
 */
export function useAdminOrg() {
  const me = useMe();
  const memberships = me?.memberships ?? [];
  const org =
    memberships.find(
      (m) => m.orgId === me?.activeOrgId && m.role === 'ADMIN',
    ) ??
    memberships.find((m) => m.role === 'ADMIN') ??
    null;
  const noOrg = !!me && memberships.length === 0;
  return { me, org, orgId: org?.orgId ?? null, isAdmin: !!org, noOrg };
}

/** Trình duyệt đang có mạng không (hiện banner mất kết nối, khoá nút ghi). */
export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);
  return online;
}

/** Giá trị trễ `ms` mili giây (ô tìm kiếm, xem trước lời mời) để không gọi API mỗi lần gõ phím. */
export function useDebounced<T>(value: T, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export const fmtDate = (iso: string | number) =>
  new Date(iso).toLocaleDateString(localeTag());
