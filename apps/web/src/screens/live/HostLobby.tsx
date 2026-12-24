'use client';

import { useEffect, useId, useState } from 'react';
import {
  Copy,
  Eye,
  EyeOff,
  MonitorSmartphone,
  SlidersHorizontal,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  LIVE_LIMITS,
  type LiveAdvanceMode,
  type LiveHostView,
  type UpdateLiveRequest,
} from '@classail/contracts';
import {
  Button,
  Dialog,
  Ic,
  IllPaperBoat,
  InfoTip,
  Radio,
  Switch,
  toast,
} from '@classail/ui';
import { tr, useT } from '@classail/web-core/i18n';
import { useMe } from '@classail/web-core/session';
import { bLiveHost } from '@/lib/i18n/messages/b-live-host';
import { dQuizHost } from '@/lib/i18n/messages/d-quiz-host';
import { ThemePicker } from '@/lib/liveTheme';
import type { SoundPlayer, SoundState } from '@/lib/sound/player';
import { P } from '../../routes';
import { getParticipantToken, isCodeHidden, saveCodeHidden } from './api';
import { SoundControl } from './SoundControl';
import { useIsMobile } from '../../lib/useIsMobile';
import styles from './live.module.css';

/** Thời gian mỗi câu cho phép (RB-25), như ở màn Tổ chức live và DTO của API. */
const DURATION_MIN = 10;
const DURATION_MAX = 300;

/**
 * Sảnh chờ của chủ phòng (T-05, BR-43, RB-131, RB-132), dùng cho mọi phiên live khi còn CHỜ. Bên trái là khung tham
 * gia (địa chỉ trang Vào phòng, PIN lớn, mã QR, Sao chép link, Ẩn mã) và vùng chờ (danh sách người vào do màn chủ
 * phiên dựng, "Tham gia trên thiết bị này" ở live mở). Bên phải là cột thông tin quiz và cài đặt phòng; màn hẹp thì
 * cột này xuống dưới vùng chờ. Nút Bắt đầu và Kết thúc nằm ở đáy màn (RealHostLive).
 */
export function HostLobby({
  sid,
  session,
  peopleCount,
  people,
  busy,
  blocked,
  onSave,
  boardHidden,
  onBoardHidden,
  sound,
  status,
  fit = false,
}: {
  sid: string;
  session: LiveHostView;
  peopleCount: number;
  /** Danh sách người đã vào (dòng PersonRow của màn chủ phiên). */
  people: React.ReactNode;
  busy: boolean;
  /** Đang có lỗi kết nối: khoá các nút đổi cài đặt. */
  blocked: boolean;
  /** Lưu cài đặt ở nền; `session` nhận giá trị mới ngay (useSettingsQueue). */
  onSave: (patch: UpdateLiveRequest) => void;
  boardHidden: boolean;
  onBoardHidden: (hidden: boolean) => void;
  sound: { player: SoundPlayer; state: SoundState };
  /** Dòng báo mất kết nối, lỗi kèm nút thử lại. */
  status?: React.ReactNode;
  /**
   * Khung chủ phiên cao đúng một màn (máy tính): sảnh chờ chia chiều cao màn, cột cài đặt và danh sách người tham gia
   * cuộn trong khung của mình để thanh nút Bắt đầu luôn thấy (SCRUM-407).
   */
  fit?: boolean;
}) {
  const t = useT(bLiveHost);
  const me = useMe();
  const peopleTitleId = useId();
  const [codeHidden, setCodeHidden] = useState(false);
  useEffect(() => setCodeHidden(isCodeHidden(sid)), [sid]);
  const joined = useJoinedHere(sid);

  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const link = `${origin}${P.joinRoom(session.pin)}`;
  // Địa chỉ hiện trên màn không kèm PIN, để Ẩn mã che được hết (RB-131).
  const address = `${origin.replace(/^https?:\/\//, '')}${P.joinRoom()}`;
  const open = session.kind === 'OPEN';

  const toggleCode = () => {
    const next = !codeHidden;
    setCodeHidden(next);
    saveCodeHidden(sid, next);
  };

  const joinHere = () => {
    const target = joined
      ? P.room(sid)
      : P.joinRoom(session.pin, me?.name ?? undefined);
    // Tab mới cùng trình duyệt; tab này giữ màn chủ phòng để chiếu và điều khiển (RB-130).
    window.open(target, '_blank', 'noopener');
  };

  return (
    <div className={`${styles.lobby} ${fit ? styles.lobbyFit : ''}`}>
      <div className={styles.lobbyMain}>
        <section
          className={`card-host ${styles.joinCard}`}
          aria-label={t('lobby.joinTitle')}
        >
          <div className={styles.joinText}>
            <p className={styles.joinAddress}>
              {t('lobby.goTo')}{' '}
              <b style={{ overflowWrap: 'anywhere' }}>{address}</b>
            </p>
            <p className="sm muted">{t('lobby.pinLabel')}</p>
            <div className={styles.pinBox}>
              {codeHidden ? (
                <p className="pin" aria-label={t('lobby.pinHidden')}>
                  <span aria-hidden="true">••• •••</span>
                </p>
              ) : (
                <p className="pin">
                  {session.pin.slice(0, 3)} {session.pin.slice(3)}
                </p>
              )}
            </div>
            <div className={styles.actions}>
              <Button
                variant="soft"
                icon={Copy}
                onClick={() =>
                  void navigator.clipboard
                    .writeText(link)
                    .then(() => toast(tr(bLiveHost, 'lobby.copied')))
                    .catch(() =>
                      toast(tr(bLiveHost, 'error.copyFailed'), 'danger'),
                    )
                }
              >
                {t('lobby.copyLink')}
              </Button>
              <Button
                variant="soft"
                icon={codeHidden ? Eye : EyeOff}
                aria-pressed={codeHidden}
                onClick={toggleCode}
              >
                {t('lobby.hideCode')}
              </Button>
            </div>
          </div>
          <figure className={styles.qr}>
            {codeHidden ? (
              <div className={styles.qrHidden}>
                <Ic i={EyeOff} size={32} />
                <span>{t('lobby.codeHidden')}</span>
              </div>
            ) : (
              <QRCodeSVG
                value={link}
                size={208}
                marginSize={2}
                role="img"
                aria-label={t('lobby.qrLabel')}
                className={styles.qrCode}
              />
            )}
            <figcaption className="sm muted">
              {open ? t('qr.openHint') : t('qr.classHint')}
            </figcaption>
          </figure>
        </section>

        <section
          className={`card-host ${styles.waiting}`}
          aria-labelledby={peopleTitleId}
        >
          <div className={styles.waitingHead}>
            <h2 id={peopleTitleId} className="h3">
              {t('people.title')}
            </h2>
            <span
              className={styles.capacity}
              aria-label={t('lobby.capacityLabel', {
                count: peopleCount,
                max: LIVE_LIMITS.maxParticipants,
              })}
            >
              <b>{peopleCount}</b>/{LIVE_LIMITS.maxParticipants}
            </span>
          </div>
          {peopleCount === 0 ? (
            <div className={`${styles.waitingBody} ${styles.waitingEmpty}`}>
              <IllPaperBoat size={104} />
              <p className="h3">{t('lobby.waiting')}</p>
              <p className="muted">{t('lobby.needOne')}</p>
            </div>
          ) : (
            <div className={styles.waitingBody}>{people}</div>
          )}
          {open && (
            <div className={styles.joinHere}>
              <Button
                variant="secondary"
                icon={MonitorSmartphone}
                onClick={joinHere}
              >
                {joined ? t('lobby.openPlayer') : t('lobby.joinHere')}
              </Button>
              <p className="sm muted">{t('lobby.joinHereHint')}</p>
            </div>
          )}
          {status}
        </section>
      </div>

      <LobbySettings
        session={session}
        busy={busy}
        blocked={blocked}
        onSave={onSave}
        boardHidden={boardHidden}
        onBoardHidden={onBoardHidden}
        sound={sound}
      />
    </div>
  );
}

/**
 * Chủ phòng đã tham gia trên trình duyệt này chưa (có vé người tham gia của phiên trong localStorage). Đọc lại khi
 * tab khác ghi vé (sự kiện storage) hoặc khi quay lại tab này.
 */
function useJoinedHere(sid: string) {
  const [joined, setJoined] = useState(false);
  useEffect(() => {
    const check = () => setJoined(!!getParticipantToken(sid));
    check();
    window.addEventListener('storage', check);
    window.addEventListener('focus', check);
    return () => {
      window.removeEventListener('storage', check);
      window.removeEventListener('focus', check);
    };
  }, [sid]);
  return joined;
}

/**
 * Cột cài đặt sảnh (RB-132). Lối chơi (cách chuyển câu, thời gian mỗi câu, điểm tốc độ) lưu ở máy chủ qua
 * PATCH /live-sessions/{id}, chỉ khi phòng còn CHỜ. Hiển thị: chủ đề phòng (máy chủ, RB-139), hiện nhân vật (máy chủ),
 * bảng xếp hạng cuối phiên (chỉ trình duyệt này). Âm thanh của máy chủ phòng. Không có chế độ đội, tắt tiếng máy người
 * chơi, chỉ tên an toàn (v1.0).
 */
function LobbySettings({
  session,
  busy,
  blocked,
  onSave,
  boardHidden,
  onBoardHidden,
  sound,
}: {
  session: LiveHostView;
  busy: boolean;
  blocked: boolean;
  onSave: (patch: UpdateLiveRequest) => void;
  boardHidden: boolean;
  onBoardHidden: (hidden: boolean) => void;
  sound: { player: SoundPlayer; state: SoundState };
}) {
  const t = useT(bLiveHost);
  const tq = useT(dQuizHost);
  const locked = busy || blocked;
  const radioName = useId();
  const durationId = useId();
  const [duration, setDuration] = useState(String(session.questionDuration));
  const [durationError, setDurationError] = useState('');
  const [editing, setEditing] = useState(false);
  const phone = useIsMobile(768);
  const gameplayTitleId = useId();
  const legendId = useId();
  const [sheetOpen, setSheetOpen] = useState(false);
  // Giá trị máy chủ đổi (lần lưu xong, tab khác đổi) thì ô theo, trừ khi đang gõ.
  useEffect(() => {
    if (!editing) setDuration(String(session.questionDuration));
  }, [session.questionDuration, editing]);

  const commitDuration = () => {
    const text = duration.trim();
    const seconds = Number(text);
    if (
      !/^\d+$/.test(text) ||
      seconds < DURATION_MIN ||
      seconds > DURATION_MAX
    ) {
      // Giữ số vừa gõ cạnh câu báo lỗi; không gửi lên máy chủ.
      setDurationError(tq('durationError'));
      return;
    }
    setEditing(false);
    setDurationError('');
    if (seconds !== session.questionDuration)
      onSave({ questionDuration: seconds });
  };

  const setMode = (mode: LiveAdvanceMode) => {
    if (mode !== session.advanceMode) onSave({ advanceMode: mode });
  };

  const themePicker = (
    <ThemePicker
      choice={session.themeChoice}
      theme={session.theme}
      disabled={locked}
      onChoose={(themeChoice) => onSave({ themeChoice })}
    />
  );

  const lockTip = (
    <InfoTip label={t('settings.gameplay')}>
      {t('settings.lockedOnStart')}
    </InfoTip>
  );

  const groups = (
    <>
      <fieldset
        className={styles.settingsGroup}
        disabled={locked}
        aria-labelledby={legendId}
      >
        {/* Điện thoại: hộp thoại đã có tiêu đề Lối chơi, legend chỉ còn cho trình đọc màn hình. */}
        <legend className={phone ? 'sr-only' : 'h3'}>
          <span className={styles.withInfo}>
            <span id={legendId}>{t('settings.gameplay')}</span>
            {!phone && lockTip}
          </span>
        </legend>
        <fieldset className={styles.plainFieldset}>
          <legend className="label">{tq('advanceMode')}</legend>
          <div className={styles.withInfo}>
            <Radio
              name={radioName}
              label={tq('teacherPaced')}
              checked={session.advanceMode === 'TEACHER'}
              onChange={() => setMode('TEACHER')}
            />
            <InfoTip label={tq('teacherPaced')}>
              {tq('teacherPacedSub')}
            </InfoTip>
          </div>
          <div className={styles.withInfo}>
            <Radio
              name={radioName}
              label={tq('selfPaced')}
              checked={session.advanceMode === 'AUTO'}
              onChange={() => setMode('AUTO')}
            />
            <InfoTip label={tq('selfPaced')}>{tq('selfPacedSub')}</InfoTip>
          </div>
        </fieldset>
        <div className="field">
          <div className={styles.withInfo}>
            <label className="label" htmlFor={durationId}>
              {tq('duration')}
            </label>
            <InfoTip label={tq('duration')}>
              {t('settings.durationHint')}
            </InfoTip>
          </div>
          <input
            id={durationId}
            className={`input ${durationError ? 'input-error' : ''}`}
            inputMode="numeric"
            value={duration}
            aria-invalid={durationError ? true : undefined}
            aria-describedby={`${durationId}-msg`}
            onFocus={() => setEditing(true)}
            onChange={(event) => {
              setEditing(true);
              setDuration(event.target.value);
            }}
            onBlur={commitDuration}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
          />
          <div
            id={`${durationId}-msg`}
            className={durationError ? 'hint hint-error' : 'sr-only'}
            role={durationError ? 'alert' : undefined}
          >
            <span>{durationError || t('settings.durationHint')}</span>
          </div>
        </div>
        <SettingSwitch
          label={tq('speedScoring')}
          hint={t('settings.speedHint')}
          checked={!!session.speedScoring}
          disabled={locked}
          onChange={(value) => onSave({ speedScoring: value })}
        />
      </fieldset>

      <fieldset className={styles.settingsGroup}>
        <legend className="h3">{t('settings.display')}</legend>
        {/* Điện thoại: dòng Chủ đề nằm ngoài hộp thoại này, hộp chọn không mở chồng lên nó. */}
        {!phone && themePicker}
        <SettingSwitch
          label={t('lobby.showAvatars')}
          checked={!session.hideAvatars}
          disabled={locked}
          onChange={(value) => onSave({ hideAvatars: !value })}
        />
        <SettingSwitch
          label={t('lobby.showBoard')}
          checked={!boardHidden}
          onChange={(value) => onBoardHidden(!value)}
        />
      </fieldset>

      <div className={styles.settingsGroup}>
        <h3 className="h3">{t('settings.sound')}</h3>
        <SoundControl player={sound.player} state={sound.state} volume />
      </div>
    </>
  );

  // Điện thoại (T-05 · 360, chốt 16/12/2026): lối chơi gọn thành chip, các tuỳ chọn mở trong hộp thoại từ đáy.
  if (phone) {
    const chips = [
      session.advanceMode === 'AUTO'
        ? t('info.autoMode')
        : t('info.teacherMode'),
      t('info.perQuestion', { seconds: session.questionDuration }),
      session.speedScoring ? t('info.speedScoring') : t('settings.speedOff'),
      session.hideAvatars ? t('settings.avatarsOff') : t('settings.avatarsOn'),
    ];
    return (
      <section
        className={`card-host ${styles.settings}`}
        aria-labelledby={gameplayTitleId}
      >
        <div className={styles.withInfo}>
          <h2 id={gameplayTitleId} className="h3">
            {t('settings.gameplay')}
          </h2>
          {lockTip}
        </div>
        <ul className={styles.chips}>
          {chips.map((chip) => (
            <li key={chip} className={styles.chip}>
              {chip}
            </li>
          ))}
        </ul>
        <div>
          <Button
            variant="secondary"
            icon={SlidersHorizontal}
            onClick={() => setSheetOpen(true)}
          >
            {t('settings.change')}
          </Button>
        </div>
        {themePicker}
        {sheetOpen && (
          <Dialog
            title={t('settings.gameplay')}
            onClose={() => setSheetOpen(false)}
            actions={
              <Button onClick={() => setSheetOpen(false)}>
                {t('settings.done')}
              </Button>
            }
          >
            <div className={styles.sheetGroups}>{groups}</div>
          </Dialog>
        )}
      </section>
    );
  }

  return (
    <aside className={`card-host ${styles.settings}`}>
      <div className={styles.settingsGroup}>
        <h2 className="h3" style={{ overflowWrap: 'anywhere' }}>
          {session.title}
        </h2>
        <p className="muted">
          {t('lobby.questionCount', { count: session.questionCount })}
        </p>
        <p className="sm muted">
          {session.kind === 'CLASS' ? t('info.classKind') : t('info.openKind')}
        </p>
      </div>
      {groups}
    </aside>
  );
}

/** Một dòng công tắc: nhãn (và nút giải thích) bên trái, Switch bên phải. */
function SettingSwitch({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className={styles.switchRow}>
      <span className={styles.withInfo}>
        <span className="label">{label}</span>
        {hint && <InfoTip label={label}>{hint}</InfoTip>}
      </span>
      <Switch
        checked={checked}
        label={label}
        disabled={disabled}
        onChange={onChange}
      />
    </div>
  );
}
