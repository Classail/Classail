import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import type { LiveRosterView, ParticipantView } from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { LivePolicy } from './live.policy';
import {
  LIVE_REPOSITORY,
  type LiveRepository,
  type LiveSessionWithQuiz,
} from './live.repository';

/**
 * Đối chiếu người tham gia live lớp với danh sách lớp (F14, SCRUM-149; BRD v0.7 RB-22, RB-24, RB-58).
 * Tự gắn khi vào phòng nằm ở LiveService.join: mã định danh của form khớp MSSV của sinh viên đang trong lớp thì ghi
 * linkedAccountId, linkedAt, linkedManually = false. Service này lo phần sau phiên: xem, ghép tay, cho vào lại.
 */
@Injectable()
export class LiveRosterService {
  constructor(
    @Inject(LIVE_REPOSITORY)
    private readonly repo: LiveRepository,
    private readonly policy: LivePolicy,
    private readonly clock: ClockService,
  ) {}

  /**
   * GET /live-sessions/{id}/roster — người đã gắn, người "Ngoài danh sách", sinh viên vắng.
   * Quy tắc: chỉ chủ phiên; chỉ phiên CLASS (phiên mở thì LIVE_MODE_MISMATCH); dùng danh sách lớp hiện tại.
   */
  async getRoster(user: AuthUser, sessionId: string): Promise<LiveRosterView> {
    const session = await this.findHostedClassSession(user, sessionId);
    throw new NotImplementedException(
      `TODO(SCRUM-149): đối chiếu người tham gia phiên ${session.id} với danh sách lớp ${session.classId}`,
    );
  }

  /**
   * PATCH /live-sessions/{id}/participants/{participantId}/link — ghép tay hoặc bỏ gắn (RB-58).
   * Quy tắc: chủ phiên, phiên CLASS; accountId phải là sinh viên đang trong lớp (NOT_IN_CLASS_ROSTER); sinh viên đã
   * gắn với người khác trong phiên thì STUDENT_ALREADY_LINKED (database cũng chặn bằng unique); ghi linkedManually =
   * true, linkedAt = clock.now(); accountId null là bỏ gắn. Trả ParticipantView kèm linkedStudent.
   */
  async link(
    user: AuthUser,
    sessionId: string,
    participantId: string,
    accountId: string | null,
  ): Promise<ParticipantView> {
    const session = await this.findHostedClassSession(user, sessionId);
    throw new NotImplementedException(
      `TODO(SCRUM-149): gắn người tham gia ${participantId} của phiên ${session.id} với ${accountId ?? 'không ai'} lúc ${this.clock.now().toISOString()}`,
    );
  }

  /**
   * POST /live-sessions/{id}/participants/{participantId}/allow-rejoin — cho MSSV này vào lại từ thiết bị khác (RB-58).
   * Quy tắc: chủ phiên, phiên chưa ENDED; ghi rejoinAllowedAt = clock.now(). Lần vào kế tiếp với cùng mã định danh
   * (LiveService.join) thay token cũ, xoá rejoinAllowedAt; không có mốc này thì join trả STUDENT_ALREADY_JOINED. Trả 204.
   */
  async allowRejoin(
    user: AuthUser,
    sessionId: string,
    participantId: string,
  ): Promise<void> {
    const session = await this.findHostedClassSession(user, sessionId);
    throw new NotImplementedException(
      `TODO(SCRUM-149): cho người tham gia ${participantId} của phiên ${session.id} vào lại`,
    );
  }

  /** Khung dựng sẵn: không có phiên thì LIVE_NOT_FOUND; không phải chủ phiên thì NOT_OWNER; phiên mở thì LIVE_MODE_MISMATCH. */
  private async findHostedClassSession(
    user: AuthUser,
    sessionId: string,
  ): Promise<LiveSessionWithQuiz & { classId: string }> {
    const session = await this.repo.findSessionById(sessionId);
    if (!session)
      throw new AppError('LIVE_NOT_FOUND', 'Không tìm thấy phiên live.');
    this.policy.assertHost(user, session);
    if (session.kind !== 'CLASS' || !session.classId)
      throw new AppError(
        'LIVE_MODE_MISMATCH',
        'Chỉ phiên live ở lớp mới đối chiếu được danh sách lớp.',
      );
    return session as LiveSessionWithQuiz & { classId: string };
  }
}
