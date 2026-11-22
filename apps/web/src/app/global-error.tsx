'use client';

import { useEffect } from 'react';

/** Lỗi không bắt được ở mọi trang (thay cả layout gốc): báo Sentry nếu bật (F37) và cho tải lại. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
    void import('@sentry/nextjs').then((Sentry) =>
      Sentry.captureException(error),
    );
  }, [error]);

  return (
    <html lang="vi">
      <body
        style={{
          fontFamily: 'system-ui, sans-serif',
          display: 'grid',
          placeItems: 'center',
          minHeight: '100vh',
          margin: 0,
          padding: 16,
          background: '#FFF8E7',
          color: '#1F1A14',
        }}
      >
        <main style={{ maxWidth: 420, textAlign: 'center' }}>
          <h1 style={{ fontSize: 22 }}>Đã có lỗi xảy ra</h1>
          <p>
            Trang gặp lỗi ngoài dự kiến. Thử tải lại; nếu vẫn lỗi, quay lại sau
            ít phút.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 12,
              padding: '10px 20px',
              borderRadius: 12,
              border: 'none',
              background: '#1F1A14',
              color: '#FFF8E7',
              fontSize: 16,
              cursor: 'pointer',
            }}
          >
            Tải lại
          </button>
        </main>
      </body>
    </html>
  );
}
