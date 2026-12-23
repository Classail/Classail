import { create } from 'zustand';
import type {
  MeResponse,
  Mode,
  NotificationView,
  OrgRole,
  Paginated,
} from '@classail/contracts';
import {
  api,
  ApiError,
  authHeaders,
  errorMessage,
  getDevAccountId,
  isApiError,
  isTransientError,
  retryTransient,
  setApiErrorHandler,
  setDevAccountId,
} from './api';
import { getSupabase, signOut as supabaseSignOut } from './supabase';
import { applyAccountTheme } from './theme';
import { applyAccountLocale, tr } from './i18n/core';
import { aShell } from './i18n/messages/a-shell';
import { common } from './i18n/messages/common';

/**
 * Phiên đăng nhập của web: hồ sơ người đang đăng nhập lấy từ GET /me (giao diện được dùng, tổ chức, vai trò
 * đều do API tính theo RB-43, RB-46). Giao diện đang chọn (Giáo viên, Người học, Quản trị) lưu ở trình duyệt.
 */
export type SessionStatus = 'loading' | 'ready' | 'anonymous' | 'error';

const MODE_KEY = 'aq-mode';

function readMode(): Mode | null {
  try {
    const m = localStorage.getItem(MODE_KEY);
    return m === 'teacher' || m === 'learner' || m === 'admin' ? m : null;
  } catch {
    return null;
  }
}

type SessionState = {
  me: MeResponse | null;
  /** Số thông báo chưa đọc (chuông ở thanh trên, N-01). */
  unread: number;
  loadUnread: () => Promise<void>;
  setUnread: (n: number) => void;
  status: SessionStatus;
  error: string;
  /** Mã API cuối cùng khi load hồ sơ lỗi (dùng callback SSO để chặn loại tài khoản không được phép). */
  errorCode: string | null;
  /**
   * Lý do phiên vừa bị kết thúc mà người dùng cần biết (tài khoản bị khoá, RB-118): trang đăng nhập hiện câu này. Xoá
   * khi tải được hồ sơ (đăng nhập lại thành công).
   */
  notice: string;
  /** Đang thử lại /me vì máy chủ chưa phản hồi (đang ngủ hay khởi động lại); màn chờ báo cho người dùng. */
  waking: boolean;
  mode: Mode;
  /** Tải lại hồ sơ từ /me (sau đăng nhập, đổi tên, đổi tổ chức, chấp nhận lời mời…). */
  load: () => Promise<MeResponse | null>;
  setMode: (mode: Mode) => void;
  setActiveOrg: (orgId: string | null) => Promise<void>;
  /** `scope` như signOut của supabase.ts: mặc định `global` (xoá tài khoản dùng mặc định này); nút Đăng xuất của web và trang quản trị truyền `local`. */
  signOut: (scope?: 'global' | 'local') => Promise<void>; /**
   * API trả 403 ACCOUNT_SUSPENDED (RB-118): bỏ phiên trên trình duyệt (scope `local`, không gọi máy chủ Auth vì tài
   * khoản đã bị cấm) và giữ `message` (câu máy chủ trả) để trang đăng nhập hiện.
   */
  endSuspended: (message: string) => Promise<void>;
  /**
   * API trả 403 TERMS_NOT_ACCEPTED (RB-62) ở request bất kỳ: hồ sơ tải trước khi điều khoản đổi phiên bản, hay trang
   * khách gọi bằng tài khoản (vào live, xem quiz công khai). Đánh dấu `me.mustAcceptTerms` để màn chặn hiện trang điều
   * khoản ngay; chưa có hồ sơ thì tải lại /me (route này được miễn).
   */
  requireTerms: () => void;
};

export const useSession = create<SessionState>()((set, get) => ({
  me: null,
  unread: 0,
  loadUnread: async () => {
    if (!get().me) return;
    try {
      const page = await api<Paginated<NotificationView>>('/me/notifications', {
        query: { unread: true, pageSize: 1 },
      });
      set({ unread: page.meta.total });
    } catch {
      // Chuông không quan trọng bằng màn đang mở: lỗi thì giữ số cũ.
    }
  },
  setUnread: (unread) => set({ unread }),
  status: 'loading',
  error: '',
  errorCode: null,
  notice: '',
  waking: false,
  mode: 'teacher',
  load: async () => {
    const headers = await authHeaders();
    if (Object.keys(headers).length === 0) {
      set({ me: null, status: 'anonymous', error: '', errorCode: null });
      return null;
    }
    try {
      // Render gói Free ngủ khi không ai gọi: lần gọi đầu có thể lỗi mạng (trình duyệt báo CORS) hay 502, 503
      // trong lúc máy chủ khởi động. Thử lại có giãn cách thay vì báo lỗi ngay (docs/staging.md mục 5).
      const me = await retryTransient(() => api<MeResponse>('/me'), {
        onRetry: () => set({ waking: true }),
      });
      const saved = readMode();
      const mode = saved && me.modes.includes(saved) ? saved : defaultMode(me);
      applyAccountTheme(me.theme);
      applyAccountLocale(me.locale);
      set({
        me,
        status: 'ready',
        error: '',
        errorCode: null,
        notice: '',
        waking: false,
        mode,
      });
      void get().loadUnread();
      return me;
    } catch (e) {
      if (isApiError(e, 'ACCOUNT_SUSPENDED')) {
        await get().endSuspended(errorMessage(e));
        return null;
      }
      if (e instanceof ApiError && e.status === 401) {
        if (getDevAccountId()) setDevAccountId(null);
        set({
          me: null,
          status: 'anonymous',
          error: '',
          errorCode: e.code,
          waking: false,
        });
        return null;
      }
      set({
        status: get().me ? 'ready' : 'error',
        errorCode: e instanceof ApiError ? e.code : null,
        waking: false,
        error: isTransientError(e)
          ? tr(common, 'error.serverUnavailable')
          : e instanceof ApiError
            ? e.message
            : tr(aShell, 'session.loadFailed'),
      });
      return get().me;
    }
  },
  setMode: (mode) => {
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      // Không lưu được thì chỉ giữ trong phiên.
    }
    set({ mode });
  },
  setActiveOrg: async (orgId) => {
    await api('/me/active-organization', {
      method: 'PUT',
      body: { organizationId: orgId },
    });
    await get().load();
  },
  signOut: async (scope) => {
    setDevAccountId(null);
    await supabaseSignOut(scope);
    set({
      me: null,
      status: 'anonymous',
      error: '',
      errorCode: null,
      unread: 0,
    });
  },
  endSuspended: async (message) => {
    setDevAccountId(null);
    // Đặt trạng thái trước: màn đang mở chuyển ngay sang đăng nhập; load() do SIGNED_OUT gọi lại không xoá notice.
    set({
      me: null,
      status: 'anonymous',
      error: '',
      errorCode: null,
      unread: 0,
      waking: false,
      notice: message,
    });
    try {
      await supabaseSignOut('local');
    } catch {
      // Không xoá được phiên lưu trên trình duyệt: lần gọi API sau vẫn bị từ chối và quay lại đây.
    }
  },
  requireTerms: () => {
    const me = get().me;
    if (!me) {
      void get().load();
      return;
    }
    if (!me.mustAcceptTerms) set({ me: { ...me, mustAcceptTerms: true } });
  },
}));

let started = false;
/** Gọi một lần khi app gắn vào trình duyệt: tải /me và theo dõi đăng nhập, đăng xuất của Supabase. */
export function startSession() {
  if (started) return;
  started = true;
  setApiErrorHandler(
    'ACCOUNT_SUSPENDED',
    (e) => void useSession.getState().endSuspended(errorMessage(e)),
  );
  setApiErrorHandler('TERMS_NOT_ACCEPTED', () =>
    useSession.getState().requireTerms(),
  );
  void useSession.getState().load();
  getSupabase()?.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
      void useSession.getState().load();
      return;
    }
    // supabase-js phát SIGNED_IN cả khi tab được focus lại hay token làm mới: cùng tài khoản đang hiện thì không
    // gọi lại /me và thông báo; chỉ tải khi chưa có hồ sơ hay vừa đổi sang tài khoản khác.
    if (
      event === 'SIGNED_IN' &&
      session?.user.id !== useSession.getState().me?.id
    )
      void useSession.getState().load();
  });
}

/** Hồ sơ người đang đăng nhập, null khi chưa đăng nhập. */
export const useMe = () => useSession((s) => s.me);

export const hasRole = (me: MeResponse | null | undefined, role: OrgRole) =>
  !!me && me.memberships.some((m) => m.role === role);

/** Vai trò của tài khoản trong tổ chức đang làm việc. */
export const activeRole = (me: MeResponse | null | undefined) =>
  me?.memberships.find((m) => m.orgId === me.activeOrgId)?.role ?? null;

export const activeOrg = (me: MeResponse | null | undefined) =>
  me?.memberships.find((m) => m.orgId === me.activeOrgId) ?? null;

/** Tài khoản quản trị tổ chức (RB-43): chỉ có giao diện Quản trị. */
export const isAdminAccount = (me: MeResponse | null | undefined) =>
  !!me && me.modes.length === 1 && me.modes[0] === 'admin';

export const canTeachClasses = (me: MeResponse | null | undefined) =>
  !!me && me.canTeachClasses;

/**
 * Tài khoản soạn quiz ngoài tổ chức (không có vai trò Giảng viên, không phải quản trị): không có thanh bên quản lý,
 * quiz của mình nằm ngay ở trang chính (P.enter); các màn soạn, mở live, báo cáo dùng thanh trên gọn.
 */
export const isPersonalAuthor = (me: MeResponse | null | undefined) =>
  !!me &&
  !me.canTeachClasses &&
  !isAdminAccount(me) &&
  me.modes.includes('teacher');

/**
 * Hiện lối vào đăng ký tổ chức (BR-ORG-01): tài khoản chưa thuộc tổ chức nào. Tài khoản đã soạn quiz hay làm bài
 * vẫn thấy lối vào nhưng máy chủ chặn khi tạo (ACCOUNT_IN_USE, RB-44), màn A-01 giải thích lý do.
 */
export const canRegisterOrg = (me: MeResponse | null | undefined) =>
  !!me && me.memberships.length === 0;

/**
 * Giao diện mở ra sau khi đăng nhập lần đầu trên trình duyệt (sau đó nhớ lựa chọn). Mọi tài khoản thường dạy được và học
 * được (RB-46), nên chỉ đoán: người chỉ là Người học trong tổ chức mở giao diện Người học, còn lại mở giao diện dạy.
 */
export function defaultMode(me: MeResponse): Mode {
  if (me.modes.includes('admin') && !me.modes.includes('teacher'))
    return 'admin';
  if (
    hasRole(me, 'LEARNER') &&
    !hasRole(me, 'TEACHER') &&
    me.modes.includes('learner')
  )
    return 'learner';
  return me.modes[0] ?? 'teacher';
}

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
