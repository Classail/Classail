'use client';

import { useEffect, useSyncExternalStore } from 'react';
import {
  getSoundPlayer,
  type SoundName,
  type SoundPlayer,
  type SoundProfile,
  type SoundState,
} from './player';

/** Trạng thái lúc dựng ở máy chủ và lần hydrate đầu: chưa đọc localStorage, chưa có Web Audio. */
const SERVER_STATE: Record<SoundProfile, SoundState> = {
  host: { enabled: true, volume: 0.7, supported: false, blocked: false },
  player: { enabled: false, volume: 0.8, supported: false, blocked: false },
};

/**
 * Dùng bộ phát âm thanh của một hồ sơ trên màn live: giữ bộ phát khi màn đang mở (nhả hết thì đóng AudioContext),
 * tải lười các tiếng trong `preload` và trả trạng thái để vẽ nút.
 */
export function useSoundPlayer(
  profile: SoundProfile,
  preload: readonly SoundName[] = [],
): { player: SoundPlayer; state: SoundState } {
  const player = getSoundPlayer(profile);
  const state = useSyncExternalStore(
    player.subscribe,
    player.getState,
    () => SERVER_STATE[profile],
  );
  // Khoá chuỗi để mảng viết thẳng trong JSX không làm effect chạy lại mỗi lần vẽ.
  const preloadKey = preload.join(',');
  useEffect(() => {
    const release = player.retain();
    if (preloadKey) player.preload(preloadKey.split(',') as SoundName[]);
    return release;
  }, [player, preloadKey]);
  return { player, state };
}
