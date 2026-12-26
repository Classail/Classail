import type {
  LiveHostView,
  LiveSignal,
  LiveSignalReason,
  ParticipantStateView,
} from '@classail/contracts';

/**
 * Việc hook đồng bộ (useLiveSync) làm tiếp sau khi màn hình đã xem một tín hiệu (ADR-0016):
 * - `refresh`: gọi lại REST theo lịch thường của vai (người chơi rải 100–300 ms, chủ phiên gần như ngay).
 * - `refresh-now`: gọi lại REST ngay, không rải (tín hiệu riêng một người, ví dụ bị loại).
 * - `reconcile`: màn hình đã đổi theo trạng thái kèm tín hiệu; chỉ đối chiếu lại bằng REST ở nền, rải rộng.
 * - `handled`: không cần gọi REST.
 */
export type SignalHandling =
  'refresh' | 'refresh-now' | 'reconcile' | 'handled';

/**
 * Dựng trạng thái mới của người chơi từ trạng thái đang hiển thị và phần trạng thái chung kèm tín hiệu cả phòng, để
 * đổi màn ngay lúc nhận tín hiệu thay vì chờ một lượt GET …/participants/me (ADR-0016).
 *
 * Phần riêng của người chơi suy ra được khi câu vừa mở: chưa trả lời (myChoice, myResponse null), chưa có đúng sai
 * (lastResult null). Trả null khi không áp được và phải gọi lại REST: tín hiệu không kèm trạng thái, người chơi đã
 * bị loại, hoặc tín hiệu lùi về câu cũ hơn câu đang làm (chế độ tự động mỗi người một nhịp, RB-38). Trả lại đúng
 * `current` khi tín hiệu lặp lại câu đang hiển thị (session.started và question.opened phát liền nhau).
 */
export function applySignalToParticipant(
  current: ParticipantStateView,
  signal: LiveSignal,
): ParticipantStateView | null {
  const state = signal.state;
  if (!state || signal.sessionId !== current.sessionId || current.kicked)
    return null;
  if (state.status === 'ENDED')
    return current.status === 'ENDED'
      ? current
      : {
          ...current,
          status: 'ENDED',
          question: null,
          questionEndsAt: null,
          myChoice: null,
          myResponse: null,
          lastResult: null,
          serverTime: signal.serverTime,
        };
  if (state.status !== 'RUNNING' || !state.question || !state.questionEndsAt)
    return null;
  if (current.status === 'ENDED') return null;
  const shown = current.status === 'RUNNING' ? current.question : null;
  if (shown && shown.index > state.question.index) return null;
  if (shown && shown.index === state.question.index) return current;
  return {
    ...current,
    status: 'RUNNING',
    question: state.question,
    questionEndsAt: state.questionEndsAt,
    myChoice: null,
    myResponse: null,
    lastResult: null,
    participant: {
      ...current.participant,
      currentIndex: state.question.index,
      answeredCurrent: false,
      finished: false,
    },
    serverTime: signal.serverTime,
  };
}

/**
 * Số người đã trả lời kèm tín hiệu answer.received (chỉ chủ phiên nhận): tăng ngay con số trên màn chủ phiên mà
 * không gọi REST. Tín hiệu có thể tới lệch thứ tự nên chỉ nhận số lớn hơn số đang hiển thị, và chỉ cho đúng câu
 * đang mở ở chế độ giáo viên chuyển câu. Trả null khi tín hiệu không áp được (phải gọi lại REST như trước).
 */
export function applyAnsweredToHost(
  current: LiveHostView,
  signal: LiveSignal,
): LiveHostView | null {
  const answered = signal.answered;
  if (
    !answered ||
    signal.sessionId !== current.id ||
    current.advanceMode !== 'TEACHER' ||
    current.status !== 'RUNNING' ||
    current.currentIndex !== answered.questionIndex
  )
    return null;
  return answered.count > current.answeredCount
    ? { ...current, answeredCount: answered.count }
    : current;
}

/**
 * Host view sẽ hiển thị khi máy chủ trả bản `next` trong lúc màn đang hiện `shown`. Số đã trả lời của một câu chỉ
 * tăng (đáp án không bị xoá, sau khi bắt đầu không loại được người), mà tín hiệu answer.received không nâng mốc
 * serverTime của màn: một GET đếm trước các tín hiệu vừa áp vẫn qua được kiểm tra serverTime. Giữ số lớn hơn để con
 * số trên màn chiếu không nhảy lùi (ADR-0016 mục 4).
 */
export function mergeHostView(
  shown: LiveHostView | null,
  next: LiveHostView,
): LiveHostView {
  const sameQuestion =
    shown?.status === 'RUNNING' &&
    next.status === 'RUNNING' &&
    next.advanceMode === 'TEACHER' &&
    shown.currentIndex === next.currentIndex;
  return sameQuestion && shown.answeredCount > next.answeredCount
    ? { ...next, answeredCount: shown.answeredCount }
    : next;
}

/**
 * Lý do tín hiệu mà LiveHostView phủ hết: có bản host view mới hơn tín hiệu là đủ. Các lý do còn lại (người vào, đổi
 * nhân vật, rời phòng, đáp án ở chế độ tự động) đổi cả danh sách người, thứ không có serverTime để so, nên luôn phải
 * tải lại danh sách.
 */
export const HOST_VIEW_REASONS: readonly LiveSignalReason[] = [
  'session.started',
  'question.opened',
  'session.ended',
  'session.updated',
  'session.theme_changed',
];

/** Tín hiệu gác lại trong lúc một thao tác ghi của chính tab chủ phiên đang chạy. */
export interface DeferredHostSignals {
  /** serverTime (ms) lớn nhất của các tín hiệu mà host view phủ hết. */
  viewAt: number;
  /** Có tín hiệu đổi danh sách người. */
  people: boolean;
}

export interface HostSignalContext {
  /** Host view đang hiển thị. */
  session: LiveHostView | null;
  /** Tab này đang chạy một thao tác ghi (nút điều khiển hoặc lưu cài đặt sảnh). */
  writing: boolean;
  /** Cột "Người tham gia" đang mở (từng dòng hiện đã trả lời hay chưa). */
  peopleOpen: boolean;
  /** serverTime (ms) của host view mới nhất nhận từ response của chính một thao tác ghi. */
  ownViewAt: number;
}

export interface HostSignalRoute {
  /** Host view sau khi áp số đã trả lời kèm tín hiệu; null khi tín hiệu không đổi gì trên màn. */
  session: LiveHostView | null;
  handling: SignalHandling;
  /** Tín hiệu bị gác lại vì đang có thao tác ghi: thuộc loại nào (xem DeferredHostSignals). */
  defer: 'view' | 'people' | null;
}

/**
 * Màn chủ phiên làm gì với một tín hiệu (ADR-0016):
 * - answer.received kèm số đã trả lời (chế độ giáo viên): tăng số ngay tại chỗ; cột người tham gia đóng thì không
 *   gọi REST, đang mở thì vẫn tải lại để thấy ai đã trả lời.
 * - Đang chạy một thao tác ghi của chính tab này: gác tín hiệu lại. Response của thao tác được dựng sau tín hiệu của
 *   nó nên đã mang trạng thái mới; thao tác xong mới xét có cần gọi lại (hostNeedsRefreshAfterWrite).
 * - Tín hiệu mà host view phủ hết và không mới hơn bản vừa nhận từ thao tác của tab này (tín hiệu dội về muộn): bỏ.
 * - Còn lại: gọi lại REST.
 */
export function routeHostSignal(
  signal: LiveSignal,
  context: HostSignalContext,
): HostSignalRoute {
  let session: LiveHostView | null = null;
  if (signal.reason === 'answer.received' && context.session) {
    const counted = applyAnsweredToHost(context.session, signal);
    if (counted) {
      if (counted !== context.session) session = counted;
      if (!context.peopleOpen)
        return { session, handling: 'handled', defer: null };
    }
  }
  const viewOnly = HOST_VIEW_REASONS.includes(signal.reason);
  if (context.writing)
    return {
      session,
      handling: 'handled',
      defer: viewOnly ? 'view' : 'people',
    };
  if (viewOnly && Date.parse(signal.serverTime) <= context.ownViewAt)
    return { session, handling: 'handled', defer: null };
  return { session, handling: 'refresh', defer: null };
}

/**
 * Thao tác ghi của tab chủ phiên vừa xong: các tín hiệu đã gác lại có cần một lượt đồng bộ không. Cần khi có tín hiệu
 * đổi danh sách người, hoặc có tín hiệu mới hơn host view đang hiển thị (thay đổi của tab khác xảy ra sau response).
 */
export function hostNeedsRefreshAfterWrite(
  deferred: DeferredHostSignals,
  latestServerTime: number,
): boolean {
  return deferred.people || deferred.viewAt > latestServerTime;
}
