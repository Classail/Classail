'use client';

import { useState } from 'react';
import type { AccountDeletionCheck, AccountExport } from '@classail/contracts';
import { api, errorMessage } from '@classail/web-core/api';
import { useSession } from '@classail/web-core/session';
import { Button, Card, TextField } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { gPrivacy } from '@/lib/i18n/messages/g-privacy';

export function AccountPrivacyControls({ email }: { email: string }) {
  const t = useT(gPrivacy);
  const signOut = useSession((s) => s.signOut);
  const [check, setCheck] = useState<AccountDeletionCheck | null>(null);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const download = async () => {
    setBusy(true);
    setMessage('');
    try {
      const data = await api<AccountExport>('/me/export');
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = 'classail-my-data.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setMessage(errorMessage(e, t('account.downloadFailed')));
    } finally {
      setBusy(false);
    }
  };
  const inspectDelete = async () => {
    setBusy(true);
    setMessage('');
    try {
      setCheck(await api<AccountDeletionCheck>('/me/deletion-check'));
    } catch (e) {
      setMessage(errorMessage(e, t('account.checkFailed')));
    } finally {
      setBusy(false);
    }
  };
  const removeAccount = async () => {
    setBusy(true);
    setMessage('');
    try {
      await api<void>('/me', {
        method: 'DELETE',
        body: { confirmEmail: confirm },
      });
      // Tài khoản đã xoá: thu hồi mọi phiên (mặc định `global`), không chỉ thiết bị này.
      await signOut();
    } catch (e) {
      setMessage(errorMessage(e, t('account.deleteFailed')));
      setCheck(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      <h2 className="h3">{t('account.title')}</h2>
      <p className="sm muted">{t('account.intro')}</p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void download()}
        >
          {t('account.download')}
        </Button>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => void inspectDelete()}
        >
          {t('account.check')}
        </Button>
      </div>
      {check && (
        <section style={{ display: 'grid', gap: 10 }}>
          <h3 className="md">
            {check.canDelete
              ? t('account.canDelete')
              : t('account.cannotDelete')}
          </h3>
          {check.blockers.map((b) => (
            <p className="sm" key={b}>
              {t(`account.blocker.${b}`)}
            </p>
          ))}
          {check.canDelete && (
            <>
              <p className="sm">{t('account.confirmIntro')}</p>
              <TextField
                label={t('account.email')}
                type="email"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              <Button
                variant="danger"
                disabled={
                  busy ||
                  confirm.toLocaleLowerCase() !== email.toLocaleLowerCase()
                }
                onClick={() => void removeAccount()}
              >
                {t('account.delete')}
              </Button>
            </>
          )}
        </section>
      )}
      {message && (
        <p role="alert" className="sm">
          {message}
        </p>
      )}
    </Card>
  );
}
