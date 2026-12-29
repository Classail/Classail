import {
  MAX_ZOOM,
  centerView,
  cropScale,
  cropSquare,
  fitView,
  panView,
} from './avatarCrop';

const stage = { w: 512, h: 328, r: 140 };
const wide = { w: 1600, h: 900 };

describe('khung cắt ảnh đại diện', () => {
  it('mở ảnh: ô cắt là hình vuông lớn nhất ở giữa, vừa khít vòng tròn', () => {
    expect(cropSquare(wide, centerView(wide))).toEqual({
      x: 350,
      y: 0,
      side: 900,
    });
    expect(900 * cropScale(wide, stage, 1)).toBeCloseTo(2 * stage.r);
  });

  it('kéo sang phải thì thấy phần bên trái ảnh, không kéo quá mép ảnh', () => {
    const view = panView(wide, stage, centerView(wide), 28, 0);
    expect(view.x).toBeCloseTo(800 - 28 / cropScale(wide, stage, 1));
    expect(cropSquare(wide, panView(wide, stage, view, 9999, 50))).toEqual({
      x: 0,
      y: 0,
      side: 900,
    });
  });

  it('phóng to rồi thu nhỏ ở góc ảnh: ô cắt vẫn nằm trong ảnh', () => {
    const corner = fitView(wide, { x: 0, y: 900, zoom: 9 });
    expect(corner.zoom).toBe(MAX_ZOOM);
    expect(cropSquare(wide, corner)).toEqual({ x: 0, y: 600, side: 300 });
    expect(cropSquare(wide, { ...corner, zoom: 1 })).toEqual({
      x: 0,
      y: 0,
      side: 900,
    });
  });
});
