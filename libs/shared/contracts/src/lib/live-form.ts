import type { LiveForm, LiveFormAnswers, LiveFormField } from './live';

export const LIVE_FORM_PRESET: LiveForm = {
  fields: [
    {
      id: 'student-code',
      type: 'NUMBER',
      label: 'MSSV',
      placeholder: 'Nhập MSSV',
      required: true,
      minLength: 8,
      maxLength: 8,
      identifier: true,
    },
    {
      id: 'full-name',
      type: 'LETTERS',
      label: 'Họ tên',
      placeholder: 'Nhập họ tên',
      required: true,
      displayName: true,
    },
  ],
};

export interface LiveFormIssue {
  field: string;
  message: string;
}
const types = new Set(['NUMBER', 'LETTERS', 'TEXT', 'EMAIL', 'SELECT']);

/** Cùng quy tắc cho trình soạn web và API; dữ liệu do người dùng gửi vẫn luôn được API kiểm lại. */
export function validateLiveForm(form: LiveForm): LiveFormIssue[] {
  if (!form || !Array.isArray(form.fields) || form.fields.length > 6)
    return [{ field: 'form.fields', message: 'Biểu mẫu có tối đa 6 trường.' }];
  const issues: LiveFormIssue[] = [];
  const ids = new Set<string>();
  let identifiers = 0;
  let displayNames = 0;
  form.fields.forEach((raw, index) => {
    const field = raw as LiveFormField;
    const path = `form.fields[${index}]`;
    if (!field || typeof field !== 'object') {
      issues.push({ field: path, message: 'Trường không hợp lệ.' });
      return;
    }
    if (
      typeof field.id !== 'string' ||
      !/^[a-z0-9-]{1,40}$/.test(field.id) ||
      ids.has(field.id)
    )
      issues.push({
        field: `${path}.id`,
        message: 'Mã trường không hợp lệ hoặc bị trùng.',
      });
    ids.add(field.id);
    if (!types.has(field.type))
      issues.push({
        field: `${path}.type`,
        message: 'Kiểu trường không hợp lệ.',
      });
    if (
      typeof field.label !== 'string' ||
      !field.label.trim() ||
      field.label.length > 80
    )
      issues.push({
        field: `${path}.label`,
        message: 'Nhãn trường phải có từ 1 đến 80 ký tự.',
      });
    if (
      field.placeholder !== undefined &&
      (typeof field.placeholder !== 'string' || field.placeholder.length > 120)
    )
      issues.push({
        field: `${path}.placeholder`,
        message: 'Gợi ý tối đa 120 ký tự.',
      });
    if (typeof field.required !== 'boolean')
      issues.push({
        field: `${path}.required`,
        message: 'Chọn trường bắt buộc hoặc không.',
      });
    for (const prop of ['minLength', 'maxLength'] as const) {
      const value = field[prop];
      if (
        value !== undefined &&
        (!Number.isInteger(value) || value < 0 || value > 500)
      )
        issues.push({
          field: `${path}.${prop}`,
          message: 'Độ dài phải là số nguyên từ 0 đến 500.',
        });
    }
    if (
      field.minLength !== undefined &&
      field.maxLength !== undefined &&
      field.minLength > field.maxLength
    )
      issues.push({
        field: path,
        message: 'Độ dài tối thiểu không được vượt tối đa.',
      });
    for (const prop of ['minValue', 'maxValue'] as const) {
      const value = field[prop];
      if (
        value !== undefined &&
        (field.type !== 'NUMBER' || !Number.isSafeInteger(value) || value < 0)
      )
        issues.push({
          field: `${path}.${prop}`,
          message: 'Giới hạn số phải là số nguyên không âm.',
        });
    }
    if (
      field.minValue !== undefined &&
      field.maxValue !== undefined &&
      field.minValue > field.maxValue
    )
      issues.push({
        field: path,
        message: 'Giá trị nhỏ nhất không được vượt lớn nhất.',
      });
    if (field.type === 'SELECT') {
      if (
        !Array.isArray(field.options) ||
        field.options.length < 1 ||
        field.options.length > 20 ||
        field.options.some(
          (x) => typeof x !== 'string' || !x.trim() || x.length > 80,
        ) ||
        new Set(field.options).size !== field.options.length
      )
        issues.push({
          field: `${path}.options`,
          message: 'Danh sách cần 1 đến 20 lựa chọn không trùng.',
        });
    } else if (field.options?.length)
      issues.push({
        field: `${path}.options`,
        message: 'Chỉ trường chọn mới có danh sách.',
      });
    if (field.identifier) identifiers++;
    if (field.displayName) displayNames++;
  });
  if (identifiers > 1)
    issues.push({
      field: 'form.fields',
      message: 'Chỉ chọn một Mã định danh.',
    });
  if (displayNames > 1)
    issues.push({
      field: 'form.fields',
      message: 'Chỉ chọn một Tên hiển thị.',
    });
  return issues;
}

export function validateLiveFormAnswers(
  form: LiveForm,
  answers: LiveFormAnswers,
): LiveFormIssue[] {
  const issues: LiveFormIssue[] = [];
  if (!answers || typeof answers !== 'object' || Array.isArray(answers))
    return [
      { field: 'formAnswers', message: 'Dữ liệu biểu mẫu không hợp lệ.' },
    ];
  const allowed = new Set(form.fields.map((field) => field.id));
  for (const key of Object.keys(answers))
    if (!allowed.has(key))
      issues.push({
        field: `formAnswers.${key}`,
        message: 'Trường không có trong biểu mẫu.',
      });
  for (const field of form.fields) {
    const raw = answers[field.id];
    const path = `formAnswers.${field.id}`;
    if (raw !== undefined && typeof raw !== 'string') {
      issues.push({
        field: path,
        message: `${field.label}: cần nhập văn bản.`,
      });
      continue;
    }
    const value = raw?.trim() ?? '';
    if (!value) {
      if (field.required)
        issues.push({ field: path, message: `${field.label}: bắt buộc nhập.` });
      continue;
    }
    if (
      field.minLength !== undefined &&
      Array.from(value).length < field.minLength
    )
      issues.push({
        field: path,
        message: `${field.label}: cần ít nhất ${field.minLength} ký tự.`,
      });
    if (
      field.maxLength !== undefined &&
      Array.from(value).length > field.maxLength
    )
      issues.push({
        field: path,
        message: `${field.label}: tối đa ${field.maxLength} ký tự.`,
      });
    if (field.type === 'NUMBER') {
      if (!/^\d+$/.test(value))
        issues.push({
          field: path,
          message: `${field.label}: chỉ nhập chữ số.`,
        });
      else if (
        (field.minValue !== undefined && Number(value) < field.minValue) ||
        (field.maxValue !== undefined && Number(value) > field.maxValue)
      )
        issues.push({
          field: path,
          message: `${field.label}: ngoài khoảng giá trị cho phép.`,
        });
    }
    if (field.type === 'LETTERS' && !/^[\p{L}\p{M} ]+$/u.test(value))
      issues.push({
        field: path,
        message: `${field.label}: chỉ nhập chữ và khoảng trắng.`,
      });
    if (field.type === 'EMAIL' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
      issues.push({
        field: path,
        message: `${field.label}: email không hợp lệ.`,
      });
    if (field.type === 'SELECT' && !field.options?.includes(value))
      issues.push({
        field: path,
        message: `${field.label}: chọn một giá trị trong danh sách.`,
      });
  }
  return issues;
}
