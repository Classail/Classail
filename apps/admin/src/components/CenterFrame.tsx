'use client';

import { BoatMark, Card, Wordmark } from '@aquora/ui';
import { LanguageSwitch, ThemeSwitch } from '@aquora/ui';
import { useT } from '@aquora/web-core/i18n';
import { admin } from '../messages/admin';

/**
 * Khung giữa trang cho đăng nhập, không có quyền, 404: logo kèm nhãn "Quản trị" để người dùng biết đang ở trang
 * quản trị chứ không phải trang học, chọn ngôn ngữ và chủ đề ở góc (chưa đăng nhập vẫn đổi được).
 */
export function CenterFrame({
  children,
  footer,
}: {
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const t = useT(admin);
  return (
    <div
      className="aq page-bg role-admin"
      style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '14px 24px',
          flexWrap: 'wrap',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <BoatMark size={32} />
          <Wordmark size={20} />
          <span className="badge tone-neutral">{t('product')}</span>
        </span>
        <span style={{ flex: 1 }} />
        <LanguageSwitch compact />
        <ThemeSwitch compact />
      </header>
      <main
        style={{
          flex: 1,
          display: 'grid',
          placeItems: 'center',
          padding: '12px 16px 48px',
        }}
      >
        <Card
          style={{
            width: '100%',
            maxWidth: 440,
            padding: 28,
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
          }}
        >
          {children}
          {footer && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {footer}
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}
