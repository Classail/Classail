import type { MeResponse } from '@classail/contracts';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import * as Network from 'expo-network';
import { api, ApiError } from './api';
import { signInErrorMessage } from './auth-messages';
import { isAuthConfigured } from './env';
import { clearLocalCache, readCachedMe, writeCachedMe } from './local-cache';
import { profileWhenOffline } from './offline';
import { getSupabase } from './supabase';
import { canUseTeacherApp, NOT_TEACHER_MESSAGE } from './teacher';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface SessionValue {
  status: Status;
  me: MeResponse | null;
  /** Đang dùng hồ sơ đã lưu vì không gọi được máy chủ; có mạng lại thì tự nạp lại. */
  offline: boolean;
  /** Thông báo hiện ở màn đăng nhập (ví dụ tài khoản không phải giảng viên). */
  notice: string | null;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

const AUTH_NOT_CONFIGURED =
  'Ứng dụng chưa được cấu hình đăng nhập (thiếu EXPO_PUBLIC_SUPABASE_URL hoặc khoá công khai).';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [me, setMe] = useState<MeResponse | null>(null);
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState<string | null>(
    isAuthConfigured() ? null : AUTH_NOT_CONFIGURED,
  );

  /** Nạp hồ sơ; không phải giảng viên thì đăng xuất ngay. Trả thông báo lỗi hoặc null. */
  const loadMe = useCallback(
    async (token?: string | null): Promise<string | null> => {
      try {
        const profile = await api<MeResponse>('/me', { token });
        if (!canUseTeacherApp(profile)) {
          await getSupabase()?.auth.signOut();
          setMe(null);
          setStatus('signedOut');
          setNotice(NOT_TEACHER_MESSAGE);
          return NOT_TEACHER_MESSAGE;
        }
        setMe(profile);
        setOffline(false);
        setStatus('signedIn');
        setNotice(null);
        void writeCachedMe(profile);
        return null;
      } catch (e) {
        // Mất mạng mà đã từng đăng nhập: dùng hồ sơ đã lưu để vẫn quét được, ảnh nằm trong hàng đợi (RB-73).
        const cached = profileWhenOffline(e, await readCachedMe());
        if (cached) {
          setMe(cached);
          setOffline(true);
          setStatus('signedIn');
          setNotice(null);
          return null;
        }
        const message =
          e instanceof ApiError
            ? e.message
            : 'Không tải được hồ sơ. Thử lại sau.';
        setMe(null);
        setStatus('signedOut');
        setNotice(message);
        return message;
      }
    },
    [],
  );

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setStatus('signedOut');
      return;
    }
    let active = true;
    void sb.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!active) return;
        if (data.session) {
          await loadMe(data.session.access_token);
          return;
        }
        // Token hết hạn mà không làm mới được (mất mạng khi mở app): supabase-js trả session null kèm error. Vẫn gọi
        // loadMe để lỗi mạng rơi về hồ sơ đã lưu (SCRUM-183); máy chủ trả 401 thật thì mới đăng xuất.
        const cached = error ? null : await readCachedMe();
        if (!active) return;
        if (error || cached) {
          await loadMe(null);
          return;
        }
        setStatus('signedOut');
      })
      // getSession() ném lỗi (kho phiên hỏng): về màn đăng nhập thay vì kẹt ở màn chờ.
      .catch(() => active && setStatus('signedOut'));
    const { data: sub } = sb.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setMe(null);
        setStatus('signedOut');
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadMe]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      const sb = getSupabase();
      if (!sb) return AUTH_NOT_CONFIGURED;
      const { data, error } = await sb.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error || !data.session) return signInErrorMessage(error?.message);
      return loadMe(data.session.access_token);
    },
    [loadMe],
  );

  const signOut = useCallback(async () => {
    await getSupabase()?.auth.signOut();
    await clearLocalCache();
    setMe(null);
    setOffline(false);
    setStatus('signedOut');
  }, []);

  // Có mạng lại khi đang dùng hồ sơ đã lưu: nạp lại hồ sơ (máy chủ có thể đã gỡ vai trò Giảng viên).
  useEffect(() => {
    if (!offline) return;
    const sub = Network.addNetworkStateListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false)
        void getSupabase()
          ?.auth.getSession()
          .then(({ data }) => {
            if (data.session) void loadMe(data.session.access_token);
          });
    });
    return () => sub.remove();
  }, [offline, loadMe]);

  const value = useMemo(
    () => ({ status, me, offline, notice, signIn, signOut }),
    [status, me, offline, notice, signIn, signOut],
  );
  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession phải nằm trong SessionProvider');
  return value;
}
