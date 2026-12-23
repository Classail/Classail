import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { FLAT_BOAT } from './Brand';
import * as Ill from './Illustrations';

const ALL = Object.entries(Ill).filter(([name]) => name.startsWith('Ill')) as [
  string,
  (p: { size?: number; label?: string }) => React.ReactElement,
][];

const clayCss = readFileSync(join(__dirname, 'styles/clay.css'), 'utf8');
const tokensCss = readFileSync(join(__dirname, 'styles/tokens.css'), 'utf8');

function svgOf(
  Comp: (p: { size?: number; label?: string }) => unknown,
  label?: string,
) {
  const { container } = render(
    <>{Comp({ size: 100, label }) as React.ReactNode}</>,
  );
  const svg = container.querySelector('svg');
  if (!svg) throw new Error('Hình không vẽ thẻ svg');
  return svg;
}

describe('Hình minh hoạ khối phẳng (duyệt 23/12/2026)', () => {
  it('đủ 34 hình', () => {
    expect(ALL).toHaveLength(34);
  });

  it.each(ALL)(
    '%s giữ viewBox, mặc định là trang trí, có nhãn thì là hình',
    (name, Comp) => {
      const svg = svgOf(Comp);
      const viewBox = name === 'IllClassroom' ? '0 0 300 204' : '0 0 100 100';
      expect(svg).toHaveAttribute('viewBox', viewBox);
      expect(svg).toHaveClass('ill');
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      expect(svg).not.toHaveAttribute('role');

      const labelled = svgOf(Comp, 'Nhãn');
      expect(labelled).toHaveAttribute('role', 'img');
      expect(labelled).toHaveAttribute('aria-label', 'Nhãn');
      expect(labelled).not.toHaveAttribute('aria-hidden');
    },
  );

  it.each(ALL)(
    '%s chỉ tô màu qua lớp il-* có trong clay.css, không hex, không bóng',
    (_name, Comp) => {
      const svg = svgOf(Comp);
      const shapes = svg.querySelectorAll(
        'path, rect, circle, polygon, ellipse',
      );
      expect(shapes.length).toBeGreaterThan(0);
      shapes.forEach((el) => {
        const cls = Array.from(el.classList).filter((c) => c.startsWith('il-'));
        expect(cls).toHaveLength(1);
        expect(clayCss).toContain(`.ill .${cls[0]} {`);
        // Màu chỉ đến từ lớp; fill="none" cho nét là được.
        expect(el.getAttribute('fill') ?? 'none').toBe('none');
        expect(el).not.toHaveAttribute('stroke');
        expect(el).not.toHaveAttribute('style');
      });
      expect(
        svg.querySelector('filter, linearGradient, radialGradient'),
      ).toBeNull();
    },
  );

  it('thuyền trôi và thuyền cập bờ vẫn dùng thuyền gấp phẳng 09/12', () => {
    for (const Comp of [Ill.IllPaperBoat, Ill.IllBoatAshore]) {
      const points = Array.from(svgOf(Comp).querySelectorAll('polygon')).map(
        (p) => p.getAttribute('points'),
      );
      expect(points).toEqual([
        FLAT_BOAT.sail,
        FLAT_BOAT.sailLeft,
        FLAT_BOAT.hull,
        FLAT_BOAT.hullLeft,
      ]);
    }
    // Thuyền chở thư dùng phong bì làm buồm, không dùng thuyền 09/12.
    expect(svgOf(Ill.IllMailBoat).querySelector('polygon')).toBeNull();
  });

  it('giọt nước tải có nhóm rơi và sóng lan; giảm chuyển động thì đứng yên', () => {
    const svg = svgOf(Ill.IllLoadingDrop);
    expect(svg.querySelectorAll('.aq-drop > *')).toHaveLength(2);
    expect(svg.querySelector('.aq-rip')).not.toBeNull();
    const reduced = clayCss.slice(
      clayCss.indexOf('@media (prefers-reduced-motion: reduce)'),
    );
    expect(reduced).toMatch(/\.ill \.aq-drop \{\s*animation: none;/);
    expect(reduced).toMatch(
      /\.ill \.aq-rip \{\s*animation: none;\s*opacity: 1;/,
    );
  });

  it('mỗi theme khai báo đủ bảng màu của bộ hình', () => {
    const block = (selector: string) => {
      const start = tokensCss.indexOf(`${selector} {`);
      return tokensCss.slice(start, tokensCss.indexOf('\n}', start));
    };
    for (const selector of [
      ':root',
      ":root[data-theme='dark']",
      '.theme-stage',
    ]) {
      const css = block(selector);
      for (const token of ['a', 'b', 'c', 's', 'd', 'e', 'g', 'cw', 'on-a']) {
        expect(css).toContain(`--ill-${token}:`);
      }
    }
    expect(block(':root')).toContain('--ill-ink: #043042;');
    expect(block('.theme-stage')).toContain('--ill-hole: var(--bg);');
  });
});
