'use client';

import { useId, useState } from 'react';
import { CalendarDays, Check } from 'lucide-react';
import {
  LIVE_THEME_AUTO,
  type LiveTheme,
  type LiveThemeChoice,
} from '@classail/contracts';
import { Dialog, Ic } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { bLiveTheme } from '@/lib/i18n/messages/b-live-theme';
import {
  LIVE_THEME_ICONS,
  selectableThemeGroups,
  supportedLiveTheme,
} from './themes';
import styles from './liveTheme.module.css';

/** Ô xem trước: nền và ba icon đầu của chủ đề. `.theme-stage` bên trong ô nên token là của chủ đề đó, không phải của màn. */
function ThemeSwatch({
  theme,
  auto,
  className = '',
}: {
  theme: LiveTheme;
  /** Tự động mà chưa biết hôm nay là chủ đề nào (đang chọn chủ đề khác): vẽ lịch thay ba icon. */
  auto?: boolean;
  className?: string;
}) {
  const icons = LIVE_THEME_ICONS[theme];
  return (
    <span
      className={`theme-stage ${styles.swatch} ${className}`}
      data-live-theme={theme}
      aria-hidden="true"
    >
      {auto ? (
        <CalendarDays strokeWidth={1.6} />
      ) : (
        icons
          .slice(0, 3)
          .map((Icon, index) => (
            <Icon
              key={index}
              strokeWidth={1.6}
              className={index === 1 ? styles.second : undefined}
            />
          ))
      )}
    </span>
  );
}

/** Điện thoại: mỗi nhóm là một hàng vuốt ngang, mở hộp ra thì kéo hàng tới chủ đề đang chọn. */
const revealChosen = (picker: HTMLFieldSetElement | null) =>
  picker
    ?.querySelector('input:checked')
    ?.closest('label')
    ?.scrollIntoView?.({ block: 'nearest', inline: 'center' });

/**
 * Dòng Chủ đề ở sảnh chờ của chủ phòng (RB-132, RB-139): ô xem trước, tên chủ đề đang dùng, bấm để mở hộp chọn. Chọn là
 * lưu ngay và cả phòng đổi theo, nên hộp chọn không có nút Lưu.
 */
export function ThemePicker({
  choice,
  theme: serverTheme,
  disabled,
  onChoose,
}: {
  choice: LiveThemeChoice;
  /** Chủ đề máy chủ đang dùng. */
  theme: LiveTheme;
  disabled: boolean;
  onChoose: (choice: LiveThemeChoice) => void;
}) {
  const t = useT(bLiveTheme);
  const [open, setOpen] = useState(false);
  const name = useId();
  const theme = supportedLiveTheme(serverTheme);
  const auto = choice === LIVE_THEME_AUTO;
  const select = (next: LiveThemeChoice) => {
    if (next !== choice) onChoose(next);
  };
  return (
    <>
      <div className={styles.field}>
        <span className="label" aria-hidden="true">
          {t('label')}
        </span>
        <button
          type="button"
          className={styles.row}
          aria-haspopup="dialog"
          aria-label={t('open', { theme: t(`name.${theme}`) })}
          onClick={() => setOpen(true)}
        >
          <ThemeSwatch theme={theme} className={styles.rowSwatch} />
          <span className={styles.rowText}>
            <b>{t(`name.${theme}`)}</b>
            <span className="sm muted">{auto ? t('auto') : t('picked')}</span>
          </span>
          <span className={styles.rowChange}>{t('change')}</span>
        </button>
      </div>
      {open && (
        <Dialog title={t('label')} width={1240} onClose={() => setOpen(false)}>
          <fieldset
            className={styles.picker}
            disabled={disabled}
            ref={revealChosen}
          >
            <legend className="sr-only">{t('legend')}</legend>
            <label className={`${styles.option} ${styles.auto}`}>
              <input
                type="radio"
                name={name}
                checked={auto}
                onChange={() => select(LIVE_THEME_AUTO)}
              />
              <ThemeSwatch
                theme={auto ? theme : 'DEEP_SEA'}
                auto={!auto}
                className={styles.autoSwatch}
              />
              <span className={styles.autoText}>
                <b>{t('auto')}</b>
                <span className="sm muted">
                  {auto
                    ? t('autoNow', { theme: t(`name.${theme}`) })
                    : t('autoHint')}
                </span>
              </span>
              <Tick />
            </label>
            <div className={styles.groups}>
              {selectableThemeGroups().map((group) => (
                <div
                  key={group.id}
                  role="group"
                  aria-labelledby={`${name}-${group.id}`}
                  className={styles.group}
                >
                  <h3 id={`${name}-${group.id}`} className="label">
                    {t(`group.${group.id}`)}
                  </h3>
                  <div className={styles.options}>
                    {group.themes.map((item) => (
                      <label key={item} className={styles.option}>
                        <input
                          type="radio"
                          name={name}
                          checked={choice === item}
                          onChange={() => select(item)}
                        />
                        <ThemeSwatch theme={item} />
                        <span className={styles.optionName}>
                          {t(`name.${item}`)}
                        </span>
                        <Tick />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <p className="sm muted">{t('scope')}</p>
          </fieldset>
        </Dialog>
      )}
    </>
  );
}

const Tick = () => (
  <span className={styles.tick} aria-hidden="true">
    <Ic i={Check} size={16} stroke={3} />
  </span>
);
