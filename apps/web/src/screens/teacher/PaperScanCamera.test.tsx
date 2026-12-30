import { act, render, screen } from '@testing-library/react';
import { tr, type MessageKey } from '@classail/web-core/i18n';
import { fPaperScan } from '../../lib/i18n/messages/f-paper-scan';
import PaperScanCamera from './PaperScanCamera';

const t = (key: MessageKey<(typeof fPaperScan)['vi']>) => tr(fPaperScan, key);

const quad = [
  { x: 0, y: 0 },
  { x: 9, y: 0 },
  { x: 9, y: 9 },
  { x: 0, y: 9 },
];
let seen: typeof quad | null;
let blurred: boolean;
const canvasToImage = jest.fn();

jest.mock('@/lib/paperScan/detect', () => ({
  ...jest.requireActual('@/lib/paperScan/detect'),
  toGray: () => ({ width: 1, height: 1, data: new Uint8Array(1) }),
  findSheet: () => seen,
  blurMm: () => 0,
  isBlurred: () => blurred,
  markedCells: () => '1',
  sheetCrop: () => ({ x: 0, y: 0, width: 9, height: 9 }),
}));

jest.mock('@/lib/paperScan/autoCapture', () => {
  const real = jest.requireActual('@/lib/paperScan/autoCapture');
  return {
    ...real,
    // Thấy phiếu và chưa chờ đổi tờ thì chụp ngay.
    stepScan: (
      state: { waiting: boolean },
      f: { quad: unknown },
    ): ReturnType<typeof real.stepScan> => ({
      state: { ...real.initialScan, waiting: !!f.quad },
      hint: f.quad ? 'NEXT' : 'SEARCHING',
      capture: !!f.quad && !state.waiting,
      blurred: false,
    }),
  };
});

jest.mock('@/lib/paperScan/image', () => ({
  canvasOf: (width: number, height: number) => ({
    width,
    height,
    getContext: () => ({
      drawImage: jest.fn(),
      getImageData: () => ({}),
    }),
  }),
  canvasToImage: (...a: unknown[]) => canvasToImage(...a),
}));

const onCapture = jest.fn();
const onClose = jest.fn();
const image = { type: 'image/jpeg', bytes: new ArrayBuffer(2), thumb: '' };

function define(target: object, name: string, value: unknown) {
  Object.defineProperty(target, name, { configurable: true, value });
}
const visibility = (state: 'visible' | 'hidden') => {
  define(document, 'visibilityState', state);
  document.dispatchEvent(new Event('visibilitychange'));
};
const wait = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
const open = async () => {
  const view = render(
    <PaperScanCamera
      layout="Q20"
      waiting={0}
      onCapture={onCapture}
      onNative={jest.fn()}
      onClose={onClose}
    />,
  );
  await wait(200);
  return view;
};
const click = (name: string) =>
  act(async () => screen.getByRole('button', { name }).click());

beforeEach(() => {
  jest.useFakeTimers();
  onCapture.mockReset();
  onClose.mockReset();
  canvasToImage.mockReset().mockResolvedValue(image);
  seen = null;
  blurred = false;
  define(
    HTMLDialogElement.prototype,
    'showModal',
    function (this: HTMLDialogElement) {
      this.open = true;
    },
  );
  define(HTMLDialogElement.prototype, 'close', () => undefined);
  define(HTMLMediaElement.prototype, 'play', async () => undefined);
  define(HTMLMediaElement.prototype, 'readyState', 4);
  define(HTMLVideoElement.prototype, 'videoWidth', 1080);
  define(HTMLVideoElement.prototype, 'videoHeight', 1920);
  define(window, 'matchMedia', () => ({ matches: true }));
  define(URL, 'createObjectURL', () => 'blob:phieu');
  define(URL, 'revokeObjectURL', () => undefined);
  define(navigator, 'mediaDevices', {
    getUserMedia: async () => {
      const track = { stop: jest.fn(), addEventListener: jest.fn() };
      return { getTracks: () => [track], getVideoTracks: () => [track] };
    },
  });
  define(document, 'visibilityState', 'visible');
});
afterEach(() => jest.useRealTimers());

describe('PaperScanCamera: quét phiếu bằng camera (RB-71)', () => {
  it('ẩn trang rồi quay lại thì chụp tiếp được, không kẹt ở câu đang mở', async () => {
    await open();
    expect(screen.queryByText(t('camera.starting'))).toBeNull();
    await act(async () => visibility('hidden'));
    await act(async () => visibility('visible'));
    await wait(300);
    expect(screen.queryByText(t('camera.starting'))).toBeNull();
    expect(
      screen.getByRole('button', { name: t('camera.shoot') }),
    ).toHaveProperty('disabled', false);
  });

  it('không lấy được ảnh thì nói chụp lại và tự chụp lần nữa', async () => {
    canvasToImage.mockRejectedValueOnce(new Error('hết bộ nhớ'));
    seen = quad;
    await open();
    expect(onCapture).not.toHaveBeenCalled();
    expect(screen.getByText(t('camera.failed'))).toBeTruthy();
    await wait(300);
    expect(onCapture).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(t('camera.failed'))).toBeNull();
  });

  it('bấm Xong khi đang hỏi ảnh mờ thì vẫn gửi ảnh đó', async () => {
    blurred = true;
    seen = quad;
    await open();
    expect(screen.getByText(t('camera.checkBlurTitle'))).toBeTruthy();
    expect(onCapture).not.toHaveBeenCalled();
    await click(t('camera.close'));
    expect(onCapture).toHaveBeenCalledWith(image);
    expect(onClose).toHaveBeenCalled();
  });

  it('bấm Xong khi ảnh mờ còn đang xử lý thì vẫn gửi ảnh đó', async () => {
    let done: (value: typeof image) => void = () => undefined;
    canvasToImage.mockReturnValue(new Promise((resolve) => (done = resolve)));
    blurred = true;
    seen = quad;
    const view = await open();
    await click(t('camera.close'));
    view.unmount();
    await act(async () => done(image));
    expect(onCapture).toHaveBeenCalledWith(image);
  });
});
