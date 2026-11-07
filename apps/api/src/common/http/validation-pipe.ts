import { ValidationError, ValidationPipe } from '@nestjs/common';
import type { FieldError } from '@aquora/contracts';
import { AppError } from '../errors/app-error';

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
    for (const message of Object.values(e.constraints ?? {}))
      out.push({ field: path, message });
    if (e.children?.length)
      out.push(...flattenValidationErrors(e.children, path));
  }
  return out;
}

/**
 * ValidationPipe toàn cục: bỏ trường lạ (báo lỗi), đổi kiểu theo DTO, lỗi trả 400 VALIDATION_FAILED.
 * Thông báo lỗi viết trong DTO bằng tuỳ chọn `message` của decorator (tiếng Việt).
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
