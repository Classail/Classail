'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type {
  LiveAvatarCatalog,
  AnyQuestionForPlayer,
  AnswerValue,
  LiveSignal,
  LiveTheme,
  QuestionImage,
} from '@classail/contracts';
import { LIVE_SOCKET } from '@classail/contracts';
import { io, type Socket } from 'socket.io-client';
import { authHeaders, isTransientError } from '@classail/web-core/api';
import { Button, LETTERS, RoleDot, type Role } from '@classail/ui';
import { Check, Clock, Dices, Info, Timer, User, X } from 'lucide-react';
import { useFitText } from './useFitText';
import {
  ACCESSORIES,
  ANIMALS,
  COLORS,
  Avatar,
  Ic,
  type AvatarConfig,
} from '@classail/ui';
import { tr, useT } from '@classail/web-core/i18n';
import { bLivePlayer } from '@/lib/i18n/messages/b-live-player';
import { eQuestionImage } from '@/lib/i18n/messages/e-question-image';
import {
  OptionPicture,
  QuestionPicture,
  ZoomButton,
} from '@/components/QuestionImage';
import { LiveBackdrop, liveStageProps } from '@/lib/liveTheme';
import { LogoMark } from '../../shells/parts';
import { OrderingList } from './OrderingList';
import type { SignalHandling } from './signalState';
import styles from './live.module.css';

/** Thời gian còn lại dạng mm:ss, làm tròn lên theo giây. Màn live không dùng dữ liệu mẫu (mock/store) nữa. */
function fmtClock(ms: number) {
  const t = Math.ceil(ms / 1000);
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const pidKey = (sid: string) => `aq-pid-${sid}`;
export function getPid(sid?: string): string | null {
  if (!sid) return null;
  try {
    return localStorage.getItem(pidKey(sid));
  } catch {
    return null;
  }
}
export function setPid(sid: string, pid: string) {
  try {
    localStorage.setItem(pidKey(sid), pid);
  } catch {
    /* bỏ qua: trình duyệt chặn lưu trữ */
  }
}
export function clearPid(sid: string) {
  try {
    localStorage.removeItem(pidKey(sid));
  } catch {
    /* bỏ qua */
  }
}

/** Đồng hồ mm:ss cạnh icon; màu `live` khi chạy, xám khi dừng; nhịp nhẹ 5 giây cuối. */
export function TimerLabel({
  ms,
  active = true,
  className = '',
}: {
  ms: number;
  active?: boolean;
  className?: string;
}) {
  const t = useT(bLivePlayer);
  const last = active && ms > 0 && ms <= 5000;
  return (
    <span
      className={`num md ${last ? 'timer-pulse' : ''} ${className}`}
      aria-label={t('answer.timeLeft', { seconds: Math.ceil(ms / 1000) })}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        color: active ? 'var(--live)' : 'var(--muted-foreground)',
        whiteSpace: 'nowrap',
      }}
    >
      <Ic i={Clock} size={18} />
      {fmtClock(ms)}
    </span>
  );
}

/**
 * Màn thông báo giữa trang của Live (G-06, G-07, S-10): hình minh hoạ (ui/Illustrations.tsx) căn giữa trên tiêu đề,
 * không ô nền. Hình là trang trí (aria-hidden), tiêu đề và lời dẫn nói đủ.
 */
export function CenterMessage({
  title,
  children,
  visual,
}: {
  title: string;
  children?: React.ReactNode;
  visual: React.ReactNode;
}) {
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        textAlign: 'center',
        padding: '24px 0',
      }}
    >
      {visual}
      <h1 className="h3">{title}</h1>
      {children && (
        <p className="muted" style={{ maxWidth: 420 }}>
          {children}
        </p>
      )}
    </div>
  );
}

/** Khung "Bạn là …" với các dòng nhãn bên trái, giá trị bên phải. */
export function InfoCard({
  rows,
}: {
  rows: { label: string; value: React.ReactNode }[];
}) {
  return (
    <div
      className="card"
      style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}
    >
      {rows.map((r) => (
        <div
          key={r.label}
          style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}
        >
          <span className="sm muted">{r.label}</span>
          <span
            className="md"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              textAlign: 'right',
            }}
          >
            {r.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export const colorName = (hex: string) =>
  COLORS.find((c) => c.hex === hex)?.label ?? '';
export const animalName = (id: AvatarConfig['skin']) =>
  ANIMALS.find((a) => a.id === id)?.label ?? '';
export const accessoryName = (id: AvatarConfig['accessory']) =>
  ACCESSORIES.find((a) => a.id === id)?.label ?? '';

let catalogRequest: Promise<LiveAvatarCatalog> | undefined;
function fetchAvatarCatalog(): Promise<LiveAvatarCatalog> {
  catalogRequest ??= fetch(
    `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333/api/v1'}/live-avatars`,
  )
    .then(async (response) => {
      if (!response.ok)
        throw new Error(tr(bLivePlayer, 'avatar.catalogFailed'));
      return (await response.json()) as LiveAvatarCatalog;
    })
    .catch((error: unknown) => {
      catalogRequest = undefined;
      throw error;
    });
  return catalogRequest;
}

/**
 * Chọn nhân vật (BR-GST-05, RB-35): con vật, màu lông, phụ kiện hoặc ngẫu nhiên, xem trước ngay.
 * Mỗi lựa chọn có tên chữ và aria; hoạt ảnh nhún tắt khi `prefers-reduced-motion` (CSS toàn cục).
 */
/**
 * Nhóm `role="radio"` theo mẫu ARIA: cả nhóm là một điểm dừng Tab (lựa chọn đang bật), mũi tên, Home, End đổi lựa
 * chọn và chuyển focus theo (WCAG 2.1.1). Các nút radio phải là con trực tiếp của phần tử `radiogroup`.
 */
function radioKeys<T>(
  items: readonly T[],
  checked: number,
  select: (item: T) => void,
) {
  const current = checked < 0 ? 0 : checked;
  return (index: number) => ({
    tabIndex: index === current ? 0 : -1,
    onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => {
      const step =
        event.key === 'ArrowRight' || event.key === 'ArrowDown'
          ? 1
          : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
            ? -1
            : 0;
      const next = step
        ? (index + step + items.length) % items.length
        : event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? items.length - 1
            : -1;
      if (next < 0) return;
      event.preventDefault();
      select(items[next]);
      (
        event.currentTarget.parentElement?.children[next] as
          HTMLElement | undefined
      )?.focus();
    },
  });
}

export function AvatarPicker({
  value,
  onChange,
}: {
  value: AvatarConfig;
  onChange: (v: AvatarConfig) => void;
}) {
  const t = useT(bLivePlayer);
  const [catalog, setCatalog] = useState<LiveAvatarCatalog | null>(null);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    let active = true;
    fetchAvatarCatalog().then(
      (data) => {
        if (active) setCatalog(data);
      },
      () => {
        if (active) setLoadError(true);
      },
    );
    return () => {
      active = false;
    };
  }, []);
  const animals =
    catalog?.animals.filter((item) => ANIMALS.some((a) => a.id === item.id)) ??
    [];
  const colors =
    catalog?.colors.filter((item) => COLORS.some((c) => c.hex === item.hex)) ??
    [];
  const accessories =
    catalog?.accessories.filter((item) =>
      ACCESSORIES.some((a) => a.id === item.id),
    ) ?? [];
  const randomize = () => {
    if (!animals.length || !colors.length || !accessories.length) return;
    const pick = <T,>(items: T[]) =>
      items[Math.floor(Math.random() * items.length)];
    const next = {
      skin: pick(animals).id as AvatarConfig['skin'],
      color: pick(colors).hex,
      accessory: pick(accessories).id as AvatarConfig['accessory'],
    };
    onChange(next);
  };
  const animalKeys = radioKeys(
    animals,
    animals.findIndex((a) => a.id === value.skin),
    (a) => onChange({ ...value, skin: a.id as AvatarConfig['skin'] }),
  );
  const colorKeys = radioKeys(
    colors,
    colors.findIndex((c) => c.hex === value.color),
    (c) => onChange({ ...value, color: c.hex }),
  );
  const accessoryKeys = radioKeys(
    accessories,
    accessories.findIndex((a) => a.id === value.accessory),
    (a) => onChange({ ...value, accessory: a.id as AvatarConfig['accessory'] }),
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {!catalog && (
        <p className="sm muted" role="status">
          {loadError ? t('avatar.loadFailed') : t('avatar.loading')}
        </p>
      )}
      <div className="stage">
        <div
          style={{
            position: 'relative',
            width: 104,
            flex: 'none',
            display: 'flex',
            justifyContent: 'center',
            paddingBottom: 6,
          }}
        >
          <Avatar {...value} size={96} bounce />
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              bottom: 0,
              left: '50%',
              width: 72,
              height: 10,
              marginLeft: -36,
              borderRadius: '50%',
              background: 'rgba(43,35,64,.18)',
            }}
          />
        </div>
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <span className="cap muted">{t('avatar.yours')}</span>
          <span className="h3">
            {animals.find((a) => a.id === value.skin)?.label ??
              animalName(value.skin)}{' '}
            {(
              colors.find((c) => c.hex === value.color)?.label ??
              colorName(value.color)
            ).toLowerCase()}
          </span>
          <span className="sm muted" style={{ marginBottom: 8 }}>
            {accessories.find((a) => a.id === value.accessory)?.label ??
              accessoryName(value.accessory)}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ alignSelf: 'flex-start' }}
            onClick={randomize}
            disabled={!catalog}
          >
            <Ic i={Dices} size={16} stroke={2.75} />
            {t('avatar.random')}
          </button>
        </div>
      </div>

      <Group
        label={t('avatar.animal')}
        value={
          animals.find((a) => a.id === value.skin)?.label ??
          animalName(value.skin)
        }
      >
        <div
          role="radiogroup"
          aria-label={t('avatar.animal')}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5,minmax(0,1fr))',
            gap: 8,
            paddingBottom: 4,
          }}
        >
          {animals.map((a, index) => (
            <button
              key={a.id}
              type="button"
              {...animalKeys(index)}
              role="radio"
              aria-checked={value.skin === a.id}
              aria-label={a.label}
              className={`pick ${value.skin === a.id ? 'pick-on' : ''}`}
              style={{ height: 76 }}
              onClick={() =>
                onChange({ ...value, skin: a.id as AvatarConfig['skin'] })
              }
            >
              <Avatar
                skin={a.id as AvatarConfig['skin']}
                color={value.color}
                accessory="none"
                size={44}
                crop="head"
              />
              <span>{a.label}</span>
            </button>
          ))}
        </div>
      </Group>

      <Group
        label={t('avatar.color')}
        value={
          colors.find((c) => c.hex === value.color)?.label ??
          colorName(value.color)
        }
      >
        <div
          role="radiogroup"
          aria-label={t('avatar.color')}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            padding: '2px 6px 6px',
          }}
        >
          {colors.map((c, index) => (
            <button
              key={c.hex}
              type="button"
              {...colorKeys(index)}
              role="radio"
              aria-checked={value.color === c.hex}
              aria-label={c.label}
              className={`sw ${value.color === c.hex ? 'sw-on' : ''}`}
              style={{ background: c.hex }}
              onClick={() => onChange({ ...value, color: c.hex })}
            >
              {value.color === c.hex && (
                <svg
                  aria-hidden="true"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#043042"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              )}
            </button>
          ))}
        </div>
      </Group>

      <Group
        label={t('avatar.accessory')}
        value={
          accessories.find((a) => a.id === value.accessory)?.label ??
          accessoryName(value.accessory)
        }
      >
        <div
          role="radiogroup"
          aria-label={t('avatar.accessory')}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(6,minmax(0,1fr))',
            gap: 8,
            paddingBottom: 4,
          }}
        >
          {accessories.map((a, index) => (
            <button
              key={a.id}
              type="button"
              {...accessoryKeys(index)}
              role="radio"
              aria-checked={value.accessory === a.id}
              aria-label={a.label}
              className={`pick ${value.accessory === a.id ? 'pick-on' : ''}`}
              style={{ height: 60 }}
              onClick={() =>
                onChange({
                  ...value,
                  accessory: a.id as AvatarConfig['accessory'],
                })
              }
            >
              <Avatar
                skin={value.skin}
                color={value.color}
                accessory={a.id as AvatarConfig['accessory']}
                size={44}
                crop="head"
              />
            </button>
          ))}
        </div>
      </Group>
    </div>
  );
}

function Group({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
        }}
      >
        <span className="label">{label}</span>
        <span className="cap muted">{value}</span>
      </div>
      {children}
    </div>
  );
}

/** Mã lỗi bắt tay không tự hết: nối lại cũng bị từ chối y như vậy, nên không thử lại. */
const PERMANENT_CONNECT_ERRORS: readonly string[] = [
  'PARTICIPANT_KICKED',
  'PARTICIPANT_NOT_FOUND',
  'LIVE_NOT_FOUND',
  'NOT_OWNER',
];

/**
 * Lịch đồng bộ của màn live (ADR-0003, ADR-0016). Đơn vị ms.
 * - Người chơi, tín hiệu cả phòng không kèm trạng thái: rải 100–300 ms để cả phòng không dồn request cùng lúc.
 * - Tín hiệu đã áp trạng thái tại chỗ: màn hình đổi ngay, lượt đối chiếu REST rải 1–3 giây vì không còn ai chờ nó.
 * - Chủ phiên: gần như ngay, gộp các tín hiệu trong 250 ms (một máy, không có chuyện dồn request).
 * - Vừa rớt socket: người chơi hỏi lại REST một lần, rải 0,25–2 giây. Mất quá 5 giây: hỏi lại REST mỗi 3 giây tới
 *   khi nối lại, và lúc đó màn hình mới báo mất kết nối.
 */
export const LIVE_SYNC = {
  signalJitter: [100, 300],
  reconcile: [1000, 3000],
  hostWindow: 250,
  /** Gộp hai tín hiệu phát liền nhau (session.started và question.opened) thành một lượt gọi. */
  pairWindow: 20,
  afterDisconnect: [250, 2000],
  lostAfter: 5000,
  fallbackEvery: 3000,
  /** Bắt tay bị máy chủ từ chối vì lỗi tạm thời (database, token vừa hết hạn): tự nối lại, giãn dần. */
  reconnectAfterRefusal: [1000, 2000, 5000, 10000],
  /**
   * Lượt gọi lại REST lỗi tạm thời (mạng chớp, máy chủ đang khởi động lại) khi socket vẫn nối: tự thử lại, giãn dần,
   * thay vì để màn hình ở trạng thái lỗi tới tín hiệu kế tiếp. Mỗi lần cộng thêm tới 500 ms ngẫu nhiên.
   */
  retryAfterError: [1000, 2000, 4000],
} as const;

const between = ([min, max]: readonly [number, number]) =>
  min + Math.floor(Math.random() * (max - min));

/**
 * Giữ kết nối Socket.IO của một phiên live và quyết định khi nào gọi lại REST (ADR-0003). REST vẫn là nguồn sự thật;
 * tín hiệu kèm trạng thái thì `onSignal` áp ngay tại chỗ và hook chỉ đối chiếu lại ở nền (ADR-0016).
 *
 * `onSignal` trả về việc cần làm tiếp (SignalHandling); không truyền thì mọi tín hiệu đều gọi lại REST như trước.
 *
 * Trả về:
 * - `connected`: false khi socket đã mất quá `LIVE_SYNC.lostAfter`; lần bắt tay đầu và các lần chớp mạng ngắn không
 *   làm hiện dải "mất kết nối".
 * - `markFresh()`: màn hình vừa nhận trạng thái mới từ máy chủ qua đường khác (response của PUT đáp án), nên lượt đối
 *   chiếu ở nền đang hẹn là thừa và được huỷ. Lượt gọi gấp (không phải đối chiếu) thì giữ nguyên.
 */
export function useLiveSync(
  sessionId: string,
  participantToken: string | null | undefined,
  refresh: () => Promise<void>,
  onError: (error: unknown) => void,
  enabled = true,
  onSignal?: (signal: LiveSignal) => SignalHandling,
) {
  const [connected, setConnected] = useState(true);
  const freshRef = useRef<() => void>(() => undefined);
  const markFresh = useCallback(() => freshRef.current(), []);
  const latest = useRef({ refresh, onError, onSignal });
  useEffect(() => {
    latest.current = { refresh, onError, onSignal };
  }, [refresh, onError, onSignal]);
  useEffect(() => {
    setConnected(true);
    if (!enabled || !sessionId) return;
    const host = !participantToken;
    let disposed = false;
    let socket: Socket | undefined;
    let fetching = false;
    let pending = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timerDue = 0;
    /** Lượt đang hẹn chỉ là đối chiếu ở nền (không ai chờ): huỷ được khi đã có trạng thái mới qua đường khác. */
    let timerLazy = false;
    let lastSyncAt = Number.NEGATIVE_INFINITY;
    /** Lúc socket bắt đầu mất (kể cả khi chưa nối được lần nào); null khi đang nối. */
    let downSince: number | null = performance.now();
    let lostTimer: ReturnType<typeof setTimeout> | undefined;
    let refusals = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    const sync = async () => {
      if (disposed) return;
      if (fetching) {
        pending = true;
        return;
      }
      // Lượt gọi này bắt đầu sau mọi tín hiệu đã nhận, nên thay luôn cho lượt đang hẹn.
      clearTimeout(timer);
      timer = undefined;
      fetching = true;
      lastSyncAt = performance.now();
      try {
        await latest.current.refresh();
        failures = 0;
      } catch (error) {
        if (!disposed) {
          latest.current.onError(error);
          const delays = LIVE_SYNC.retryAfterError;
          if (isTransientError(error) && failures < delays.length)
            schedule(delays[failures++] + Math.floor(Math.random() * 500));
        }
      } finally {
        fetching = false;
        if (pending && !disposed) {
          pending = false;
          void sync();
        }
      }
    };
    /** Hẹn một lượt đồng bộ sau `delay`; lượt đã hẹn sớm hơn thì giữ, muộn hơn thì thay bằng lượt này. */
    const schedule = (delay: number, lazy = false) => {
      const due = performance.now() + delay;
      if (timer !== undefined && timerDue <= due) {
        // Lượt đã hẹn sớm hơn sẽ lo luôn việc này; có việc gấp ghép vào thì lượt đó không còn huỷ được.
        if (!lazy) timerLazy = false;
        return;
      }
      clearTimeout(timer);
      timerDue = due;
      timerLazy = lazy;
      timer = setTimeout(() => {
        timer = undefined;
        void sync();
      }, delay);
    };
    freshRef.current = () => {
      if (timer === undefined || !timerLazy) return;
      clearTimeout(timer);
      timer = undefined;
    };
    const markUp = () => {
      downSince = null;
      refusals = 0;
      clearTimeout(lostTimer);
      lostTimer = undefined;
      setConnected(true);
    };
    const markDown = () => {
      if (downSince === null) downSince = performance.now();
      if (lostTimer === undefined)
        lostTimer = setTimeout(() => {
          if (!disposed) setConnected(false);
        }, LIVE_SYNC.lostAfter);
    };
    const connect = async () => {
      const initialHeaders = participantToken ? {} : await authHeaders();
      if (disposed) return;
      // Chỉ đưa header dev bypass vào extraHeaders; JWT Supabase luôn lấy mới qua callback auth.
      const extraHeaders = initialHeaders['X-Dev-Account-Id']
        ? { 'X-Dev-Account-Id': initialHeaders['X-Dev-Account-Id'] }
        : undefined;
      const api = new URL(
        process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333/api/v1',
        window.location.origin,
      );
      socket = io(api.origin + LIVE_SOCKET.namespace, {
        path: LIVE_SOCKET.path,
        auth: async (done) => {
          if (participantToken) done({ sessionId, participantToken });
          else {
            try {
              const credentials = await authHeaders();
              if (!disposed)
                done({
                  sessionId,
                  token: credentials.Authorization?.replace(/^Bearer /, ''),
                });
            } catch {
              if (!disposed) done({ sessionId });
            }
          }
        },
        ...(extraHeaders ? { extraHeaders } : {}),
        reconnection: true,
        reconnectionDelay: 500,
        reconnectionDelayMax: 5000,
      });
      socket.on('connect', () => {
        markUp();
        void sync();
      });
      socket.on(LIVE_SOCKET.event, (signal: LiveSignal) => {
        if (signal.sessionId !== sessionId) return;
        const handling = latest.current.onSignal?.(signal) ?? 'refresh';
        if (handling === 'handled') return;
        if (handling === 'reconcile')
          schedule(between(LIVE_SYNC.reconcile), true);
        else if (host)
          schedule(
            Math.max(
              LIVE_SYNC.pairWindow,
              LIVE_SYNC.hostWindow - (performance.now() - lastSyncAt),
            ),
          );
        else if (handling === 'refresh-now') schedule(LIVE_SYNC.pairWindow);
        else schedule(between(LIVE_SYNC.signalJitter));
      });
      socket.on('disconnect', () => {
        markDown();
        // Máy chủ khởi động lại thì cả phòng rớt cùng lúc: người chơi rải lượt hỏi lại, không dồn vào một thời điểm.
        schedule(host ? 0 : between(LIVE_SYNC.afterDisconnect));
      });
      socket.on(
        'connect_error',
        (error: Error & { data?: { code?: string } }) => {
          markDown();
          // Lỗi đường truyền thì socket.io tự nối lại (socket.active). Máy chủ từ chối bắt tay thì không: tự thử lại,
          // trừ khi lý do từ chối không tự hết (bị loại, không phải chủ phiên).
          if (!socket || socket.active || disposed) return;
          const code = error.data?.code;
          if (code && PERMANENT_CONNECT_ERRORS.includes(code)) return;
          const delays = LIVE_SYNC.reconnectAfterRefusal;
          const delay = delays[Math.min(refusals, delays.length - 1)];
          refusals += 1;
          clearTimeout(retryTimer);
          retryTimer = setTimeout(() => {
            if (!disposed && !socket?.connected) socket?.connect();
          }, delay);
        },
      );
    };
    markDown();
    void sync();
    void connect().catch((error) => latest.current.onError(error));
    const fallback = setInterval(() => {
      if (downSince === null) return;
      const now = performance.now();
      if (
        now - downSince >= LIVE_SYNC.lostAfter &&
        now - lastSyncAt >= LIVE_SYNC.fallbackEvery
      )
        void sync();
    }, 1000);
    const online = () => {
      socket?.connect();
      void sync();
    };
    const offline = () => {
      markDown();
    };
    const visible = () => {
      if (document.visibilityState === 'visible') online();
    };
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    document.addEventListener('visibilitychange', visible);
    return () => {
      disposed = true;
      freshRef.current = () => undefined;
      clearInterval(fallback);
      clearTimeout(timer);
      clearTimeout(lostTimer);
      clearTimeout(retryTimer);
      socket?.removeAllListeners();
      socket?.disconnect();
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [sessionId, participantToken, enabled]);
  return { connected, markFresh };
}

/**
 * Câu hỏi dài thì máy người chơi dùng chữ nhỏ hơn (CSS `.qTop[data-len]`), để đáp án vẫn nằm trong màn đầu hoặc chỉ
 * phải cuộn ít: trên 160 ký tự là `long`, trên 320 là `xlong` (giới hạn 500).
 */
export const questionLength = (text: string) =>
  text.length > 320 ? 'xlong' : text.length > 160 ? 'long' : undefined;

/** Đáp án dài hơn ngần này ký tự: lưới trên màn chiếu cao hơn (52% thay cho 40% màn), máy người chơi dùng chữ nhỏ hơn. */
const LONG_ANSWER = 120;

/** Chữ của một lựa chọn; nội dung không phải chuỗi (nhãn có biểu tượng) coi như rỗng. */
const textOf = (option: AnswerOption) =>
  typeof option.text === 'string' ? option.text : '';

/** Màu nền của ô lựa chọn thứ `index`: A–D, từ E trở đi dùng lại màu A–D. */
const choiceColor = (index: number) =>
  ({
    '--choice': `var(--choice-${LETTERS[index % LETTERS.length]})`,
  }) as React.CSSProperties;

/**
 * Đồng hồ đầu trang màn câu hỏi (G-03): biểu tượng đồng hồ và "18 giây" trong viên nền xanh; hết giờ thì nền vàng,
 * chữ "Hết giờ". Nhịp nhẹ 5 giây cuối (tắt khi giảm chuyển động).
 */
export function QuestionTimer({ seconds }: { seconds: number }) {
  const t = useT(bLivePlayer);
  return (
    <span
      role="timer"
      className={`${styles.timer} ${seconds === 0 ? styles.timerOut : ''} ${
        seconds > 0 && seconds <= 5 ? 'timer-pulse' : ''
      }`}
    >
      <Ic i={Timer} size={17} />
      <span className="num">
        {seconds > 0
          ? t('answer.secondsShort', { seconds })
          : t('answer.timeOver')}
      </span>
    </span>
  );
}

/**
 * Thanh ngay dưới đầu trang màn câu hỏi (cao 6px, điện thoại 4px): thời gian còn lại ở Phòng Live, tiến độ câu ở Tự
 * chơi. `now`, `max` là giá trị của `progressbar`.
 */
export function StageBar({
  now,
  max,
  label,
}: {
  now: number;
  max: number;
  label: string;
}) {
  // Không làm tròn bề rộng: câu 120 giây mà làm tròn tới 1% thì thanh chỉ nhích mỗi 1,2 giây, trông như bị khựng.
  const percent = max > 0 ? Math.max(0, Math.min(100, (now / max) * 100)) : 0;
  return (
    <div
      className={styles.tbar}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(Math.max(0, Math.min(max, now)))}
    >
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

/**
 * Thanh thời gian còn lại ngay dưới đầu trang. `total` là thời lượng câu (ms); không biết thì thanh đầy tới khi hết
 * giờ.
 */
export function TimeBar({
  remaining,
  total,
  label,
}: {
  remaining: number;
  total: number;
  label: string;
}) {
  const percent =
    total > 0 ? Math.max(0, Math.min(100, (remaining / total) * 100)) : 0;
  return <StageBar now={percent} max={100} label={label} />;
}

/**
 * Khung màn câu hỏi trên nền sân khấu (G-03, P-02): cao đúng một màn, không cuộn. `compact` là bố cục điện thoại.
 */
export function StageFrame({
  compact,
  liveTheme,
  children,
}: {
  compact: boolean;
  /** Chủ đề của phòng (BRD mục 7.11). Tự chơi (P-02) không có phòng nên bỏ trống, giữ Sân khấu trơn. */
  liveTheme?: LiveTheme;
  children: React.ReactNode;
}) {
  const live = liveStageProps(liveTheme);
  return (
    <div
      {...live}
      className={`aq page-bg role-guest theme-stage ${styles.stage} ${
        compact ? `m ${styles.compact}` : ''
      }${live.className}`}
    >
      {liveTheme && <LiveBackdrop theme={liveTheme} />}
      {children}
    </div>
  );
}

/**
 * Đầu trang màn câu hỏi. Máy tính: logo có chữ, chấm vai trò, tiêu đề, rồi `children` (số câu, đồng hồ…). Điện thoại:
 * logo, tiêu đề, `children`.
 */
export function StageHeader({
  compact,
  title,
  role,
  children,
}: {
  compact: boolean;
  title: React.ReactNode;
  role?: Role;
  children?: React.ReactNode;
}) {
  return compact ? (
    <header className={styles.stageMobileHead}>
      <LogoMark size={28} />
      <span className={`${styles.stageTitle} ${styles.stageTitleSm}`}>
        {title}
      </span>
      {children}
    </header>
  ) : (
    <header className={styles.stageHead}>
      <LogoMark wordmark />
      {role && <RoleDot role={role} />}
      <span className={styles.stageTitle}>{title}</span>
      {children}
    </header>
  );
}

/** Viên "2 đúng" (xanh lá) ở chỗ đồng hồ của màn Tự chơi. */
export function ScoreChip({ children }: { children: React.ReactNode }) {
  return (
    <span className={styles.score}>
      <Ic i={Check} size={17} stroke={2.5} />
      <span className="num">{children}</span>
    </span>
  );
}

/** Nhãn trên ô sau khi chấm (Tự chơi): `ok` là ô đáp án đúng, `bad` là ô đã chọn mà sai. */
export type AnswerVerdict = 'ok' | 'bad';

/**
 * Chân trang màn Tự chơi (P-02): vùng `status` giữ nguyên chỗ để trình đọc màn hình đọc khi chữ đổi (gợi ý trước khi
 * chọn, kết quả sau khi chấm) và nút "Câu tiếp" (máy tính rộng 280 bên phải; điện thoại trải ngang dưới dòng kết quả).
 */
export function StageFooter({
  compact,
  children,
  action,
}: {
  compact: boolean;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <footer
      className={[styles.foot, compact && action ? styles.footStack : '']
        .filter(Boolean)
        .join(' ')}
    >
      <div
        role="status"
        className={`${styles.footStatus} ${action ? '' : styles.footHint}`}
      >
        {children}
      </div>
      {action && <div className={styles.submit}>{action}</div>}
    </footer>
  );
}

/** Dòng kết quả có biểu tượng: "✓ Chính xác!", "✗ Chưa đúng. Đáp án đúng là B.", "ⓘ Đã ghi nhận…". */
export function VerdictLine({
  tone,
  title,
  detail,
}: {
  tone: AnswerVerdict | 'info';
  title: React.ReactNode;
  detail?: React.ReactNode;
}) {
  return (
    <span
      className={`${styles.verdictLine} ${
        tone === 'ok'
          ? styles.verdictOk
          : tone === 'bad'
            ? styles.verdictBad
            : ''
      }`}
    >
      <Ic
        i={tone === 'ok' ? Check : tone === 'bad' ? X : Info}
        size={18}
        stroke={2.5}
      />
      <span>
        <b>{title}</b>
        {detail && (
          <>
            {' '}
            <span className={styles.verdictDetail}>{detail}</span>
          </>
        )}
      </span>
    </span>
  );
}

/** Một ô lựa chọn; `tone` là màu A–D (0–3) khi khác thứ tự ô, như Đúng xanh lá, Sai hồng ở câu Đúng/Sai. */
export type AnswerOption = {
  key: string;
  text: React.ReactNode;
  tone?: number;
  /** Ảnh của lựa chọn (RB-155); có ảnh thì `text` có thể rỗng. */
  image?: QuestionImage | null;
};

/** Các ô của câu có danh sách lựa chọn, kèm ảnh nếu có. */
export const answerOptions = (question: AnyQuestionForPlayer): AnswerOption[] =>
  ('options' in question ? question.options : []).map((text, index) => ({
    key: String.fromCharCode(65 + index),
    text,
    image: question.optionImages?.[index],
  }));

/**
 * Vùng câu hỏi ở phần trên màn: chữ căn giữa, có ảnh thì ảnh nằm bên phải chữ. Điện thoại: ảnh vuông 140 bên phải,
 * ảnh không tải được thì khung báo xuống dưới chữ.
 *
 * Câu hỏi dài: máy người chơi dùng chữ nhỏ hơn (`data-len`) và khối cao theo chữ. Màn chiếu truyền `fitRef` (gốc đo của
 * useFitText): khối chữ là hộp giới hạn chiều cao, chữ co cho vừa hộp đó, ảnh đứng yên bên cạnh.
 */
export function QuestionTop({
  question,
  fitRef,
  children,
}: {
  question: AnyQuestionForPlayer;
  fitRef?: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}) {
  const t = useT(eQuestionImage);
  const len = fitRef ? undefined : questionLength(question.text);
  const box = fitRef ? '' : undefined;
  if (!question.image)
    return (
      <div
        ref={fitRef}
        className={styles.qTop}
        data-len={len}
        data-fit-box={box}
      >
        {children}
      </div>
    );
  return (
    <div
      ref={fitRef}
      className={`${styles.qTop} ${styles.qTopImage}`}
      data-len={len}
    >
      <div className={styles.qTopText} data-fit-box={box}>
        {children}
      </div>
      <QuestionPicture
        image={question.image}
        title={t('questionTitle', { n: question.index + 1 })}
        label={t('zoomQuestion')}
        className={styles.qPicture}
      />
    </div>
  );
}

/** Ảnh dưới câu hỏi ở các dạng cuộn dọc (điền, sắp xếp, ghép cặp, trả lời mở). */
export function QuestionBelow({
  question,
}: {
  question: AnyQuestionForPlayer;
}) {
  const t = useT(eQuestionImage);
  if (!question.image) return null;
  return (
    <QuestionPicture
      image={question.image}
      title={t('questionTitle', { n: question.index + 1 })}
      label={t('zoomQuestion')}
      className={styles.qPictureBelow}
    />
  );
}

/**
 * Lưới lựa chọn 2×2 cao 40% màn (G-03, T-06, chốt 18/12/2026): chữ giữa ô, chữ cái A–D ở góc trên trái. Đúng/Sai là
 * lưới 1×2 chữ to. Người chơi: ô là nút bật tắt (`aria-pressed`), ô đã chọn có viền đôi và dấu tích tròn (nhiều đáp
 * án: dấu tích vuông), đã gửi thì ô không chọn mờ 35%. Màn chiếu: ô không bấm được, số người chọn ở góc dưới phải,
 * hết giờ thì ô đáp án đúng có dấu tích, các ô khác mờ. Câu có lựa chọn bằng ảnh thì lưới cao 54% màn; chạm ô là chọn,
 * phóng to bằng nút riêng trong ô.
 *
 * Đáp án dài (tới 200 ký tự): máy người chơi để ô cao theo chữ và cuộn cả vùng câu hỏi (CSS của `.qMain`), từ 768px
 * dùng chữ nhỏ hơn khi có đáp án trên 120 ký tự (`data-ans-len`). Màn chiếu không cuộn được nên truyền `fitMin`: cả
 * lưới co chung một cỡ chữ cho vừa ô, không dưới `fitMin`; lưới cao 52% màn khi có đáp án dài hoặc từ năm lựa chọn;
 * tới cỡ nhỏ nhất mà vẫn tràn thì chữ trong ô cuộn được và dòng cuối mờ dần (`data-fit-overflow` của useFitText).
 */
export function AnswerGrid({
  options,
  questionNumber = 1,
  label,
  describedBy,
  picked = [],
  square = false,
  interactive = false,
  disabled = false,
  locked = false,
  counts,
  countLabel,
  correct,
  correctLabel,
  verdicts,
  verdictLabels,
  big = false,
  narrow = false,
  fitMin,
  onPick,
}: {
  options: AnswerOption[];
  /** Số thứ tự câu, cho tên màn phóng to ảnh lựa chọn. */
  questionNumber?: number;
  label: string;
  describedBy?: string;
  picked?: number[];
  /** Nhiều đáp án: dấu tích vuông. */
  square?: boolean;
  interactive?: boolean;
  disabled?: boolean;
  /** Đã gửi hoặc hết giờ: ô không chọn mờ đi. */
  locked?: boolean;
  /** Màn chiếu: số người chọn từng ô (chỉ có khi câu đã khoá). */
  counts?: number[];
  countLabel?: (count: number, key: string) => string;
  /** Màn chiếu: ô đáp án đúng sau khi câu khoá. */
  correct?: number | null;
  correctLabel?: string;
  /**
   * Tự chơi sau khi chấm: nhãn "✓ Đúng" / "✗ Bạn chọn" ở góc trên phải thay dấu tích; ô không có nhãn mờ đi. Ô đã
   * chọn vẫn có viền.
   */
  verdicts?: (AnswerVerdict | null)[];
  verdictLabels?: Record<AnswerVerdict, string>;
  /** Đúng/Sai: chữ to hơn. */
  big?: boolean;
  /** Màn chiếu có cột người tham gia: chữ trong ô 24. */
  narrow?: boolean;
  /** Màn chiếu: cỡ chữ nhỏ nhất (px) khi co chữ cho vừa ô. Bỏ trống (máy người chơi) thì ô cao theo chữ. */
  fitMin?: number;
  onPick?: (index: number) => void;
}) {
  const ti = useT(eQuestionImage);
  const rows = Math.max(1, Math.ceil(options.length / 2));
  const reveal = correct !== undefined && correct !== null;
  const fit = fitMin !== undefined;
  const long = options.some((option) => textOf(option).length > LONG_ANSWER);
  const tall = fit && (rows > 2 || long);
  const gridRef = useRef<HTMLDivElement>(null);
  useFitText(gridRef, fit ? fitMin : null, [
    options.map(textOf).join('\n'),
    big,
    narrow,
    tall,
    // Số người chọn hiện ra thì ô có ảnh chừa thêm lề: chữ dưới ảnh có thể xuống thêm dòng.
    !!counts,
  ]);
  return (
    <div
      ref={gridRef}
      role="group"
      aria-label={label}
      aria-describedby={describedBy}
      data-grid-fit={fit ? (tall ? 'tall' : 'normal') : undefined}
      data-ans-len={!fit && long ? 'long' : undefined}
      data-counts={counts ? '' : undefined}
      className={[
        styles.ansGrid,
        big && styles.ansBig,
        narrow && styles.ansNarrow,
        options.some((option) => option.image) && styles.ansPictures,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}
    >
      {options.map((option, index) => {
        const chosen = picked.includes(index);
        const verdict = verdicts ? (verdicts[index] ?? null) : undefined;
        const on = chosen || (reveal && correct === index);
        const dim =
          verdict !== undefined
            ? verdict === null
            : reveal
              ? correct !== index
              : locked && !chosen;
        const image = option.image;
        const className = [
          styles.ans,
          on && styles.ansOn,
          dim && styles.ansDim,
          image && styles.ansImg,
          image && counts && styles.ansImgCount,
        ]
          .filter(Boolean)
          .join(' ');
        const content = (
          <>
            <span className={styles.ansKey}>{option.key}</span>{' '}
            {verdict ? (
              <span
                className={`${styles.verdict} ${
                  verdict === 'ok' ? styles.verdictOk : styles.verdictBad
                }`}
              >
                <Ic i={verdict === 'ok' ? Check : X} size={18} stroke={3} />
                {verdictLabels?.[verdict]}
              </span>
            ) : (
              verdict === undefined &&
              on &&
              (reveal && correct === index ? (
                <span
                  className={styles.ansTick}
                  role="img"
                  aria-label={correctLabel}
                >
                  <Ic i={Check} size={22} stroke={3} />
                </span>
              ) : (
                <span
                  className={`${styles.ansTick} ${square ? styles.ansTickSquare : ''}`}
                  aria-hidden="true"
                >
                  <Ic i={Check} size={22} stroke={3} />
                </span>
              ))
            )}
            {image ? (
              <span className={styles.ansPicture}>
                <span className={styles.ansPaper}>
                  <OptionPicture
                    image={image}
                    alt={interactive ? '' : image.alt}
                  />
                </span>
                {option.text && (
                  <span
                    className={styles.ansCaption}
                    data-fit-scroll={fit ? '' : undefined}
                    aria-hidden={interactive || undefined}
                  >
                    {option.text}
                  </span>
                )}
              </span>
            ) : (
              <span className={styles.ansText} data-fit={fit ? '' : undefined}>
                {option.text}
              </span>
            )}
            {counts && (
              <span
                className={styles.ansCount}
                aria-label={countLabel?.(counts[index] ?? 0, option.key)}
              >
                <Ic i={User} size={18} />
                <span aria-hidden="true">{counts[index] ?? 0}</span>
              </span>
            )}
          </>
        );
        if (image && interactive)
          // Nút phóng to, tải lại ảnh không lồng được trong nút chọn: nút chọn phủ kín ô, nằm dưới hai nút đó.
          return (
            <div
              key={index}
              className={className}
              style={choiceColor(option.tone ?? index)}
            >
              <button
                type="button"
                className={styles.ansHit}
                aria-pressed={chosen}
                aria-label={[
                  option.key,
                  option.text,
                  image.alt || (option.text ? '' : ti('zoomTitle')),
                  verdict && verdictLabels?.[verdict],
                ]
                  .filter(Boolean)
                  .join('. ')}
                disabled={disabled}
                onClick={() => onPick?.(index)}
              />
              {content}
              <ZoomButton
                image={image}
                title={ti('optionTitle', {
                  letter: option.key,
                  n: questionNumber,
                })}
                label={ti('zoomOption', { letter: option.key })}
                className={styles.ansZoom}
              />
            </div>
          );
        return interactive ? (
          <button
            key={index}
            type="button"
            className={className}
            style={choiceColor(option.tone ?? index)}
            aria-pressed={chosen}
            disabled={disabled}
            onClick={() => onPick?.(index)}
          >
            {content}
          </button>
        ) : (
          <div
            key={index}
            className={className}
            style={choiceColor(option.tone ?? index)}
          >
            {content}
          </div>
        );
      })}
    </div>
  );
}

/** Dạng câu trả lời bằng lưới lựa chọn; các dạng khác (điền, sắp xếp, ghép cặp, trả lời mở) giữ khung nhập riêng. */
export const isChoiceQuestion = (question: AnyQuestionForPlayer) =>
  question.type === 'TRUE_FALSE' || 'options' in question;

/**
 * Phần thân màn câu hỏi của người chơi (G-03): vùng trên (60%) là câu hỏi căn giữa theo chiều dọc kèm gợi ý, vùng
 * dưới là lưới lựa chọn 2×2 cao 40% màn; chân trang là "Đã chọn B. Có thể đổi trước khi gửi." và nút "Gửi đáp án"
 * (điện thoại: nút rộng hết màn), hoặc `status` (đã ghi nhận, hết giờ, kết quả câu vừa khoá) thay chỗ nút.
 * Chọn rồi mới gửi, kể cả câu một đáp án, Đúng/Sai và khảo sát (chốt 18/12/2026). Dạng điền, sắp xếp, ghép cặp, trả
 * lời mở giữ khung nhập có nút gửi riêng dưới câu hỏi.
 */
export function LiveAnswerEditor({
  question,
  heading,
  before,
  initial,
  locked,
  busy,
  status,
  footer: footerOverride,
  compact,
  instant = false,
  submitOnEnter = false,
  picked: pickedOverride,
  verdicts,
  verdictLabels,
  onSubmit,
}: {
  question: AnyQuestionForPlayer;
  /** Tiêu đề câu hỏi (h1, nhận focus khi đổi câu). */
  heading: React.ReactNode;
  /** Điện thoại: hàng "Câu 3 / 10" và đồng hồ ở đầu vùng nội dung. */
  before?: React.ReactNode;
  /** Lựa chọn đã gửi (tải lại trang vẫn hiện ô đã chọn). */
  initial: number[];
  locked: boolean;
  busy: boolean;
  /** Thông báo trạng thái thay chỗ nút gửi ở chân trang (role="status"). */
  status?: React.ReactNode;
  /** Thay cả chân trang (Tự chơi: gợi ý, kết quả và nút "Câu tiếp"); `null` là không có chân trang. */
  footer?: React.ReactNode;
  /** Điện thoại: chân trang chỉ có nút gửi rộng hết màn. */
  compact: boolean;
  /** Tự chơi: câu một đáp án, Đúng/Sai, khảo sát chạm là gửi ngay, không có nút gửi. */
  instant?: boolean;
  /**
   * Tự chơi: câu điền nhấn Enter là gửi (Shift+Enter xuống dòng; không gửi khi ô trống hay đang gõ dấu bằng bộ gõ).
   * Phòng Live không bật.
   */
  submitOnEnter?: boolean;
  /** Ô đã chọn do màn ngoài giữ (Tự chơi: chọn rồi chấm ngay, gửi lỗi thì bỏ chọn). */
  picked?: number[];
  /** Tự chơi sau khi chấm: nhãn đúng/bạn chọn trên ô (xem `AnswerGrid`). */
  verdicts?: (AnswerVerdict | null)[];
  verdictLabels?: Record<AnswerVerdict, string>;
  onSubmit: (value: AnswerValue) => void;
}) {
  const t = useT(bLivePlayer);
  const [text, setText] = useState('');
  const [choices, setChoices] = useState<number[]>(initial);
  const [order, setOrder] = useState<number[]>(
    'items' in question ? question.items.map((_, index) => index) : [],
  );
  const [matches, setMatches] = useState<(number | null)[]>(
    'left' in question ? question.left.map(() => null) : [],
  );
  const disabled = locked || busy;
  const hintId = useId();
  const footer =
    footerOverride !== undefined ? (
      footerOverride
    ) : status ? (
      <footer className={styles.foot} role="status">
        {status}
      </footer>
    ) : null;

  if (!isChoiceQuestion(question)) {
    let editor: React.ReactNode = null;
    if (question.type === 'FILL_IN' || question.type === 'OPEN_ENDED')
      editor = (
        <div className="field" style={{ width: '100%' }}>
          <label className="label" htmlFor="live-text-answer">
            {t('answer.yourAnswer')}
          </label>
          <textarea
            id="live-text-answer"
            inputMode={
              question.type === 'FILL_IN' && question.numeric
                ? 'decimal'
                : undefined
            }
            value={text}
            maxLength={
              question.type === 'OPEN_ENDED' ? question.maxLength : 1000
            }
            disabled={disabled}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={
              submitOnEnter && question.type === 'FILL_IN'
                ? (event) => {
                    if (
                      event.key !== 'Enter' ||
                      event.shiftKey ||
                      event.nativeEvent.isComposing ||
                      event.keyCode === 229
                    )
                      return;
                    event.preventDefault();
                    if (!disabled && text.trim()) onSubmit({ text });
                  }
                : undefined
            }
          />
          {question.type === 'OPEN_ENDED' && (
            <p className="cap muted">
              {t('answer.chars', {
                count: text.length,
                max: question.maxLength,
              })}
            </p>
          )}
          <Button
            disabled={disabled || !text.trim()}
            onClick={() => onSubmit({ text })}
          >
            {t('answer.submitAnswer')}
          </Button>
        </div>
      );
    else if (question.type === 'ORDERING')
      editor = (
        <div style={{ display: 'grid', gap: 16, width: '100%' }}>
          <p id={hintId}>{t('answer.orderHint')}</p>
          <OrderingList
            items={question.items}
            order={order}
            onChange={setOrder}
            disabled={disabled}
            describedBy={hintId}
          />
          <Button disabled={disabled} onClick={() => onSubmit({ order })}>
            {t('answer.submitOrder')}
          </Button>
        </div>
      );
    else if (question.type === 'MATCHING')
      editor = (
        <div style={{ display: 'grid', gap: 16, width: '100%' }}>
          <p id={hintId}>{t('answer.matchHint')}</p>
          {question.left.map((left, index) => (
            <label className="field" key={index}>
              <span
                id={`${hintId}-left-${index}`}
                className="label"
                style={{ overflowWrap: 'anywhere' }}
              >
                {left}
              </span>
              {/* Tên của ô chọn chỉ là vế trái, không lẫn chữ của lựa chọn đang chọn. */}
              <select
                className="input"
                aria-labelledby={`${hintId}-left-${index}`}
                aria-describedby={hintId}
                disabled={disabled}
                value={matches[index] ?? ''}
                onChange={(event) =>
                  setMatches((previous) =>
                    previous.map((value, position) =>
                      position === index
                        ? event.target.value === ''
                          ? null
                          : Number(event.target.value)
                        : value,
                    ),
                  )
                }
              >
                <option value="">{t('answer.choosePair')}</option>
                {question.right.map((right, option) => (
                  <option
                    key={option}
                    value={option}
                    disabled={matches.some(
                      (value, position) =>
                        position !== index && value === option,
                    )}
                  >
                    {right}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <Button
            disabled={disabled || matches.some((value) => value === null)}
            onClick={() => onSubmit({ matches })}
          >
            {t('answer.submitPairs')}
          </Button>
        </div>
      );
    return (
      <>
        {before && <div className={styles.qBefore}>{before}</div>}
        <main className={`${styles.qMain} ${styles.qMainFree}`}>
          <div
            className={styles.qFree}
            data-len={questionLength(question.text)}
          >
            {heading}
            <QuestionBelow question={question} />
            {editor}
          </div>
        </main>
        {footer}
      </>
    );
  }

  const multiple = question.type === 'MULTIPLE_CHOICE';
  const trueFalse = question.type === 'TRUE_FALSE';
  const options: AnswerOption[] = trueFalse
    ? [
        { key: t('answer.trueKey'), text: t('answer.true'), tone: 3 },
        { key: t('answer.falseKey'), text: t('answer.false'), tone: 1 },
      ]
    : answerOptions(question);
  const hint = multiple
    ? t('answer.multiHint')
    : question.type === 'POLL'
      ? t('answer.pollHint')
      : null;
  const multipleOrDraft = multiple || !instant;
  const picked = [...(pickedOverride ?? choices)].sort((a, b) => a - b);
  const submit = () =>
    onSubmit(multiple ? { choices: picked } : { choice: picked[0] });
  return (
    <>
      {/* Hàng số câu và đồng hồ đứng ngoài vùng cuộn: cuộn xuống đọc đáp án dài vẫn thấy còn bao nhiêu giây. */}
      {before && <div className={styles.qBefore}>{before}</div>}
      <main className={styles.qMain}>
        <QuestionTop question={question}>
          {heading}
          {hint && (
            <p id={hintId} className={styles.qHint}>
              {hint}
            </p>
          )}
        </QuestionTop>
        <AnswerGrid
          options={options}
          questionNumber={question.index + 1}
          label={t('answer.choicesLabel')}
          describedBy={hint ? hintId : undefined}
          picked={picked}
          square={multiple}
          interactive
          disabled={disabled}
          locked={locked}
          verdicts={verdicts}
          verdictLabels={verdictLabels}
          big={trueFalse}
          onPick={(index) =>
            multipleOrDraft
              ? setChoices((previous) =>
                  multiple
                    ? previous.includes(index)
                      ? previous.filter((value) => value !== index)
                      : [...previous, index]
                    : [index],
                )
              : onSubmit({ choice: index })
          }
        />
      </main>
      {footerOverride !== undefined || footer ? (
        footer
      ) : (
        <footer className={styles.foot}>
          {!compact && (
            <span className={styles.footNote}>
              {picked.length ? (
                <>
                  {t('answer.pickedLead')}{' '}
                  <b>{picked.map((index) => options[index]?.key).join(', ')}</b>
                  . {t('answer.pickedTail')}
                </>
              ) : (
                t(multiple ? 'answer.pickSome' : 'answer.pickFirst')
              )}
            </span>
          )}
          <Button
            size="lg"
            className={styles.submit}
            disabled={disabled || !picked.length}
            onClick={submit}
          >
            {t('answer.submitChoices')}
          </Button>
        </footer>
      )}
    </>
  );
}
