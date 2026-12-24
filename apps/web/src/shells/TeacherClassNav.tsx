'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ClassSummary, Paginated } from '@classail/contracts';
import { Link, useLocation } from '@classail/web-core/router';
import { Plus, Users } from 'lucide-react';
import { Ic } from '@classail/ui';
import { P } from '../routes';
import { usePlan } from '../lib/plan';
import { api } from '@classail/web-core/api';
import { useMe } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';

/**
 * Danh sách lớp đang dùng cho thanh bên Giáo viên. Mỗi trang dựng lại TeacherShell nên giữ bản đã tải ở mức mô-đun:
 * hiện ngay bản cũ rồi tải lại ngầm, tránh nhấp nháy khi chuyển trang. Bản giữ gắn với id tài khoản đã tải nó:
 * đăng xuất hay đổi tài khoản thì bỏ, không hiện lớp của người trước (SCRUM-289).
 */
type CachedClasses = { accountId: string; classes: ClassSummary[] };
let cached: CachedClasses | null = null;
/** Tài khoản đang đăng nhập theo lần dựng gần nhất; phản hồi của tài khoản khác về muộn thì không ghi vào cache. */
let currentAccount: string | null = null;
const listeners = new Set<() => void>();

/** Quên danh sách đã nhớ (test, đăng xuất). */
export function clearTeacherClasses(): void {
  cached = null;
}

/** Tải lại danh sách lớp ở thanh bên sau khi đổi tên, lưu trữ hay mở lại một lớp mà không rời trang. */
export function refreshTeacherClasses(): void {
  listeners.forEach((reload) => reload());
}

function useTeacherClasses(enabled: boolean): ClassSummary[] | null {
  const accountId = useMe()?.id ?? null;
  const [loaded, setLoaded] = useState<CachedClasses | null>(cached);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const reload = () => setVersion((v) => v + 1);
    listeners.add(reload);
    return () => {
      listeners.delete(reload);
    };
  }, []);
  useEffect(() => {
    // Đăng xuất hoặc đổi tài khoản: xoá bản của tài khoản trước.
    currentAccount = accountId;
    if (cached && cached.accountId !== accountId) cached = null;
    if (!enabled || !accountId) return;
    let alive = true;
    api<Paginated<ClassSummary>>('/classes', { query: { pageSize: 100 } })
      .then((res) => {
        const active = res.data
          .filter((c) => !c.archived)
          .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
        const next = { accountId, classes: active };
        if (currentAccount === accountId) cached = next;
        if (alive) setLoaded(next);
      })
      .catch(() => {
        // Thanh bên không chặn trang khi lỗi mạng: giữ bản cũ, trang Lớp vẫn có danh sách đầy đủ.
      });
    return () => {
      alive = false;
    };
  }, [enabled, version, accountId]);
  return loaded && loaded.accountId === accountId ? loaded.classes : null;
}

const COLLAPSE_KEY = 'aq.teacherSide.collapsed';

/** Trạng thái thu gọn thanh bên, nhớ trên máy. Đọc sau khi gắn để HTML máy chủ và máy khách khớp nhau. */
export function useSideCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1');
    } catch {
      /* chế độ riêng tư chặn localStorage: mặc định mở */
    }
  }, []);
  const toggle = useCallback(() => {
    setCollapsed((v) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, v ? '0' : '1');
      } catch {
        /* bỏ qua */
      }
      return !v;
    });
  }, []);
  return [collapsed, toggle];
}

/** Hai chữ đầu của tên lớp cho dải icon khi thanh bên thu gọn, ví dụ "CSC10004 · Nhóm 2" → "CS". */
function classMark(name: string): string {
  return (
    name
      .replace(/[^\p{L}\p{N}]/gu, '')
      .slice(0, 2)
      .toUpperCase() || '?'
  );
}

/**
 * Nhóm "Lớp của tôi": từng lớp đang dùng (lớp đang mở được tô), "Tất cả lớp" (kể cả lớp lưu trữ) và "Tạo lớp".
 * `allActive` tô mục Tất cả lớp khi đang ở trang danh sách lớp.
 */
export function ClassNavGroup({
  collapsed,
  allActive,
}: {
  collapsed: boolean;
  allActive: boolean;
}) {
  const t = useT(aShell);
  const { pathname } = useLocation();
  // Gói có live lớp là gói dạy học: tạo ra mặc định là Lớp học (RB-127).
  const newLabel = t(
    usePlan().allows('CLASS_LIVE')
      ? 'teacherNav.newClass'
      : 'teacherNav.newClassOrGroup',
  );
  const classes = useTeacherClasses(true);
  const current = /^\/teacher\/classes\/([^/]+)/.exec(pathname ?? '')?.[1];

  return (
    <>
      <span className="navlabel" style={{ marginTop: 8 }}>
        <span className="navtext">{t('teacherNav.groupClasses')}</span>
      </span>
      {classes?.map((c) => {
        const on = c.id === current;
        return (
          <Link
            key={c.id}
            to={P.classDetail(c.id)}
            className={`navitem navitem-class ${on ? 'navitem-active' : ''}`}
            aria-current={on ? 'page' : undefined}
            title={collapsed ? c.name : undefined}
          >
            <span className="classmark" aria-hidden>
              {classMark(c.name)}
            </span>
            <span className="navtext">{c.name}</span>
          </Link>
        );
      })}
      <Link
        to={P.classes}
        className={`navitem ${allActive ? 'navitem-active' : ''}`}
        aria-current={allActive ? 'page' : undefined}
        title={collapsed ? t('teacherNav.allClasses') : undefined}
      >
        <Ic i={Users} size={18} />
        <span className="navtext">{t('teacherNav.allClasses')}</span>
      </Link>
      <Link
        to={`${P.classes}?new=1`}
        className="navitem"
        title={collapsed ? newLabel : undefined}
      >
        <Ic i={Plus} size={18} />
        <span className="navtext">{newLabel}</span>
      </Link>
    </>
  );
}
