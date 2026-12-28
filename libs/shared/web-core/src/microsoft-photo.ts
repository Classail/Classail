import { AVATAR_MAX_BYTES, type MeResponse } from '@classail/contracts';
import { api } from './api';
import { useSession } from './session';

const PHOTO_URL = 'https://graph.microsoft.com/v1.0/me/photo/$value';

/**
 * Lấy ảnh Microsoft ngay sau khi đăng nhập và gửi lên làm ảnh nhà cung cấp (RB-150, BR-50). `token` là `provider_token`
 * của phiên Supabase, chỉ gửi tới Microsoft Graph, không gửi tới API Classail. API từ chối khi chưa đồng ý điều khoản
 * (RB-62) nên tài khoản mới chờ tới lúc đồng ý xong. Không có ảnh, tổ chức chặn hay lỗi mạng thì bỏ qua, không báo.
 */
export function syncMicrosoftPhoto(token: string) {
  const accountId = useSession.getState().me?.id;
  if (!accountId) return;
  const current = () => {
    const { me } = useSession.getState();
    return me?.id === accountId ? me : null;
  };

  const send = async () => {
    // Đã có ảnh nhà cung cấp thì giữ: chỉ chép một lần như ảnh Google.
    if (current()?.providerAvatar) return;
    try {
      const res = await fetch(PHOTO_URL, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const photo = await res.blob();
      if (!photo.size || photo.size > AVATAR_MAX_BYTES || !current()) return;
      const body = new FormData();
      body.append('file', photo, 'microsoft.jpg');
      const updated = await api<MeResponse>('/me/avatar/image', {
        method: 'PUT',
        query: { source: 'MICROSOFT' },
        body,
      });
      // Chỉ ghép phần ảnh: trong lúc chờ, hồ sơ có thể đã đổi (tên, ngôn ngữ).
      const me = current();
      if (me)
        useSession.setState({
          me: {
            ...me,
            avatar: updated.avatar,
            avatarChoice: updated.avatarChoice,
            providerAvatar: updated.providerAvatar,
          },
        });
    } catch {
      // Ảnh chỉ để trang trí: người dùng vẫn chọn hay tải ảnh khác được.
    }
  };

  if (!current()?.mustAcceptTerms) {
    void send();
    return;
  }
  const stop = useSession.subscribe(() => {
    const me = current();
    if (me?.mustAcceptTerms) return;
    stop();
    if (me) void send();
  });
}
