import { render, screen } from '@testing-library/react';
import {
  BoatMark,
  BrandLockup,
  SAIL_HULL,
  SAIL_QUARTERS,
  SAIL_SOLID,
  Wordmark,
} from './Brand';

/** Đường dẫn `d` của mọi path trong logo, theo thứ tự vẽ. */
function pathsOf(svg: Element) {
  return Array.from(svg.querySelectorAll('path')).map((p) =>
    p.getAttribute('d'),
  );
}

describe('BoatMark: logo buồm bốn ô (chốt 23/12/2026)', () => {
  it('từ 32px vẽ buồm bốn ô và thân trắng, không sóng', () => {
    const { container } = render(<BoatMark size={32} />);
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('data-variant', 'regular');
    expect(pathsOf(svg)).toEqual([
      SAIL_QUARTERS.topLeft,
      SAIL_QUARTERS.topRight,
      SAIL_QUARTERS.bottomLeft,
      SAIL_QUARTERS.bottomRight,
    ]);
    const fills = Array.from(svg.querySelectorAll('path')).map((p) =>
      p.getAttribute('fill'),
    );
    // Trên trái, dưới phải trắng; trên phải, dưới trái xanh nhạt.
    expect(fills).toEqual(['#FFFFFF', '#7FE0F5', '#7FE0F5', '#FFFFFF']);
    expect(svg.querySelector('polygon')).toHaveAttribute('points', SAIL_HULL);
    expect(svg.querySelector('polygon')).toHaveAttribute('fill', '#FFFFFF');
    // Không còn nhóm dịch ±2,5 và không còn sóng nét.
    expect(svg.querySelector('g')).toBeNull();
    expect(svg.querySelector('path[stroke]')).toBeNull();
  });

  it('dưới 32px vẽ bản nhỏ: buồm liền khối trắng', () => {
    const { container } = render(<BoatMark size={24} />);
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('data-variant', 'small');
    expect(pathsOf(svg)).toEqual([SAIL_SOLID]);
    expect(svg.querySelector('path')).toHaveAttribute('fill', '#FFFFFF');
    expect(svg.querySelector('polygon')).toHaveAttribute('points', SAIL_HULL);
  });

  it('ô 64 bo góc 15 màu #0B5471, viền trong theo token nền tối', () => {
    const { container } = render(<BoatMark />);
    const [tile, edge] = Array.from(container.querySelectorAll('rect'));
    expect(tile).toHaveAttribute('rx', '15');
    expect(tile).toHaveAttribute('fill', '#0B5471');
    expect(edge.getAttribute('style')).toContain('--brand-logo-edge');
  });

  it('không nhãn thì là trang trí; có nhãn thì đọc như hình', () => {
    const { container, rerender } = render(<BoatMark />);
    expect(container.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    rerender(<BoatMark label="Classail" />);
    expect(screen.getByRole('img', { name: 'Classail' })).toBeInTheDocument();
  });
});

describe('Wordmark: chữ Classail có chấm i hình buồm', () => {
  it('trình đọc màn hình đọc "Classail", phần nhìn thấy (chữ ı) bị ẩn', () => {
    const { container } = render(<Wordmark />);
    const word = container.querySelector('[data-wordmark]')!;
    expect(word).toHaveAttribute('translate', 'no');
    const visible = word.querySelector('[aria-hidden]')!;
    expect(visible.textContent).toBe('Classa\u0131l');
    // Chữ đọc được (ngoài phần aria-hidden) đúng là "Classail".
    expect(screen.getByText('Classail')).toBeInTheDocument();
    expect(screen.getByText('Classail').closest('[aria-hidden]')).toBeNull();
  });

  it('chấm i là buồm phần tư 0,1875em, màu chữ', () => {
    const { container } = render(<Wordmark size={24} />);
    const dot = container.querySelector<HTMLElement>('[data-sail-dot]')!;
    expect(dot.style.width).toBe('0.1875em');
    expect(dot.style.height).toBe('0.1875em');
    expect(dot.style.left).toBe('0.075em');
    expect(dot.style.top).toBe('0.2105em');
    expect(dot.style.borderTopRightRadius).toBe('100%');
    expect(dot.style.background).toBe('currentcolor');
  });
});

describe('BrandLockup', () => {
  it('ô 36 đi với chữ 24, ô cách chữ 10px', () => {
    const { container } = render(<BrandLockup size={36} />);
    const lockup = container.firstElementChild as HTMLElement;
    expect(lockup.style.gap).toBe('10px');
    expect(container.querySelector('svg')).toHaveAttribute('width', '36');
    expect(
      container.querySelector<HTMLElement>('[data-wordmark]')!.style.fontSize,
    ).toBe('24px');
  });
});
