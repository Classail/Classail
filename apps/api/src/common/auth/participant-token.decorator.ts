import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { AppError } from '../errors/app-error';

export const PARTICIPANT_TOKEN_HEADER = 'x-participant-token';

/**
 * Token của người tham gia live (khách hoặc tài khoản), đọc từ header X-Participant-Token.
 * Thiếu header thì 401. Live service tra token bằng `hashToken()` để tìm người tham gia.
 */
export const ParticipantToken = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): string => {
    const value = ctx
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | undefined> }>().headers[
      PARTICIPANT_TOKEN_HEADER
    ];
    if (!value)
      throw new AppError(
        'UNAUTHENTICATED',
        'Thiếu header X-Participant-Token. Vào phòng trước để nhận token.',
      );
    return value;
  },
);

/** Token ngẫu nhiên 32 byte (participantToken, liên kết kích hoạt). Chỉ trả cho người dùng một lần. */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Database chỉ lưu bản băm SHA-256 của token. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
