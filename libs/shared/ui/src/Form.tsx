'use client';

import { useId, forwardRef } from 'react';
import { ChevronDown, TriangleAlert } from 'lucide-react';
import { Ic } from './Ic';

type FieldShell = {
  label: string;
  hint?: string;
  error?: string;
  className?: string;
};

/** Dòng dưới ô nhập: lỗi hoặc gợi ý; `count` (bộ đếm ký tự) đứng cuối dòng. */
function Foot({
  id,
  hint,
  error,
  count,
}: {
  id: string;
  hint?: string;
  error?: string;
  count?: string;
}) {
  const message = error ? (
    <div className="hint hint-error" id={`${id}-msg`} role="alert">
      <Ic i={TriangleAlert} size={16} />
      <span>{error}</span>
    </div>
  ) : hint ? (
    <div className="hint" id={`${id}-msg`}>
      <span>{hint}</span>
    </div>
  ) : null;
  if (!count) return message;
  return (
    <div className="field-foot">
      {message}
      <span className="hint field-count">{count}</span>
    </div>
  );
}

function Shell({
  id,
  label,
  hint,
  error,
  className,
  count,
  children,
}: FieldShell & { id: string; count?: string; children: React.ReactNode }) {
  return (
    <div className={`field ${className ?? ''}`}>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {children}
      <Foot id={id} hint={hint} error={error} count={count} />
    </div>
  );
}

type InputProps = FieldShell &
  Omit<React.InputHTMLAttributes<HTMLInputElement>, 'className'> & {
    readOnlyStyle?: boolean;
  };

/** Ô nhập Chibi (cao 46 desktop, 52 mobile): lỗi có chữ và icon, không chỉ màu. */
export const TextField = forwardRef<HTMLInputElement, InputProps>(
  function TextField(
    { label, hint, error, className, readOnly, readOnlyStyle, ...rest },
    ref,
  ) {
    const id = useId();
    return (
      <Shell
        id={id}
        label={label}
        hint={hint}
        error={error}
        className={className}
      >
        <input
          ref={ref}
          id={id}
          readOnly={readOnly}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          className={`input ${error ? 'input-error' : ''} ${readOnly || readOnlyStyle ? 'input-ro' : ''} ${error ? 'shake' : ''}`}
          {...rest}
        />
      </Shell>
    );
  },
);

type AreaProps = FieldShell &
  Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'className'> & {
    /** Hiện "đã viết/tối đa" ở cuối dòng dưới ô; cần `value` dạng chuỗi và `maxLength`. */
    counter?: boolean;
  };
export function TextArea({
  label,
  hint,
  error,
  className,
  counter,
  ...rest
}: AreaProps) {
  const id = useId();
  return (
    <Shell
      id={id}
      label={label}
      hint={hint}
      error={error}
      className={className}
      count={
        counter
          ? `${String(rest.value ?? '').length}/${rest.maxLength}`
          : undefined
      }
    >
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
        className={`input textarea ${error ? 'input-error' : ''}`}
        {...rest}
      />
    </Shell>
  );
}

type SelectProps = FieldShell &
  Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'className'> & {
    options: { value: string; label: string }[];
  };
export function SelectField({
  label,
  hint,
  error,
  className,
  options,
  ...rest
}: SelectProps) {
  const id = useId();
  return (
    <Shell
      id={id}
      label={label}
      hint={hint}
      error={error}
      className={className}
    >
      <div style={{ position: 'relative' }}>
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          className="input"
          style={{ appearance: 'none', paddingRight: 36 }}
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span
          style={{
            position: 'absolute',
            right: 10,
            top: '50%',
            transform: 'translateY(-50%)',
            pointerEvents: 'none',
            color: 'var(--muted-foreground)',
            display: 'inline-flex',
          }}
        >
          <Ic i={ChevronDown} size={16} />
        </span>
      </div>
    </Shell>
  );
}

export function Radio({
  label,
  sub,
  checked,
  onChange,
  name,
}: {
  label: string;
  sub?: string;
  checked: boolean;
  onChange: () => void;
  name: string;
}) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      style={{
        display: 'flex',
        gap: 12,
        alignItems: 'flex-start',
        padding: '8px 0',
        cursor: 'pointer',
      }}
    >
      <input
        id={id}
        type="radio"
        name={name}
        checked={checked}
        onChange={onChange}
        style={{
          width: 18,
          height: 18,
          margin: '2px 0 0',
          accentColor: 'var(--primary)',
          flex: 'none',
        }}
      />
      <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span className="label">{label}</span>
        {sub && (
          <span className="sm muted" style={{ fontWeight: 600 }}>
            {sub}
          </span>
        )}
      </span>
    </label>
  );
}

/** Công tắc bật tắt. `disabled` khoá thật trên nút (không nhận focus, trình đọc màn hình báo đã khoá). */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      style={{
        width: 52,
        height: 30,
        borderRadius: 999,
        border: 0,
        background: checked ? 'var(--c-primary)' : 'var(--c-disabled)',
        padding: 0,
        position: 'relative',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : undefined,
        flex: 'none',
        boxShadow: 'inset 0 1px 2px rgba(31,27,58,.12)',
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 3,
          left: checked ? 25 : 3,
          width: 24,
          height: 24,
          borderRadius: 999,
          background: '#fff',
          boxShadow: '0 1px 3px rgba(31,27,58,.25)',
          transition: 'left .12s',
        }}
      />
    </button>
  );
}
