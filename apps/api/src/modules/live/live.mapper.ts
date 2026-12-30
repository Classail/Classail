import {
  correctAnswerOf,
  isGradedType,
  questionTypeOf,
} from '@classail/contracts';
import type {
  AvatarInput,
  LiveHostView,
  LiveQuestionOutcome,
  LiveRoomLookup,
  LiveSignalState,
  ParticipantStateView,
  ParticipantView,
  AnyQuestionForPlayer,
  AnyQuestionSnapshot,
  LiveForm,
} from '@classail/contracts';
import {
  toPlayerMedia,
  toQuestionForPlayer as toPlayerQuestion,
  type QuestionImageMap,
} from '../../common/questions';
import type { AnswerValue } from '@classail/contracts';
import type {
  LiveParticipant,
  LiveSession,
} from '../../generated/prisma/client';
import type {
  LiveSessionWithQuiz,
  ParticipantWithAnswers,
} from './live.repository';
import { sessionTheme } from './live.theme';

// Đổi bản ghi database sang response ở @classail/contracts. Không trả thẳng bản ghi Prisma ra ngoài.
// Người chơi không bao giờ nhận correctIndex trong câu hỏi (RB-16): mọi câu hỏi gửi cho người chơi đi qua
// toQuestionForPlayer. Đúng sai và đáp án đúng của câu đã khoá chỉ đi qua toQuestionOutcome (ngoại lệ RB-16, AC-58).
// Mọi mốc thời gian là giờ máy chủ, đổi bằng toISOString() (NFR-09).

/** Mẫu đã làm: bản chụp câu hỏi trong cột Json, ghi lúc tạo phiên (RB-04). */
export function readSnapshot(
  session: Pick<LiveSession, 'questions'>,
): AnyQuestionSnapshot[] {
  return session.questions as unknown as AnyQuestionSnapshot[];
}

/** Mẫu đã làm: nhân vật trong cột Json (RB-35). */
export function readAvatar(
  participant: Pick<LiveParticipant, 'avatar'>,
): AvatarInput {
  return participant.avatar as unknown as AvatarInput;
}

/**
 * Câu hỏi cho người chơi, bỏ correctIndex (RB-16), kèm ảnh không có imageId (RB-157). `images` là kết quả
 * QuestionImagesService.resolve do service lấy trước; bắt buộc truyền để không chỗ nào quên ảnh.
 */
export function toQuestionForPlayer(
  snapshot: AnyQuestionSnapshot,
  index: number,
  images: QuestionImageMap,
): AnyQuestionForPlayer {
  return {
    ...toPlayerQuestion(snapshot, index),
    ...toPlayerMedia(snapshot, images),
  };
}

/**
 * Phần trạng thái chung gửi kèm tín hiệu khi câu `index` vừa mở cho cả phòng lúc `openedAt` (ADR-0016): câu hỏi dạng
 * người chơi qua toQuestionForPlayer (không có đáp án, RB-16; có ảnh, không có imageId) và mốc khoá câu openedAt + questionDuration (RB-26),
 * đúng như GET …/participants/me sẽ trả cho mọi người trong phòng. undefined khi bản chụp không có câu đó: tín hiệu
 * đi không kèm trạng thái và máy khách gọi lại REST.
 */
export function toOpenedSignalState(
  session: Pick<LiveSession, 'questions' | 'questionDuration'>,
  index: number,
  openedAt: Date,
  images: QuestionImageMap,
): LiveSignalState | undefined {
  const snapshot = readSnapshot(session)[index];
  if (!snapshot) return undefined;
  return {
    status: 'RUNNING',
    question: toQuestionForPlayer(snapshot, index, images),
    questionEndsAt: new Date(
      openedAt.getTime() + session.questionDuration * 1000,
    ).toISOString(),
  };
}

/** Phần trạng thái chung gửi kèm tín hiệu session.ended: không còn câu nào mở (ADR-0016). */
export const ENDED_SIGNAL_STATE: LiveSignalState = {
  status: 'ENDED',
  question: null,
  questionEndsAt: null,
};

/** Mẫu đã làm: kết quả tìm phòng theo PIN (G-01, G-07). Chỉ phòng CHỜ nhận người mới (RB-06, RB-07). */
export function toRoomLookup(session: LiveSessionWithQuiz): LiveRoomLookup {
  return {
    sessionId: session.id,
    status: session.status,
    kind: session.kind,
    title: session.title,
    joinable: session.status === 'WAITING',
    form: session.joinForm as LiveForm | null,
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
  return {
    id: participant.id,
    name: participant.name,
    avatar: readAvatar(participant),
    joinedAt: participant.joinedAt.toISOString(),
    currentIndex: progress.currentIndex,
    answeredCurrent: participant.answers.some(
      (a) => a.questionIndex === progress.currentIndex,
    ),
    finished: progress.finished,
  };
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
  images: QuestionImageMap,
): LiveHostView {
  const questions = readSnapshot(session);
  const current =
    session.advanceMode === 'TEACHER' && session.currentIndex !== null
      ? questions[session.currentIndex]
      : undefined;
  return {
    id: session.id,
    pin: session.pin,
    title: session.title,
    kind: session.kind,
    classId: session.classId,
    form: session.joinForm as LiveForm | null,
    advanceMode: session.advanceMode,
    questionDuration: session.questionDuration,
    status: session.status,
    hideAvatars: session.hideAvatars,
    speedScoring: session.speedScoring,
    ...sessionTheme(session, serverTime),
    questionCount: questions.length,
    currentIndex:
      session.advanceMode === 'TEACHER' ? session.currentIndex : null,
    currentQuestion:
      current && session.currentIndex !== null
        ? {
            ...toQuestionForPlayer(current, session.currentIndex, images),
            correctIndex:
              stats.revealAnswer && 'correctIndex' in current
                ? current.correctIndex
                : null,
          }
        : null,
    questionStartedAt:
      session.advanceMode === 'TEACHER'
        ? (session.questionStartedAt?.toISOString() ?? null)
        : null,
    questionEndsAt: stats.questionEndsAt?.toISOString() ?? null,
    answeredCount: stats.answeredCount,
    participantCount: stats.participantCount,
    startedAt: session.startedAt?.toISOString() ?? null,
    endedAt: session.endedAt?.toISOString() ?? null,
    serverTime: serverTime.toISOString(),
  };
}

/** Câu người chơi đang làm, do service tính bằng strategy. */
export interface PlayerQuestion {
  index: number;
  /** Mốc khoá câu theo giờ máy chủ (RB-26). */
  endsAt: Date;
}

/**
 * Đúng sai của chính người chơi ở câu `index` đã khoá (ngoại lệ RB-16, AC-58). Câu không chấm (POLL, OPEN_ENDED,
 * RB-17a): correct và correctAnswer null. Câu có chấm: correct theo live_answers.correct đã lưu, chưa trả lời là
 * false; correctAnswer theo vị trí hiển thị (correctAnswerOf). Không có điểm, hạng hay giải thích (RB-28, RB-103).
 */
export function toQuestionOutcome(
  snapshot: AnyQuestionSnapshot,
  index: number,
  participant: ParticipantWithAnswers,
): LiveQuestionOutcome {
  const answer = participant.answers.find((a) => a.questionIndex === index);
  const graded = isGradedType(questionTypeOf(snapshot));
  return {
    questionIndex: index,
    answered: !!answer,
    correct: graded ? (answer?.correct ?? false) : null,
    correctAnswer: graded ? correctAnswerOf(snapshot) : null,
  };
}

/**
 * Trạng thái của người chơi (G-02 đến G-06, kết nối lại). question: toQuestionForPlayer của `current`
 * (không có correctIndex, RB-16), null khi phiên chưa chạy, đã kết thúc hoặc người này đã làm hết câu.
 * myChoice: đáp án đã gửi cho câu hiện tại, không kèm đúng sai. kicked: kickedAt khác null (RB-41).
 * lastResult: toQuestionOutcome của `current` chỉ khi service cho revealResult (câu đã khoá ở chế độ giáo viên
 * chuyển câu); còn lại null.
 */
export function toParticipantState(
  session: LiveSession,
  participant: ParticipantWithAnswers,
  progress: ProgressView,
  current: PlayerQuestion | null,
  serverTime: Date,
  images: QuestionImageMap,
  revealResult = false,
): ParticipantStateView {
  const snapshot = current ? readSnapshot(session)[current.index] : undefined;
  return {
    sessionId: session.id,
    status: session.status,
    theme: sessionTheme(session, serverTime).theme,
    participant: toParticipantView(participant, progress),
    questionCount: readSnapshot(session).length,
    question:
      snapshot && current
        ? toQuestionForPlayer(snapshot, current.index, images)
        : null,
    questionEndsAt: current?.endsAt.toISOString() ?? null,
    myChoice: current
      ? (participant.answers.find((a) => a.questionIndex === current.index)
          ?.choice ?? null)
      : null,
    myResponse: current
      ? ((participant.answers.find((a) => a.questionIndex === current.index)
          ?.response as AnswerValue | null | undefined) ?? null)
      : null,
    lastResult:
      revealResult && snapshot && current
        ? toQuestionOutcome(snapshot, current.index, participant)
        : null,
    kicked: participant.kickedAt !== null,
    serverTime: serverTime.toISOString(),
  };
}
