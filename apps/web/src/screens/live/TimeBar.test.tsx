import { render, screen } from '@testing-library/react';
import { TimeBar } from './common';

const draw = (remaining: number, total: number) => {
  const view = render(
    <TimeBar remaining={remaining} total={total} label="Thời gian còn lại" />,
  );
  const bar = screen.getByRole('progressbar');
  const result = {
    width: parseFloat((bar.firstElementChild as HTMLElement).style.width),
    now: bar.getAttribute('aria-valuenow'),
  };
  view.unmount();
  return result;
};

describe('thanh thời gian còn lại của câu hỏi Phòng Live (SCRUM-406)', () => {
  it.each([30, 120, 300])(
    'câu %i giây: mỗi nhịp 250 ms thanh đều ngắn lại, không đứng yên',
    (seconds) => {
      const total = seconds * 1000;
      const widths = Array.from(
        { length: 12 },
        (_, i) => draw(total - i * 250, total).width,
      );
      widths
        .slice(1)
        .forEach((width, i) => expect(width).toBeLessThan(widths[i]));
    },
  );

  it('trình đọc màn hình vẫn nhận phần trăm nguyên', () => {
    expect(draw(100_250, 120_000).now).toBe('84');
  });

  it('hết giờ thì thanh rỗng, dư giờ thì không quá 100%', () => {
    expect(draw(0, 30_000).width).toBe(0);
    expect(draw(31_000, 30_000).width).toBe(100);
  });
});
