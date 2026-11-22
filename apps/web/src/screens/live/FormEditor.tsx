'use client';

import type {
  LiveForm,
  LiveFormField,
  LiveFormFieldType,
} from '@aquora/contracts';
import { LIVE_FORM_PRESET, validateLiveForm } from '@aquora/contracts';
import { Plus, Trash2 } from 'lucide-react';
import { Button, SelectField, TextArea, TextField } from '../../ui';

const kinds: { value: LiveFormFieldType; label: string }[] = [
  { value: 'NUMBER', label: 'Số' },
  { value: 'LETTERS', label: 'Chữ cái' },
  { value: 'TEXT', label: 'Văn bản' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'SELECT', label: 'Chọn một' },
];

export default function FormEditor({
  value,
  onChange,
}: {
  value: LiveForm;
  onChange: (form: LiveForm) => void;
}) {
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
          <strong>1. Chọn thông tin người học cần nhập</strong>
          <p className="sm muted" style={{ marginTop: 4 }}>
            Chọn mẫu có sẵn hoặc tự thêm tối đa 6 trường.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onChange(structuredClone(LIVE_FORM_PRESET))}
          >
            Dùng mẫu MSSV + Họ tên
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
            Thêm trường ({fields.length}/6)
          </Button>
        </div>
      </div>
      {fields.length > 0 && <strong>2. Chỉnh từng trường trước khi lưu</strong>}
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
              Trường {index + 1}: {field.label || 'Chưa đặt tên'}
            </strong>
            <Button
              type="button"
              variant="danger"
              size="sm"
              icon={Trash2}
              onClick={() =>
                onChange({ fields: fields.filter((_, i) => i !== index) })
              }
            >
              Xóa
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
              label="Tên trường"
              hint="Tên hiển thị cho người học, ví dụ MSSV."
              placeholder="Nhập tên trường"
              value={field.label}
              maxLength={80}
              onChange={(e) => update(index, { label: e.target.value })}
            />
            <SelectField
              label="Kiểu thông tin"
              options={kinds}
              value={field.type}
              onChange={(e) =>
                update(index, {
                  type: e.target.value as LiveFormFieldType,
                  options:
                    e.target.value === 'SELECT' ? ['Lựa chọn 1'] : undefined,
                  minValue: undefined,
                  maxValue: undefined,
                })
              }
            />
            <TextField
              label="Gợi ý trong ô nhập"
              placeholder="Ví dụ: Nhập MSSV"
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
            Bắt buộc
          </label>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 16,
            }}
          >
            <TextField
              label="Độ dài tối thiểu"
              type="number"
              placeholder="Không giới hạn"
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
              label="Độ dài tối đa"
              type="number"
              placeholder="Không giới hạn"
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
                label="Giá trị nhỏ nhất"
                type="number"
                placeholder="Không giới hạn"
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
                label="Giá trị lớn nhất"
                type="number"
                placeholder="Không giới hạn"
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
              label="Các lựa chọn"
              hint="Mỗi dòng là một lựa chọn."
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
              Mã định danh (ví dụ MSSV)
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
              Hiện tên này trong phòng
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
