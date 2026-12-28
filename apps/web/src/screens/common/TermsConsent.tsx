'use client';

import { useEffect, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import {
  LEGAL_TERMS_EFFECTIVE_DATE,
  LEGAL_TERMS_VERSION,
} from '@classail/contracts';
import { BrandLockup, Button } from '@classail/ui';
import { api, errorMessage } from '@classail/web-core/api';
import { localeTag, useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { useNavigate } from '@classail/web-core/router';
import { useMe, useSession } from '@classail/web-core/session';
import { gPrivacy } from '@/lib/i18n/messages/g-privacy';
import { P } from '@/routes';
import { usePrivacyText, useTermsText, type LegalText } from './legalTexts';
import styles from './consent.module.css';

/** Còn cách cuối văn bản không quá mức này thì coi là đã cuộn hết (trình duyệt làm tròn khi phóng to trang). */
const END_TOLERANCE_PX = 8;

/**
 * Đã cuộn tới cuối khung hay chưa; đã tới thì giữ `true` dù cuộn ngược lên. Màn đủ cao để thấy hết văn bản thì `true`
 * ngay, nên kiểm lại cả khi khung hay nội dung đổi cỡ (xoay máy, phóng to, tải xong font).
 */
function useReachedEnd() {
  const ref = useRef<HTMLDivElement>(null);
  const [reached, setReached] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || reached) return;
    const check = () => {
      if (
        el.clientHeight > 0 &&
        el.scrollHeight - el.scrollTop - el.clientHeight <= END_TOLERANCE_PX
      )
        setReached(true);
    };
    check();
    el.addEventListener('scroll', check, { passive: true });
    const sizes =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    sizes?.observe(el);
    if (el.firstElementChild) sizes?.observe(el.firstElementChild);
    return () => {
      el.removeEventListener('scroll', check);
      sizes?.disconnect();
    };
  }, [reached]);
  return { ref, reached };
}

/**
 * C-09 Đồng ý điều khoản (RB-62; chốt 28/12/2026): toàn văn Điều khoản và Chính sách nằm ngay ở đây, không phải mở trang
 * khác rồi quay lại. Nút đồng ý bị khoá tới khi cuộn hết văn bản. Người chưa muốn đồng ý có nút Đăng xuất.
 */
export function TermsConsent() {
  const me = useMe();
  const load = useSession((s) => s.load);
  const signOut = useSession((s) => s.signOut);
  const nav = useNavigate();
  const t = useT(gPrivacy);
  const ts = useT(aShell);
  const terms = useTermsText();
  const privacy = usePrivacyText();
  const { ref, reached } = useReachedEnd();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const accept = async () => {
    setBusy(true);
    setError('');
    try {
      await api('/me/terms-acceptance', {
        method: 'POST',
        body: { termsVersion: LEGAL_TERMS_VERSION },
      });
      await load();
    } catch (e) {
      setError(errorMessage(e, t('consent.failed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`aq ${styles.screen}`}>
      <header className={styles.top}>
        <BrandLockup size={32} />
        <span className={`sm muted ${styles.email}`}>{me?.email}</span>
        <Button
          variant="quiet"
          size="sm"
          icon={LogOut}
          onClick={() =>
            void signOut('local').then(() => nav(P.login(), { replace: true }))
          }
        >
          {ts('menu.signOut')}
        </Button>
      </header>
      <main className={styles.main}>
        <div className={`${styles.column} ${styles.head}`}>
          <h1 className="h1">
            {t(
              me?.termsAcceptedVersion
                ? 'consent.updatedTitle'
                : 'consent.newTitle',
            )}
          </h1>
          <p className="muted">
            {t('consent.body', {
              version: LEGAL_TERMS_VERSION,
              date: new Date(
                `${LEGAL_TERMS_EFFECTIVE_DATE}T00:00:00`,
              ).toLocaleDateString(localeTag(), {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              }),
            })}
          </p>
        </div>
        {/* tabIndex: khung cuộn được bằng bàn phím (mũi tên, Page Down, End). */}
        <div
          ref={ref}
          className={styles.doc}
          role="region"
          aria-label={t('consent.docLabel')}
          tabIndex={0}
        >
          <div className={styles.column}>
            <Article text={terms} />
            <Article text={privacy} />
          </div>
        </div>
        <div className={styles.bar}>
          <div className={`${styles.column} ${styles.barIn}`}>
            {error ? (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            ) : (
              <p role="status">
                {t(reached ? 'consent.both' : 'consent.scrollFirst')}
              </p>
            )}
            <Button disabled={!reached || busy} onClick={() => void accept()}>
              {t('consent.accept')}
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}

function Article({ text }: { text: LegalText }) {
  return (
    <article className={styles.article}>
      <h2>{text.title}</h2>
      <p>{text.intro}</p>
      {text.sections.map((s) => (
        <section key={s.title}>
          <h3>{s.title}</h3>
          <p>{s.body}</p>
        </section>
      ))}
    </article>
  );
}
