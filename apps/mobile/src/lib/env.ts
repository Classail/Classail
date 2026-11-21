// Cấu hình theo môi trường. Expo nhúng biến EXPO_PUBLIC_* lúc build: đặt trong apps/mobile/.env khi chạy trên máy,
// trong biến môi trường của EAS khi build (docs/mobile.md). Chỉ khoá công khai (publishable), không bao giờ khoá secret.
export const env = {
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3333/api/v1',
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabasePublishableKey:
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
};

export function isAuthConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabasePublishableKey);
}
