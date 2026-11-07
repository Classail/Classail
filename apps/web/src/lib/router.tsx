'use client';

/**
 * Bộ chuyển (adapter) giữa API điều hướng kiểu React Router mà các màn hình đang dùng
 * và Next.js App Router. Màn hình import từ '@/lib/router' thay vì từ next/navigation,
 * nên khi đổi cách điều hướng chỉ phải sửa tệp này.
 */
import NextLink from 'next/link';
import {
  useParams as useNextParams,
  usePathname,
  useRouter,
  useSearchParams as useNextSearchParams,
} from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

type LinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  to: string;
  replace?: boolean;
  /** Giữ để tương thích; Next.js không có location.state. */
  state?: unknown;
};

export function Link({ to, replace, state: _state, ...rest }: LinkProps) {
  void _state;
  return <NextLink href={to} replace={replace} {...rest} />;
}

const STATE_KEY = 'aq-nav-state';

export type NavigateOptions = { replace?: boolean; state?: unknown };

/** Trả về hàm điều hướng: `nav('/duong-dan')`, `nav('/duong-dan', { replace: true })`, `nav(-1)`. */
export function useNavigate() {
  const router = useRouter();
  return (to: string | number, opts?: NavigateOptions) => {
    if (typeof to === 'number') {
      if (to < 0) router.back();
      else router.forward();
      return;
    }
    if (opts?.state !== undefined) {
      try {
        sessionStorage.setItem(
          STATE_KEY,
          JSON.stringify({ path: to.split('?')[0], state: opts.state }),
        );
      } catch {
        /* bỏ qua: trình duyệt chặn sessionStorage */
      }
    }
    if (opts?.replace) router.replace(to);
    else router.push(to);
  };
}

export function Navigate({ to, replace }: { to: string; replace?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (replace) router.replace(to);
    else router.push(to);
  }, [router, to, replace]);
  return null;
}

export function useParams<
  T extends Record<string, string | undefined> = Record<
    string,
    string | undefined
  >,
>(): Partial<T> {
  return useNextParams() as unknown as Partial<T>;
}

export function useSearchParams(): [
  URLSearchParams,
  (
    next: Record<string, string> | URLSearchParams,
    opts?: { replace?: boolean },
  ) => void,
] {
  const sp = useNextSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const params = new URLSearchParams(sp?.toString() ?? '');
  const set = (
    next: Record<string, string> | URLSearchParams,
    opts?: { replace?: boolean },
  ) => {
    const q = new URLSearchParams(next as Record<string, string>).toString();
    const url = q ? `${pathname}?${q}` : pathname;
    if (opts?.replace) router.replace(url);
    else router.push(url);
  };
  return [params, set];
}

/** `pathname`, `search` và `state` (đọc một lần sau khi điều hướng có `state`). */
export function useLocation() {
  const pathname = usePathname();
  const sp = useNextSearchParams();
  const [state] = useState<unknown>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = sessionStorage.getItem(STATE_KEY);
      if (!raw) return null;
      const v = JSON.parse(raw) as { path: string; state: unknown };
      if (v.path === window.location.pathname) {
        sessionStorage.removeItem(STATE_KEY);
        return v.state;
      }
    } catch {
      /* bỏ qua */
    }
    return null;
  });
  const ref = useRef(state);
  const q = sp?.toString();
  return { pathname, search: q ? `?${q}` : '', state: ref.current };
}
