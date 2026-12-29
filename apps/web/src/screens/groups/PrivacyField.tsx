'use client';

import { Globe, Lock } from 'lucide-react';
import type { ClassPrivacy } from '@classail/contracts';
import { Ic } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { eGroups } from '../../lib/i18n/messages/e-groups';

/**
 * "Ai vào được nhóm" ở Tạo nhóm và Cài đặt (RB-144). `ready` false: máy chủ chưa có nhóm Công khai nên chỉ có Riêng tư.
 * `blocked`: vì sao lúc này không chuyển sang Công khai được.
 */
export function PrivacyField({
  value,
  onChange,
  hint,
  ready = true,
  blocked,
}: {
  value: ClassPrivacy;
  onChange: (value: ClassPrivacy) => void;
  hint?: string;
  ready?: boolean;
  blocked?: string;
}) {
  const t = useT(eGroups);
  return (
    <fieldset className="option-card-field">
      <legend>{t('form.access')}</legend>
      {hint && <p className="sm muted">{hint}</p>}
      <div className="option-card-list">
        {(['PRIVATE', 'PUBLIC'] as const).map((id) => {
          const isPublic = id === 'PUBLIC';
          const off = isPublic && (!ready || !!blocked);
          return (
            <label key={id} className="option-card">
              <input
                type="radio"
                name="group-access"
                checked={value === id}
                disabled={off}
                onChange={() => onChange(id)}
              />
              <span>
                <span className="md option-card-title">
                  <Ic i={isPublic ? Globe : Lock} size={16} />
                  {t(isPublic ? 'form.public' : 'form.private')}
                </span>
                <span className={off ? 'sm' : 'sm muted'}>
                  {t(
                    isPublic
                      ? 'form.publicText'
                      : ready
                        ? 'form.privateText'
                        : 'form.privateOnlyText',
                  )}
                </span>
                {off && (
                  <span className="badge">{blocked ?? t('form.soon')}</span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
