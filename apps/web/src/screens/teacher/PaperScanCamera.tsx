'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Flashlight, RefreshCw } from 'lucide-react';
import type { PaperSheetLayout } from '@classail/contracts';
import { Button } from '@classail/ui';
import { common, useT } from '@classail/web-core/i18n';
import { fPaperScan } from '@/lib/i18n/messages/f-paper-scan';
import {
  DETECT_SIDE,
  blurMm,
  findSheet,
  isBlurred,
  markedCells,
  pxPerMm,
  sameSheet,
  scaleQuad,
  sheetCrop,
  toGray,
  type Quad,
} from '@/lib/paperScan/detect';
import {
  initialScan,
  stepScan,
  type ScanHint,
} from '@/lib/paperScan/autoCapture';
import {
  canvasOf,
  canvasToImage,
  type ReadyImage,
} from '@/lib/paperScan/image';

/** Nghỉ giữa hai lần xem khung hình: đủ nhanh để bắt lúc máy đứng yên mà không làm nóng điện thoại. */
const TICK_MS = 130;

type CameraError = 'denied' | 'missing';
/** Ảnh cần người dùng quyết: mờ, hoặc bấm chụp khi chưa thấy đủ bốn mốc. */
interface Doubt {
  image: ReadyImage;
  reason: 'blur' | 'marks';
  cells: string | null;
  url: string;
}

const hidden = () => document.visibilityState === 'hidden';

const context = (c: HTMLCanvasElement, often = false) =>
  c.getContext('2d', { willReadFrequently: often }) as CanvasRenderingContext2D;

const grayOf = (c: HTMLCanvasElement) =>
  toGray(context(c).getImageData(0, 0, c.width, c.height));

/**
 * Camera quét phiếu phủ cả màn (RB-71): tìm bốn mốc của phiếu trong khung hình, tự chụp khi phiếu nằm yên và đủ nét, chờ
 * đổi tờ rồi chụp tiếp. Ảnh đã cắt quanh tờ phiếu được đưa ra ngoài qua `onCapture`; đọc và chấm phiếu là việc của API.
 */
export default function PaperScanCamera({
  layout,
  waiting,
  last,
  onCapture,
  onNative,
  onClose,
}: {
  layout: PaperSheetLayout;
  /** Số ảnh đang chờ gửi. */
  waiting: number;
  /** Kết quả phiếu gần nhất API trả về. */
  last?: { text: string; ok: boolean };
  onCapture: (image: ReadyImage) => void;
  /** Người dùng muốn dùng ứng dụng camera của máy thay cho camera trong trang. */
  onNative: () => void;
  onClose: () => void;
}) {
  const t = useT(fPaperScan);
  const tc = useT(common);
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const outline = useRef<SVGPolygonElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const full = useRef<HTMLCanvasElement | null>(null);
  const small = useRef<HTMLCanvasElement | null>(null);
  const scan = useRef(initialScan);
  const lastCells = useRef<string | null>(null);
  const busy = useRef(false);
  const track = useRef<MediaStreamTrack | null>(null);

  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [error, setError] = useState<CameraError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [hint, setHint] = useState<ScanHint | 'SAME'>('SEARCHING');
  /** Lần chụp gần nhất không lấy được ảnh; giữ câu nhắc tới khi chụp lại được. */
  const [failed, setFailed] = useState(false);
  const [auto, setAuto] = useState(true);
  const [torch, setTorch] = useState<boolean | null>(null);
  const [count, setCount] = useState(0);
  const [doubt, setDoubt] = useState<Doubt | null>(null);

  const callbacks = useRef({ onCapture, onClose });
  useEffect(() => {
    callbacks.current = { onCapture, onClose };
  });

  // showModal: khoá trang phía sau, giữ focus trong hộp, Esc đóng (sự kiện cancel).
  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    return () => d?.close();
  }, []);

  // Mở camera; ẩn tab thì tắt để không giữ camera và tốn pin, quay lại thì mở lại.
  useEffect(() => {
    const view = video.current;
    let live = true;
    let stream: MediaStream | null = null;
    const stop = () => {
      stream?.getTracks().forEach((x) => x.stop());
      stream = null;
      track.current = null;
      // Bỏ khung hình cũ: camera mở lại cùng cỡ vẫn phải đặt lại `size`, và không chụp nhầm khung còn sót.
      if (view) view.srcObject = null;
      full.current = null;
      setTorch(null);
      setSize(null);
    };
    const start = async () => {
      if (stream || hidden()) return;
      setError(null);
      try {
        const got = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 2560 },
            height: { ideal: 1440 },
          },
        });
        if (!live || stream || hidden()) {
          got.getTracks().forEach((x) => x.stop());
          return;
        }
        stream = got;
        const [v] = got.getVideoTracks();
        track.current = v;
        v.addEventListener('ended', () => {
          if (!live || stream !== got) return;
          stop();
          setError('missing');
        });
        const can = v.getCapabilities?.() as
          (MediaTrackCapabilities & { torch?: boolean }) | undefined;
        setTorch(can?.torch ? false : null);
        if (video.current) {
          video.current.srcObject = got;
          await video.current.play().catch(() => undefined);
        }
      } catch (e) {
        if (live)
          setError(
            e instanceof DOMException && e.name === 'NotAllowedError'
              ? 'denied'
              : 'missing',
          );
      }
    };
    const onVisible = () => {
      if (hidden()) stop();
      else void start();
    };
    void start();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onVisible);
      stop();
    };
  }, [attempt]);

  // Giữ màn hình sáng khi đang quét; hệ điều hành tự bỏ khi ẩn trang nên xin lại lúc quay về.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let live = true;
    const ask = () => {
      if (hidden()) return;
      navigator.wakeLock
        ?.request('screen')
        .then((l) => {
          if (live) lock = l;
          else void l.release();
        })
        .catch(() => undefined);
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release().catch(() => undefined);
    };
  }, []);

  /** Vẽ khung hình hiện tại rồi tìm phiếu trên đúng khung đó, để ảnh lưu lại khớp với toạ độ vừa đo. */
  const look = useCallback(() => {
    const v = video.current;
    if (!v?.videoWidth || v.readyState < 2) return null;
    const [w, h] = [v.videoWidth, v.videoHeight];
    const k = Math.min(1, DETECT_SIDE / Math.max(w, h));
    if (full.current?.width !== w || full.current.height !== h) {
      full.current = canvasOf(w, h);
      small.current = canvasOf(w * k, h * k);
      setSize({ w, h });
    }
    const f = full.current;
    const s = small.current as HTMLCanvasElement;
    context(f).drawImage(v, 0, 0, w, h);
    const sc = context(s, true);
    sc.drawImage(f, 0, 0, s.width, s.height);
    const found = findSheet(toGray(sc.getImageData(0, 0, s.width, s.height)));
    return {
      canvas: f,
      quad: found && scaleQuad(found, w / s.width),
    };
  }, []);

  const save = useCallback((image: ReadyImage, cells: string | null) => {
    lastCells.current = cells;
    scan.current = { ...initialScan, waiting: true };
    setHint('NEXT');
    setFailed(false);
    setCount((n) => n + 1);
    navigator.vibrate?.(40);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      flash.current?.animate?.([{ opacity: 0.55 }, { opacity: 0 }], 220);
    callbacks.current.onCapture(image);
  }, []);

  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  /** Lấy ảnh từ khung vừa xem. `blurred` biết sẵn khi tự chụp. */
  const take = useCallback(
    async (
      shot: { canvas: HTMLCanvasElement; quad: Quad | null },
      byHand: boolean,
    ) => {
      busy.current = true;
      try {
        const { canvas, quad } = shot;
        const gray = quad && grayOf(canvas);
        const cells = gray && quad ? markedCells(gray, quad, layout) : null;
        if (!byHand && sameSheet(cells, lastCells.current)) {
          setHint('SAME');
          return;
        }
        let out = canvas;
        if (quad) {
          const c = sheetCrop(quad, canvas);
          out = canvasOf(c.width, c.height);
          context(out).drawImage(canvas, -c.x, -c.y);
        }
        const image = await canvasToImage(out);
        const reason = !quad
          ? 'marks'
          : gray && isBlurred(blurMm(gray, quad), pxPerMm(quad))
            ? 'blur'
            : null;
        // Màn đã đóng thì không còn ai để hỏi: gửi luôn, API không đọc được sẽ báo.
        if (!reason || closed.current) return save(image, cells);
        setDoubt({
          image,
          reason,
          cells,
          url: URL.createObjectURL(
            new Blob([image.bytes], { type: image.type }),
          ),
        });
      } catch {
        // Thiếu bộ nhớ, không nén được ảnh: phiếu này chưa được lưu nên quay lại tìm và chụp lần nữa.
        scan.current = initialScan;
        setHint('SEARCHING');
        setFailed(true);
      } finally {
        busy.current = false;
      }
    },
    [layout, save],
  );

  const settle = (keep: boolean) => {
    if (!doubt) return;
    URL.revokeObjectURL(doubt.url);
    if (keep) save(doubt.image, doubt.cells);
    else scan.current = initialScan;
    setDoubt(null);
  };

  /** Rời camera khi còn ảnh chưa quyết: vẫn gửi ảnh đó, API không đọc được thì báo ở danh sách. */
  const leave = (then: () => void) => {
    settle(true);
    then();
  };

  const paused = !!doubt || !!error;
  useEffect(() => {
    if (paused) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      timer = setTimeout(tick, TICK_MS);
      if (busy.current) return;
      const seen = look();
      if (!seen) return;
      const { canvas, quad } = seen;
      const r = stepScan(scan.current, {
        quad,
        width: canvas.width,
        height: canvas.height,
        blur: () => (quad ? blurMm(grayOf(canvas), quad) : 0),
        now: performance.now(),
      });
      outline.current?.setAttribute(
        'points',
        quad ? quad.map((p) => `${p.x},${p.y}`).join(' ') : '',
      );
      if (r.capture && !auto) return;
      scan.current = r.state;
      // Giữ câu "vừa chụp rồi" tới khi tờ đó được nhấc ra.
      setHint((h) => (h === 'SAME' && r.hint === 'NEXT' ? h : r.hint));
      if (r.capture) void take(seen, false);
    };
    timer = setTimeout(tick, TICK_MS);
    return () => clearTimeout(timer);
  }, [paused, auto, look, take]);

  const shoot = () => {
    if (busy.current) return;
    const seen = look();
    if (seen) void take(seen, true);
  };

  const toggleTorch = async () => {
    const next = !torch;
    try {
      await track.current?.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorch(next);
    } catch {
      setTorch(null);
    }
  };

  const good = hint === 'NEXT' || hint === 'HOLD' || hint === 'FOCUSING';
  const message = !size
    ? t('camera.starting')
    : failed && hint !== 'CLOSER'
      ? t('camera.failed')
      : !auto && hint !== 'CLOSER' && hint !== 'NEXT'
        ? t('camera.hintMANUAL')
        : t(`camera.hint${hint}`);

  return (
    <dialog
      ref={dialog}
      className="aq theme-stage scan-cam"
      aria-label={t('camera.title')}
      onCancel={(e) => {
        e.preventDefault();
        leave(onClose);
      }}
    >
      <div className="scan-cam-bar">
        <span className="md" aria-live="polite">
          {t('camera.saved', { count })}
          {waiting > 0 && (
            <span className="muted">
              {' · '}
              {t('camera.waiting', { count: waiting })}
            </span>
          )}
        </span>
        <span style={{ flex: 1 }} />
        {torch !== null && (
          <Button
            variant="soft"
            icon={Flashlight}
            aria-pressed={torch}
            onClick={() => void toggleTorch()}
          >
            {t('camera.torch')}
          </Button>
        )}
        <Button variant="secondary" onClick={() => leave(onClose)}>
          {t('camera.close')}
        </Button>
      </div>

      <div className="scan-cam-view">
        <video ref={video} playsInline muted aria-hidden="true" />
        {size && !doubt && (
          <svg
            viewBox={`0 0 ${size.w} ${size.h}`}
            aria-hidden="true"
            className={good ? 'is-good' : undefined}
          >
            <polygon ref={outline} />
          </svg>
        )}
        <div ref={flash} className="scan-cam-flash" />
        {!error && !doubt && (
          <p className="scan-cam-hint md" role="status">
            {message}
          </p>
        )}
        {doubt && (
          <div className="scan-cam-doubt">
            <img src={doubt.url} alt={t('camera.preview')} />
          </div>
        )}
        {error && (
          <div className="scan-cam-error">
            <h2 className="h2">{t(`camera.${error}Title`)}</h2>
            <p>{t(`camera.${error}Text`)}</p>
            <div className="scan-cam-choices">
              <Button
                variant="secondary"
                icon={RefreshCw}
                onClick={() => setAttempt((n) => n + 1)}
              >
                {tc('action.retry')}
              </Button>
              <Button icon={Camera} onClick={() => leave(onNative)}>
                {t('camera.native')}
              </Button>
            </div>
          </div>
        )}
      </div>

      {doubt ? (
        <div className="scan-cam-foot is-doubt" role="alert">
          <div>
            <p className="md">
              {t(
                doubt.reason === 'blur'
                  ? 'camera.checkBlurTitle'
                  : 'camera.checkMarksTitle',
              )}
            </p>
            <p className="sm muted">
              {t(
                doubt.reason === 'blur'
                  ? 'camera.checkBlurText'
                  : 'camera.checkMarksText',
              )}
            </p>
          </div>
          <div className="scan-cam-choices">
            <Button variant="secondary" onClick={() => settle(true)}>
              {t('camera.keep')}
            </Button>
            <Button onClick={() => settle(false)}>{t('camera.retake')}</Button>
          </div>
        </div>
      ) : (
        <div className="scan-cam-foot">
          <p
            className="sm scan-cam-last"
            role="status"
            style={last && !last.ok ? { color: 'var(--warning)' } : undefined}
          >
            {last?.text}
          </p>
          <button
            type="button"
            className="scan-cam-shutter"
            aria-label={t('camera.shoot')}
            disabled={!size}
            onClick={shoot}
          />
          <div className="scan-cam-auto">
            <Button
              variant="soft"
              aria-pressed={auto}
              onClick={() => setAuto((a) => !a)}
            >
              {t('camera.auto')}
            </Button>
          </div>
        </div>
      )}
    </dialog>
  );
}
