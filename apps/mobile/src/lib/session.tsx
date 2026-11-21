import type { MeResponse } from '@aquora/contracts';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, ApiError } from './api';
import { signInErrorMessage } from './auth-messages';
import { isAuthConfigured } from './env';
import { getSupabase } from './supabase';
import { canUseTeacherApp, NOT_TEACHER_MESSAGE } from './teacher';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface SessionValue {
  status: Status;
  me: MeResponse | null;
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
  const [notice, setNotice] = useState<string | null>(
    isAuthConfigured() ? null : AUTH_NOT_CONFIGURED,
  );

  /** Nạp hồ sơ; không phải giảng viên thì đăng xuất ngay. Trả thông báo lỗi hoặc null. */
  const loadMe = useCallback(async (token?: string): Promise<string | null> => {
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
      setStatus('signedIn');
      setNotice(null);
      return null;
    } catch (e) {
      const message =
        e instanceof ApiError
          ? e.message
          : 'Không tải được hồ sơ. Thử lại sau.';
      setMe(null);
      setStatus('signedOut');
      setNotice(message);
      return message;
    }
  }, []);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setStatus('signedOut');
      return;
    }
    let active = true;
    void sb.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session) void loadMe(data.session.access_token);
      else setStatus('signedOut');
    });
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
    setMe(null);
    setStatus('signedOut');
  }, []);

  const value = useMemo(
    () => ({ status, me, notice, signIn, signOut }),
    [status, me, notice, signIn, signOut],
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
