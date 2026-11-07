import { NotImplementedException } from '@nestjs/common';
import type {
  AvatarInput,
  LiveHostView,
  LiveRoomLookup,
  ParticipantStateView,
  ParticipantView,
  QuestionForPlayer,
  QuestionSnapshot,
} from '@aquora/contracts';
import type {
  LiveParticipant,
  LiveSession,
} from '../../generated/prisma/client';
import type {
  LiveSessionWithQuiz,
  ParticipantWithAnswers,
} from './live.repository';

// Đổi bản ghi database sang response ở @aquora/contracts. Không trả thẳng bản ghi Prisma ra ngoài.
// Người chơi không bao giờ nhận correctIndex (RB-16): mọi câu hỏi gửi cho người chơi đi qua toQuestionForPlayer.
// Mọi mốc thời gian là giờ máy chủ, đổi bằng toISOString() (NFR-09).

/** Mẫu đã làm: bản chụp câu hỏi trong cột Json, ghi lúc tạo phiên (RB-04). */
export function readSnapshot(
  session: Pick<LiveSession, 'questions'>,
): QuestionSnapshot[] {
  return session.questions as unknown as QuestionSnapshot[];
}

/** Mẫu đã làm: nhân vật trong cột Json (RB-35). */
export function readAvatar(
  participant: Pick<LiveParticipant, 'avatar'>,
): AvatarInput {
  return participant.avatar as unknown as AvatarInput;
}

/** Mẫu đã làm: câu hỏi cho người chơi, bỏ correctIndex (RB-16). */
export function toQuestionForPlayer(
  snapshot: QuestionSnapshot,
  index: number,
): QuestionForPlayer {
  return { index, text: snapshot.text, options: snapshot.options };
}

/** Mẫu đã làm: kết quả tìm phòng theo PIN (G-01, G-07). Chỉ phòng CHỜ nhận người mới (RB-06, RB-07). */
export function toRoomLookup(session: LiveSessionWithQuiz): LiveRoomLookup {
  return {
    sessionId: session.id,
    status: session.status,
    kind: session.kind,
    title: session.title,
    joinable: session.status === 'WAITING',
  };
}

/** Tiến độ của một người tại lúc đọc, do service tính bằng strategy (TEACHER theo phiên, AUTO riêng từng người). */
export interface ProgressView {
  currentIndex: number;
  finished: boolean;
}

/**
 * Một dòng trong sảnh và bảng tiến độ (T-05, T-06, G-02). answeredCurrent: có đáp án cho
 * progress.currentIndex. Không có email, không có đúng sai hay điểm (RB-16, RB-29, RB-39).
 * Ẩn nhân vật (RB-42) là việc của màn chiếu: vẫn trả avatar, không đổi dữ liệu nhân vật.
 */
export function toParticipantView(
  participant: ParticipantWithAnswers,
  progress: ProgressView,
): ParticipantView {
  throw new NotImplementedException(
    `TODO(SCRUM-94): đổi người tham gia ${participant.id} (câu ${progress.currentIndex}, xong ${progress.finished}) sang ParticipantView, avatar qua readAvatar, joinedAt ISO`,
  );
}

export interface HostViewStats {
  participantCount: number;
  answeredCount: number;
  /** Mốc khoá câu hiện tại (questionStartedAt + questionDuration); null khi chưa có câu mở (RB-26). */
  questionEndsAt: Date | null;
  /** true khi câu hiện tại đã khoá hoặc phiên đã kết thúc; chỉ lúc đó host mới thấy correctIndex (RB-16). */
  revealAnswer: boolean;
}

/**
 * Màn host (T-05 đến T-07). title là tên quiz chụp lúc tạo phiên (RB-04); questionCount theo readSnapshot.
 * currentQuestion (chỉ chế độ giáo viên, câu currentIndex): toQuestionForPlayer kèm correctIndex khi
 * stats.revealAnswer, còn lại correctIndex null. Chế độ tự động không có câu chung: currentQuestion null.
 */
export function toLiveHostView(
  session: LiveSessionWithQuiz,
  stats: HostViewStats,
  serverTime: Date,
): LiveHostView {
  throw new NotImplementedException(
    `TODO(SCRUM-94): dựng LiveHostView cho phiên ${session.id} (${stats.participantCount} người, ${stats.answeredCount} đã trả lời, khoá lúc ${stats.questionEndsAt?.toISOString() ?? 'null'}, hiện đáp án ${stats.revealAnswer}) với serverTime ${serverTime.toISOString()}`,
  );
}

/** Câu người chơi đang làm, do service tính bằng strategy. */
export interface PlayerQuestion {
  index: number;
  /** Mốc khoá câu theo giờ máy chủ (RB-26). */
  endsAt: Date;
}

/**
 * Trạng thái của người chơi (G-02 đến G-06, kết nối lại). question: toQuestionForPlayer của `current`
 * (không có correctIndex, RB-16), null khi phiên chưa chạy, đã kết thúc hoặc người này đã làm hết câu.
 * myChoice: đáp án đã gửi cho câu hiện tại, không kèm đúng sai. kicked: kickedAt khác null (RB-41).
 */
export function toParticipantState(
  session: LiveSession,
  participant: ParticipantWithAnswers,
  progress: ProgressView,
  current: PlayerQuestion | null,
  serverTime: Date,
): ParticipantStateView {
  throw new NotImplementedException(
    `TODO(SCRUM-94): dựng ParticipantStateView cho ${participant.id} trong phiên ${session.id} (câu ${current?.index ?? progress.currentIndex}, khoá lúc ${current?.endsAt.toISOString() ?? 'null'}) với serverTime ${serverTime.toISOString()}`,
  );
}
