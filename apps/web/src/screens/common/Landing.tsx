'use client';

import { useRef, useState } from 'react';
import { Link, useNavigate } from '@/lib/router';
import { TriangleAlert } from 'lucide-react';
import { Avatar, avatarFor, Button, Ic, WaveBand, Wordmark } from '../../ui';
import { useIsMobile } from '../../mock/demo';
import type { LiveRoomLookup } from '@aquora/contracts';
import { api, errorMessage, isApiError } from '../../lib/api';
import { canRegisterOrg, isPersonalAuthor, useMe } from '../../lib/session';
import { P } from '../../routes';
import { AccountMenu, LogoMark, WorkspaceLinks } from '../../shells';
import { MyQuizzes } from '../teacher/MyQuizzes';
import { ThemeSwitch } from '../../components/ThemeSwitch';
import { LanguageSwitch } from '../../components/LanguageSwitch';
import { PublicQuizSection } from './PublicQuizzes';
import { tr, useT } from '@/lib/i18n';
import { bPublic } from '@/lib/i18n/messages/b-public';

/** Tên chỉ dùng làm hạt giống sinh nhân vật trang trí (aria-hidden), không hiện ra: không dịch. */
const FRIENDS = [
  'Lê Thu Trang', // i18n-ignore
  'Phạm Quang Huy', // i18n-ignore
  'Vũ Mai Linh', // i18n-ignore
  'Minh Anh',
  'Đỗ Đức Mạnh', // i18n-ignore
  'Hoàng Lan Chi', // i18n-ignore
];

/**
 * C-01 Trang vào: ô PIN 6 số rất lớn; mobile 360 và web 1280 trong cùng một trang. Máy tính: dải sóng ngay dưới
 * header (DESIGN.md §2b), thẻ nhập mã viền mực bóng cứng đè mép bờ, lấn xuống phần cát 112px; điện thoại chưa có dải
 * sóng.
 */
export function Landing() {
  const mobile = useIsMobile();
  const nav = useNavigate();
  const me = useMe();
  const t = useT(bPublic);
  // Tài khoản soạn quiz ngoài tổ chức: trang này là trang chính, quiz của họ hiện ngay dưới ô PIN.
  const personal = isPersonalAuthor(me);
  // Nút giao diện khác còn hiện được (tài khoản soạn quiz cá nhân không có nút Soạn quiz riêng).
  const hasWorkspaceLinks =
    !!me && me.modes.some((m) => !(personal && m === 'teacher'));
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(false);
  const [checking, setChecking] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (checking) return;
    if (pin.length !== 6) {
      setError(tr(bPublic, 'landing.short'));
      input.current?.focus();
      return;
    }
    // Chỉ kiểm tra phòng có tồn tại (GET /live-rooms/{pin}); trạng thái phòng do màn G-01 xử lý.
    setChecking(true);
    try {
      await api<LiveRoomLookup>(`/live-rooms/${pin}`, { auth: false });
    } catch (err) {
      setChecking(false);
      setError(
        isApiError(err, 'ROOM_NOT_FOUND')
          ? tr(bPublic, 'landing.notFound')
          : errorMessage(err, tr(bPublic, 'landing.checkFailed')),
      );
      input.current?.focus();
      return;
    }
    setChecking(false);
    setError('');
    nav(P.joinRoom(pin));
  };

  // Lối vào đăng ký tổ chức (BR-ORG-01): trang chọn gói công khai, chọn gói mới cần đăng nhập.
  const orgLine = (!me || canRegisterOrg(me)) && (
    <p className="sm muted" style={{ textAlign: 'center' }}>
      {t('landing.orgBefore')}{' '}
      <Link to={P.orgCreate}>{t('landing.orgLink')}</Link>{' '}
      {t('landing.orgAfter')}
    </p>
  );

  const h = mobile ? 56 : 76;
  const boxes = (
    <div style={{ position: 'relative' }}>
      <div
        style={{ display: 'flex', gap: mobile ? 8 : 10 }}
        role="group"
        aria-label={t('landing.pinGroup')}
      >
        {Array.from({ length: 6 }).map((_, i) => {
          const active = focused && i === Math.min(pin.length, 5);
          return (
            <span
              key={i}
              className={`num ${error ? 'shake' : ''}`}
              style={{
                flex: 1,
                minWidth: 0,
                height: h,
                borderRadius: 'var(--radius-md)',
                background: 'var(--input-bg)',
                boxShadow: error
                  ? 'inset 0 0 0 2px var(--danger), 0 0 0 4px var(--danger-bg)'
                  : active
                    ? 'inset 0 0 0 2px var(--primary-face), 0 0 0 4px var(--ring)'
                    : 'inset 0 0 0 1px var(--border), var(--shadow-inset-input)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: mobile ? 28 : 40,
                fontFamily: 'var(--font-display)',
                fontWeight: 600,
              }}
            >
              {pin[i] ?? ''}
            </span>
          );
        })}
      </div>
      <input
        ref={input}
        aria-label={t('landing.pin')}
        aria-invalid={error ? true : undefined}
        aria-describedby="pin-msg"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        value={pin}
        autoFocus={!mobile}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
          setError('');
        }}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          opacity: 0,
          cursor: 'text',
          fontSize: 16,
        }}
      />
    </div>
  );
  const hint = (
    <div
      id="pin-msg"
      className={`hint ${error ? 'hint-error' : ''}`}
      role={error ? 'alert' : undefined}
    >
      {error && <Ic i={TriangleAlert} size={16} />}
      <span>
        {error || (mobile ? t('landing.hintMobile') : t('landing.hintDesktop'))}
      </span>
    </div>
  );

  if (mobile) {
    return (
      <div
        className="aq m page-bg"
        style={{
          minHeight: '100dvh',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <header
          style={{
            height: 52,
            flex: 'none',
            padding: '0 16px',
            display: 'flex',
            alignItems: 'center',
            background: 'var(--bg)',
          }}
        >
          <span className="sm md" style={{ flex: 1 }}>
            {t('landing.join')}
          </span>
          {/* Đã đăng nhập: ngôn ngữ, giao diện đổi trong Cài đặt (menu tài khoản); khách đổi ở đây. */}
          {me ? (
            <AccountMenu compact />
          ) : (
            <>
              <LanguageSwitch compact />
              <ThemeSwitch compact />
            </>
          )}
        </header>
        <form
          onSubmit={(e) => void submit(e)}
          style={{
            flex: 1,
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
              padding: '24px 0 8px',
            }}
          >
            <Wordmark size={22} />
            <span className="sm muted">{t('landing.tagline')}</span>
          </div>
          <div className="field">
            <span className="label">{t('landing.pin')}</span>
            {boxes}
            {hint}
          </div>
          <Button type="submit" full disabled={checking}>
            {t('landing.join')}
          </Button>
          {(!me || hasWorkspaceLinks) && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '8px 0',
              }}
            >
              <span
                style={{ flex: 1, height: 2, background: 'var(--border)' }}
              />
              <span className="sm muted">
                {me ? t('landing.signedIn') : t('landing.haveAccount')}
              </span>
              <span
                style={{ flex: 1, height: 2, background: 'var(--border)' }}
              />
            </div>
          )}
          {me ? (
            hasWorkspaceLinks && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <WorkspaceLinks full />
              </div>
            )
          ) : (
            <div style={{ display: 'flex', gap: 12 }}>
              <Button to={P.login()} variant="secondary" className="flex-1">
                {t('landing.signIn')}
              </Button>
              <Button to={P.register} variant="secondary" className="flex-1">
                {t('landing.signUp')}
              </Button>
            </div>
          )}
          {!me && (
            <p
              className="cap muted"
              style={{ marginTop: 'auto', textAlign: 'center' }}
            >
              {t('landing.guestNoAccount')}
            </p>
          )}
        </form>
        {personal && (
          <div style={{ padding: '8px 16px 24px' }}>
            <MyQuizzes layout="cards" />
          </div>
        )}
        <div style={{ padding: '8px 16px 32px' }}>
          <PublicQuizSection limit={4} />
        </div>
        {orgLine && <div style={{ padding: '0 16px 32px' }}>{orgLine}</div>}
      </div>
    );
  }

  return (
    <div
      className="aq page-bg"
      style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}
    >
      <header
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 12,
          minHeight: 72,
          padding: '12px 48px',
          background: 'var(--bg)',
          borderBottom: '1.5px solid var(--border)',
        }}
      >
        <LogoMark wordmark={22} />
        <span style={{ flex: 1 }} />
        {/* Đã đăng nhập: ngôn ngữ, giao diện đổi trong Cài đặt (menu tài khoản); khách đổi ở đây. */}
        {me ? (
          <>
            <WorkspaceLinks />
            <AccountMenu compact />
          </>
        ) : (
          <>
            <LanguageSwitch compact />
            <ThemeSwitch compact />
            <Button to={P.login()} variant="ghost">
              {t('landing.signIn')}
            </Button>
            <Button to={P.register} variant="secondary">
              {t('landing.signUp')}
            </Button>
          </>
        )}
      </header>
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <WaveBand
          aria-labelledby="landing-title"
          waveHeight={150}
          boats={[
            { size: 92, left: 120, bottom: 92, rotate: -8 },
            { size: 56, right: 150, bottom: 104, rotate: 6, flip: true },
          ]}
          // Thẻ nhập mã lấn ra ngoài dải nên không cắt tràn.
          style={{ overflow: 'visible', padding: '52px 24px 0' }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 28,
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 8,
                textAlign: 'center',
              }}
            >
              <h1
                id="landing-title"
                className="wave-title"
                style={{
                  fontSize: 56,
                  lineHeight: '60px',
                  fontWeight: 700,
                  letterSpacing: '-0.03em',
                }}
              >
                {t('landing.join')}
              </h1>
              <p
                className="wave-lead"
                style={{ fontSize: 17, lineHeight: '26px' }}
              >
                {t('landing.intro')}
              </p>
            </div>
            <form
              onSubmit={(e) => void submit(e)}
              className="card pin-card"
              style={{
                position: 'relative',
                zIndex: 2,
                marginBottom: -112,
                width: '100%',
                maxWidth: 560,
                padding: 32,
                display: 'flex',
                flexDirection: 'column',
                gap: 20,
              }}
            >
              <div className="field" style={{ gap: 12 }}>
                <span className="label">{t('landing.pin')}</span>
                {boxes}
                {hint}
              </div>
              <Button type="submit" full size="lg" disabled={checking}>
                {t('landing.join')}
              </Button>
              <p className="sm muted" style={{ textAlign: 'center' }}>
                {t('landing.guestNext')}
              </p>
            </form>
          </div>
        </WaveBand>
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 28,
            // Chừa chỗ cho phần thẻ nhập mã lấn xuống (112px) cộng khoảng thở.
            padding: '140px 24px 48px',
          }}
        >
          <div
            aria-hidden="true"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: 4,
            }}
          >
            {FRIENDS.map((n) => (
              <Avatar key={n} {...avatarFor(n)} size={56} crop="head" />
            ))}
          </div>
        </div>
      </main>
      {personal && (
        <div style={{ padding: '0 48px 40px' }}>
          <MyQuizzes layout="cards" />
        </div>
      )}
      <div style={{ padding: '0 48px 48px' }}>
        <PublicQuizSection />
      </div>
      {(!me || orgLine) && (
        <footer
          style={{
            borderTop: '1.5px dashed var(--border)',
            padding: '16px 48px 24px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          {!me && (
            <p className="sm muted">
              {t('landing.teacherBefore')}{' '}
              <Link to={P.login()}>{t('landing.signIn')}</Link>{' '}
              {t('landing.teacherAfter')}
            </p>
          )}
          {orgLine}
        </footer>
      )}
    </div>
  );
}
