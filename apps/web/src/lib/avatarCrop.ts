/**
 * Tính khung cắt ảnh đại diện. Mọi toạ độ của khung (`Stage`) theo hệ của khung vẽ, không theo px màn hình; tâm (`x`,
 * `y`) theo px của ảnh gốc nên không đổi khi khung co giãn.
 */
export type Size = { w: number; h: number };
/** Khung vẽ rộng `w`, cao `h`; vòng tròn giữ lại nằm giữa, bán kính `r`. */
export type Stage = Size & { r: number };
export type CropView = { x: number; y: number; zoom: number };

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3;

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

/** Số đơn vị khung cho mỗi px ảnh: zoom 1 thì cạnh ngắn của ảnh vừa khít vòng tròn. */
export const cropScale = (image: Size, stage: Stage, zoom: number) =>
  ((2 * stage.r) / Math.min(image.w, image.h)) * zoom;

/** Giữ zoom trong giới hạn và ảnh luôn phủ kín vòng tròn. */
export function fitView(image: Size, view: CropView): CropView {
  const zoom = clamp(view.zoom, MIN_ZOOM, MAX_ZOOM);
  const half = Math.min(image.w, image.h) / zoom / 2;
  return {
    zoom,
    x: clamp(view.x, half, image.w - half),
    y: clamp(view.y, half, image.h - half),
  };
}

export const centerView = (image: Size): CropView => ({
  x: image.w / 2,
  y: image.h / 2,
  zoom: MIN_ZOOM,
});

/** Dời ảnh theo (dx, dy) của khung: kéo sang phải thì ảnh đi sang phải. */
export function panView(
  image: Size,
  stage: Stage,
  view: CropView,
  dx: number,
  dy: number,
): CropView {
  const scale = cropScale(image, stage, view.zoom);
  return fitView(image, {
    ...view,
    x: view.x - dx / scale,
    y: view.y - dy / scale,
  });
}

/** Ô vuông giữ lại, theo px của ảnh gốc. */
export function cropSquare(image: Size, view: CropView) {
  const v = fitView(image, view);
  const side = Math.min(image.w, image.h) / v.zoom;
  return { x: v.x - side / 2, y: v.y - side / 2, side };
}

/** Cạnh ảnh gửi lên: máy chủ lưu 512 px nên gửi to hơn chỉ tốn mạng. */
const OUTPUT_EDGE = 512;

/**
 * Cắt ô vuông ra tệp gửi lên. Ảnh có thể có nền trong (PNG, WebP) thành PNG vì Safari không nén được WebP, còn lại
 * thành JPEG. Ở 512 px cả hai loại đều dưới 2 MB.
 */
export async function cropToFile(
  image: HTMLImageElement,
  view: CropView,
  transparent: boolean,
): Promise<File> {
  const size = { w: image.naturalWidth, h: image.naturalHeight };
  const { x, y, side } = cropSquare(size, view);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = OUTPUT_EDGE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  if (!transparent) {
    // Tệp PNG mang đuôi `.heic` vẫn có thể trong suốt; JPEG sẽ thành đen nếu không tô trước.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, OUTPUT_EDGE, OUTPUT_EDGE);
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, x, y, side, side, 0, 0, OUTPUT_EDGE, OUTPUT_EDGE);
  const mime = transparent ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, mime, 0.92),
  );
  if (!blob) throw new Error('canvas');
  return new File([blob], transparent ? 'avatar.png' : 'avatar.jpg', {
    type: mime,
  });
}
