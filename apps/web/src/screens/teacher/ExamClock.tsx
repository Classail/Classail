'use client';

import { useCallback, useEffect, useState } from 'react';
import { Maximize, Play, Plus, X } from 'lucide-react';
import {
  EXAM_CLOCK_DEFAULT_ALERTS,
  EXAM_CLOCK_LIMITS,
  examClock,
  formatClockDuration,
  validateExamClock,
  type ExamClockConfig,
} from '@classail/contracts';
import { useSearchParams } from '@classail/web-core/router';
import { TeacherShell } from '../../shells';
import { Button, Card, Notice, TextField } from '@classail/ui';
import { useLocaleTag, useT } from '@classail/web-core/i18n';
import { gExamClock } from '@/lib/i18n/messages/g-exam-clock';
import { useContractMessage } from '@/lib/i18n/messages/g-contract';

const STORE_KEY = 'aq-exam-clock';

/** Ô nhập datetime-local theo giờ máy (yyyy-MM-ddTHH:mm). */
const toLocalInput = (ms: number) => {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const hhmm = (ms: number, tag: string) =>
  new Date(ms).toLocaleTimeString(tag, {
    hour: '2-digit',
    minute: '2-digit',
  });
const hhmmss = (ms: number, tag: string) =>
  new Date(ms).toLocaleTimeString(tag, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

interface Saved {
  cfg: ExamClockConfig;
  showing: boolean;
}

function loadSaved(): Saved | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}
function store(saved: Saved | null) {
  try {
    if (saved) localStorage.setItem(STORE_KEY, JSON.stringify(saved));
    else localStorage.removeItem(STORE_KEY);
  } catch {
    // Trình duyệt chặn lưu trữ: đồng hồ vẫn chạy, chỉ mất khi tải lại trang.
  }
}

/** Giờ bắt đầu mặc định: phút tròn kế tiếp. */
const nextMinute = () => Math.ceil(Date.now() / 60_000) * 60_000;

/**
 * Đồng hồ phòng thi trình chiếu (F48, BRD v1.0 BR-TEA-22, RB-93, NFR-16). Chạy theo đồng hồ máy này, không gọi máy
 * chủ; cấu hình và việc đang chiếu lưu ở localStorage để tải lại trang vẫn tiếp tục. Mở từ buổi thi thì nhận sẵn
 * `title`, `room`, `start` (ISO) và `duration` (phút) qua query.
 */
export default function ExamClock() {
  const [params] = useSearchParams();
  // So theo chuỗi query: đối tượng tham số đổi mỗi lần render.
  const qs = params.toString();

  const [saved, setSaved] = useState<Saved | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(qs);
    const duration = Number(q.get('duration'));
    const start = q.get('start');
    const fromQuery: ExamClockConfig | null =
      q.get('title') || start || duration
        ? {
            title: q.get('title') ?? '',
            room: q.get('room') ?? '',
            startAt: start ? Date.parse(start) || nextMinute() : nextMinute(),
            durationMin: duration || 90,
            extraMin: 0,
            alerts: [...EXAM_CLOCK_DEFAULT_ALERTS],
          }
        : null;
    setSaved(
      fromQuery
        ? { cfg: fromQuery, showing: false }
        : (loadSaved() ?? {
            cfg: {
              title: '',
              room: '',
              startAt: nextMinute(),
              durationMin: 90,
              extraMin: 0,
              alerts: [...EXAM_CLOCK_DEFAULT_ALERTS],
            },
            showing: false,
          }),
    );
  }, [qs]);

  const update = useCallback((next: Saved) => {
    setSaved(next);
    store(next);
  }, []);

  if (!saved) return null;
  return saved.showing ? (
    <Projector
      cfg={saved.cfg}
      onExtra={(min) =>
        update({
          ...saved,
          cfg: { ...saved.cfg, extraMin: saved.cfg.extraMin + min },
        })
      }
      onClose={() => update({ ...saved, showing: false })}
    />
  ) : (
    <Setup cfg={saved.cfg} onStart={(cfg) => update({ cfg, showing: true })} />
  );
}

function Setup({
  cfg,
  onStart,
}: {
  cfg: ExamClockConfig;
  onStart: (cfg: ExamClockConfig) => void;
}) {
  const t = useT(gExamClock);
  const cm = useContractMessage();
  const [title, setTitle] = useState(cfg.title);
  const [room, setRoom] = useState(cfg.room);
  const [start, setStart] = useState(toLocalInput(cfg.startAt));
  const [duration, setDuration] = useState(String(cfg.durationMin));
  const [alerts, setAlerts] = useState(cfg.alerts.join(', '));
  const [tried, setTried] = useState(false);

  const draft = {
    title,
    room,
    durationMin: Number(duration),
    alerts: alerts
      .split(/[,\s]+/)
      .filter(Boolean)
      .map(Number),
  };
  const errors = validateExamClock(draft);
  const startAt = Date.parse(start);
  const startError = Number.isNaN(startAt) ? t('startRequired') : undefined;
  const ok = !startError && Object.keys(errors).length === 0;

  return (
    <TeacherShell active="examRooms" title={t('title')} sub={t('sub')}>
      <Card style={{ padding: 20, display: 'grid', gap: 16, maxWidth: 640 }}>
        <TextField
          label={t('examName')}
          placeholder={t('examNamePlaceholder')}
          value={title}
          maxLength={EXAM_CLOCK_LIMITS.titleMaxLength}
          onChange={(e) => setTitle(e.target.value)}
          error={tried ? cm(errors.title) : undefined}
        />
        <TextField
          label={t('room')}
          placeholder="I.42"
          value={room}
          maxLength={EXAM_CLOCK_LIMITS.roomMaxLength}
          onChange={(e) => setRoom(e.target.value)}
          error={tried ? cm(errors.room) : undefined}
        />
        <div
          style={{
            display: 'grid',
            gap: 16,
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          }}
        >
          <TextField
            label={t('startTime')}
            type="datetime-local"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            error={tried ? startError : undefined}
          />
          <TextField
            label={t('duration')}
            type="number"
            min={EXAM_CLOCK_LIMITS.duration.min}
            max={EXAM_CLOCK_LIMITS.duration.max}
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            error={tried ? cm(errors.durationMin) : undefined}
          />
        </div>
        <TextField
          label={t('alerts')}
          value={alerts}
          onChange={(e) => setAlerts(e.target.value)}
          error={tried ? cm(errors.alerts) : undefined}
          hint={t('alertsHint')}
        />
        <div>
          <Button
            icon={Play}
            onClick={() => {
              setTried(true);
              if (!ok) return;
              onStart({
                title: title.trim(),
                room: room.trim(),
                startAt,
                durationMin: draft.durationMin,
                extraMin: 0,
                alerts: draft.alerts,
              });
            }}
          >
            {t('start')}
          </Button>
        </div>
        <Notice tone="info" title={t('noticeTitle')}>
          {t('noticeText')}
        </Notice>
      </Card>
    </TeacherShell>
  );
}

function Projector({
  cfg,
  onExtra,
  onClose,
}: {
  cfg: ExamClockConfig;
  onExtra: (min: number) => void;
  onClose: () => void;
}) {
  const t = useT(gExamClock);
  const tag = useLocaleTag();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  const fullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '+' || e.key === '=') onExtra(5);
      else if (e.key === 'f' || e.key === 'F') fullscreen();
      else if (e.key === 'Escape' && !document.fullscreenElement) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExtra, onClose, fullscreen]);

  const s = examClock(now, cfg);
  const big =
    s.phase === 'ENDED' ? t('timeUp') : formatClockDuration(s.remainingMs);
  const caption =
    s.phase === 'BEFORE'
      ? t('startsAt', { time: hhmm(cfg.startAt, tag) })
      : s.phase === 'RUNNING'
        ? t('remaining')
        : t('penDown');
  const warn = s.phase === 'RUNNING' && s.remainingMs <= 5 * 60_000;

  return (
    // Màn chiếu nền tối: `theme-stage` cho nút phẳng nền trong suốt, viền và chữ của Sân khấu.
    <div
      className="theme-stage"
      role="timer"
      aria-live="off"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        background: '#0C0C14',
        color: '#fff',
        display: 'grid',
        gridTemplateRows: 'auto 1fr auto',
        padding: 'clamp(16px, 3vw, 40px)',
      }}
    >
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 16,
          alignItems: 'start',
        }}
      >
        <div>
          <div
            style={{ fontSize: 'clamp(28px, 3.5vw, 56px)', fontWeight: 600 }}
          >
            {cfg.title || t('examRoom')}
          </div>
          {cfg.room && (
            <div
              style={{
                fontSize: 'clamp(20px, 2.2vw, 36px)',
                color: '#B9B4D6',
              }}
            >
              {t('roomName', { room: cfg.room })}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button
            variant="secondary"
            icon={Plus}
            onClick={() => onExtra(5)}
            disabled={s.phase === 'ENDED'}
          >
            {t('plusFive')}
          </Button>
          <Button
            variant="secondary"
            icon={Maximize}
            iconOnly
            aria-label={t('fullscreen')}
            onClick={fullscreen}
          />
          <Button
            variant="secondary"
            icon={X}
            iconOnly
            aria-label={t('exit')}
            onClick={onClose}
          />
        </div>
      </header>

      <main
        style={{
          display: 'grid',
          placeItems: 'center',
          alignContent: 'center',
          gap: 8,
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: 'clamp(24px, 2.5vw, 40px)', color: '#B9B4D6' }}>
          {caption}
        </div>
        <div
          style={{
            fontSize: 'clamp(120px, 22vw, 320px)',
            fontWeight: 600,
            lineHeight: 1,
            fontVariantNumeric: 'tabular-nums',
            color: s.phase === 'ENDED' || warn ? '#FF6B5B' : '#C6FF3D',
          }}
        >
          {big}
        </div>
        {s.alert !== null && (
          <div
            role="alert"
            style={{
              marginTop: 16,
              padding: '12px 32px',
              borderRadius: 999,
              background: '#FFC53D',
              color: '#0C0C14',
              fontSize: 'clamp(28px, 4vw, 64px)',
              fontWeight: 600,
            }}
          >
            {t('minutesLeft', { n: s.alert })}
          </div>
        )}
      </main>

      <footer
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: 16,
          fontSize: 'clamp(18px, 1.8vw, 30px)',
        }}
      >
        <Info label={t('now')} value={hhmmss(now, tag)} />
        <Info label={t('started')} value={hhmm(cfg.startAt, tag)} />
        <Info
          label={t('length')}
          value={
            cfg.extraMin
              ? t('lengthExtra', { n: cfg.durationMin, extra: cfg.extraMin })
              : t('lengthValue', { n: cfg.durationMin })
          }
        />
        <Info label={t('collectAt')} value={hhmm(s.endAt, tag)} />
      </footer>
      <div
        aria-hidden
        style={{
          position: 'absolute',
          left: 0,
          bottom: 0,
          height: 6,
          width: `${Math.round(s.progress * 100)}%`,
          background: warn ? '#FF6B5B' : '#C6FF3D',
        }}
      />
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ color: '#B9B4D6', fontSize: '0.7em' }}>{label}</div>
      <div style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </div>
    </div>
  );
}
