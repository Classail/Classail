'use client';

import { useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { aAccount } from '../../lib/i18n/messages/a-account';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  cropScale,
  fitView,
  panView,
  type CropView,
  type Size,
  type Stage,
} from '../../lib/avatarCrop';

const WEB_STAGE: Stage = { w: 512, h: 328, r: 140 };
const PHONE_STAGE: Stage = { w: 360, h: 400, r: 156 };
/** Mỗi lần bấm phím mũi tên dời ảnh bấy nhiêu đơn vị khung; mỗi lần bấm +, − đổi bấy nhiêu zoom. */
const KEY_STEP = 8;
const ZOOM_STEP = 0.1;

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
};

type Point = { x: number; y: number };
const middle = (a: Point, b: Point) => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Chỉnh khung ảnh đại diện: kéo bằng chuột hay một ngón, chụm hai ngón, phím mũi tên và thanh phóng to. Phần trong vòng
 * tròn là phần giữ lại.
 */
export function AvatarCropper({
  src,
  image,
  view,
  onChange,
  phone,
}: {
  src: string;
  image: Size;
  view: CropView;
  onChange: (next: (view: CropView) => CropView) => void;
  phone: boolean;
}) {
  const t = useT(aAccount);
  const stage = phone ? PHONE_STAGE : WEB_STAGE;
  const { w, h, r } = stage;
  const pointers = useRef(new Map<number, Point>());

  const zoomBy = (delta: number) =>
    onChange((v) => fitView(image, { ...v, zoom: v.zoom + delta }));

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const before = pointers.current.get(e.pointerId);
    if (!before) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, now);
    const unit = w / e.currentTarget.clientWidth;
    const from = other ? middle(before, other) : before;
    const to = other ? middle(now, other) : now;
    const spread = other ? gap(now, other) / (gap(before, other) || 1) : 1;
    onChange((v) =>
      panView(
        image,
        stage,
        fitView(image, { ...v, zoom: v.zoom * spread }),
        (to.x - from.x) * unit,
        (to.y - from.y) * unit,
      ),
    );
  };
  const release = (e: React.PointerEvent<HTMLDivElement>) =>
    pointers.current.delete(e.pointerId);

  const scale = cropScale(image, stage, view.zoom);
  const percent = (v: number, of: number) => `${(v / of) * 100}%`;
  const cx = w / 2;
  const cy = h / 2;

  return (
    <>
      <div
        className="avcrop"
        role="application"
        tabIndex={0}
        aria-label={t('avatar.stage')}
        aria-describedby="avatar-crop-hint"
        style={{ aspectRatio: `${w} / ${h}` }}
        onPointerDown={(e) => {
          if (pointers.current.size >= 2) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onKeyDown={(e) => {
          const arrow = ARROWS[e.key];
          if (!arrow) return;
          e.preventDefault();
          onChange((v) => panView(image, stage, v, arrow[0], arrow[1]));
        }}
      >
        <img
          src={src}
          alt=""
          draggable={false}
          style={{
            width: percent(image.w * scale, w),
            height: percent(image.h * scale, h),
            left: percent(cx - view.x * scale, w),
            top: percent(cy - view.y * scale, h),
          }}
        />
        <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true" focusable="false">
          <path
            d={`M0 0H${w}V${h}H0ZM${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`}
            fill="#043042"
            fillOpacity={0.6}
            fillRule="evenodd"
          />
          <rect
            x={cx - r}
            y={cy - r}
            width={2 * r}
            height={2 * r}
            fill="none"
            stroke="#fff"
            strokeOpacity={0.55}
            strokeWidth={1.5}
          />
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="#fff"
            strokeWidth={2.5}
          />
        </svg>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Button
          type="button"
          variant="quiet"
          size={phone ? 'md' : 'sm'}
          icon={Minus}
          iconOnly
          aria-label={t('avatar.zoomOut')}
          disabled={view.zoom <= MIN_ZOOM}
          onClick={() => zoomBy(-ZOOM_STEP)}
        />
        <input
          className="avzoom"
          type="range"
          min={MIN_ZOOM * 100}
          max={MAX_ZOOM * 100}
          value={Math.round(view.zoom * 100)}
          aria-label={t('avatar.zoom')}
          aria-valuetext={`${Math.round(view.zoom * 100)}%`}
          onChange={(e) => {
            const zoom = Number(e.target.value) / 100;
            onChange((v) => fitView(image, { ...v, zoom }));
          }}
        />
        <Button
          type="button"
          variant="quiet"
          size={phone ? 'md' : 'sm'}
          icon={Plus}
          iconOnly
          aria-label={t('avatar.zoomIn')}
          disabled={view.zoom >= MAX_ZOOM}
          onClick={() => zoomBy(ZOOM_STEP)}
        />
      </div>
      <p className="hint" id="avatar-crop-hint">
        {t(phone ? 'avatar.cropHintPhone' : 'avatar.cropHint')}
      </p>
    </>
  );
}
