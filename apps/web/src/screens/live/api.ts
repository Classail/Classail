import {
  ApiError,
  api,
  authHeaders,
  errorMessage,
  type ApiOptions,
} from '@classail/web-core/api';
import { tr } from '@classail/web-core/i18n';
import { bLivePlayer } from '@/lib/i18n/messages/b-live-player';
import type {
  LiveQuestionResults,
  CreateLiveRequest,
  CreateLiveResponse,
  JoinLiveRequest,
  JoinLiveResponse,
  LiveHostView,
  LiveRoomLookup,
  ParticipantStateView,
  ParticipantView,
  QuizSummary,
  QuizDetail,
  ClassSummary,
  Paginated,
  ClassMemberView,
  LiveJoinProfile,
  UpdateParticipantRequest,
  UpdateLiveRequest,
  LiveAnswerResponse,
  LeaderboardView,
  LiveParticipantResult,
  AnswerValue,
} from '@classail/contracts';

/**
 * Lỗi của API live là ApiError của lib/api.ts (cùng Retry-After, isTransientError, errorMessage, fieldErrors).
 * Tên cũ giữ lại cho code còn nhắc tới.
 * @deprecated dùng `ApiError` từ lib/api.
 */
export const LiveApiError = ApiError;
export type LiveApiError = ApiError;

/**
 * Câu lỗi hiện cho người dùng ở màn live: ApiError dịch theo ngôn ngữ (errorMessage), lỗi khác (socket…) giữ
 * message, không phải Error thì dùng câu dự phòng.
 */
export const liveErrorText = (failure: unknown, fallback: string) =>
  failure instanceof ApiError
    ? errorMessage(failure, fallback)
    : failure instanceof Error
      ? failure.message
      : fallback;

/**
 * Gọi API qua lib/api.ts. `credentials`: 'host' gửi xác thực của người đăng nhập (Bearer Supabase hoặc
 * X-Dev-Account-Id, báo UNAUTHENTICATED ngay khi chưa đăng nhập); chuỗi khác là vé người tham gia
 * (X-Participant-Token); bỏ trống là route công khai.
 */
async function request<T>(
  path: string,
  init: Pick<ApiOptions, 'method' | 'body' | 'query'> = {},
  credentials?: 'host' | string,
): Promise<T> {
  let headers: Record<string, string> = {};
  if (credentials === 'host') {
    headers = await authHeaders();
    if (Object.keys(headers).length === 0)
      throw new ApiError(
        401,
        'UNAUTHENTICATED',
        tr(bLivePlayer, 'api.signInRequired'),
      );
  } else if (credentials) {
    headers = { 'X-Participant-Token': credentials };
  }
  return api<T>(path, { ...init, auth: false, headers });
}

export const liveApi = {
  questionResults: (id: string, index: number) =>
    request<LiveQuestionResults>(
      `/live-sessions/${id}/questions/${index}/results`,
      {},
      'host',
    ),
  moderate: (
    id: string,
    index: number,
    participantId: string,
    hidden: boolean,
  ) =>
    request<void>(
      `/live-sessions/${id}/questions/${index}/answers/${participantId}`,
      { method: 'PATCH', body: { hidden } },
      'host',
    ),
  joinProfile: (id: string) =>
    request<LiveJoinProfile>(`/live-sessions/${id}/join-profile`, {}, 'host'),
  roster: (classId: string) =>
    request<ClassMemberView[]>(`/classes/${classId}/members`, {}, 'host'),
  allowRejoin: (id: string, participantId: string) =>
    request<void>(
      `/live-sessions/${id}/participants/${participantId}/allow-rejoin`,
      { method: 'POST' },
      'host',
    ),
  matchStudent: (id: string, participantId: string, accountId: string | null) =>
    request<ParticipantView>(
      `/live-sessions/${id}/participants/${participantId}/link`,
      { method: 'PATCH', body: { accountId } },
      'host',
    ),
  classes: () =>
    request<Paginated<ClassSummary>>(
      '/classes',
      { query: { archived: false, pageSize: 100 } },
      'host',
    ),
  quizzes: () =>
    request<Paginated<QuizSummary>>(
      '/quizzes',
      { query: { status: 'PUBLISHED', pageSize: 100 } },
      'host',
    ),
  quiz: (id: string) => request<QuizDetail>(`/quizzes/${id}`, {}, 'host'),
  create: (data: CreateLiveRequest) =>
    request<CreateLiveResponse>(
      '/live-sessions',
      { method: 'POST', body: data },
      'host',
    ),
  host: (id: string) =>
    request<LiveHostView>(`/live-sessions/${id}`, {}, 'host'),
  participants: (id: string) =>
    request<ParticipantView[]>(`/live-sessions/${id}/participants`, {}, 'host'),
  /** Cài đặt lối chơi trong sảnh khi phòng còn CHỜ (RB-132); đã bắt đầu thì máy chủ trả 409 LIVE_ALREADY_STARTED. */
  updateSettings: (id: string, patch: UpdateLiveRequest) =>
    request<LiveHostView>(
      `/live-sessions/${id}`,
      { method: 'PATCH', body: patch },
      'host',
    ),
  updateHost: (id: string, hideAvatars: boolean) =>
    request<LiveHostView>(
      `/live-sessions/${id}`,
      { method: 'PATCH', body: { hideAvatars } },
      'host',
    ),
  start: (id: string) =>
    request<LiveHostView>(
      `/live-sessions/${id}/start`,
      { method: 'POST' },
      'host',
    ),
  next: (id: string, fromIndex: number) =>
    request<LiveHostView>(
      `/live-sessions/${id}/next-question`,
      { method: 'POST', body: { fromIndex } },
      'host',
    ),
  end: (id: string) =>
    request<LiveHostView>(
      `/live-sessions/${id}/end`,
      { method: 'POST' },
      'host',
    ),
  kick: (id: string, participantId: string) =>
    request<void>(
      `/live-sessions/${id}/participants/${participantId}`,
      { method: 'DELETE' },
      'host',
    ),
  lookup: (pin: string) => request<LiveRoomLookup>(`/live-rooms/${pin}`),
  join: (id: string, data: JoinLiveRequest, authenticated = false) =>
    request<JoinLiveResponse>(
      `/live-sessions/${id}/participants`,
      {
        method: 'POST',
        body: data,
      },
      authenticated ? 'host' : undefined,
    ),
  me: (id: string, token: string) =>
    request<ParticipantStateView>(
      `/live-sessions/${id}/participants/me`,
      {},
      token,
    ),
  avatar: (id: string, token: string, data: UpdateParticipantRequest) =>
    request<ParticipantStateView>(
      `/live-sessions/${id}/participants/me`,
      { method: 'PATCH', body: data },
      token,
    ),
  /** Tự rời phòng khi còn CHỜ: máy chủ gỡ người này khỏi danh sách của chủ phiên (RB-41). */
  leave: (id: string, token: string) =>
    request<void>(
      `/live-sessions/${id}/participants/me`,
      { method: 'DELETE' },
      token,
    ),
  answer: (
    id: string,
    token: string,
    index: number,
    answer: number | AnswerValue,
  ) =>
    request<LiveAnswerResponse>(
      `/live-sessions/${id}/participants/me/answers/${index}`,
      {
        method: 'PUT',
        body:
          typeof answer === 'number'
            ? { choice: answer }
            : { response: answer },
      },
      token,
    ),
  /** Bảng xếp hạng cuối phiên của người chơi: top 10 và dòng của mình (G-05, RB-28, RB-29). */
  leaderboard: (id: string, token: string) =>
    request<LeaderboardView>(`/live-sessions/${id}/leaderboard`, {}, token),
  myResult: (id: string, token: string) =>
    request<LiveParticipantResult>(
      `/live-sessions/${id}/participants/me/result`,
      {},
      token,
    ),
  /** Bảng xếp hạng cuối phiên cho màn chiếu của chủ phiên: toàn bộ người tham gia (T-07, RB-28, RB-29). */
  hostLeaderboard: (id: string) =>
    request<LeaderboardView>(`/live-sessions/${id}/leaderboard`, {}, 'host'),
};

const boardHiddenKey = (id: string) => `aq-live-board-hidden-${id}`;
/**
 * Công tắc "Hiện bảng xếp hạng trên màn chiếu" chỉ đổi hiển thị ở trình duyệt của giảng viên (RB-42), nhớ theo phiên
 * trên máy này; mặc định hiện. Không gửi lên máy chủ nên báo cáo và màn người chơi không đổi (RB-29).
 */
export function isBoardHidden(id: string) {
  try {
    return localStorage.getItem(boardHiddenKey(id)) === '1';
  } catch {
    return false;
  }
}
export function saveBoardHidden(id: string, hidden: boolean) {
  try {
    if (hidden) localStorage.setItem(boardHiddenKey(id), '1');
    else localStorage.removeItem(boardHiddenKey(id));
  } catch {
    // Trình duyệt chặn lưu: công tắc chỉ giữ đến khi tải lại trang.
  }
}

const codeHiddenKey = (id: string) => `aq-live-code-hidden-${id}`;
/**
 * Nút "Ẩn mã" ở sảnh (RB-131): che PIN và mã QR trên màn chủ phòng, ví dụ khi đang chia sẻ màn hình. Chỉ nhớ ở trình
 * duyệt này theo phiên, không gửi lên máy chủ; người đã có PIN vẫn vào được.
 */
export function isCodeHidden(id: string) {
  try {
    return localStorage.getItem(codeHiddenKey(id)) === '1';
  } catch {
    return false;
  }
}
export function saveCodeHidden(id: string, hidden: boolean) {
  try {
    if (hidden) localStorage.setItem(codeHiddenKey(id), '1');
    else localStorage.removeItem(codeHiddenKey(id));
  } catch {
    // Trình duyệt chặn lưu: chỉ giữ đến khi tải lại trang.
  }
}

const tokenKey = (id: string) => `aq-live-token-${id}`;
/**
 * Vé người tham gia còn giữ trong bộ nhớ của tab khi trình duyệt chặn localStorage (chế độ riêng tư, chặn cookie):
 * đã vào phòng trên máy chủ thì tab này vẫn vào được phòng, chỉ không nhớ sau khi tải lại.
 */
const memoryTokens = new Map<string, string>();
const memoryRooms = new Map<string, { pin: string; title: string }>();

/** Lưu vé vào phòng; trả false khi trình duyệt chặn lưu trữ (vé vẫn giữ trong tab này). */
export function saveParticipantToken(id: string, token: string): boolean {
  memoryTokens.set(id, token);
  try {
    localStorage.setItem(tokenKey(id), token);
    return true;
  } catch {
    return false;
  }
}
export function getParticipantToken(id: string): string | null {
  try {
    return localStorage.getItem(tokenKey(id)) ?? memoryTokens.get(id) ?? null;
  } catch {
    return memoryTokens.get(id) ?? null;
  }
}
export function clearParticipantToken(id: string) {
  memoryTokens.delete(id);
  try {
    localStorage.removeItem(tokenKey(id));
  } catch {
    // Trình duyệt chặn lưu trữ: không có gì để xoá.
  }
}
export function saveRoomInfo(id: string, pin: string, title: string): boolean {
  memoryRooms.set(id, { pin, title });
  try {
    localStorage.setItem(`aq-live-room-${id}`, JSON.stringify({ pin, title }));
    return true;
  } catch {
    return false;
  }
}
export function getRoomInfo(id: string): { pin: string; title: string } | null {
  try {
    return (
      JSON.parse(localStorage.getItem(`aq-live-room-${id}`) ?? 'null') ??
      memoryRooms.get(id) ??
      null
    );
  } catch {
    return memoryRooms.get(id) ?? null;
  }
}

export const isRealSession = (id?: string) =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(id));
