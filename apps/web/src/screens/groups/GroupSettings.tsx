'use client';

import { useState } from 'react';
import {
  validateLiveForm,
  type ClassDetail,
  type ClassPrivacy,
  type LiveForm,
} from '@classail/contracts';
import { Button, Dialog, TextField, toast } from '@classail/ui';
import { api, errorMessage, fieldErrors } from '@classail/web-core/api';
import { common, useT } from '@classail/web-core/i18n';
import { ProChip } from '../../components/ProChip';
import { refreshPlan, usePlan, usePlanDialog } from '../../lib/plan';
import { eClass } from '../../lib/i18n/messages/e-class';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { ePlan } from '../../lib/i18n/messages/e-plan';
import FormEditor from '../live/FormEditor';
import { ProfileSection } from './ProfileSection';
import { useAction } from './useAction';

export type SettingsProps = {
  cls: ClassDetail;
  onChange: (next: Partial<ClassDetail>) => void;
  /** Tải lại nhóm khi thao tác lỗi, ví dụ nhóm vừa được lưu trữ ở tab khác. */
  onFail: () => void;
  /** Phần đang sửa dở; trang nhóm giữ để đổi tab không mất. */
  draft: SettingsDraft;
  onDraft: (next: SettingsDraft) => void;
};

export type SettingsDraft = {
  name?: string;
  description?: string;
  privacy?: ClassPrivacy;
  liveForm?: LiveForm;
};

/**
 * Tab Cài đặt, chỉ Chủ nhóm (RB-142): giới thiệu nhóm và ai vào được, biểu mẫu vào live, lưu trữ. Máy chủ chưa có nhóm
 * Công khai (không trả `privacy`) thì phần đầu chỉ có tên.
 */
export function GroupSettings(props: SettingsProps) {
  return (
    <div className="gsettings">
      {props.cls.privacy ? (
        <ProfileSection {...props} />
      ) : (
        <NameSection {...props} />
      )}
      <LiveFormSection {...props} />
      <ArchiveSection {...props} />
    </div>
  );
}

/** Đổi tên (PATCH /classes/{id}); lỗi của ô tên hiện ngay dưới ô, lỗi khác hiện toast. */
function NameSection({ cls, onChange, onFail, draft, onDraft }: SettingsProps) {
  const t = useT(eClass);
  const tg = useT(eGroups);
  const name = draft.name ?? cls.name;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = name.trim();
    if (busy) return;
    if (!next) {
      setError(tg('form.nameRequired'));
      return;
    }
    setBusy(true);
    try {
      const saved = await api<ClassDetail>(`/classes/${cls.id}`, {
        method: 'PATCH',
        body: { name: next },
      });
      onChange(saved);
      onDraft({ ...draft, name: undefined });
      toast(t('detail.rename.done'));
    } catch (cause) {
      const fe = fieldErrors(cause);
      if (fe.name) setError(fe.name);
      else {
        toast(errorMessage(cause, t('detail.rename.failed')), 'danger');
        onFail();
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="gform" onSubmit={(e) => void submit(e)} noValidate>
      <TextField
        label={tg('form.name')}
        value={name}
        placeholder={tg('form.namePlaceholder')}
        error={error || undefined}
        hint={t('detail.rename.hint')}
        maxLength={80}
        onChange={(e) => {
          onDraft({ ...draft, name: e.target.value });
          setError('');
        }}
      />
      <Button
        type="submit"
        variant="secondary"
        disabled={busy || name.trim() === cls.name}
      >
        {t('detail.rename.save')}
      </Button>
    </form>
  );
}

/** Biểu mẫu vào live mặc định của nhóm; tính năng Pro (CLASS_LIVE, RB-134). */
function LiveFormSection({
  cls,
  onChange,
  onFail,
  draft,
  onDraft,
}: SettingsProps) {
  const t = useT(eClass);
  const tp = useT(ePlan);
  const { allows } = usePlan();
  const introduce = usePlanDialog((s) => s.open);
  const { busy, run } = useAction(onFail);
  const form = draft.liveForm;
  const setForm = (liveForm?: LiveForm) => onDraft({ ...draft, liveForm });
  const allowed = allows('CLASS_LIVE', cls);
  const fields = cls.liveForm?.fields.length ?? 0;
  const save = () =>
    void run(async () => {
      onChange(
        await api<ClassDetail>(`/classes/${cls.id}/live-form`, {
          method: 'PATCH',
          body: { form },
        }),
      );
      setForm();
      toast(t('detail.form.saved'));
    }, t('detail.form.saveFailed'));
  return (
    <section className="gform" aria-labelledby="group-live-form">
      <h2 id="group-live-form" className="h3 gtools">
        {t('detail.form.title')}
        {!allowed && <ProChip />}
      </h2>
      {!allowed ? (
        <>
          <p className="muted">{t('pro.CLASS_LIVE.text')}</p>
          <Button variant="secondary" onClick={() => introduce('CLASS_LIVE')}>
            {tp('see')}
          </Button>
        </>
      ) : !form ? (
        <>
          <p className="muted">{t('detail.form.hint')}</p>
          <p>
            {cls.liveForm
              ? t(
                  fields === 1
                    ? 'detail.form.fieldsSavedOne'
                    : 'detail.form.fieldsSavedMany',
                  { count: fields },
                )
              : t('detail.form.none')}
          </p>
          <Button
            variant="secondary"
            onClick={() =>
              setForm(structuredClone(cls.liveForm ?? { fields: [] }))
            }
          >
            {t('detail.form.edit')}
          </Button>
        </>
      ) : (
        <>
          <FormEditor value={form} onChange={setForm} />
          <div className="gtools">
            <Button
              variant="secondary"
              disabled={busy || validateLiveForm(form).length > 0}
              onClick={save}
            >
              {t('detail.form.save')}
            </Button>
            <Button variant="ghost" onClick={() => setForm()}>
              {t('detail.form.cancel')}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

function ArchiveSection({ cls, onChange, onFail }: SettingsProps) {
  const t = useT(eClass);
  const tc = useT(common);
  const [open, setOpen] = useState(false);
  const { busy, run } = useAction(onFail);
  const archive = () =>
    void run(async () => {
      const next = await api<ClassDetail>(`/classes/${cls.id}/archive`, {
        method: 'POST',
      });
      setOpen(false);
      onChange(next);
      void refreshPlan();
      toast(t('detail.archive.done'));
    }, t('detail.archive.failed'));
  return (
    <section className="setting-row" aria-labelledby="group-archive">
      <div>
        <h2 id="group-archive" className="h3">
          {t('detail.archive.button')}
        </h2>
        <p className="sm muted">{t('detail.archive.text')}</p>
      </div>
      <Button variant="danger-flat" onClick={() => setOpen(true)}>
        {t('detail.archive.button')}
      </Button>
      {open && (
        <Dialog
          title={t('detail.archive.title')}
          onClose={() => setOpen(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                {tc('action.cancel')}
              </Button>
              <Button variant="danger" disabled={busy} onClick={archive}>
                {t('detail.archive.button')}
              </Button>
            </>
          }
        >
          {t('detail.archive.text')}
        </Dialog>
      )}
    </section>
  );
}
