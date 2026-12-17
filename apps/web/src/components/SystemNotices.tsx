'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { ActiveSystemNotice } from '@classail/contracts';
import { api } from '@classail/web-core/api';
import { useLocale } from '@classail/web-core/i18n';
import { useSession } from '@classail/web-core/session';
import { SystemNoticeBar } from '@classail/ui';

/** Giữ kết quả GET /system-notices/active 30 giây (RB-120); quay lại tab sau đó thì tải lại. */
export const NOTICE_CACHE_MS = 30_000;
/** Id các thông báo INFO người dùng đã ẩn trên máy này. */
export const DISMISSED_NOTICES_KEY = 'aq-dismissed-notices';
const DISMISSED_MAX = 50;
/** setTimeout chỉ nhận tối đa khoảng 24,8 ngày. */
const MAX_TIMEOUT_MS = 2_147_483_647;

/**
 * Màn live và màn trình chiếu (Sân khấu, DESIGN.md §1) không hiện dải thông báo (RB-120, AC-57): phòng chờ và
 * màn chơi của khách (/join, /room, /room-unavailable), host chiếu (/host), live lớp (/learn/live), trình chiếu
 * trò chơi và đồng hồ phòng thi.
 */
const STAGE_PATHS = [
  /^\/join(\/|$)/,
  /^\/room(\/|$)/,
  /^\/room-unavailable(\/|$)/,
  /^\/host(\/|$)/,
  /^\/learn\/live(\/|$)/,
  /^\/teacher\/games\/[^/]+\/play(\/|$)/,
  /^\/teacher\/exam-clock(\/|$)/,
];

export const isStagePath = (pathname: string | null) =>
  !!pathname && STAGE_PATHS.some((re) => re.test(pathname));

let cache: { key: string; at: number; data: ActiveSystemNotice[] } | null =
  null;
/** Lần tải đang chạy: focus và visibilitychange thường cùng bắn, chỉ gọi API một lần. */
let inflight: { key: string; promise: Promise<ActiveSystemNotice[]> } | null =
  null;

function fetchActive(key: string): Promise<ActiveSystemNotice[]> {
  if (inflight?.key === key) return inflight.promise;
  const promise = api<ActiveSystemNotice[]>('/system-notices/active')
    .then((data) => {
      cache = { key, at: Date.now(), data };
      return data;
    })
    .finally(() => {
      if (inflight?.promise === promise) inflight = null;
    });
  inflight = { key, promise };
  return promise;
}

/** Chỉ dùng trong test: xoá cache giữa các ca. */
export function resetSystemNoticeCache() {
  cache = null;
  inflight = null;
}

function readDismissed(): string[] {
  try {
    const raw = localStorage.getItem(DISMISSED_NOTICES_KEY);
    const ids: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(ids)
      ? ids.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeDismissed(ids: string[]) {
  try {
    localStorage.setItem(
      DISMISSED_NOTICES_KEY,
      JSON.stringify(ids.slice(-DISMISSED_MAX)),
    );
  } catch {
    // Trình duyệt chặn localStorage: chỉ ẩn trong phiên này.
  }
}

/**
 * Dải thông báo hệ thống ở đầu mọi trang web (F72, RB-120): thông báo chung cho mọi người, cộng thông báo của tổ
 * chức người dùng khi đã đăng nhập. Chữ theo ngôn ngữ giao diện. INFO ẩn được (nhớ id ở máy), WARNING hiện tới hết
 * giờ. Không hiện ở màn live. Lỗi mạng thì im lặng, giữ dữ liệu cũ.
 */
export function SystemNotices() {
  const pathname = usePathname();
  const hidden = isStagePath(pathname);
  const locale = useLocale((s) => s.locale);
  // Chờ biết đã đăng nhập hay chưa rồi mới tải, để không tải hai lần (khách rồi thành viên).
  const sessionKey = useSession((s) =>
    s.status === 'loading' ? null : (s.me?.id ?? 'guest'),
  );
  const [notices, setNotices] = useState<ActiveSystemNotice[]>(
    () => cache?.data ?? [],
  );
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);
  const [now, setNow] = useState(() => Date.now());

  const enabled = !hidden && sessionKey !== null;

  useEffect(() => {
    if (!enabled || sessionKey === null) return;
    // Bỏ kết quả về muộn của phiên trước (đổi tài khoản, đăng xuất) hay sau khi rời trang.
    let alive = true;
    const refresh = async () => {
      if (
        cache?.key === sessionKey &&
        Date.now() - cache.at < NOTICE_CACHE_MS
      ) {
        setNotices(cache.data);
        return;
      }
      try {
        const data = await fetchActive(sessionKey);
        if (alive) setNotices(data);
      } catch {
        // Dải thông báo không được làm hỏng trang: bỏ qua lỗi, giữ dữ liệu cũ.
      } finally {
        if (alive) setNow(Date.now());
      }
    };
    void refresh();
    const onFocus = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      alive = false;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [enabled, sessionKey]);

  const visible = notices.filter(
    (n) =>
      Date.parse(n.endsAt) > now &&
      (n.level === 'WARNING' || !dismissed.includes(n.id)),
  );

  // Tự ẩn đúng lúc thông báo sớm nhất hết giờ, không chờ lần tải sau.
  const nextEnd = visible.reduce(
    (min, n) => Math.min(min, Date.parse(n.endsAt)),
    Number.POSITIVE_INFINITY,
  );
  useEffect(() => {
    if (!Number.isFinite(nextEnd)) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.min(Math.max(nextEnd - Date.now(), 0), MAX_TIMEOUT_MS),
    );
    return () => clearTimeout(timer);
  }, [nextEnd]);

  if (hidden || visible.length === 0) return null;

  const dismiss = (id: string) => {
    const next = [...readDismissed().filter((x) => x !== id), id];
    writeDismissed(next);
    setDismissed(next);
  };

  return (
    <div className="system-notices">
      {visible.map((n) => (
        <SystemNoticeBar
          key={n.id}
          level={n.level}
          text={locale === 'en' ? n.text.en : n.text.vi}
          onDismiss={n.level === 'INFO' ? () => dismiss(n.id) : undefined}
        />
      ))}
    </div>
  );
}
