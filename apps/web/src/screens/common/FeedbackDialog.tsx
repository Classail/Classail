'use client';

import { useEffect, useId, useRef, useState } from 'react';
import {
  Button,
  Dialog,
  Notice,
  TextArea,
  TextField,
  toast,
} from '@classail/ui';
import { tr, useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { gFeedback } from '../../lib/i18n/messages/g-feedback';
import { pageTitles } from '../../lib/i18n/messages/page-titles';
import { routePattern, routeTitleKey } from '../../lib/pageTitle';
import {
  FEEDBACK_MAX_LENGTH,
  closeFeedback,
  failedMail,
  sendFeedback,
  useFeedbackDialog,
  type FeedbackContext,
  type FeedbackKind,
} from '../../lib/feedback';
import { SUPPORT_EMAIL } from '../../lib/support';
import { useIsMobile } from '../../lib/useIsMobile';
import styles from './feedback.module.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const KINDS: FeedbackKind[] = ['bug', 'idea'];

/** Hộp Góp ý, báo lỗi, gắn một lần ở Providers; mở bằng `openFeedback()` từ menu, trang Trợ giúp. Khách cũng gửi được. */
export function FeedbackDialog() {
  const opening = useFeedbackDialog((s) => s.opening);
  if (!opening) return null;
  return <FeedbackModal kind={opening.kind} context={opening.context} />;
}

function FeedbackModal({
  kind: initialKind,
  context,
}: {
  kind: FeedbackKind;
  context: FeedbackContext;
}) {
  const t = useT(gFeedback);
  const phone = useIsMobile(768);
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState(initialKind);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<{ message?: true; email?: true }>({});
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle');
  const sending = state === 'sending';

  // Bấm gửi mà còn thiếu: đưa con trỏ tới ô sai đầu tiên. Theo lần bấm, không theo `errors`: đang sửa ô này mà con
  // trỏ nhảy sang ô kia thì không gõ tiếp được.
  const [rejected, setRejected] = useState(0);
  useEffect(() => {
    if (rejected)
      form.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
  }, [rejected]);

  // Nút bị khoá lúc đang gửi làm mất con trỏ bàn phím: gửi không được thì đưa về nút Gửi lại.
  useEffect(() => {
    if (state === 'failed' && document.activeElement === document.body)
      Array.from(form.current?.elements ?? [])
        .find((el): el is HTMLButtonElement => el.matches('[type="submit"]'))
        ?.focus();
  }, [state]);

  const submit = async () => {
    if (sending) return;
    const text = message.trim();
    const replyTo = email.trim();
    const missing = !text;
    const badEmail = replyTo !== '' && !EMAIL_RE.test(replyTo);
    setErrors({
      ...(missing ? { message: true } : {}),
      ...(badEmail ? { email: true } : {}),
    });
    if (missing || badEmail) {
      setRejected((n) => n + 1);
      return;
    }
    setState('sending');
    try {
      await sendFeedback({ kind, message: text, email: replyTo, context });
      closeFeedback();
      toast(tr(gFeedback, `${kind}.sent`));
    } catch {
      setState('failed');
    }
  };

  const mail = failedMail(message.trim(), context);
  const copyForMail = async () => {
    if (!mail.paste) return;
    try {
      await navigator.clipboard.writeText(message.trim());
      toast(tr(gFeedback, 'copied'));
    } catch {
      toast(tr(gFeedback, 'copyFailed'), 'danger');
    }
  };

  return (
    <Dialog
      title={t('title')}
      width={520}
      pinned
      // Đang gửi thì chưa cho đóng: đóng lúc này, gửi không được là mất nội dung mà không ai báo.
      onClose={() => {
        if (!sending) closeFeedback();
      }}
      actions={
        <>
          {state === 'failed' && (
            <div className="dlg-note" role="alert">
              <Notice tone="danger" title={t('failedTitle')}>
                {t('failed')}
                {SUPPORT_EMAIL && (
                  <>
                    {t('failedOr')}{' '}
                    <a
                      className={styles.mail}
                      href={mail.href}
                      onClick={() => void copyForMail()}
                    >
                      {t('failedEmail')}
                    </a>
                  </>
                )}
                .
              </Notice>
            </div>
          )}
          {!phone && (
            <Button variant="ghost" disabled={sending} onClick={closeFeedback}>
              {t('cancel')}
            </Button>
          )}
          <Button type="submit" form={formId} disabled={sending}>
            {sending
              ? t('sending')
              : state === 'failed'
                ? t('retry')
                : t(`${kind}.send`)}
          </Button>
        </>
      }
    >
      <form
        ref={form}
        id={formId}
        noValidate
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset className="option-card-field">
          <legend className="label">{t('kind')}</legend>
          <div className={`option-card-list ${styles.kinds}`}>
            {KINDS.map((k) => (
              <label key={k} className={`option-card ${styles.kind}`}>
                <input
                  type="radio"
                  name={`${formId}-kind`}
                  checked={kind === k}
                  onChange={() => setKind(k)}
                />
                {t(`${k}.name`)}
              </label>
            ))}
          </div>
        </fieldset>
        <TextArea
          label={t(`${kind}.label`)}
          hint={t(`${kind}.hint`)}
          error={errors.message && t('messageRequired')}
          value={message}
          maxLength={FEEDBACK_MAX_LENGTH}
          counter
          readOnly={sending}
          onChange={(e) => {
            setMessage(e.target.value);
            setErrors((x) => (x.message ? { email: x.email } : x));
          }}
        />
        <TextField
          label={t('email')}
          type="email"
          autoComplete="email"
          error={errors.email && t('emailInvalid')}
          value={email}
          maxLength={254}
          disabled={sending}
          onChange={(e) => {
            setEmail(e.target.value);
            setErrors((x) => (x.email ? { message: x.message } : x));
          }}
        />
        <Attached context={context} />
      </form>
    </Dialog>
  );
}

/** Đúng những gì được gửi kèm (lib/feedback.ts `sendFeedback`); thêm trường gửi đi thì thêm dòng ở đây. */
function Attached({ context }: { context: FeedbackContext }) {
  const t = useT(gFeedback);
  const tShell = useT(aShell);
  const tPage = useT(pageTitles);
  const page =
    context.path === '/'
      ? tShell('publicNav.home')
      : routePattern(context.path)
        ? tPage(routeTitleKey(context.path))
        : t('otherPage');
  return (
    <div className={styles.attached}>
      <span className="label">{t('attached')}</span>
      {context.group && (
        <span className="hint">{t('group', { name: context.group })}</span>
      )}
      <span className="hint">
        {t('page', { name: page, path: context.path })}
      </span>
      <span className="hint">
        {t('device', {
          version: context.version,
          browser: context.browser ?? t('otherBrowser'),
          os: context.os ?? t('otherOs'),
          width: context.width,
          height: context.height,
        })}
      </span>
      <span className={`hint ${styles.own}`}>{t('notAttached')}</span>
    </div>
  );
}
