'use client';

import { Volume2, VolumeX } from 'lucide-react';
import { Button } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { bLiveSound } from '@/lib/i18n/messages/b-live-sound';
import type { SoundPlayer, SoundState } from '@/lib/sound/player';

/**
 * Nút âm thanh của màn live (SCRUM-344): bật tắt (aria-pressed), thanh âm lượng (màn chiếu) và nút "Bật âm thanh" khi
 * trình duyệt còn chờ thao tác trước khi cho phát. Trình duyệt không có Web Audio thì không hiện gì.
 */
export function SoundControl({
  player,
  state,
  volume = false,
  compact = false,
  tight = false,
}: {
  player: SoundPlayer;
  state: SoundState;
  /** Hiện thanh âm lượng (màn chiếu). */
  volume?: boolean;
  /** Điện thoại: nút nhỏ, chỉ biểu tượng. */
  compact?: boolean;
  /**
   * Chỗ chỉ vừa một nút (đầu trang màn đang chạy của chủ phiên dưới 1001px): khi trình duyệt còn chặn âm thanh thì
   * chỉ hiện một nút biểu tượng để mở khoá, không kèm nút bật tắt.
   */
  tight?: boolean;
}) {
  const t = useT(bLiveSound);
  if (!state.supported) return null;
  const size = compact ? 'sm' : 'md';
  // Bộ phát mở khoá ngay ở pointerdown, nên nút này không được đồng thời là nút bật tắt: một lần chạm sẽ vừa mở
  // khoá vừa tắt tiếng.
  if (tight && state.enabled && state.blocked)
    return (
      <Button
        size={size}
        icon={Volume2}
        iconOnly
        aria-label={t('unlock')}
        title={t('unlockHint')}
        onClick={() => void player.unlock()}
      />
    );
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
      }}
    >
      {state.enabled && state.blocked && (
        <Button
          size={size}
          icon={Volume2}
          title={t('unlockHint')}
          onClick={() => void player.unlock()}
        >
          {t('unlock')}
        </Button>
      )}
      <Button
        size={size}
        variant={state.enabled ? 'soft' : 'ghost'}
        icon={state.enabled ? Volume2 : VolumeX}
        aria-pressed={state.enabled}
        // Điện thoại: chỉ biểu tượng (loa hoặc loa gạch) để tên phòng không bị cắt; tên đọc được vẫn là "Âm thanh".
        iconOnly={compact}
        aria-label={compact ? t('toggle') : undefined}
        title={state.enabled ? t('on') : t('off')}
        onClick={() => void player.setEnabled(!state.enabled)}
      >
        {compact ? null : t('toggle')}
      </Button>
      {volume && (
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          aria-label={t('volume')}
          value={Math.round(state.volume * 100)}
          disabled={!state.enabled}
          onChange={(event) =>
            player.setVolume(Number(event.target.value) / 100)
          }
          style={{ width: 110, accentColor: 'var(--primary)' }}
        />
      )}
    </span>
  );
}
