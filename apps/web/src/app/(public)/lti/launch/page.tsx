'use client';

// Mở Classail từ LMS qua LTI 1.3 (F95, ADR-0013). API chuyển tới /lti/launch#t=<vé> sau khi kiểm id_token; trang này
// đổi vé rồi mở bài. Có Supabase: vé đổi được token_hash, gọi verifyOtp để có phiên thật. Máy dev không Supabase
// (Moodle Docker): vé đổi được id tài khoản cho chế độ AUTH_DEV_BYPASS.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from '@classail/web-core/router';
import {
  api,
  ApiError,
  devBypassEnabled,
  errorMessage,
  setDevAccountId,
} from '@classail/web-core/api';
import { useSession } from '@classail/web-core/session';
import { getSupabase } from '@classail/web-core/supabase';
import { useT } from '@classail/web-core/i18n';
import type { LtiTicketResult } from '@classail/contracts';
import { gLti } from '@/lib/i18n/messages/g-lti';

export default function LtiLaunchPage() {
  const nav = useNavigate();
  const t = useT(gLti);
  const [error, setError] = useState('');
  const [platform, setPlatform] = useState('');
  // Vé dùng một lần: effect chạy hai lần (React Strict Mode khi dev) cũng chỉ đổi vé một lần.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const ticket = new URLSearchParams(window.location.hash.slice(1)).get('t');
    // Bỏ vé khỏi thanh địa chỉ và lịch sử: vé chỉ dùng một lần.
    window.history.replaceState(null, '', '/lti/launch');
    if (!ticket) {
      setError(t('launch.noTicket'));
      return;
    }
    (async () => {
      try {
        const r = await api<LtiTicketResult>('/lti/tickets/redeem', {
          method: 'POST',
          body: { ticket },
          auth: false,
        });
        setPlatform(r.platformName);
        // Thay phiên đang có (nếu có) bằng tài khoản LMS vừa mở.
        if (r.tokenHash) {
          const sb = getSupabase();
          if (!sb) throw new Error(t('launch.needSupabase'));
          setDevAccountId(null);
          const { data, error } = await sb.auth.verifyOtp({
            token_hash: r.tokenHash,
            type: 'email',
          });
          if (error || !data.session)
            throw new Error(t('launch.sessionFailed'));
        } else if (r.accountId) {
          if (!devBypassEnabled()) throw new Error(t('launch.needDevBypass'));
          setDevAccountId(r.accountId);
        } else throw new Error(t('launch.sessionFailed'));
        const session = useSession.getState();
        session.setMode(r.mode);
        const me = await session.load();
        if (!me) throw new Error(t('launch.loadFailed'));
        nav(r.path, { replace: true });
      } catch (e) {
        // Lỗi API: câu của máy chủ; lỗi của trang (Error thường): câu trong gLti.
        setError(
          e instanceof ApiError
            ? errorMessage(e)
            : errorMessage(e, (e as Error).message),
        );
      }
    })();
  }, [nav, t]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 p-6">
      <h1 className="text-lg font-semibold">
        {error
          ? t('launch.failed')
          : platform
            ? t('launch.openingFrom', { platform })
            : t('launch.opening')}
      </h1>
      {error && <p className="text-muted-fg">{error}</p>}
    </main>
  );
}
