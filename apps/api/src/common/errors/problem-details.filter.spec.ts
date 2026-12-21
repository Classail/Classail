// Test mẫu cho định dạng lỗi chung (SCRUM-89, docs/backend/rest-api.md mục 1): mọi lỗi ra RFC 9457 kèm `code`.
import { reportError, scrubEvent } from './error-tracking';
import {
  ArgumentsHost,
  BadRequestException,
  ForbiddenException,
  HttpException,
  Logger,
  MethodNotAllowedException,
  NotFoundException,
  NotImplementedException,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { ProblemDetails } from '@classail/contracts';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsInt,
  IsString,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { createValidationPipe } from '../http/validation-pipe';
import { AppError } from './app-error';
import { ProblemDetailsFilter } from './problem-details.filter';

// Theo dõi lỗi nào được gửi Sentry: chỉ lỗi 5xx (lỗi không lường trước), không gửi lỗi 4xx do người gọi.
jest.mock('./error-tracking', () => ({
  ...jest.requireActual('./error-tracking'),
  reportError: jest.fn(),
}));

class OptionDto {
  @IsString({ message: 'Đáp án phải là chuỗi.' })
  @MinLength(1, { message: 'Đáp án không được để trống.' })
  text!: string;
}

class QuestionDto {
  @IsString({ message: 'Nội dung câu hỏi phải là chuỗi.' })
  @MinLength(1, { message: 'Nội dung câu hỏi không được để trống.' })
  text!: string;

  @ValidateNested({ each: true })
  @Type(() => OptionDto)
  @ArrayMinSize(2, { message: 'Câu hỏi cần ít nhất 2 đáp án.' })
  options!: OptionDto[];
}

class QuizDto {
  @IsString({ message: 'Tên quiz phải là chuỗi.' })
  @MinLength(1, { message: 'Tên quiz không được để trống.' })
  title!: string;

  @IsInt({ message: 'Thời gian mỗi câu phải là số nguyên.' })
  @Min(5, { message: 'Thời gian mỗi câu tối thiểu 5 giây.' })
  questionDuration!: number;

  @ValidateNested({ each: true })
  @Type(() => QuestionDto)
  questions!: QuestionDto[];
}

/** Chạy filter như Nest làm khi một route ném lỗi, trả status, content-type và body đã gửi. */
function render(exception: unknown) {
  const res = {
    status: jest.fn().mockReturnThis(),
    type: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  const host = {
    switchToHttp: () => ({ getResponse: () => res }),
  } as unknown as ArgumentsHost;
  new ProblemDetailsFilter().catch(exception, host);
  return {
    status: res.status.mock.calls[0][0] as number,
    contentType: res.type.mock.calls[0][0] as string,
    body: res.json.mock.calls[0][0] as ProblemDetails,
  };
}

/** Lỗi mà ValidationPipe toàn cục ném ra khi body không hợp lệ. */
async function validationError(body: unknown): Promise<unknown> {
  try {
    await createValidationPipe().transform(body, {
      type: 'body',
      metatype: QuizDto,
    });
  } catch (e) {
    return e;
  }
  throw new Error('Body hợp lệ, không có lỗi để kiểm tra');
}

describe('ProblemDetailsFilter', () => {
  it('lỗi nghiệp vụ: status theo mã, application/problem+json, thông báo tiếng Việt', () => {
    const { status, contentType, body } = render(
      new AppError('ASSIGNMENT_CLOSED', 'Bài đã đóng, không lưu thêm được.'),
    );

    expect(status).toBe(409);
    expect(contentType).toBe('application/problem+json');
    expect(body).toEqual({
      type: 'https://classail.live/errors/assignment-closed',
      title: 'Trạng thái hiện tại không cho phép',
      status: 409,
      code: 'ASSIGNMENT_CLOSED',
      detail: 'Bài đã đóng, không lưu thêm được.',
    });
  });

  it('không có quyền và không tìm thấy dùng 403, 404 với mã riêng của mô-đun', () => {
    expect(render(new AppError('NOT_OWNER')).body).toMatchObject({
      status: 403,
      code: 'NOT_OWNER',
      title: 'Không có quyền',
    });
    expect(render(new AppError('CLASS_NOT_FOUND')).body).toMatchObject({
      status: 404,
      code: 'CLASS_NOT_FOUND',
      title: 'Không tìm thấy',
    });
  });

  it('hết hạn trả 410 để giao diện hiện trạng thái "liên kết đã hết hạn"', () => {
    expect(render(new AppError('INVITATION_EXPIRED')).body).toMatchObject({
      status: 410,
      code: 'INVITATION_EXPIRED',
    });
  });

  it('dữ liệu không hợp lệ: 400 VALIDATION_FAILED kèm lỗi theo từng trường, có đường dẫn mảng lồng nhau', async () => {
    const error = await validationError({
      title: '',
      questionDuration: 2,
      questions: [
        {
          text: 'Thủ đô của Việt Nam?',
          options: [{ text: 'Hà Nội' }, { text: 'Huế' }],
        },
        { text: '', options: [{ text: 'A' }, { text: '' }] },
      ],
    });
    const { status, body } = render(error);

    expect(status).toBe(400);
    expect(body.code).toBe('VALIDATION_FAILED');
    expect(body.detail).toBe('Có 4 trường chưa hợp lệ.');
    expect(body.errors).toEqual([
      { field: 'title', message: 'Tên quiz không được để trống.' },
      {
        field: 'questionDuration',
        message: 'Thời gian mỗi câu tối thiểu 5 giây.',
      },
      {
        field: 'questions[1].text',
        message: 'Nội dung câu hỏi không được để trống.',
      },
      {
        field: 'questions[1].options[1].text',
        message: 'Đáp án không được để trống.',
      },
    ]);
  });

  it('trường lạ trong body bị từ chối, không âm thầm bỏ qua', async () => {
    const { body } = render(
      await validationError({
        title: 'Cấu trúc dữ liệu',
        questionDuration: 20,
        questions: [],
        isAdmin: true,
      }),
    );

    expect(body.code).toBe('VALIDATION_FAILED');
    expect(body.errors).toEqual([
      { field: 'isAdmin', message: 'Trường này không được phép gửi lên.' },
    ]);
  });

  it('hàm còn TODO trả 501 NOT_IMPLEMENTED kèm tên task thay vì 500', () => {
    const { status, body } = render(
      new NotImplementedException('TODO(SCRUM-91): tạo quiz nháp'),
    );

    expect(status).toBe(501);
    expect(body).toMatchObject({
      code: 'NOT_IMPLEMENTED',
      detail: 'TODO(SCRUM-91): tạo quiz nháp',
    });
  });

  it('HttpException của Nest (route không tồn tại) đổi sang mã chung và thông báo tiếng Việt, message gốc chỉ vào log', () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    expect(
      render(new NotFoundException('Cannot GET /api/v1/x')).body,
    ).toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
      detail: 'Không tìm thấy đường dẫn.',
    });
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Cannot GET /api/v1/x'),
    );
    warn.mockRestore();
  });

  it('HttpException 4xx khác của Nest (ParseUUIDPipe, body quá lớn...) không lộ message tiếng Anh, mã theo ERROR_CODES', () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    const uuid = render(
      new BadRequestException('Validation failed (uuid is expected)'),
    );
    expect(uuid.body).toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      title: 'Dữ liệu chưa hợp lệ',
      detail: 'Dữ liệu gửi lên chưa hợp lệ.',
    });
    expect(uuid.body.detail).not.toContain('uuid is expected');

    expect(render(new PayloadTooLargeException()).body).toMatchObject({
      status: 413,
      code: 'VALIDATION_FAILED',
      detail: 'Dữ liệu gửi lên quá lớn.',
    });
    expect(render(new UnsupportedMediaTypeException()).body).toMatchObject({
      status: 415,
      code: 'VALIDATION_FAILED',
      detail: 'Định dạng dữ liệu không được hỗ trợ.',
    });
    expect(render(new MethodNotAllowedException()).body).toMatchObject({
      status: 405,
      code: 'VALIDATION_FAILED',
      detail: 'Phương thức không được hỗ trợ.',
    });
    expect(
      render(new ForbiddenException('Forbidden resource')).body,
    ).toMatchObject({
      status: 403,
      code: 'VALIDATION_FAILED',
      detail: 'Bạn không có quyền thực hiện thao tác này.',
    });
    // Status 4xx không có trong bảng: câu chung theo khoảng, không phải message gốc.
    expect(render(new HttpException('I am a teapot', 418)).body).toMatchObject({
      status: 418,
      code: 'VALIDATION_FAILED',
      detail: 'Yêu cầu không hợp lệ.',
    });
    warn.mockRestore();
  });

  it('body-parser quá giới hạn trả 413 application/problem+json bằng tiếng Việt', () => {
    const error = Object.assign(new Error('request entity too large'), {
      type: 'entity.too.large',
      status: 413,
      statusCode: 413,
    });

    const { status, contentType, body } = render(error);

    expect(status).toBe(413);
    expect(contentType).toBe('application/problem+json');
    expect(body).toMatchObject({
      status: 413,
      code: 'VALIDATION_FAILED',
      detail: 'Dữ liệu gửi lên quá lớn.',
    });
  });

  /** Lỗi body-parser thật (http-errors): status 4xx, `expose` true, `type` cho biết loại lỗi. */
  const bodyParserError = (type: string, status: number, message: string) =>
    Object.assign(new Error(message), {
      type,
      status,
      statusCode: status,
      expose: true,
    });

  it.each([
    [
      'charset không hỗ trợ',
      bodyParserError(
        'charset.unsupported',
        415,
        'unsupported charset "LATIN2"',
      ),
      415,
      'Định dạng dữ liệu không được hỗ trợ.',
    ],
    [
      'content-encoding không hỗ trợ',
      bodyParserError(
        'encoding.unsupported',
        415,
        'unsupported content encoding "br2"',
      ),
      415,
      'Định dạng dữ liệu không được hỗ trợ.',
    ],
    [
      'người gọi huỷ request khi đang gửi body',
      bodyParserError('request.aborted', 400, 'request aborted'),
      400,
      'Dữ liệu gửi lên chưa hợp lệ.',
    ],
  ])(
    'lỗi đọc body (%s) trả đúng mã 4xx bằng tiếng Việt, không báo Sentry (SCRUM-367)',
    (_name, exception, status, detail) => {
      const warn = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      jest.mocked(reportError).mockClear();

      const result = render(exception);

      expect(result.status).toBe(status);
      expect(result.contentType).toBe('application/problem+json');
      expect(result.body).toMatchObject({
        status,
        code: 'VALIDATION_FAILED',
        detail,
      });
      expect(reportError).not.toHaveBeenCalled();
      warn.mockRestore();
    },
  );

  it('lỗi có status 5xx hoặc không `expose` vẫn là 500 INTERNAL_ERROR và báo Sentry', () => {
    const log = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    jest.mocked(reportError).mockClear();

    const hidden = Object.assign(
      new Error('stream encoding should not be set'),
      {
        type: 'stream.encoding.set',
        status: 500,
        expose: false,
      },
    );
    const notExposed = Object.assign(new Error('secret detail'), {
      status: 400,
      expose: false,
    });

    for (const exception of [hidden, notExposed]) {
      expect(render(exception).body).toMatchObject({
        status: 500,
        code: 'INTERNAL_ERROR',
        detail: 'Máy chủ gặp lỗi. Thử lại sau.',
      });
    }
    expect(reportError).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });

  it('HttpException 5xx của Nest: INTERNAL_ERROR, thông báo tiếng Việt, message gốc vào log lỗi', () => {
    const error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    expect(
      render(new ServiceUnavailableException('Redis down at 10.0.0.5')).body,
    ).toMatchObject({
      status: 503,
      code: 'INTERNAL_ERROR',
      detail: 'Dịch vụ chưa sẵn sàng. Thử lại sau.',
    });
    expect(render(new HttpException('Bad gateway', 502)).body).toMatchObject({
      status: 502,
      code: 'INTERNAL_ERROR',
      detail: 'Máy chủ gặp lỗi. Thử lại sau.',
    });
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('Redis down at 10.0.0.5'),
      expect.anything(),
    );
    error.mockRestore();
  });

  it('lỗi không lường trước: 500 INTERNAL_ERROR, không lộ thông tin bên trong', () => {
    const log = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    const { status, body } = render(
      new Error('connect ECONNREFUSED 10.0.0.5:6543 password=...'),
    );

    expect(status).toBe(500);
    expect(body).toEqual({
      type: 'https://classail.live/errors/internal-error',
      title: 'Lỗi',
      status: 500,
      code: 'INTERNAL_ERROR',
      detail: 'Máy chủ gặp lỗi. Thử lại sau.',
    });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('lỗi xác thực JWT Supabase (SCRUM-21): trả 401 UNAUTHENTICATED', () => {
    const { status, body } = render(
      new AppError('UNAUTHENTICATED', 'Cần đăng nhập để dùng chức năng này.'),
    );

    expect(status).toBe(401);
    expect(body).toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
      detail: 'Cần đăng nhập để dùng chức năng này.',
    });
  });
});

describe('scrubEvent (F37, NFR-06)', () => {
  it('bỏ người dùng, body, cookie, query và header chứa token trước khi gửi Sentry', () => {
    const event = scrubEvent({
      type: undefined,
      user: { id: 'acc', email: 'sv@hcmus.edu.vn', ip_address: '1.2.3.4' },
      request: {
        url: 'https://api/x',
        data: { answer: 2 },
        cookies: { sb: 'x' },
        query_string: 'email=sv@hcmus.edu.vn',
        headers: {
          Authorization: 'Bearer t',
          'X-Participant-Token': 'p',
          'user-agent': 'UA',
        },
      },
    });
    expect(event.user).toBeUndefined();
    expect(event.request).toEqual({
      url: 'https://api/x',
      headers: { 'user-agent': 'UA' },
    });
  });
});
