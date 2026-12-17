'use client';

import { Info, TriangleAlert, X } from 'lucide-react';
import { useT } from '@classail/web-core/i18n';
import { aUi } from '@classail/web-core/i18n/messages/a-ui';
import { Ic } from './Ic';

/** Chữ chỉ dành cho trình đọc màn hình. */
const SR_ONLY: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

/**
 * Dải thông báo hệ thống (F72, RB-120) ở đầu trang: web dùng cho thông báo thật, trang quản trị dùng để xem trước.
 * - WARNING: nền vàng, `role="alert"`, không có nút ẩn (hiện tới khi hết giờ).
 * - INFO: nền xanh nhạt, `role="status"`; có `onDismiss` thì hiện nút ẩn (bản xem trước vẽ nút nhưng không bấm được).
 * Mức thông báo luôn có icon và chữ cho trình đọc màn hình, không chỉ màu (NFR-05).
 * `preview`: bản xem trước ở trang quản trị, bỏ vai trò alert/status để trình đọc màn hình không đọc lại mỗi lần gõ.
 */
export function SystemNoticeBar({
  level,
  text,
  onDismiss,
  preview,
}: {
  level: 'INFO' | 'WARNING';
  text: string;
  onDismiss?: () => void;
  preview?: boolean;
}) {
  const t = useT(aUi);
  const warning = level === 'WARNING';
  return (
    <div
      role={preview ? undefined : warning ? 'alert' : 'status'}
      className={preview ? undefined : 'banner-up'}
      data-level={level}
      style={{
        display: 'flex',
        gap: 10,
        alignItems: 'flex-start',
        padding: '10px 16px',
        background: warning ? 'var(--warning-bg)' : 'var(--info-bg)',
        color: warning ? 'var(--warning)' : 'var(--info)',
        borderBottom: '1px solid var(--border)',
      }}
    >
      <Ic
        i={warning ? TriangleAlert : Info}
        size={18}
        style={{ marginTop: 2, flexShrink: 0 }}
      />
      <span
        className="sm md"
        style={{
          flex: 1,
          minWidth: 0,
          color: 'var(--ink)',
          lineHeight: '22px',
        }}
      >
        <span style={SR_ONLY}>
          {t(warning ? 'systemNotice.warning' : 'systemNotice.info')}:{' '}
        </span>
        {text}
      </span>
      {!warning && preview && (
        // Xem trước: nút ẩn chỉ để thấy hình, không bấm được.
        <span
          aria-hidden="true"
          style={{ display: 'inline-flex', marginTop: 3, color: 'var(--ink)' }}
        >
          <Ic i={X} size={16} />
        </span>
      )}
      {!warning && !preview && onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t('systemNotice.dismiss')}
          title={t('systemNotice.dismiss')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 28,
            height: 28,
            margin: '-3px -6px -3px 0',
            padding: 0,
            border: 0,
            borderRadius: 'var(--radius-sm, 6px)',
            background: 'transparent',
            color: 'var(--ink)',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <Ic i={X} size={16} />
        </button>
      )}
    </div>
  );
}
