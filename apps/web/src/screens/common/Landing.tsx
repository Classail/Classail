'use client';

import { useRef, useState } from 'react';
import { Link, useNavigate } from '@/lib/router';
import { TriangleAlert } from 'lucide-react';
import { Avatar, Button, Ic, avatarFor } from '../../ui';
import { useIsMobile } from '../../mock/demo';
import type { LiveRoomLookup } from '@aquora/contracts';
import { api, errorMessage, isApiError } from '../../lib/api';
import { useMe } from '../../lib/session';
import { P } from '../../routes';
import { LogoMark, WorkspaceLinks } from '../../shells';
import { ThemeSwitch } from '../../components/ThemeSwitch';
import { PublicQuizSection } from './PublicQuizzes';

const NOT_FOUND =
  'Không tìm thấy phòng với mã này. Kiểm tra lại mã trên màn hình giáo viên.';
const SHORT = 'Mã PIN gồm đúng 6 số. Nhập thêm cho đủ rồi bấm Vào phòng.';
const FRIENDS = [
  'Lê Thu Trang',
  'Phạm Quang Huy',
  'Vũ Mai Linh',
  'Minh Anh',
  'Đỗ Đức Mạnh',
  'Hoàng Lan Chi',
];

/** C-01 Trang vào: ô PIN 6 số rất lớn; mobile 360 và web 1280 trong cùng một trang. */
export function Landing() {
  const mobile = useIsMobile();
  const nav = useNavigate();
  const me = useMe();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(false);
  const [checking, setChecking] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (checking) return;
    if (pin.length !== 6) {
      setError(SHORT);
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
          ? NOT_FOUND
          : errorMessage(err, 'Chưa kiểm tra được mã PIN. Thử lại.'),
      );
      input.current?.focus();
      return;
    }
    setChecking(false);
    setError('');
    nav(P.joinRoom(pin));
  };

  const h = mobile ? 56 : 76;
  const boxes = (
    <div style={{ position: 'relative' }}>
      <div
        style={{ display: 'flex', gap: mobile ? 8 : 10 }}
        role="group"
        aria-label="Mã PIN 6 số"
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
        aria-label="Mã PIN"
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
        {error ||
          (mobile
            ? 'Mã 6 số trên màn hình của giáo viên.'
            : 'Mã 6 số hiện trên màn chiếu của giáo viên.')}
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
            Vào phòng
          </span>
          <ThemeSwitch compact />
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
            <span className="h2" style={{ color: 'var(--primary)' }}>
              Aquora
            </span>
            <span className="sm muted">Quiz cho lớp học</span>
          </div>
          <div className="field">
            <span className="label">Mã PIN</span>
            {boxes}
            {hint}
          </div>
          <Button type="submit" full disabled={checking}>
            Vào phòng
          </Button>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '8px 0',
            }}
          >
            <span style={{ flex: 1, height: 2, background: 'var(--border)' }} />
            <span className="sm muted">
              {me ? 'Đã đăng nhập?' : 'Có tài khoản?'}
            </span>
            <span style={{ flex: 1, height: 2, background: 'var(--border)' }} />
          </div>
          {me ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <WorkspaceLinks full />
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 12 }}>
              <Button to={P.login()} variant="secondary" className="flex-1">
                Đăng nhập
              </Button>
              <Button to={P.register} variant="secondary" className="flex-1">
                Đăng ký
              </Button>
            </div>
          )}
          <p
            className="cap muted"
            style={{ marginTop: 'auto', textAlign: 'center' }}
          >
            Khách vào phòng không cần tài khoản.
          </p>
        </form>
        <div style={{ padding: '8px 16px 32px' }}>
          <PublicQuizSection limit={4} />
        </div>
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
        }}
      >
        <LogoMark />
        <span className="h2">Aquora</span>
        <span style={{ flex: 1 }} />
        <ThemeSwitch compact />
        {me ? (
          <WorkspaceLinks />
        ) : (
          <>
            <Button to={P.login()} variant="ghost">
              Đăng nhập
            </Button>
            <Button to={P.register} variant="secondary">
              Đăng ký
            </Button>
          </>
        )}
      </header>
      <main
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 28,
          padding: '48px 24px',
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
          <h1 className="display">Vào phòng</h1>
          <p
            className="muted"
            style={{ fontSize: 18, lineHeight: '28px', fontWeight: 600 }}
          >
            Nhập mã PIN do giáo viên chia sẻ, hoặc quét mã QR trên màn chiếu.
          </p>
        </div>
        <form
          onSubmit={(e) => void submit(e)}
          className="card"
          style={{
            width: '100%',
            maxWidth: 560,
            padding: 32,
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
          }}
        >
          <div className="field" style={{ gap: 12 }}>
            <span className="label">Mã PIN</span>
            {boxes}
            {hint}
          </div>
          <Button type="submit" full size="lg" disabled={checking}>
            Vào phòng
          </Button>
          <p className="sm muted" style={{ textAlign: 'center' }}>
            Khách vào phòng không cần tài khoản. Bước tiếp theo bạn đặt tên và
            chọn nhân vật.
          </p>
        </form>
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
      </main>
      <div style={{ padding: '0 48px 48px' }}>
        <PublicQuizSection />
      </div>
      {!me && (
        <footer style={{ padding: '16px 48px 24px', textAlign: 'center' }}>
          <p className="sm muted">
            Là giáo viên? <Link to={P.login()}>Đăng nhập</Link> để soạn quiz và
            tổ chức phòng.
          </p>
        </footer>
      )}
    </div>
  );
}
