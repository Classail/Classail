'use client';

import { useState } from 'react';
import { Clock } from 'lucide-react';
import {
  CLASS_JOIN_MESSAGE_MAX_LENGTH,
  type ClassViewerState,
  type PublicClassSummary,
} from '@classail/contracts';
import { Button, Dialog, Ic, TextArea, toast } from '@classail/ui';
import { isAdminAccount, useMe } from '@classail/web-core/session';
import { useNavigate } from '@classail/web-core/router';
import { common, useT } from '@classail/web-core/i18n';
import { eCommunity } from '../../lib/i18n/messages/e-community';
import { refreshPlan } from '../../lib/plan';
import { useIsMobile } from '../../lib/useIsMobile';
import { P } from '../../routes';
import { useAction } from '../groups/useAction';
import { dayClock } from '../teacher/format';
import { cancelJoin, joinGroup } from './data';

type Group = Pick<PublicClassSummary, 'id' | 'name' | 'privacy' | 'viewer'>;

/** Nhãn đang chờ duyệt, có biểu tượng đồng hồ. */
function PendingChip() {
  const t = useT(eCommunity);
  return (
    <span className="badge tone-warning">
      <Ic i={Clock} size={14} />
      {t('join.pending')}
    </span>
  );
}

/**
 * Việc người xem làm được với nhóm (RB-144): Tham gia, Xin vào, đang chờ, vừa bị từ chối, hoặc mở nhóm mình đã ở trong.
 * Khách đăng nhập rồi quay lại trang giới thiệu của nhóm; tài khoản quản trị tổ chức không vào nhóm (RB-43). `page`:
 * nút lớn ở trang giới thiệu, kèm Huỷ yêu cầu; không có thì là nút trên thẻ.
 */
export function JoinAction({
  group,
  onChange,
  onFail,
  page = false,
  as,
}: {
  group: Group;
  onChange: (viewer: ClassViewerState) => void;
  /** Tải lại khi thao tác lỗi, ví dụ nhóm vừa đổi loại hay bị ẩn. */
  onFail: () => void;
  page?: boolean;
  /** Chữ riêng của nút, ví dụ ở một bài trên bảng tin. */
  as?: string;
}) {
  const me = useMe();
  const nav = useNavigate();
  const phone = useIsMobile(768);
  const t = useT(eCommunity);
  const tc = useT(common);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState('');
  const { busy, run } = useAction(() => {
    setAsking(false);
    onFail();
  });
  const { viewer } = group;
  const look = page
    ? ({ size: 'md', variant: 'primary' } as const)
    : ({ size: 'sm', variant: 'secondary' } as const);

  if (isAdminAccount(me)) return null;
  if (viewer.role)
    return (
      <Button
        size={look.size}
        variant={page ? 'primary' : 'ghost'}
        to={P.group(group.id)}
        aria-label={t('join.of', { action: t('join.open'), name: group.name })}
      >
        {t('join.open')}
      </Button>
    );
  if (viewer.pendingSince)
    return (
      <>
        {/* Trang giới thiệu trên điện thoại đã có dòng "Đã gửi yêu cầu" ngay dưới. */}
        {!(page && phone) && <PendingChip />}
        {page && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await cancelJoin(group.id);
                onChange({ ...viewer, pendingSince: null });
                toast(t('join.cancelled'));
              }, t('join.cancelFailed'))
            }
          >
            {t('join.cancel')}
          </Button>
        )}
      </>
    );
  if (viewer.retryAt && Date.parse(viewer.retryAt) > Date.now())
    return (
      <span className="sm muted">
        {t('join.retryAt', { time: dayClock(Date.parse(viewer.retryAt)) })}
      </span>
    );

  const ask = group.privacy === 'PRIVATE';
  const label =
    as ??
    t(
      ask
        ? page
          ? 'join.askFull'
          : 'join.askShort'
        : page
          ? 'join.full'
          : 'join.short',
    );
  const name = t('join.of', { action: label, name: group.name });
  if (!me)
    return (
      <Button
        {...look}
        to={P.login(P.communityGroup(group.id))}
        aria-label={name}
      >
        {label}
      </Button>
    );

  const join = () =>
    void run(async () => {
      const done = await joinGroup(group.id, message.trim() || undefined);
      setAsking(false);
      if (done.outcome === 'JOINED') {
        void refreshPlan();
        toast(t('join.joined', { name: group.name }));
        nav(P.group(group.id));
        return;
      }
      onChange(done.viewer);
      toast(t('join.sent'));
    }, t('join.failed'));
  return (
    <>
      <Button
        {...look}
        aria-label={name}
        disabled={busy}
        onClick={() => (ask ? setAsking(true) : join())}
      >
        {label}
      </Button>
      {asking && (
        <Dialog
          title={t('join.dialogTitle', { name: group.name })}
          onClose={() => setAsking(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setAsking(false)}>
                {tc('action.cancel')}
              </Button>
              <Button disabled={busy} onClick={join}>
                {t('join.send')}
              </Button>
            </>
          }
        >
          <p className="sm muted" style={{ marginBottom: 12 }}>
            {t('join.dialogText')}
          </p>
          <TextArea
            label={t('join.message')}
            hint={t('join.messageHint')}
            value={message}
            maxLength={CLASS_JOIN_MESSAGE_MAX_LENGTH}
            counter
            rows={3}
            onChange={(e) => setMessage(e.target.value)}
          />
        </Dialog>
      )}
    </>
  );
}
