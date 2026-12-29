'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Check, Upload } from 'lucide-react';
import {
  AVATAR_PRESETS,
  type AvatarPreset,
  type AvatarView,
  type MeResponse,
  type UpdateAvatarRequest,
} from '@classail/contracts';
import { Button, Dialog, Ic, Notice, toast } from '@classail/ui';
import { api, errorMessage } from '@classail/web-core/api';
import { common, tr, useT } from '@classail/web-core/i18n';
import { useSession } from '@classail/web-core/session';
import {
  getPhotoProvider,
  type OAuthProvider,
} from '@classail/web-core/supabase';
import {
  AccountAvatar,
  MyAvatar,
  avatarPresetUrl,
} from '../../components/AccountAvatar';
import { GoogleMark, MicrosoftMark } from '../../components/ProviderMarks';
import { centerView, cropToFile, type CropView } from '../../lib/avatarCrop';
import { aAccount } from '../../lib/i18n/messages/a-account';
import { photo } from '../../lib/i18n/messages/photo';
import {
  openPhoto,
  PHOTO_ACCEPT,
  PHOTO_MAX_BYTES,
  photoErrorText,
  photoProblem,
  type OpenPhoto,
} from '../../lib/photo';
import { useIsMobile } from '../../lib/useIsMobile';
import { AvatarCropper } from './AvatarCropper';

/** Ảnh vừa chọn trong hộp, chưa lưu. */
type Draft =
  { choice: 'PRESET'; preset: AvatarPreset } | { choice: 'PROVIDER' | 'NONE' };

const MB = 1024 * 1024;
/** Đủ thời gian xem và chọn ảnh trong hộp trước khi URL ký hết hạn. */
const URL_MARGIN_MS = 5 * 60_000;

/** Google hay Microsoft, theo phiên Supabase; null khi nối cả hai hay chưa biết. */
function usePhotoProvider(me: MeResponse) {
  const [provider, setProvider] = useState<OAuthProvider | null>(null);
  const has = !!me.providerAvatar;
  useEffect(() => {
    if (!has) return;
    let active = true;
    void getPhotoProvider().then((p) => {
      if (active) setProvider(p);
    });
    return () => {
      active = false;
    };
  }, [has, me.id]);
  return provider ?? 'other';
}

/** Dòng Ảnh đại diện trong thẻ Hồ sơ ở Cài đặt, mục Tài khoản (BR-50): ảnh đang dùng và nút Đổi ảnh. */
export function AvatarSettings({ me }: { me: MeResponse }) {
  const t = useT(aAccount);
  const phone = useIsMobile(768);
  const provider = usePhotoProvider(me);
  const [open, setOpen] = useState(false);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <MyAvatar size={72} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p className="label">{t('avatar.label')}</p>
        <p className="hint">{currentText(me, provider)}</p>
      </div>
      <Button
        type="button"
        variant="secondary"
        size={phone ? 'sm' : 'md'}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {t('avatar.change')}
      </Button>
      {open && (
        <AvatarDialog
          me={me}
          provider={provider}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

/** Câu nói đang dùng ảnh nào; dịch lúc gọi (trong lúc vẽ). */
function currentText(me: MeResponse, provider: OAuthProvider | 'other') {
  const { avatar } = me;
  if (!avatar) return tr(aAccount, 'avatar.current.none');
  if (avatar.kind === 'PRESET')
    return tr(aAccount, 'avatar.current.preset', {
      name: tr(aAccount, `avatar.presets.${avatar.preset}`),
    });
  if (me.avatarChoice === 'UPLOAD')
    return tr(aAccount, 'avatar.current.upload');
  return tr(aAccount, `avatar.current.${provider}`);
}

/**
 * Hộp Đổi ảnh đại diện (AV-02…AV-06). Chọn ảnh có sẵn, dùng lại ảnh Google hay Microsoft, gỡ ảnh: chỉ xem trước, bấm
 * Lưu thay đổi mới áp dụng. Tải ảnh lên thì sang bước chỉnh khung, bấm Lưu ảnh là lưu ngay.
 */
export function AvatarDialog({
  me,
  provider,
  onClose,
}: {
  me: MeResponse;
  provider: OAuthProvider | 'other';
  onClose: () => void;
}) {
  const t = useT(aAccount);
  const tc = useT(common);
  const tp = useT(photo);
  const phone = useIsMobile(768);
  const group = useId();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [picked, setPicked] = useState<OpenPhoto | null>(null);
  const [view, setView] = useState<CropView>({ x: 0, y: 0, zoom: 1 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** Đang mở tệp vừa chọn: ảnh HEIC có thể mất vài giây. */
  const [opening, setOpening] = useState(false);
  /** Tăng khi đóng hộp hay chọn tệp khác: kết quả đọc tệp cũ thì bỏ. */
  const reading = useRef(0);

  useEffect(() => () => void reading.current++, []);
  // URL ký sống 1 giờ mà hồ sơ chỉ tải một lần khi mở trang: mở hộp lúc URL đã hay sắp hết hạn thì xin URL mới, nếu
  // không ảnh Google, Microsoft xem trước chỉ hiện chữ cái đầu.
  useEffect(() => {
    const { me: now, load } = useSession.getState();
    const images = [
      now?.providerAvatar,
      now?.avatar?.kind === 'IMAGE' ? now.avatar : null,
    ];
    const soon = Date.now() + URL_MARGIN_MS;
    if (images.some((i) => i && Date.parse(i.expiresAt) < soon)) void load();
  }, []);
  useEffect(() => {
    if (!picked) return;
    return () => URL.revokeObjectURL(picked.src);
  }, [picked]);

  const saved = me.avatar ?? null;
  const providerView: AvatarView | null = me.providerAvatar
    ? { kind: 'IMAGE', ...me.providerAvatar }
    : null;
  const shown: AvatarView | null =
    draft === null
      ? saved
      : draft.choice === 'PRESET'
        ? { kind: 'PRESET', preset: draft.preset }
        : draft.choice === 'PROVIDER'
          ? providerView
          : null;
  const usingProvider = draft
    ? draft.choice === 'PROVIDER'
    : saved?.kind === 'IMAGE' && me.avatarChoice === 'PROVIDER';

  /** Chọn lại đúng ảnh đang dùng thì coi như chưa đổi gì. */
  const choose = (next: Draft) => {
    setError('');
    const same =
      next.choice === 'PRESET'
        ? saved?.kind === 'PRESET' && saved.preset === next.preset
        : next.choice === 'PROVIDER'
          ? saved?.kind === 'IMAGE' && me.avatarChoice === 'PROVIDER'
          : !saved;
    setDraft(same ? null : next);
  };

  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!file) return;
    const turn = ++reading.current;
    setError('');
    const problem = photoProblem(file);
    if (problem) {
      setOpening(false);
      setPicked(null);
      setError(problem);
      return;
    }
    setOpening(true);
    try {
      const next = await openPhoto(file);
      if (turn !== reading.current) {
        URL.revokeObjectURL(next.src);
        return;
      }
      setView(centerView(next.size));
      setPicked(next);
    } catch (e) {
      if (turn !== reading.current) return;
      setPicked(null);
      setError(photoErrorText(e));
    } finally {
      if (turn === reading.current) setOpening(false);
    }
  };

  const run = async (request: () => Promise<MeResponse>, done: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const updated = await request();
      useSession.setState({ me: updated });
      toast(done);
      onClose();
    } catch (e) {
      setError(errorMessage(e, tr(aAccount, 'avatar.failed')));
      setBusy(false);
    }
  };

  const save = () => {
    if (!draft) return;
    if (draft.choice === 'NONE')
      return run(
        () => api<MeResponse>('/me/avatar', { method: 'DELETE' }),
        tr(aAccount, 'avatar.removed'),
      );
    const body: UpdateAvatarRequest =
      draft.choice === 'PRESET'
        ? { choice: 'PRESET', preset: draft.preset }
        : { choice: 'PROVIDER' };
    return run(
      () => api<MeResponse>('/me/avatar', { method: 'PUT', body }),
      tr(aAccount, 'avatar.saved'),
    );
  };

  const upload = (chosen: OpenPhoto) =>
    run(
      async () => {
        const body = new FormData();
        body.append(
          'file',
          await cropToFile(chosen.element, view, chosen.transparent),
        );
        return api<MeResponse>('/me/avatar/image', {
          method: 'PUT',
          query: { source: 'UPLOAD' },
          body,
        });
      },
      tr(aAccount, 'avatar.saved'),
    );

  const draftText =
    draft &&
    t('avatar.unsaved', {
      name:
        draft.choice === 'PRESET'
          ? t(`avatar.presets.${draft.preset}`)
          : draft.choice === 'PROVIDER'
            ? t(`avatar.photo.${provider}`)
            : t('avatar.initials'),
    });
  const openFiles = () => input.current?.click();
  const alert = error && (
    <div role="alert">
      <Notice tone="danger" title={error} />
    </div>
  );
  const close = () => {
    if (!busy) onClose();
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        accept={PHOTO_ACCEPT}
        hidden
        data-testid="avatar-file"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      {picked ? (
        <Dialog
          key="crop"
          panel
          title={t('avatar.cropTitle')}
          width={560}
          onClose={() => {
            if (!busy) setPicked(null);
          }}
          actions={
            <>
              <Button
                type="button"
                variant="ghost"
                className="dlg-lead"
                disabled={busy || opening}
                aria-busy={opening}
                onClick={openFiles}
              >
                {opening ? tp('opening') : t('avatar.pickOther')}
              </Button>
              {!phone && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setPicked(null)}
                >
                  {tc('action.cancel')}
                </Button>
              )}
              <Button
                type="button"
                disabled={busy || opening}
                aria-busy={busy}
                onClick={() => void upload(picked)}
              >
                {t('avatar.saveImage')}
              </Button>
            </>
          }
        >
          <div className="avdlg">
            <AvatarCropper
              src={picked.src}
              image={picked.size}
              view={view}
              onChange={setView}
              phone={phone}
            />
            {alert}
          </div>
        </Dialog>
      ) : (
        <Dialog
          key="pick"
          panel
          title={t('avatar.title')}
          width={560}
          onClose={close}
          actions={
            <>
              {shown && (
                <Button
                  type="button"
                  variant={phone ? 'quiet' : 'danger-flat'}
                  className="dlg-lead avremove"
                  disabled={busy}
                  onClick={() => choose({ choice: 'NONE' })}
                >
                  {t('avatar.remove')}
                </Button>
              )}
              {!phone && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={close}
                >
                  {tc('action.cancel')}
                </Button>
              )}
              <Button
                type="button"
                disabled={!draft || busy}
                aria-busy={busy}
                onClick={() => void save()}
              >
                {tc('action.saveChanges')}
              </Button>
            </>
          }
        >
          <div className="avdlg">
            <div className="avnow">
              <AccountAvatar
                avatar={shown}
                name={me.name}
                size={phone ? 88 : 96}
              />
              <div className="avnow-name">
                <p className="h3">{me.name}</p>
                <p className="hint" role="status">
                  {draftText ?? currentText(me, provider)}
                </p>
              </div>
              <div className="avnow-actions">
                <Button
                  type="button"
                  variant="secondary"
                  size={phone ? 'sm' : 'md'}
                  icon={Upload}
                  disabled={busy || opening}
                  aria-busy={opening}
                  aria-describedby={`${group}-types`}
                  onClick={openFiles}
                >
                  {opening ? tp('opening') : t('avatar.upload')}
                </Button>
                {providerView && !usingProvider && (
                  <Button
                    type="button"
                    variant="secondary"
                    size={phone ? 'sm' : 'md'}
                    disabled={busy}
                    onClick={() => choose({ choice: 'PROVIDER' })}
                  >
                    {provider === 'google' && <GoogleMark />}
                    {provider === 'azure' && <MicrosoftMark />}
                    {t(`avatar.use.${provider}`)}
                  </Button>
                )}
              </div>
              <p className="hint avnow-types" id={`${group}-types`}>
                {t('avatar.types', { max: PHOTO_MAX_BYTES / MB })}
              </p>
            </div>
            {alert}
            <fieldset className="avset" disabled={busy}>
              <legend className="h3">{t('avatar.presetsTitle')}</legend>
              <div className="avpick">
                {AVATAR_PRESETS.map((preset) => {
                  const name = t(`avatar.presets.${preset}`);
                  const on =
                    shown?.kind === 'PRESET' && shown.preset === preset;
                  return (
                    <label key={preset} className="avpick-item" title={name}>
                      <input
                        type="radio"
                        name={group}
                        value={preset}
                        checked={on}
                        aria-label={name}
                        onChange={() => choose({ choice: 'PRESET', preset })}
                      />
                      <span className="avatar has-img" aria-hidden="true">
                        <img src={avatarPresetUrl(preset)} alt="" />
                      </span>
                      {on && (
                        <span className="avpick-tick">
                          <Ic i={Check} size={14} />
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>
        </Dialog>
      )}
    </>
  );
}
