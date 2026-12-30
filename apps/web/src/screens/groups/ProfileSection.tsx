'use client';

import { useState } from 'react';
import { Eye, EyeOff, Globe } from 'lucide-react';
import {
  CLASS_DESCRIPTION_MAX_LENGTH,
  type ClassDetail,
  type UpdateClassRequest,
} from '@classail/contracts';
import {
  Button,
  Dialog,
  Ic,
  Switch,
  TextArea,
  TextField,
  toast,
} from '@classail/ui';
import { api, errorMessage, fieldErrors } from '@classail/web-core/api';
import { invalidateApiQueries } from '@classail/web-core/query';
import { useT } from '@classail/web-core/i18n';
import { refreshPlan } from '../../lib/plan';
import { eClass } from '../../lib/i18n/messages/e-class';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { classQueryKey } from '../teacher/classApi';
import type { SettingsProps } from './GroupSettings';
import { PrivacyField } from './PrivacyField';

/**
 * Tên, mô tả và ai vào được nhóm (NH-14, NH-25): một nút Lưu cho cả ba. Đổi sang Công khai thì hỏi lại kèm những gì
 * người ngoài sẽ thấy (NH-26, RB-144). Công tắc Hiện trong Cộng đồng có hiệu lực ngay, không chờ Lưu.
 */
export function ProfileSection({
  cls,
  onChange,
  onFail,
  draft,
  onDraft,
}: SettingsProps) {
  const t = useT(eGroups);
  const tk = useT(eClass);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const name = draft.name ?? cls.name;
  const description = draft.description ?? cls.description ?? '';
  const privacy = draft.privacy ?? cls.privacy ?? 'PRIVATE';
  const dirty =
    name.trim() !== cls.name ||
    description.trim() !== (cls.description ?? '') ||
    privacy !== cls.privacy;

  /** `name` luôn phải gửi (UpdateClassRequest). */
  const patch = async (
    body: Omit<UpdateClassRequest, 'name'> & { name?: string },
    done: (saved: ClassDetail) => void,
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      const saved = await api<ClassDetail>(`/classes/${cls.id}`, {
        method: 'PATCH',
        body: { name: cls.name, ...body } satisfies UpdateClassRequest,
      });
      onChange(saved);
      done(saved);
    } catch (cause) {
      const fe = fieldErrors(cause);
      if (fe.name || fe.description) setErrors(fe);
      else {
        toast(errorMessage(cause, t('settings.saveFailed')), 'danger');
        onFail();
      }
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };
  const save = () =>
    void patch(
      {
        name: name.trim(),
        description: description.trim(),
        ...(privacy !== cls.privacy && { privacy }),
      },
      () => {
        onDraft({
          ...draft,
          name: undefined,
          description: undefined,
          privacy: undefined,
        });
        toast(t('settings.saved'));
        if (privacy === 'PUBLIC' && cls.privacy === 'PRIVATE') {
          // Người đang chờ vừa được duyệt hết trong hạn mức.
          void refreshPlan();
          void invalidateApiQueries(classQueryKey(cls.id));
        }
      },
    );
  const setListed = (listed: boolean) =>
    void patch({ listed }, () =>
      toast(t(listed ? 'settings.shown' : 'settings.hidden')),
    );
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrors({ name: t('form.nameRequired') });
      return;
    }
    if (privacy === 'PUBLIC' && cls.privacy !== 'PUBLIC') setConfirming(true);
    else save();
  };
  const pending = cls.pendingRequestCount ?? 0;

  return (
    <>
      {cls.privacy === 'PRIVATE' &&
        (cls.listed ? (
          <div className="setting-row">
            <div>
              <h2 className="h3">{t('settings.listed')}</h2>
              <p className="sm muted">{t('settings.listedText')}</p>
            </div>
            <Switch
              checked
              onChange={setListed}
              label={t('settings.listed')}
              disabled={busy}
            />
          </div>
        ) : cls.hiddenAt ? null : (
          <div className="setting-row setting-offer">
            <p>
              <Ic i={Globe} size={20} />
              <span className="sm">{t('settings.unlisted')}</span>
            </p>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => setListed(true)}
            >
              {t('settings.listed')}
            </Button>
          </div>
        ))}
      <form className="gform" onSubmit={submit} noValidate>
        <TextField
          label={t('form.name')}
          value={name}
          placeholder={t('form.namePlaceholder')}
          error={errors.name}
          maxLength={80}
          onChange={(e) => {
            onDraft({ ...draft, name: e.target.value });
            setErrors({});
          }}
        />
        <TextArea
          label={t('form.description')}
          hint={t('form.descriptionHint')}
          error={errors.description}
          value={description}
          maxLength={CLASS_DESCRIPTION_MAX_LENGTH}
          counter
          rows={3}
          onChange={(e) => {
            onDraft({ ...draft, description: e.target.value });
            setErrors({});
          }}
        />
        <p className="setting-fact">
          <span className="md">{t('form.type')}</span>
          <span>{tk(`kind.${cls.kind ?? 'CLASS'}`)}</span>
        </p>
        <PrivacyField
          value={privacy}
          onChange={(next) => onDraft({ ...draft, privacy: next })}
          blocked={
            cls.hiddenAt && cls.privacy === 'PRIVATE'
              ? t('hidden.public')
              : undefined
          }
        />
        <Button type="submit" disabled={busy || !dirty}>
          {t('settings.save')}
        </Button>
      </form>
      {confirming && (
        <Dialog
          title={t('settings.publicTitle')}
          width={560}
          onClose={() => setConfirming(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                {t('settings.keep')}
              </Button>
              <Button disabled={busy} onClick={save}>
                {t('settings.makePublic')}
              </Button>
            </>
          }
        >
          <p>
            {pending > 0
              ? t('settings.publicLeadPending', { count: pending })
              : t('settings.publicLead')}
          </p>
          <div className="exposure">
            <h3 className="md">
              <Ic i={Eye} size={18} />
              {t('settings.seen')}
            </h3>
            <ul>
              <li>{t('settings.seenFeed')}</li>
              <li>{t('settings.seenWork')}</li>
              <li>{t('settings.seenStaff')}</li>
            </ul>
            <h3 className="md">
              <Ic i={EyeOff} size={18} />
              {t('settings.unseen')}
            </h3>
            <ul>
              <li>{t('settings.unseenQuiz')}</li>
              <li>{t('settings.unseenPeople')}</li>
            </ul>
          </div>
        </Dialog>
      )}
    </>
  );
}
