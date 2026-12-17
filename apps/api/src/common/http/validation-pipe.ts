import { ValidationError, ValidationPipe } from '@nestjs/common';
import type { FieldError } from '@classail/contracts';
import { AppError } from '../errors/app-error';

/** Câu tiếng Việt cho từng loại kiểm tra của class-validator; `n` là số trong câu mặc định (độ dài, giới hạn). */
const VI_MESSAGES: Record<string, (n: string | undefined) => string> = {
  isString: () => 'Phải là chuỗi chữ.',
  isNotEmpty: () => 'Không được để trống.',
  isDefined: () => 'Thiếu giá trị.',
  minLength: (n) =>
    n === '1' ? 'Không được để trống.' : `Tối thiểu ${n} ký tự.`,
  maxLength: (n) => `Tối đa ${n} ký tự.`,
  isUuid: () => 'Phải là mã UUID.',
  isIn: () => 'Giá trị không nằm trong các lựa chọn cho phép.',
  isEnum: () => 'Giá trị không nằm trong các lựa chọn cho phép.',
  isInt: () => 'Phải là số nguyên.',
  isNumber: () => 'Phải là số.',
  min: (n) => `Tối thiểu ${n}.`,
  max: (n) => `Tối đa ${n}.`,
  isArray: () => 'Phải là danh sách.',
  arrayMinSize: (n) => `Cần ít nhất ${n} phần tử.`,
  arrayMaxSize: (n) => `Tối đa ${n} phần tử.`,
  isBoolean: () => 'Phải là true hoặc false.',
  isEmail: () => 'Email không hợp lệ.',
  matches: () => 'Không đúng định dạng.',
  isDateString: () => 'Phải là thời điểm theo ISO 8601.',
  isIso8601: () => 'Phải là thời điểm theo ISO 8601.',
  isObject: () => 'Phải là một đối tượng.',
  whitelistValidation: () => 'Trường này không được phép gửi lên.',
};

/** Câu mặc định của class-validator (tiếng Anh, không dấu): "name must be a string", "property x should not exist". */
const isDefaultEnglish = (message: string) =>
  [...message].every((c) => c.charCodeAt(0) < 128) &&
  /\b(must|should)\b/.test(message);

/**
 * Thông báo cho người dùng luôn là tiếng Việt: decorator có `message` thì giữ; còn câu mặc định tiếng Anh thì đổi theo
 * loại kiểm tra (VI_MESSAGES), loại lạ thì "Giá trị chưa hợp lệ."
 */
export function vietnameseMessage(constraint: string, message: string): string {
  if (!isDefaultEnglish(message)) return message;
  const n = /(\d+)/.exec(message)?.[1];
  return VI_MESSAGES[constraint]?.(n) ?? 'Giá trị chưa hợp lệ.';
}

/** Đổi lỗi class-validator lồng nhau thành danh sách { field, message } với đường dẫn như "questions[2].text". */
export function flattenValidationErrors(
  errors: ValidationError[],
  parent = '',
): FieldError[] {
  const out: FieldError[] = [];
  for (const e of errors) {
    const isIndex = /^\d+$/.test(e.property);
    const path = parent
      ? isIndex
        ? `${parent}[${e.property}]`
        : `${parent}.${e.property}`
      : e.property;
    for (const [constraint, message] of Object.entries(e.constraints ?? {}))
      out.push({
        field: path,
        message: vietnameseMessage(constraint, message),
      });
    if (e.children?.length)
      out.push(...flattenValidationErrors(e.children, path));
  }
  return out;
}

/**
 * ValidationPipe toàn cục: bỏ trường lạ (báo lỗi), đổi kiểu theo DTO, lỗi trả 400 VALIDATION_FAILED.
 * Thông báo lỗi viết trong DTO bằng tuỳ chọn `message` của decorator (tiếng Việt); decorator quên `message` thì câu
 * mặc định tiếng Anh được đổi sang tiếng Việt (vietnameseMessage).
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
    exceptionFactory: (errors) => {
      const fieldErrors = flattenValidationErrors(errors);
      return new AppError(
        'VALIDATION_FAILED',
        `Có ${fieldErrors.length} trường chưa hợp lệ.`,
        fieldErrors,
      );
    },
  });
}
