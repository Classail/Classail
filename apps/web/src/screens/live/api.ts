import { authHeaders } from '@/lib/api';
import { ERROR_MESSAGES_EN, tr, useLocale } from '@/lib/i18n';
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
  LiveAnswerResponse,
  LeaderboardView,
  AnswerValue,
} from '@aquora/contracts';

const apiUrl =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333/api/v1';
export class LiveApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fieldErrors: { field: string; message: string }[] = [],
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  credentials?: 'host' | string,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (credentials === 'host') {
    // Cùng cách xác thực với lib/api.ts: Bearer Supabase, hoặc X-Dev-Account-Id ở chế độ dev.
    const auth = await authHeaders();
    if (Object.keys(auth).length === 0)
      throw new LiveApiError(
        401,
        'UNAUTHENTICATED',
        tr(bLivePlayer, 'api.signInRequired'),
      );
    for (const [k, v] of Object.entries(auth)) headers.set(k, v);
  } else if (credentials) {
    headers.set('X-Participant-Token', credentials);
  }
  let response: Response;
  try {
    response = await fetch(`${apiUrl}${path}`, {
      ...init,
      headers,
      cache: 'no-store',
    });
  } catch {
    throw new LiveApiError(0, 'NETWORK', tr(bLivePlayer, 'api.network'));
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      code?: string;
      detail?: string;
      title?: string;
      errors?: { field: string; message: string }[];
    } | null;
    const code = body?.code ?? 'HTTP_ERROR';
    // Tiếng Anh: câu theo mã lỗi (như errorMessage ở lib/api.ts); tiếng Việt giữ `detail` của máy chủ.
    const english =
      useLocale.getState().locale === 'en'
        ? (ERROR_MESSAGES_EN as Record<string, string>)[code]
        : undefined;
    throw new LiveApiError(
      response.status,
      code,
      english ?? body?.detail ?? body?.title ?? tr(bLivePlayer, 'api.network'),
      body?.errors ?? [],
    );
  }
  return response.status === 204
    ? (undefined as T)
    : (response.json() as Promise<T>);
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
      { method: 'PATCH', body: JSON.stringify({ hidden }) },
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
      { method: 'PATCH', body: JSON.stringify({ accountId }) },
      'host',
    ),
  classes: () =>
    request<Paginated<ClassSummary>>(
      '/classes?archived=false&pageSize=100',
      {},
      'host',
    ),
  quizzes: () =>
    request<Paginated<QuizSummary>>(
      '/quizzes?status=PUBLISHED&pageSize=100',
      {},
      'host',
    ),
  quiz: (id: string) => request<QuizDetail>(`/quizzes/${id}`, {}, 'host'),
  create: (data: CreateLiveRequest) =>
    request<CreateLiveResponse>(
      '/live-sessions',
      { method: 'POST', body: JSON.stringify(data) },
      'host',
    ),
  host: (id: string) =>
    request<LiveHostView>(`/live-sessions/${id}`, {}, 'host'),
  participants: (id: string) =>
    request<ParticipantView[]>(`/live-sessions/${id}/participants`, {}, 'host'),
  updateHost: (id: string, hideAvatars: boolean) =>
    request<LiveHostView>(
      `/live-sessions/${id}`,
      { method: 'PATCH', body: JSON.stringify({ hideAvatars }) },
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
      { method: 'POST', body: JSON.stringify({ fromIndex }) },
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
        body: JSON.stringify(data),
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
      { method: 'PATCH', body: JSON.stringify(data) },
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
        body: JSON.stringify(
          typeof answer === 'number'
            ? { choice: answer }
            : { response: answer },
        ),
      },
      token,
    ),
  /** Bảng xếp hạng cuối phiên của người chơi: top 10 và dòng của mình (G-05, RB-28, RB-29). */
  leaderboard: (id: string, token: string) =>
    request<LeaderboardView>(`/live-sessions/${id}/leaderboard`, {}, token),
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

const tokenKey = (id: string) => `aq-live-token-${id}`;
export function saveParticipantToken(id: string, token: string) {
  localStorage.setItem(tokenKey(id), token);
}
export function getParticipantToken(id: string) {
  return localStorage.getItem(tokenKey(id));
}
export function clearParticipantToken(id: string) {
  localStorage.removeItem(tokenKey(id));
}
export function saveRoomInfo(id: string, pin: string, title: string) {
  localStorage.setItem(`aq-live-room-${id}`, JSON.stringify({ pin, title }));
}
export function getRoomInfo(id: string): { pin: string; title: string } | null {
  try {
    return JSON.parse(localStorage.getItem(`aq-live-room-${id}`) ?? 'null');
  } catch {
    return null;
  }
}

export const isRealSession = (id?: string) =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(id));
