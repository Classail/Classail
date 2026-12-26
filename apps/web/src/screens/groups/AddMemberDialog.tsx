'use client';

import { useState } from 'react';
import { STUDENT_ID_PATTERN } from '@classail/contracts';
import { Button, Dialog, TextField, toast } from '@classail/ui';
import { errorMessage, fieldErrors, isApiError } from '@classail/web-core/api';
import { common, useT } from '@classail/web-core/i18n';
import { eClass } from '../../lib/i18n/messages/e-class';
import { addClassMember } from '../teacher/classApi';

type Field = 'studentId' | 'name' | 'email';
type Errors = Partial<Record<Field | 'general', string>>;

/** Thêm một người bằng MSSV, họ tên, email (POST /classes/{id}/members, RB-106). */
export function AddMemberDialog({
  classId,
  onClose,
  onAdded,
}: {
  classId: string;
  onClose: () => void;
  onAdded: () => void;
}) {
  const t = useT(eClass);
  const tc = useT(common);
  const [form, setForm] = useState({ studentId: '', name: '', email: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    const body = {
      studentId: form.studentId.trim(),
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
    };
    const next: Errors = {};
    if (!STUDENT_ID_PATTERN.test(body.studentId))
      next.studentId = t('detail.addStudent.studentIdError');
    if (!body.name) next.name = t('detail.addStudent.nameRequired');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email))
      next.email = t('detail.addStudent.emailError');
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    try {
      const res = await addClassMember(classId, body);
      toast(
        t(
          res.accountCreated
            ? 'detail.addStudent.doneNew'
            : 'detail.addStudent.doneExisting',
          { name: res.member.name },
        ),
      );
      onAdded();
      onClose();
    } catch (e) {
      const { studentId, name, email } = fieldErrors(e);
      const text = errorMessage(e, t('detail.addStudent.failed'));
      if (studentId || name || email) setErrors({ studentId, name, email });
      else if (isApiError(e, 'STUDENT_ID_CONFLICT'))
        setErrors({ studentId: text });
      else if (isApiError(e, 'CLASS_MEMBER_EXISTS')) setErrors({ email: text });
      else setErrors({ general: text });
      setBusy(false);
    }
  };
  const field = (key: Field) => ({
    value: form[key],
    error: errors[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setForm({ ...form, [key]: e.target.value });
      setErrors({ ...errors, [key]: undefined, general: undefined });
    },
  });

  return (
    <Dialog
      title={t('detail.addStudent.title')}
      onClose={() => !busy && onClose()}
      actions={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {tc('action.cancel')}
          </Button>
          <Button disabled={busy} onClick={() => void submit()}>
            {t(
              busy
                ? 'detail.addStudent.submitting'
                : 'detail.addStudent.submit',
            )}
          </Button>
        </>
      }
    >
      <p className="sm muted" style={{ marginBottom: 16 }}>
        {t('detail.addStudent.hint')}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <TextField
          label={t('detail.addStudent.studentId')}
          inputMode="numeric"
          maxLength={8}
          placeholder={t('detail.addStudent.studentIdPlaceholder')}
          {...field('studentId')}
        />
        <TextField
          label={t('detail.addStudent.name')}
          maxLength={120}
          placeholder={t('detail.addStudent.namePlaceholder')}
          {...field('name')}
        />
        <TextField
          label={t('detail.addStudent.email')}
          type="email"
          placeholder={t('detail.addStudent.emailPlaceholder')}
          {...field('email')}
        />
        {errors.general && (
          <p className="sm" style={{ color: 'var(--danger)' }} role="alert">
            {errors.general}
          </p>
        )}
      </div>
    </Dialog>
  );
}
