'use client';

import { Link2, Lock, QrCode, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { ClassDetail, RotateCodeResponse } from '@classail/contracts';
import { Button, Dialog, Ic, QrCard, toast } from '@classail/ui';
import { api } from '@classail/web-core/api';
import { common, tr, useT } from '@classail/web-core/i18n';
import { eClass } from '../../lib/i18n/messages/e-class';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { BASE_URL, P } from '../../routes';
import { useAction } from './useAction';

const joinLink = (cls: ClassDetail) => `${BASE_URL}${P.joinClass(cls.code)}`;
const copyLink = (cls: ClassDetail) => {
  void navigator.clipboard?.writeText(joinLink(cls));
  toast(tr(eClass, 'detail.linkCopied'));
};

/** Mã tham gia của nhóm (NH-09, RB-22): sao chép link, chiếu QR, đổi mã. */
export function JoinCode({
  cls,
  onChange,
  onFail,
  onShowQr,
  canRotate = true,
}: {
  cls: ClassDetail;
  onChange: (next: Partial<ClassDetail>) => void;
  onFail: () => void;
  onShowQr: () => void;
  /** Bảng tin chỉ đưa mã; đổi mã ở tab Thành viên. */
  canRotate?: boolean;
}) {
  const t = useT(eGroups);
  const tk = useT(eClass);
  const tc = useT(common);
  const [confirming, setConfirming] = useState(false);
  const { busy, run } = useAction(onFail);
  const rotate = () =>
    void run(async () => {
      const { code } = await api<RotateCodeResponse>(
        `/classes/${cls.id}/rotate-code`,
        { method: 'POST' },
      );
      onChange({ code });
      setConfirming(false);
      toast(tk('detail.rotate.done', { code }));
    }, tk('detail.rotate.failed'));
  // Nhóm bị ẩn: máy chủ từ chối mã (RB-148), nên không đưa mã để gửi đi.
  if (cls.hiddenAt)
    return (
      <section aria-labelledby="group-code">
        <h2 id="group-code" className="h3">
          {tk('detail.code.label')}
        </h2>
        <p className="gtools md">
          <Ic i={Lock} size={18} />
          {t('hidden.code')}
        </p>
        <p className="sm muted">{t('hidden.codeText')}</p>
      </section>
    );
  return (
    <section aria-labelledby="group-code">
      <h2 id="group-code" className="h3">
        {tk('detail.code.label')}
      </h2>
      <div className="num join-code">{cls.code}</div>
      <p className="sm muted">{t('memberList.codeHint')}</p>
      <div className="gtools">
        <Button
          size="sm"
          variant="secondary"
          icon={Link2}
          onClick={() => copyLink(cls)}
        >
          {tk('detail.code.copyLink')}
        </Button>
        <Button size="sm" variant="secondary" icon={QrCode} onClick={onShowQr}>
          {tk('detail.code.showQr')}
        </Button>
        {canRotate && (
          <Button
            size="sm"
            variant="ghost"
            icon={RefreshCw}
            onClick={() => setConfirming(true)}
          >
            {tk('detail.code.rotate')}
          </Button>
        )}
      </div>
      {confirming && (
        <Dialog
          title={tk('detail.rotate.title')}
          onClose={() => setConfirming(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                {tc('action.cancel')}
              </Button>
              <Button disabled={busy} onClick={rotate}>
                {tk('detail.code.rotate')}
              </Button>
            </>
          }
        >
          {tk('detail.rotate.text')}
        </Dialog>
      )}
    </section>
  );
}

/** Mã QR cỡ lớn để chiếu lên màn lớp. */
export function JoinQrDialog({
  cls,
  onClose,
}: {
  cls: ClassDetail;
  onClose: () => void;
}) {
  const tk = useT(eClass);
  const tc = useT(common);
  return (
    <Dialog
      title={tk('detail.qr.title')}
      blur
      width={520}
      onClose={onClose}
      actions={
        <>
          <Button
            variant="secondary"
            icon={Link2}
            onClick={() => copyLink(cls)}
          >
            {tk('detail.code.copyLink')}
          </Button>
          <Button onClick={onClose}>{tc('action.close')}</Button>
        </>
      }
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 16,
          textAlign: 'center',
        }}
      >
        <p className="sm muted" style={{ marginTop: -8 }}>
          {cls.name}
        </p>
        <QrCard
          value={joinLink(cls)}
          size={220}
          label={tk('detail.qr.label', { name: cls.name })}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="label muted">{tk('detail.qr.orEnter')}</span>
          <span className="num join-code">{cls.code}</span>
        </div>
        <p className="sm muted" style={{ maxWidth: 380 }}>
          {tk('detail.qr.help')}
        </p>
      </div>
    </Dialog>
  );
}
