'use client';

import { useState } from 'react';
import type { AvatarPreset, AvatarView } from '@classail/contracts';
import { initials, useMe, useSession } from '@classail/web-core/session';

/** Tệp ảnh có sẵn (`public/avatars`). Đổi hình thì thay tệp, giữ tên: mã đã lưu trong database. */
export const avatarPresetUrl = (preset: AvatarPreset) =>
  `/avatars/${preset}.svg`;

/**
 * Ảnh đại diện của tài khoản (RB-150): ảnh riêng, ảnh có sẵn, hoặc chữ cái đầu khi chưa có ảnh hay ảnh tải lỗi. Luôn
 * đứng cạnh tên nên ẩn với trình đọc màn hình. Nhân vật tự chọn trong phòng live là `Avatar` của `@classail/ui`.
 */
export function AccountAvatar({
  avatar,
  name,
  size,
  onError,
}: {
  /** Vắng (API bản cũ) hay null thì hiện chữ cái đầu. */
  avatar?: AvatarView | null;
  name: string;
  /** Đường kính, px; mặc định 36 (`.avatar`). */
  size?: number;
  /** Ảnh không tải được, ví dụ URL ký đã hết hạn. */
  onError?: () => void;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const url =
    avatar?.kind === 'IMAGE'
      ? avatar.url
      : avatar?.kind === 'PRESET'
        ? avatarPresetUrl(avatar.preset)
        : null;
  const box = size ? { width: size, height: size } : undefined;
  if (!url || failed === url)
    return (
      <span
        className="avatar"
        aria-hidden="true"
        style={
          size
            ? { ...box, fontSize: Math.max(10, Math.round(size * 0.36)) }
            : undefined
        }
      >
        {initials(name)}
      </span>
    );
  return (
    <span className="avatar has-img" aria-hidden="true" style={box}>
      <img
        src={url}
        alt=""
        decoding="async"
        draggable={false}
        onError={() => {
          setFailed(url);
          onError?.();
        }}
      />
    </span>
  );
}

/** Không xin lại hồ sơ dày hơn mức này khi ảnh lỗi vì lý do khác (kho tệp hỏng, đồng hồ máy lệch). */
const REFRESH_GAP_MS = 60_000;
let lastRefresh = -Infinity;

/**
 * Ảnh của người đang đăng nhập. URL ký chỉ sống 1 giờ mà hồ sơ chỉ tải một lần khi mở trang: ảnh lỗi sau khi URL hết
 * hạn thì tải lại hồ sơ để lấy URL mới, thay vì để lại chữ cái đầu tới khi người dùng tải lại trang.
 */
export function MyAvatar({ size }: { size?: number }) {
  const me = useMe();
  const load = useSession((s) => s.load);
  if (!me) return null;
  const { avatar } = me;
  return (
    <AccountAvatar
      avatar={avatar}
      name={me.name}
      size={size}
      onError={() => {
        if (avatar?.kind !== 'IMAGE') return;
        const now = Date.now();
        if (Date.parse(avatar.expiresAt) > now) return;
        if (now - lastRefresh < REFRESH_GAP_MS) return;
        lastRefresh = now;
        void load();
      }}
    />
  );
}
