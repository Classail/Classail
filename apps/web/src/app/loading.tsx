/** Phản hồi ngay khi App Router đang tải màn hình kế tiếp. */
export default function Loading() {
  return (
    <div
      className="aq role-guest"
      role="status"
      aria-live="polite"
      aria-busy="true"
      style={{
        minHeight: '60vh',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        background: 'var(--bg)',
        color: 'var(--ink)',
      }}
    >
      <div style={{ textAlign: 'center' }}>
        <p className="h3">Đang mở trang…</p>
        <p>Vui lòng chờ một chút.</p>
      </div>
    </div>
  );
}
