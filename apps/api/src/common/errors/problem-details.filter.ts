import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  NotImplementedException,
} from '@nestjs/common';
import type { ErrorCode, ProblemDetails } from '@aquora/contracts';
import type { Response } from 'express';
import { AppError } from './app-error';
import { reportError } from './error-tracking';

const TITLES: Partial<Record<number, string>> = {
  400: 'Dữ liệu chưa hợp lệ',
  401: 'Cần đăng nhập',
  403: 'Không có quyền',
  404: 'Không tìm thấy',
  409: 'Trạng thái hiện tại không cho phép',
  410: 'Liên kết đã hết hạn',
  422: 'Vi phạm quy tắc nghiệp vụ',
  429: 'Gọi quá nhiều lần',
  501: 'Chưa làm',
  503: 'Dịch vụ chưa sẵn sàng',
};

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  404: 'NOT_FOUND',
  429: 'RATE_LIMITED',
  501: 'NOT_IMPLEMENTED',
};

/** Mọi lỗi trả application/problem+json (RFC 9457) kèm `code` và lỗi theo trường. */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const body = this.toProblem(exception);
    res
      .status(body.status)
      .type('application/problem+json')
      .json(body satisfies ProblemDetails);
  }

  private toProblem(exception: unknown): ProblemDetails {
    if (exception instanceof AppError)
      return this.problem(
        exception.status,
        exception.code,
        exception.detail,
        exception.fieldErrors,
      );

    if (exception instanceof NotImplementedException) {
      // Thân hàm còn TODO(SCRUM-xx): báo rõ cho người gọi thay vì lỗi 500.
      return this.problem(
        HttpStatus.NOT_IMPLEMENTED,
        'NOT_IMPLEMENTED',
        exception.message,
      );
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status >= 500) reportError(exception);
      const res = exception.getResponse();
      const message =
        typeof res === 'string'
          ? res
          : ((res as { message?: string | string[] }).message ??
            exception.message);
      return this.problem(
        status,
        CODE_BY_STATUS[status] ??
          (status >= 500 ? 'INTERNAL_ERROR' : 'VALIDATION_FAILED'),
        Array.isArray(message) ? message.join('; ') : message,
      );
    }

    this.logger.error(exception);
    reportError(exception);
    return this.problem(
      HttpStatus.INTERNAL_SERVER_ERROR,
      'INTERNAL_ERROR',
      'Máy chủ gặp lỗi. Thử lại sau.',
    );
  }

  private problem(
    status: number,
    code: ErrorCode,
    detail?: string,
    errors?: ProblemDetails['errors'],
  ): ProblemDetails {
    return {
      type: `https://aquora.vn/errors/${code.toLowerCase().replace(/_/g, '-')}`,
      title: TITLES[status] ?? 'Lỗi',
      status,
      code,
      ...(detail ? { detail } : {}),
      ...(errors?.length ? { errors } : {}),
    };
  }
}
