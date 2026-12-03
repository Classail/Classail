'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type {
  LiveAvatarCatalog,
  AnyQuestionForPlayer,
  AnswerValue,
} from '@aquora/contracts';
import { LIVE_SOCKET } from '@aquora/contracts';
import { io, type Socket } from 'socket.io-client';
import { authHeaders } from '@/lib/api';
import { Button, Choice, LETTERS } from '../../ui';
import { Clock, Dices } from 'lucide-react';
import {
  ACCESSORIES,
  ANIMALS,
  COLORS,
  Avatar,
  Ic,
  type AvatarConfig,
} from '../../ui';
import { useStore } from '../../mock/store';
import { fmtClock } from '../../mock/live';
import { tr, useT } from '@/lib/i18n';
import { bLivePlayer } from '@/lib/i18n/messages/b-live-player';

/** Phiên live theo id (cập nhật theo store, kể cả khi tab khác ghi). */
export function useLiveSession(sid?: string) {
  return useStore((s) => s.lives.find((l) => l.id === sid));
}

/**
 * Nhịp mô phỏng: chạy ở mọi trang live (host hoặc người tham gia), mỗi 500ms. `tickLive` idempotent
 * nên nhiều tab cùng chạy không sao. Timer luôn tính từ mốc thời gian nên refresh không đặt lại (RB-26).
 */
export function useLiveTicker(sid?: string) {
  const tick = useStore((s) => s.tickLive);
  useEffect(() => {
    if (!sid) return;
    tick(sid);
    const t = setInterval(() => tick(sid), 500);
    return () => clearInterval(t);
  }, [sid, tick]);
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
 * Màn thông báo giữa trang của Live (G-06, G-07, S-10): hình vẽ tay (ui/Illustrations.tsx) căn giữa trên tiêu đề,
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

/** Socket chỉ báo thay đổi; dữ liệu và thời gian vẫn lấy từ REST (ADR-0003). */
export function useLiveSync(
  sessionId: string,
  participantToken: string | null | undefined,
  refresh: () => Promise<void>,
  onError: (error: unknown) => void,
  enabled = true,
) {
  const [connected, setConnected] = useState(false);
  const latest = useRef({ refresh, onError });
  useEffect(() => {
    latest.current = { refresh, onError };
  }, [refresh, onError]);
  useEffect(() => {
    setConnected(false);
    if (!enabled || !sessionId) return;
    let disposed = false;
    let socket: Socket | undefined;
    let fetching = false;
    let pending = false;
    let signalTimer: ReturnType<typeof setTimeout> | undefined;
    const sync = async () => {
      if (disposed) return;
      if (fetching) {
        pending = true;
        return;
      }
      fetching = true;
      try {
        await latest.current.refresh();
      } catch (error) {
        if (!disposed) latest.current.onError(error);
      } finally {
        fetching = false;
        if (pending && !disposed) {
          pending = false;
          void sync();
        }
      }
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
        setConnected(true);
        void sync();
      });
      socket.on(LIVE_SOCKET.event, (signal: { sessionId: string }) => {
        if (signal.sessionId !== sessionId || signalTimer) return;
        // Gộp tín hiệu và rải nhẹ 100–300 ms để tránh dồn request khi phòng đông.
        const delay = 100 + Math.floor(Math.random() * 200);
        signalTimer = setTimeout(() => {
          signalTimer = undefined;
          void sync();
        }, delay);
      });
      socket.on('disconnect', () => {
        setConnected(false);
        void sync();
      });
      socket.on('connect_error', () => {
        setConnected(false);
      });
    };
    void sync();
    void connect().catch((error) => latest.current.onError(error));
    const fallback = setInterval(() => {
      if (!socket?.connected) void sync();
    }, 10000);
    const online = () => {
      socket?.connect();
      void sync();
    };
    const offline = () => {
      setConnected(false);
    };
    const visible = () => {
      if (document.visibilityState === 'visible') online();
    };
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    document.addEventListener('visibilitychange', visible);
    return () => {
      disposed = true;
      clearInterval(fallback);
      clearTimeout(signalTimer);
      socket?.removeAllListeners();
      socket?.disconnect();
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [sessionId, participantToken, enabled]);
  return connected;
}

/** Các thao tác dùng được bằng bàn phím và chạm trên điện thoại. */
export function LiveAnswerEditor({
  question,
  locked,
  busy,
  onSubmit,
}: {
  question: AnyQuestionForPlayer;
  locked: boolean;
  busy: boolean;
  onSubmit: (value: AnswerValue) => void;
}) {
  const t = useT(bLivePlayer);
  const [text, setText] = useState('');
  const [choices, setChoices] = useState<number[]>([]);
  const [order, setOrder] = useState<number[]>(
    'items' in question ? question.items.map((_, index) => index) : [],
  );
  const [matches, setMatches] = useState<(number | null)[]>(
    'left' in question ? question.left.map(() => null) : [],
  );
  const disabled = locked || busy;
  const hintId = useId();
  /** Câu báo vị trí mới sau khi đổi chỗ, cho trình đọc màn hình (focus vẫn ở nút vừa bấm). */
  const [orderNote, setOrderNote] = useState('');
  // Sau khi đổi chỗ, giữ focus trên mục vừa di chuyển; tới đầu hoặc cuối danh sách (nút cùng chiều bị khoá) thì
  // chuyển sang nút ngược chiều để người dùng bàn phím không mất focus.
  const orderList = useRef<HTMLOListElement>(null);
  const [moved, setMoved] = useState<{ item: number; dir: 'up' | 'down' }>();
  useEffect(() => {
    if (!moved) return;
    const find = (dir: 'up' | 'down') =>
      orderList.current?.querySelector<HTMLButtonElement>(
        `[data-move="${moved.item}-${dir}"]`,
      );
    const same = find(moved.dir);
    (same && !same.disabled
      ? same
      : find(moved.dir === 'up' ? 'down' : 'up')
    )?.focus();
  }, [order, moved]);
  const move = (position: number, dir: 'up' | 'down') => {
    const target = dir === 'up' ? position - 1 : position + 1;
    setOrder((previous) => {
      const next = [...previous];
      [next[target], next[position]] = [next[position], next[target]];
      return next;
    });
    setMoved({ item: order[position], dir });
    setOrderNote(
      t('answer.movedTo', {
        item: 'items' in question ? question.items[order[position]] : '',
        position: target + 1,
        total: order.length,
      }),
    );
  };
  if (question.type === 'FILL_IN' || question.type === 'OPEN_ENDED')
    return (
      <div className="field" style={{ width: '100%' }}>
        <label className="label" htmlFor="live-text-answer">
          {t('answer.yourAnswer')}
        </label>
        <textarea
          id="live-text-answer"
          value={text}
          maxLength={question.type === 'OPEN_ENDED' ? question.maxLength : 1000}
          disabled={disabled}
          onChange={(event) => setText(event.target.value)}
        />
        <Button
          disabled={disabled || !text.trim()}
          onClick={() => onSubmit({ text })}
        >
          {t('answer.submitAnswer')}
        </Button>
      </div>
    );
  if (question.type === 'ORDERING')
    return (
      <div style={{ display: 'grid', gap: 16, width: '100%' }}>
        <p id={hintId}>{t('answer.orderHint')}</p>
        <p role="status" className="sr-only">
          {orderNote}
        </p>
        <ol
          ref={orderList}
          aria-describedby={hintId}
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'grid',
            gap: 12,
          }}
        >
          {order.map((item, position) => (
            <li
              key={item}
              className="card"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '8px 8px 8px 16px',
              }}
            >
              <span className="num" style={{ fontWeight: 700, minWidth: 24 }}>
                {position + 1}.
              </span>
              <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                {question.items[item]}
              </span>
              <span style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                <Button
                  iconOnly
                  variant="secondary"
                  data-move={`${item}-up`}
                  disabled={disabled || position === 0}
                  aria-label={t('answer.moveUp', {
                    item: question.items[item],
                  })}
                  onClick={() => move(position, 'up')}
                >
                  ↑
                </Button>
                <Button
                  iconOnly
                  variant="secondary"
                  data-move={`${item}-down`}
                  disabled={disabled || position === order.length - 1}
                  aria-label={t('answer.moveDown', {
                    item: question.items[item],
                  })}
                  onClick={() => move(position, 'down')}
                >
                  ↓
                </Button>
              </span>
            </li>
          ))}
        </ol>
        <Button disabled={disabled} onClick={() => onSubmit({ order })}>
          {t('answer.submitOrder')}
        </Button>
      </div>
    );
  if (question.type === 'MATCHING')
    return (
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
                    (value, position) => position !== index && value === option,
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
  const options =
    question.type === 'TRUE_FALSE'
      ? [t('answer.true'), t('answer.false')]
      : 'options' in question
        ? question.options
        : [];
  return (
    <div
      role="group"
      aria-label={t('answer.choicesLabel')}
      aria-describedby={
        question.type === 'MULTIPLE_CHOICE' ? hintId : undefined
      }
      style={{ display: 'grid', gap: 16, width: '100%' }}
    >
      {question.type === 'MULTIPLE_CHOICE' && (
        <p id={hintId}>{t('answer.multiHint')}</p>
      )}
      {options.map((option, index) => {
        const picked = choices.includes(index);
        return (
          <Choice
            key={index}
            letter={LETTERS[index % LETTERS.length]}
            label={String.fromCharCode(65 + index)}
            state={
              disabled
                ? picked
                  ? 'locked-selected'
                  : 'locked'
                : picked
                  ? 'selected'
                  : 'default'
            }
            onClick={() =>
              question.type === 'MULTIPLE_CHOICE'
                ? setChoices((previous) =>
                    previous.includes(index)
                      ? previous.filter((value) => value !== index)
                      : [...previous, index],
                  )
                : (setChoices([index]), onSubmit({ choice: index }))
            }
          >
            {option}
          </Choice>
        );
      })}
      {question.type === 'MULTIPLE_CHOICE' && (
        <Button
          disabled={disabled || !choices.length}
          onClick={() => onSubmit({ choices })}
        >
          {t('answer.submitChoices')}
        </Button>
      )}
    </div>
  );
}
