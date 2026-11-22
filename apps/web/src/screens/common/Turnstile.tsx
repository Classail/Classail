'use client';

import { useCallback, useRef, useState } from 'react';

/**
 * CAPTCHA Cloudflare Turnstile cho Supabase Auth (F37, NFR-10). Bật khi có NEXT_PUBLIC_TURNSTILE_SITE_KEY; secret
 * tương ứng đặt ở Supabase (Authentication > Attack Protection). Khi bật, Supabase đòi token ở đăng nhập, đăng ký,
 * quên mật khẩu và gửi lại email xác minh. Mỗi token dùng một lần: gọi `reset()` sau mỗi lần gửi.
 */
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';
const SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export const CAPTCHA_PENDING =
  'Đang kiểm tra bạn không phải máy tự động. Đợi ô kiểm tra hiện dấu tích rồi bấm lại.';

interface TurnstileApi {
  render(
    el: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
      language?: string;
      theme?: 'light' | 'dark' | 'auto';
    },
  ): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () =>
      window.turnstile
        ? resolve(window.turnstile)
        : reject(new Error('turnstile'));
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('turnstile'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export const captchaEnabled = () => SITE_KEY !== '';

/**
 * Ô kiểm tra và token hiện tại. `token` rỗng khi chưa kiểm xong hoặc đã hết hạn; không bật CAPTCHA thì `token`
 * là undefined và `ready` luôn true.
 */
export function useCaptcha() {
  const [token, setToken] = useState('');
  const [failed, setFailed] = useState(false);
  const widgetId = useRef<string | null>(null);

  const reset = useCallback(() => {
    setToken('');
    if (widgetId.current && window.turnstile)
      window.turnstile.reset(widgetId.current);
  }, []);

  // Ô kiểm tra có thể bị gỡ rồi gắn lại (đổi màn trong cùng trang): gỡ widget cũ, gắn lại thì vẽ widget mới.
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el) {
      if (widgetId.current && window.turnstile)
        window.turnstile.remove(widgetId.current);
      widgetId.current = null;
      setToken('');
      return;
    }
    if (!captchaEnabled() || widgetId.current) return;
    loadTurnstile()
      .then((api) => {
        if (!el.isConnected) return;
        widgetId.current = api.render(el, {
          sitekey: SITE_KEY,
          language: 'vi',
          theme: 'light',
          callback: (t) => {
            setFailed(false);
            setToken(t);
          },
          'expired-callback': () => setToken(''),
          'error-callback': () => setFailed(true),
        });
      })
      .catch(() => setFailed(true));
  }, []);

  const widget = captchaEnabled() ? (
    <div>
      <div ref={ref} />
      {failed && (
        <p className="sm" role="alert" style={{ color: 'var(--danger)' }}>
          Không tải được ô kiểm tra chống máy tự động. Tải lại trang hoặc kiểm
          tra mạng.
        </p>
      )}
    </div>
  ) : null;

  return {
    widget,
    token: captchaEnabled() ? token : undefined,
    ready: !captchaEnabled() || token !== '',
    reset,
  };
}
