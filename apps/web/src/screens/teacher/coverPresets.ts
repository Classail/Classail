/**
 * Nền mẫu của ảnh bìa quiz (BR-22, RB-101): SVG 1600×900 trong `public/quiz-covers`, màu phẳng, không gradient
 * (`DESIGN.md` §5). Tên hiện cho người dùng ở `cover.presets.names`.
 */
export const COVER_PRESETS = [
  'calm-waves',
  'ripples',
  'contours',
  'orbits',
  'sail',
  'dunes',
  'sunrise',
  'graph-paper',
  'leaves',
  'tiles',
] as const;

export type CoverPreset = (typeof COVER_PRESETS)[number];

export const coverPresetUrl = (preset: CoverPreset) =>
  `/quiz-covers/${preset}.svg`;

const WIDTH = 1600;
const HEIGHT = 900;

/**
 * Dựng nền mẫu thành tệp PNG để gửi qua đường tải ảnh bìa có sẵn: API không nhận SVG và tự nén PNG thành WebP cạnh dài
 * 1600. Nhờ vậy nền mẫu đi mọi chỗ như ảnh tự tải (thư viện, Cộng đồng, nhân bản, bản sửa), sau này sửa hay bỏ mẫu
 * cũng không đổi bìa của quiz đã chọn. Tải hay vẽ hỏng thì ném lỗi.
 */
export async function coverPresetFile(preset: CoverPreset): Promise<File> {
  const image = new Image(WIDTH, HEIGHT);
  image.src = coverPresetUrl(preset);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is not available.');
  context.drawImage(image, 0, 0, WIDTH, HEIGHT);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  );
  if (!blob) throw new Error('Could not encode the cover template.');
  return new File([blob], `${preset}.png`, { type: 'image/png' });
}
