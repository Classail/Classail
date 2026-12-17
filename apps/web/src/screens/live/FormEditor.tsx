'use client';

import type {
  LiveForm,
  LiveFormField,
  LiveFormFieldType,
} from '@classail/contracts';
import { LIVE_FORM_PRESET, validateLiveForm } from '@classail/contracts';
import { Plus, Trash2 } from 'lucide-react';
import { Button, SelectField, TextArea, TextField } from '@classail/ui';
import { tr, useT } from '@classail/web-core/i18n';
import { bLiveHost } from '@/lib/i18n/messages/b-live-host';

/** Thứ tự kiểu trường trong danh sách chọn; nhãn dịch lúc vẽ (form.kind.<kiểu>). */
const kinds: LiveFormFieldType[] = [
  'NUMBER',
  'LETTERS',
  'TEXT',
  'EMAIL',
  'SELECT',
];

export default function FormEditor({
  value,
  onChange,
}: {
  value: LiveForm;
  onChange: (form: LiveForm) => void;
}) {
  const t = useT(bLiveHost);
  const fields = value.fields;
  const update = (index: number, patch: Partial<LiveFormField>) =>
    onChange({
      fields: fields.map((field, i) =>
        i === index ? { ...field, ...patch } : field,
      ),
    });
  const issues = validateLiveForm(value);
  return (
    <div style={{ display: 'grid', gap: 20, marginTop: 18 }}>
      <div
        style={{
          padding: 18,
          borderRadius: 18,
          background: 'var(--muted)',
          display: 'grid',
          gap: 14,
        }}
      >
        <div>
          <strong>{t('form.step1')}</strong>
          <p className="sm muted" style={{ marginTop: 4 }}>
            {t('form.step1Hint')}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onChange(structuredClone(LIVE_FORM_PRESET))}
          >
            {t('form.usePreset')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={Plus}
            disabled={fields.length >= 6}
            onClick={() =>
              onChange({
                fields: [
                  ...fields,
                  {
                    id: `field-${crypto.randomUUID()}`,
                    type: 'TEXT',
                    label: '',
                    required: false,
                  },
                ],
              })
            }
          >
            {t('form.addField', { count: fields.length })}
          </Button>
        </div>
      </div>
      {fields.length > 0 && <strong>{t('form.step2')}</strong>}
      {fields.map((field, index) => (
        <div
          key={field.id}
          className="card"
          style={{ padding: 20, display: 'grid', gap: 18 }}
        >
          <div
            style={{
              display: 'flex',
              gap: 12,
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <strong>
              {t('form.fieldTitle', {
                n: index + 1,
                label: field.label || t('form.untitled'),
              })}
            </strong>
            <Button
              type="button"
              variant="danger-flat"
              size="sm"
              icon={Trash2}
              onClick={() =>
                onChange({ fields: fields.filter((_, i) => i !== index) })
              }
            >
              {t('form.delete')}
            </Button>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 16,
            }}
          >
            <TextField
              label={t('form.label')}
              hint={t('form.labelHint')}
              placeholder={t('form.labelPlaceholder')}
              value={field.label}
              maxLength={80}
              onChange={(e) => update(index, { label: e.target.value })}
            />
            <SelectField
              label={t('form.type')}
              options={kinds.map((kind) => ({
                value: kind,
                label: t(`form.kind.${kind}`),
              }))}
              value={field.type}
              onChange={(e) =>
                update(index, {
                  type: e.target.value as LiveFormFieldType,
                  options:
                    e.target.value === 'SELECT'
                      ? [tr(bLiveHost, 'form.defaultOption')]
                      : undefined,
                  minValue: undefined,
                  maxValue: undefined,
                })
              }
            />
            <TextField
              label={t('form.placeholder')}
              placeholder={t('form.placeholderExample')}
              value={field.placeholder ?? ''}
              maxLength={120}
              onChange={(e) => update(index, { placeholder: e.target.value })}
            />
          </div>
          <label
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'center',
              fontWeight: 600,
            }}
          >
            <input
              style={{ width: 18, height: 18, accentColor: 'var(--c-primary)' }}
              type="checkbox"
              checked={field.required}
              onChange={(e) => update(index, { required: e.target.checked })}
            />{' '}
            {t('form.required')}
          </label>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 16,
            }}
          >
            <TextField
              label={t('form.minLength')}
              type="number"
              placeholder={t('form.unlimited')}
              min="0"
              max="500"
              value={field.minLength ?? ''}
              onChange={(e) =>
                update(index, {
                  minLength:
                    e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
            />
            <TextField
              label={t('form.maxLength')}
              type="number"
              placeholder={t('form.unlimited')}
              min="0"
              max="500"
              value={field.maxLength ?? ''}
              onChange={(e) =>
                update(index, {
                  maxLength:
                    e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
            />
          </div>
          {field.type === 'NUMBER' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 16,
              }}
            >
              <TextField
                label={t('form.minValue')}
                type="number"
                placeholder={t('form.unlimited')}
                min="0"
                value={field.minValue ?? ''}
                onChange={(e) =>
                  update(index, {
                    minValue:
                      e.target.value === ''
                        ? undefined
                        : Number(e.target.value),
                  })
                }
              />
              <TextField
                label={t('form.maxValue')}
                type="number"
                placeholder={t('form.unlimited')}
                min="0"
                value={field.maxValue ?? ''}
                onChange={(e) =>
                  update(index, {
                    maxValue:
                      e.target.value === ''
                        ? undefined
                        : Number(e.target.value),
                  })
                }
              />
            </div>
          )}
          {field.type === 'SELECT' && (
            <TextArea
              label={t('form.options')}
              hint={t('form.optionsHint')}
              value={(field.options ?? []).join('\n')}
              onChange={(e) =>
                update(index, {
                  options: e.target.value
                    .split('\n')
                    .map((x) => x.trim())
                    .filter(Boolean),
                })
              }
            />
          )}
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            <label
              style={{
                display: 'flex',
                gap: 10,
                alignItems: 'center',
                fontWeight: 600,
              }}
            >
              <input
                style={{
                  width: 18,
                  height: 18,
                  accentColor: 'var(--c-primary)',
                }}
                type="checkbox"
                checked={!!field.identifier}
                onChange={(e) =>
                  onChange({
                    fields: fields.map((f, i) => ({
                      ...f,
                      identifier: i === index ? e.target.checked : false,
                    })),
                  })
                }
              />{' '}
              {t('form.identifier')}
            </label>
            <label
              style={{
                display: 'flex',
                gap: 10,
                alignItems: 'center',
                fontWeight: 600,
              }}
            >
              <input
                style={{
                  width: 18,
                  height: 18,
                  accentColor: 'var(--c-primary)',
                }}
                type="checkbox"
                checked={!!field.displayName}
                onChange={(e) =>
                  onChange({
                    fields: fields.map((f, i) => ({
                      ...f,
                      displayName: i === index ? e.target.checked : false,
                    })),
                  })
                }
              />{' '}
              {t('form.displayName')}
            </label>
          </div>
        </div>
      ))}
      {issues.map((issue, index) => (
        <p key={index} role="alert" style={{ color: 'var(--danger)' }}>
          {issue.message}
        </p>
      ))}
    </div>
  );
}
