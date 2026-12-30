'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { ImageOff, RefreshCw, X, ZoomIn } from 'lucide-react';
import type { QuestionImage as QuestionImageData } from '@classail/contracts';
import { Button, Ic } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { eQuestionImage } from '../lib/i18n/messages/e-question-image';
import styles from './questionImage.module.css';

/** Điều màn chứa câu hỏi biết mà khung ảnh cần; đặt ở context để lưới lựa chọn không phải chuyền qua từng lớp. */
type Surroundings = {
  /** Gọi lại endpoint đã trả câu này để lấy URL ký mới (RB-157). */
  reload?: () => Promise<unknown>;
  /** Đồng hồ của câu, hiện cả trong màn phóng to. */
  timer?: React.ReactNode;
  /** Lớp chữ mờ của bài chống gian lận: màn phóng to che cả trang nên phải vẽ lại. */
  overlay?: React.ReactNode;
  /** Bài chống gian lận đang che nội dung: đóng màn phóng to. */
  concealed?: boolean;
  /** Tình trạng của lượt làm (đang làm, đã đóng, xung đột): đổi thì đóng màn phóng to để thấy thông báo phía sau. */
  session?: string;
};
const SurroundingsContext = createContext<Surroundings>({});
export const QuestionImageSurroundings = SurroundingsContext.Provider;

type Status = 'loading' | 'renewing' | 'ready' | 'failed';

/** Phần URL trước chữ ký: cùng ảnh thì giống nhau dù máy chủ ký lại. */
export const fileOf = (url: string) => url.split('?')[0];

/**
 * Tải một ảnh có URL ký hết hạn. Ảnh đang hiện thì giữ URL cũ dù màn hình nhận URL mới (phòng live gọi lại trạng thái
 * liên tục, đổi theo thì ảnh nháy). Tải hỏng vì hết hạn thì tự xin URL mới một lần; còn lại chờ người xem bấm tải lại.
 */
function useSignedImage(image: QuestionImageData) {
  const { reload } = useContext(SurroundingsContext);
  const [src, setSrc] = useState(image.url);
  const [status, setStatus] = useState<Status>('loading');
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(image);
  latest.current = image;
  const renewed = useRef(false);
  /** Vừa xin URL mới: URL về ở lần vẽ sau thì nhận. */
  const adopt = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const file = fileOf(image.url);
  const shownFile = useRef(file);
  useEffect(() => {
    const changed = shownFile.current !== file;
    if (!changed && !adopt.current) return;
    shownFile.current = file;
    if (changed) renewed.current = false;
    else if (image.url === src) return;
    adopt.current = false;
    setSrc(image.url);
    setStatus('loading');
    // `src` chỉ đọc để so, không phải lý do chạy lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, image.url]);

  const retry = useCallback(async () => {
    setStatus('renewing');
    adopt.current = true;
    await reload?.().catch(() => undefined);
    if (!alive.current) return;
    setSrc(latest.current.url);
    setAttempt((n) => n + 1);
    setStatus('loading');
  }, [reload]);

  const onError = () => {
    const expired = Date.parse(latest.current.urlExpiresAt) <= Date.now();
    if (expired && reload && !renewed.current) {
      renewed.current = true;
      void retry();
      return;
    }
    setStatus('failed');
  };
  return {
    status,
    retry: () => void retry(),
    img: {
      key: `${src}#${attempt}`,
      src,
      onLoad: () => {
        adopt.current = false;
        setStatus('ready');
      },
      onError,
    },
  };
}

type Loaded = ReturnType<typeof useSignedImage>;

function Picture({ loaded, alt }: { loaded: Loaded; alt: string }) {
  const t = useT(eQuestionImage);
  const { key, ...img } = loaded.img;
  const ready = loaded.status === 'ready';
  return (
    <>
      {!ready && (
        <span
          role="status"
          aria-label={t('loading')}
          className={`skel-pulse ${styles.skeleton}`}
        />
      )}
      {loaded.status !== 'renewing' && (
        // Ảnh riêng tư qua URL ký ngắn hạn: bộ tối ưu ảnh của Next sẽ giữ bản sao công khai, nên dùng thẻ img thường.
        <img
          key={key}
          {...img}
          alt={alt}
          draggable={false}
          className={ready ? styles.img : `${styles.img} ${styles.waiting}`}
        />
      )}
    </>
  );
}

function Failed({
  alt,
  small,
  className = '',
  style,
  onRetry,
}: {
  alt: string;
  small?: boolean;
  className?: string;
  style?: React.CSSProperties;
  onRetry: () => void;
}) {
  const t = useT(eQuestionImage);
  return (
    <span
      role="status"
      data-image-failed=""
      className={`${styles.failed} ${small ? styles.failedSmall : ''} ${className}`}
      style={style}
    >
      <span className={styles.failedTitle}>
        <Ic i={ImageOff} size={small ? 16 : 20} />
        {t('failed')}
      </span>
      {alt && <span className={styles.failedAlt}>{alt}</span>}
      {small ? (
        <button type="button" className={styles.retrySmall} onClick={onRetry}>
          <Ic i={RefreshCw} size={16} />
          {t('reload')}
        </button>
      ) : (
        <Button variant="secondary" icon={RefreshCw} onClick={onRetry}>
          {t('reload')}
        </Button>
      )}
    </span>
  );
}

/** Khung ảnh bấm để phóng to; giữ sẵn chỗ khi đang tải, tải hỏng thì hiện mô tả ảnh và nút tải lại. */
export function QuestionPicture({
  image,
  title,
  label,
  className = '',
  style,
}: {
  image: QuestionImageData;
  /** Tên ảnh ở đầu màn phóng to: "Ảnh câu 3". */
  title: string;
  /** Tên nút phóng to; bỏ trống là "Phóng to ảnh". Mô tả ảnh nối phía sau. */
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const t = useT(eQuestionImage);
  const loaded = useSignedImage(image);
  const [open, setOpen] = useState(false);
  /** Bấm "Tải lại ảnh" thì nút đó biến mất: đưa focus về khung ảnh thay vì rơi về đầu trang. */
  const focusFrame = useRef(false);
  if (loaded.status === 'failed')
    return (
      <Failed
        alt={image.alt}
        className={className}
        style={style}
        onRetry={() => {
          focusFrame.current = true;
          loaded.retry();
        }}
      />
    );
  return (
    <>
      <button
        ref={(element) => {
          if (!element || !focusFrame.current) return;
          focusFrame.current = false;
          element.focus();
        }}
        type="button"
        className={`${styles.frame} ${className}`}
        style={style}
        aria-label={[label ?? t('zoomImage'), image.alt]
          .filter(Boolean)
          .join('. ')}
        onClick={() => setOpen(true)}
      >
        <Picture loaded={loaded} alt="" />
        <span className={styles.badge} aria-hidden="true">
          <ZoomIn size={16} />
        </span>
      </button>
      {open && (
        <ImageZoom image={image} title={title} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

/** Ảnh nhỏ ở kết quả và báo cáo, bấm để phóng to; tải hỏng thì bấm để tải lại. */
export function QuestionThumb({
  image,
  title,
  width,
  height,
  onOpen,
  label,
}: {
  image: QuestionImageData;
  title: string;
  width: number | string;
  height: number | string;
  /** Bấm ảnh làm việc khác thay cho phóng to (trình soạn mở hộp sửa ảnh). */
  onOpen?: () => void;
  label?: string;
}) {
  const t = useT(eQuestionImage);
  const loaded = useSignedImage(image);
  const [open, setOpen] = useState(false);
  const failed = loaded.status === 'failed';
  const name = failed && !onOpen ? t('reload') : (label ?? title);
  return (
    <>
      <button
        type="button"
        className={`${styles.frame} ${styles.thumb} ${failed ? styles.failedThumb : ''}`}
        style={{ width, height, cursor: onOpen ? 'pointer' : undefined }}
        aria-label={[failed ? t('failed') : '', name, image.alt]
          .filter(Boolean)
          .join('. ')}
        title={failed ? t('failed') : undefined}
        onClick={onOpen ?? (failed ? loaded.retry : () => setOpen(true))}
      >
        {failed ? (
          <Ic i={ImageOff} size={20} />
        ) : (
          <Picture loaded={loaded} alt="" />
        )}
      </button>
      {open && (
        <ImageZoom image={image} title={title} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

/** Ảnh nằm trong một ô lựa chọn: không tự bấm được vì chạm ô là chọn đáp án; phóng to bằng `ZoomButton`. */
export function OptionPicture({
  image,
  alt = image.alt,
}: {
  image: QuestionImageData;
  alt?: string;
}) {
  const loaded = useSignedImage(image);
  return loaded.status === 'failed' ? (
    <Failed small alt={image.alt} onRetry={loaded.retry} />
  ) : (
    <Picture loaded={loaded} alt={alt} />
  );
}

export function ZoomButton({
  image,
  title,
  label,
  size = 18,
  className = '',
}: {
  image: QuestionImageData;
  title: string;
  label: string;
  size?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`${styles.zoomButton} ${className}`}
        aria-label={label}
        title={label}
        onClick={() => setOpen(true)}
      >
        <Ic i={ZoomIn} size={size} />
      </button>
      {open && (
        <ImageZoom image={image} title={title} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

const MAX_SCALE = 6;
type View = { scale: number; x: number; y: number };
const WHOLE: View = { scale: 1, x: 0, y: 0 };

/**
 * Phóng to ảnh cả màn: lăn chuột, chụm hai ngón, phím + và -; kéo hoặc phím mũi tên để xem phần khác. Không gửi hay
 * đổi câu trả lời nào, đồng hồ vẫn chạy ở góc.
 */
function ImageZoom({
  image,
  title,
  onClose,
}: {
  image: QuestionImageData;
  title: string;
  onClose: () => void;
}) {
  const t = useT(eQuestionImage);
  const { timer, overlay, concealed, session } =
    useContext(SurroundingsContext);
  const openedIn = useRef(session);
  const loaded = useSignedImage(image);
  const root = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>(WHOLE);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const close = useRef(onClose);
  close.current = onClose;
  const [touch] = useState(
    () => window.matchMedia?.('(pointer: coarse)').matches ?? false,
  );
  // Trình duyệt giành phím Esc để thoát toàn màn hình; bài chống gian lận tính đó là một lần vi phạm.
  const [fullscreen] = useState(() => !!document.fullscreenElement);

  useEffect(() => {
    if (concealed || session !== openedIn.current) close.current();
  }, [concealed, session]);

  /** Giữ mép ảnh không trôi quá mép khung. */
  const fit = useCallback((next: View): View => {
    const box = board.current?.getBoundingClientRect();
    const scale = Math.min(MAX_SCALE, Math.max(1, next.scale));
    const limitX = ((box?.width ?? 0) * (scale - 1)) / 2;
    const limitY = ((box?.height ?? 0) * (scale - 1)) / 2;
    return {
      scale,
      x: Math.min(limitX, Math.max(-limitX, next.x)),
      y: Math.min(limitY, Math.max(-limitY, next.y)),
    };
  }, []);
  /** Phóng quanh một điểm trên màn hình; không có điểm thì quanh giữa khung. */
  const zoomBy = useCallback(
    (factor: number, at?: { x: number; y: number }) =>
      setView((v) => {
        const box = board.current?.getBoundingClientRect();
        const scale = Math.min(MAX_SCALE, Math.max(1, v.scale * factor));
        const ratio = scale / v.scale;
        const px = at && box ? at.x - box.left - box.width / 2 : 0;
        const py = at && box ? at.y - box.top - box.height / 2 : 0;
        return fit({
          scale,
          x: px - (px - v.x) * ratio,
          y: py - (py - v.y) * ratio,
        });
      }),
    [fit],
  );

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    root.current?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (event: KeyboardEvent) => {
      // Phím tắt của trình duyệt (phóng to cả trang, chép) vẫn chạy như thường.
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const pan = (x: number, y: number) =>
        setView((v) => fit({ ...v, x: v.x + x, y: v.y + y }));
      if (event.key === 'Tab') {
        const items = [
          ...(root.current?.querySelectorAll<HTMLElement>('button') ?? []),
        ];
        const at = items.indexOf(document.activeElement as HTMLElement);
        const step = event.shiftKey ? -1 : 1;
        items[(at + step + items.length) % items.length]?.focus();
      } else if (event.key === 'Escape') close.current();
      else if (event.key === '+' || event.key === '=') zoomBy(1.4);
      else if (event.key === '-') zoomBy(1 / 1.4);
      else if (event.key === '0') setView(WHOLE);
      else if (event.key === 'ArrowLeft') pan(60, 0);
      else if (event.key === 'ArrowRight') pan(-60, 0);
      else if (event.key === 'ArrowUp') pan(0, 60);
      else if (event.key === 'ArrowDown') pan(0, -60);
      else return;
      event.preventDefault();
      // Bắt trước trang phía sau: Esc chỉ đóng ảnh, không đóng luôn hộp thoại đang mở bên dưới.
      event.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    // React gắn onWheel ở chế độ passive nên không chặn cuộn trang được.
    const area = board.current;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomBy(Math.exp(-event.deltaY * 0.0025), {
        x: event.clientX,
        y: event.clientY,
      });
    };
    area?.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', onKey, true);
      area?.removeEventListener('wheel', onWheel);
      // Hộp thoại mở lên trong lúc đang phóng to thì đã giữ focus: không giành lại.
      const active = document.activeElement;
      if (!active || active === document.body) previous?.focus?.();
    };
  }, [fit, zoomBy]);

  const onPointerMove = (event: React.PointerEvent) => {
    const before = pointers.current.get(event.pointerId);
    if (!before) return;
    const now = { x: event.clientX, y: event.clientY };
    const other = [...pointers.current].find(
      ([id]) => id !== event.pointerId,
    )?.[1];
    pointers.current.set(event.pointerId, now);
    if (other) {
      const was = Math.hypot(before.x - other.x, before.y - other.y);
      const is = Math.hypot(now.x - other.x, now.y - other.y);
      if (was > 0)
        zoomBy(is / was, {
          x: (now.x + other.x) / 2,
          y: (now.y + other.y) / 2,
        });
      return;
    }
    setView((v) =>
      fit({ ...v, x: v.x + now.x - before.x, y: v.y + now.y - before.y }),
    );
  };
  const release = (event: React.PointerEvent) =>
    pointers.current.delete(event.pointerId);

  return createPortal(
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={`aq theme-stage ${styles.zoom}`}
    >
      <div className={styles.zoomHead}>
        <span className={styles.zoomTitle}>{title}</span>
        {timer}
        <button
          type="button"
          className={styles.close}
          aria-label={t('close')}
          onClick={onClose}
        >
          <Ic i={X} size={22} />
        </button>
      </div>
      <div
        ref={board}
        className={styles.board}
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest('button')) return;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          pointers.current.set(event.pointerId, {
            x: event.clientX,
            y: event.clientY,
          });
        }}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onDoubleClick={(event) =>
          view.scale > 1
            ? setView(WHOLE)
            : zoomBy(2.5, { x: event.clientX, y: event.clientY })
        }
      >
        <div
          className={styles.canvas}
          style={{
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
        >
          {loaded.status === 'failed' ? (
            <Failed small alt={image.alt} onRetry={loaded.retry} />
          ) : (
            <Picture loaded={loaded} alt={image.alt} />
          )}
        </div>
        {overlay && <div className={styles.overlay}>{overlay}</div>}
      </div>
      <p className={styles.hint}>
        {touch ? t('hintTouch') : t('hintMouse')}
        {!touch && !fullscreen && ` ${t('hintEsc')}`}
      </p>
    </div>,
    document.body,
  );
}
