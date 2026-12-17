import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  NotImplementedException,
} from '@nestjs/common';
import type { ErrorCode, ProblemDetails } from '@classail/contracts';
import type { Response } from 'express';
import { AppError } from './app-error';
import { reportError } from './error-tracking';

const TITLES: Partial<Record<number, string>> = {
  400: 'Dữ liệu chưa hợp lệ',
  401: 'Cần đăng nhập',
  403: 'Không có quyền',
  404: 'Không tìm thấy',
  405: 'Phương thức không được hỗ trợ',
  409: 'Trạng thái hiện tại không cho phép',
  410: 'Liên kết đã hết hạn',
  413: 'Dữ liệu quá lớn',
  415: 'Định dạng không được hỗ trợ',
  422: 'Vi phạm quy tắc nghiệp vụ',
  429: 'Gọi quá nhiều lần',
  501: 'Chưa làm',
  503: 'Dịch vụ chưa sẵn sàng',
};

/** Mã cho HttpException của Nest; chỉ dùng mã có trong ERROR_CODES, không có thì theo khoảng status. */
const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  404: 'NOT_FOUND',
  429: 'RATE_LIMITED',
  501: 'NOT_IMPLEMENTED',
};

/**
 * Thông báo cho người dùng khi Nest tự ném HttpException (ParseUUIDPipe, body quá lớn, route không có...):
 * message gốc là tiếng Anh và có thể lộ chi tiết bên trong nên chỉ ghi log, người dùng nhận câu tiếng Việt.
 */
const DETAIL_BY_STATUS: Partial<Record<number, string>> = {
  400: 'Dữ liệu gửi lên chưa hợp lệ.',
  401: 'Cần đăng nhập để dùng chức năng này.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy đường dẫn.',
  405: 'Phương thức không được hỗ trợ.',
  413: 'Dữ liệu gửi lên quá lớn.',
  415: 'Định dạng dữ liệu không được hỗ trợ.',
  429: 'Bạn thao tác quá nhanh, thử lại sau.',
  503: 'Dịch vụ chưa sẵn sàng. Thử lại sau.',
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
    if (
      typeof exception === 'object' &&
      exception !== null &&
      'type' in exception &&
      exception.type === 'entity.too.large'
    ) {
      this.logger.warn('HTTP 413: JSON request body quá lớn');
      return this.problem(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'VALIDATION_FAILED',
        'Dữ liệu gửi lên quá lớn.',
      );
    }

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
      const res = exception.getResponse();
      const message =
        typeof res === 'string'
          ? res
          : ((res as { message?: string | string[] }).message ??
            exception.message);
      const original = Array.isArray(message) ? message.join('; ') : message;
      // Message gốc (tiếng Anh) chỉ ở log máy chủ.
      if (status >= 500) {
        this.logger.error(`HTTP ${status}: ${original}`, exception.stack);
        reportError(exception);
      } else this.logger.warn(`HTTP ${status}: ${original}`);
      return this.problem(
        status,
        CODE_BY_STATUS[status] ??
          (status >= 500 ? 'INTERNAL_ERROR' : 'VALIDATION_FAILED'),
        DETAIL_BY_STATUS[status] ??
          (status >= 500
            ? 'Máy chủ gặp lỗi. Thử lại sau.'
            : 'Yêu cầu không hợp lệ.'),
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
      type: `https://classail.live/errors/${code.toLowerCase().replace(/_/g, '-')}`,
      title: TITLES[status] ?? 'Lỗi',
      status,
      code,
      ...(detail ? { detail } : {}),
      ...(errors?.length ? { errors } : {}),
    };
  }
}
