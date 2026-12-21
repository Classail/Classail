'use client';

import { useState } from 'react';
import { useNavigate, useParams } from '@classail/web-core/router';
import { TriangleAlert } from 'lucide-react';
import { LearnerShell, LogoMark } from '../../shells';
import {
  Button,
  EmptyState,
  ErrorState,
  Notice,
  Skel,
  TextField,
  toast,
} from '@classail/ui';
import { useCaptcha } from '@classail/ui/turnstile';
import type {
  ActivateRequest,
  ActivationView,
  InvitationView,
  ResendActivationResponse,
} from '@classail/contracts';
import { RATE_LIMITS } from '@classail/contracts';
import {
  api,
  errorMessage,
  fieldErrors,
  isApiError,
} from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import {
  isSupabaseConfigured,
  signInWithPassword,
} from '@classail/web-core/supabase';
import { useSession } from '@classail/web-core/session';
import { P } from '../../routes';
import { useT } from '@classail/web-core/i18n';
import { cAdmin } from '@/lib/i18n/messages/c-admin';

type DurationUnit = 'day' | 'hour' | 'minute' | 'second';

/** Hiển thị thời lượng giới hạn theo các đơn vị lớn nhất; nhận giây từ hợp đồng API. */
function formatDuration(
  seconds: number,
  formatUnit: (unit: DurationUnit, count: number) => string,
): string {
  let remaining = Math.max(1, Math.ceil(seconds));
  const units = [
    { seconds: 86_400, unit: 'day' },
    { seconds: 3_600, unit: 'hour' },
    { seconds: 60, unit: 'minute' },
    { seconds: 1, unit: 'second' },
  ] as const;
  const parts: string[] = [];

  for (const unit of units) {
    const count = Math.floor(remaining / unit.seconds);
    if (count === 0) continue;
    remaining -= count * unit.seconds;
    parts.push(formatUnit(unit.unit, count));
    if (parts.length === 2) break;
  }

  return parts.join(' ');
}

/** I-02 Kích hoạt tài khoản (TH2): email cố định, đặt tên hiển thị và mật khẩu, rồi sang I-01 hoặc vào lớp. Route mở. */
export function ActivatePage() {
  const { token = '' } = useParams();
  const nav = useNavigate();
  const t = useT(cAdmin);
  const formatDurationLabel = (seconds: number) =>
    formatDuration(seconds, (unit, count) => {
      switch (unit) {
        case 'day':
          return t('activate.duration.day', { count });
        case 'hour':
          return t('activate.duration.hour', { count });
        case 'minute':
          return t('activate.duration.minute', { count });
        case 'second':
          return t('activate.duration.second', { count });
      }
    });
  const load = useSession((s) => s.load);
  const q = useApiQuery(
    ['activation', token],
    () =>
      api<ActivationView>(`/activations/${encodeURIComponent(token)}`, {
        auth: false,
      }),
    { enabled: !!token },
  );
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; password?: string }>(
    {},
  );

  // Trạng thái gửi lại email kích hoạt (F12)
  const [resendEmail, setResendEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendDone, setResendDone] = useState(false);
  const [resendError, setResendError] = useState('');
  const [resendSuccess, setResendSuccess] = useState('');

  const activation = q.data;
  // Liên kết không tồn tại hoặc đã dùng (INVITATION_NOT_FOUND) cũng coi như hết hiệu lực.
  const invalid =
    q.state === 'error' && isApiError(q.error, 'INVITATION_NOT_FOUND');
  const expired = invalid || (!!activation && activation.expired);

  const handleResend = async () => {
    const targetEmail = (activation?.email ?? resendEmail).trim();
    if (!targetEmail) {
      setResendError(t('activate.emailRequired'));
      return;
    }
    setResending(true);
    setResendError('');
    setResendSuccess('');
    try {
      if (token && !invalid) {
        await api<ResendActivationResponse>(
          `/activations/${encodeURIComponent(token)}/resend`,
          { method: 'POST', auth: false },
        );
      } else {
        await api<ResendActivationResponse>('/activations/resend', {
          method: 'POST',
          body: { email: targetEmail },
          auth: false,
        });
      }
      setResendDone(true);
      setResendSuccess(t('activate.resentText'));
      toast(t('activate.resentToast'));
    } catch (err) {
      if (isApiError(err, 'RATE_LIMITED')) {
        const values = {
          limit: RATE_LIMITS.resendEmail.limit,
          window: formatDurationLabel(RATE_LIMITS.resendEmail.windowSeconds),
        };
        setResendError(
          err.retryAfter && err.retryAfter > 0
            ? t('activate.rateLimitedWait', {
                ...values,
                wait: formatDurationLabel(err.retryAfter),
              })
            : t('activate.rateLimited', values),
        );
      } else if (isApiError(err, 'INVITATION_ALREADY_ANSWERED')) {
        setResendError(t('activate.alreadyActive'));
      } else if (isApiError(err, 'INVITATION_NOT_FOUND')) {
        setResendError(t('activate.notFound'));
      } else {
        setResendError(errorMessage(err, t('activate.resendFailed')));
      }
    } finally {
      setResending(false);
    }
  };

  const captcha = useCaptcha();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activation || saving) return;
    const next: typeof errors = {};
    if (!name.trim()) next.name = t('activate.nameRequired');
    if (password.length < 8) next.password = t('activate.passwordShort');
    setErrors(next);
    if (next.name || next.password) return;
    const body: ActivateRequest = { name: name.trim(), password };
    setSaving(true);
    try {
      const inv = await api<InvitationView>(
        `/activations/${encodeURIComponent(token)}`,
        { method: 'POST', body, auth: false },
      );
      // Điều hướng theo trạng thái dòng sau kích hoạt (SCRUM-294): đã JOINED (sinh viên do giảng viên nhập qua lớp,
      // RB-56) vào thẳng trang chủ người học; còn PENDING (quản trị viên mời, BR-ORG-04, RB-33) sang I-01 để người
      // nhận chấp nhận hay từ chối.
      const next =
        inv.status === 'JOINED' ? P.learnerHome : P.invitation(inv.memberId);

      // Tự đăng nhập bằng mật khẩu vừa đặt. Supabase bật CAPTCHA thì đăng nhập phải kèm token Turnstile
      // (SCRUM-384). Chưa có token hoặc đăng nhập bị từ chối: tài khoản vẫn đã kích hoạt, nên báo rồi sang trang
      // đăng nhập, đăng nhập xong về đúng trang `next`, thay vì để guard đẩy sang đăng nhập không lời giải thích.
      if (isSupabaseConfigured()) {
        let signedIn = false;
        if (captcha.ready) {
          try {
            await signInWithPassword(activation.email, password, captcha.token);
            await load();
            signedIn = true;
          } catch {
            captcha.reset();
          }
        }
        if (!signedIn) {
          toast(t('activate.activatedSignIn'));
          nav(P.login(next), { replace: true });
          return;
        }
      }
      toast(t('activate.activated'));
      nav(next, { replace: true });
    } catch (err) {
      if (isApiError(err, 'ACTIVATION_EXPIRED', 'INVITATION_NOT_FOUND'))
        q.retry();
      else if (isApiError(err, 'VALIDATION_FAILED')) {
        const f = fieldErrors(err);
        setErrors({
          name: f.name,
          password: f.password ?? (f.name ? undefined : errorMessage(err)),
        });
      } else
        setErrors({
          password: errorMessage(err, t('activate.activateFailed')),
        });
    } finally {
      setSaving(false);
    }
  };

  let body: React.ReactNode;
  let footer: React.ReactNode;
  if (q.state === 'loading') {
    body = (
      <div
        aria-busy="true"
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <Skel w="50%" />
        <Skel />
        <Skel w="80%" />
      </div>
    );
  } else if (expired) {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <EmptyState
          icon={TriangleAlert}
          title={
            invalid ? t('activate.invalidTitle') : t('activate.expiredTitle')
          }
          text={
            invalid
              ? t('activate.invalidText')
              : activation
                ? t('activate.expiredTextFor', { email: activation.email })
                : t('activate.expiredText')
          }
        />

        {resendDone && (
          <Notice tone="success" title={t('activate.sentTitle')}>
            {resendSuccess}
          </Notice>
        )}

        {resendError && (
          <Notice tone="danger" title={t('activate.resendErrorTitle')}>
            {resendError}
          </Notice>
        )}

        {invalid && !resendDone && (
          <TextField
            label={t('activate.yourEmail')}
            placeholder={t('activate.emailPlaceholder')}
            type="email"
            value={resendEmail}
            onChange={(e) => setResendEmail(e.target.value)}
          />
        )}

        {!resendDone && (
          <Button
            full
            variant="primary"
            onClick={() => void handleResend()}
            disabled={resending}
          >
            {resending ? t('activate.sending') : t('activate.resend')}
          </Button>
        )}
      </div>
    );
    footer = (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          width: '100%',
        }}
      >
        <Button full variant="secondary" to={P.login()}>
          {t('activate.toLogin')}
        </Button>
        <Button full variant="ghost" to={P.enter}>
          {t('activate.toHome')}
        </Button>
      </div>
    );
  } else if (q.state === 'error' || !activation) {
    body = (
      <ErrorState bare onRetry={q.retry} title={t('activate.loadFailed')} />
    );
  } else {
    body = (
      <form
        id="activate-form"
        onSubmit={(e) => void submit(e)}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <TextField label="Email" readOnly value={activation.email} />
        <TextField
          label={t('activate.displayName')}
          placeholder={t('activate.displayNamePlaceholder')}
          value={name}
          error={errors.name}
          autoComplete="name"
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label={t('activate.password')}
          type="password"
          value={password}
          error={errors.password}
          hint={t('activate.passwordHint')}
          autoComplete="new-password"
          onChange={(e) => setPassword(e.target.value)}
        />
        <p className="cap muted">{t('activate.afterNote')}</p>
        {captcha.widget}
      </form>
    );
    footer = (
      <Button full type="submit" form="activate-form" disabled={saving}>
        {t('activate.submit')}
      </Button>
    );
  }

  return (
    <LearnerShell
      role="invite"
      sidebar={false}
      menu={false}
      noBell
      title={t('activate.title')}
      footer={footer}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <LogoMark wordmark />
      </div>
      {!expired && q.state === 'ready' && (
        <>
          <h1 className="h3">{t('activate.heading')}</h1>
          <p className="sm muted">
            {t('activate.intro', {
              org: activation?.orgName ?? t('activate.orgFallback'),
            })}
          </p>
        </>
      )}
      {body}
    </LearnerShell>
  );
}
