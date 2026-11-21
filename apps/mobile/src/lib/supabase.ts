import 'react-native-url-polyfill/auto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { env, isAuthConfigured } from './env';
import { secureStorage } from './secure-storage';

// Supabase ở app chỉ dùng cho đăng nhập (AGENTS.md): mọi dữ liệu đi qua API NestJS.

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isAuthConfigured()) return null;
  if (!client) {
    client = createClient(env.supabaseUrl, env.supabasePublishableKey, {
      auth: {
        // iOS, Android: Keychain/Keystore. Bản web chỉ để xem trước giao diện: dùng localStorage mặc định của supabase-js.
        storage: Platform.OS === 'web' ? undefined : secureStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
    // Chỉ tự làm mới token khi app đang mở; nền thì dừng để không gọi mạng thừa.
    AppState.addEventListener('change', (state) => {
      if (!client) return;
      if (state === 'active') void client.auth.startAutoRefresh();
      else void client.auth.stopAutoRefresh();
    });
  }
  return client;
}

export async function getAccessToken(): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? null;
}
