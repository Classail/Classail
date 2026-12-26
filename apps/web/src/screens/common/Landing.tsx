'use client';

import { useRef, useState } from 'react';
import { Link, useNavigate } from '@classail/web-core/router';
import { ArrowRight, KeyRound, TriangleAlert } from 'lucide-react';
import { Button, Ic, WaveBand } from '@classail/ui';
import { useIsMobile } from '../../lib/useIsMobile';
import type { LiveRoomLookup } from '@classail/contracts';
import { api, errorMessage, isApiError } from '@classail/web-core/api';
import {
  canRegisterOrg,
  isAdminAccount,
  useMe,
  useSession,
} from '@classail/web-core/session';
import { P, homeFor } from '../../routes';
import { PublicFooter, PublicHeader } from '../../shells';
import { PlanBanner } from '../../components/PlanBanner';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { HomeWork } from './HomeWork';
import { PublicQuizSection } from './PublicQuizzes';
import { tr, useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { bPublic } from '@/lib/i18n/messages/b-public';
import { FEATURES } from '../../lib/features';

/**
 * C-01 Trang chủ: đầu trang có tab (PublicHeader), ô PIN 6 số rất lớn; mobile 360 và web 1280 trong cùng một trang. Máy
 * tính: dải sóng ngay dưới header (DESIGN.md §2b), thẻ nhập mã viền mực bóng cứng đè mép bờ, lấn xuống phần cát 112px;
 * điện thoại chưa có dải sóng. Dưới ô PIN: khách xem quiz công khai, người đã đăng nhập thấy việc và nhóm của mình
 * (HomeWork, NH-01); trên điện thoại ô PIN khi đó rút thành một nút mở trang nhập mã.
 */
export function Landing() {
  const mobile = useIsMobile();
  const nav = useNavigate();
  const me = useMe();
  const mode = useSession((s) => s.mode);
  const loading = useSession((s) => s.status === 'loading');
  // Tài khoản quản trị tổ chức không có nhóm, quiz: xem Trang chủ như khách, kèm nút Vào làm việc.
  const working = !!me && !isAdminAccount(me);
  const t = useT(bPublic);
  const ts = useT(aShell);
  const tg = useT(eGroups);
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
  const orgLine = FEATURES.organizations && (!me || canRegisterOrg(me)) && (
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
        aria-describedby={error ? 'pin-msg' : undefined}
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
  // Chỉ hiện khi có lỗi: sáu ô đã cho thấy mã gồm 6 số, không cần dòng gợi ý thường trực.
  const hint = error ? (
    <div id="pin-msg" className="hint hint-error" role="alert">
      <Ic i={TriangleAlert} size={16} />
      <span>{error}</span>
    </div>
  ) : null;

  if (mobile && working)
    return (
      <div
        className="aq m page-bg"
        style={{
          minHeight: '100dvh',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <PublicHeader />
        <main className="page-main">
          <h1 className="sr-only">{ts('publicNav.home')}</h1>
          <PlanBanner onClasses={false} />
          <Button to={P.joinRoom()} size="lg" icon={KeyRound} full>
            {tg('home.enterPin')}
          </Button>
          <HomeWork />
        </main>
        <PublicFooter />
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
        <PublicHeader />
        <h1 className="sr-only">{t('landing.join')}</h1>
        <form
          onSubmit={(e) => void submit(e)}
          style={{
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          <div className="field">
            <span className="label">{t('landing.pin')}</span>
            {boxes}
            {hint}
          </div>
          <Button type="submit" full disabled={checking}>
            {t('landing.join')}
          </Button>
          {me ? (
            <Button to={homeFor(mode)} variant="secondary" full>
              {ts('publicNav.work')}
              <Ic i={ArrowRight} size={18} />
            </Button>
          ) : (
            <p className="sm muted" style={{ textAlign: 'center' }}>
              {t('landing.noAccount')}
            </p>
          )}
        </form>
        <div style={{ flex: 1, padding: '8px 16px 32px' }}>
          {!loading && <PublicQuizSection limit={3} />}
        </div>
        {orgLine && <div style={{ padding: '0 16px 32px' }}>{orgLine}</div>}
        <PublicFooter />
      </div>
    );
  }

  return (
    <div
      className="aq page-bg"
      style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}
    >
      <PublicHeader />
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <WaveBand
          aria-labelledby="landing-title"
          waveHeight={150}
          boats={[
            { size: 92, left: 150, bottom: 46, rotate: -7 },
            { size: 56, right: 190, bottom: 74, rotate: 6, flip: true },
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
                maxWidth: working ? 480 : 560,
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
              {!me && !loading && (
                <p className="sm muted" style={{ textAlign: 'center' }}>
                  {t('landing.noAccount')}
                </p>
              )}
            </form>
          </div>
        </WaveBand>
        {/* Chừa chỗ cho phần thẻ nhập mã lấn xuống (112px) cộng khoảng thở. */}
        <div
          aria-hidden="true"
          style={{ flex: 1, minHeight: working ? 148 : 188 }}
        />
      </main>
      {working ? (
        <div className="page-main home-main">
          <PlanBanner onClasses={false} />
          <HomeWork />
        </div>
      ) : (
        <div className="topnav-page" style={{ paddingBottom: 48 }}>
          {!loading && <PublicQuizSection limit={4} />}
        </div>
      )}
      {orgLine && <div style={{ padding: '0 40px 24px' }}>{orgLine}</div>}
      <PublicFooter />
    </div>
  );
}
