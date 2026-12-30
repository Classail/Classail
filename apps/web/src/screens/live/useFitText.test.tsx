import { useRef } from 'react';
import { act, render } from '@testing-library/react';
import { largestFittingSize, useFitText } from './useFitText';

describe('largestFittingSize', () => {
  it('cỡ khai báo đã vừa thì giữ nguyên, không thử cỡ nhỏ hơn', () => {
    const fits = jest.fn(() => true);
    expect(largestFittingSize(20, 44, fits)).toBe(44);
    expect(fits).toHaveBeenCalledTimes(1);
  });

  it('trả cỡ nguyên lớn nhất còn vừa', () => {
    expect(largestFittingSize(20, 44, (size) => size <= 27)).toBe(27);
    expect(largestFittingSize(20, 44, (size) => size <= 20)).toBe(20);
    expect(largestFittingSize(20, 44, (size) => size <= 43)).toBe(43);
  });

  it('không cỡ nào vừa thì trả cỡ nhỏ nhất', () => {
    expect(largestFittingSize(20, 44, () => false)).toBe(20);
  });

  it('cỡ nhỏ nhất không nhỏ hơn cỡ khai báo thì giữ cỡ khai báo', () => {
    expect(largestFittingSize(24, 24, () => false)).toBe(24);
    expect(largestFittingSize(30, 24, () => false)).toBe(24);
  });
});

// jsdom không dàn trang: giả lập một hộp cao `data-box` px chứa chữ cao (cỡ chữ × `data-lines`) px.
const fontOf = (el: HTMLElement) =>
  parseFloat(el.style.fontSize || el.dataset.declared || '0');

function Fixture({
  min,
  lines,
  box = 100,
  wrap = false,
}: {
  min: number | null;
  lines: number[];
  box?: number;
  wrap?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFitText(ref, min, [lines.join()]);
  return (
    <div ref={ref} data-testid="root">
      {lines.map((count, index) =>
        wrap ? (
          <div key={index} data-fit-box="" data-box={box} data-testid="box">
            <p data-fit="" data-lines={count} data-declared="44" />
          </div>
        ) : (
          // Như AnswerGrid: tắt co chữ thì bỏ luôn `data-fit`, phần tử vẫn được dùng lại.
          <p
            key={index}
            className="text"
            data-fit={min === null ? undefined : ''}
            data-box={box}
            data-lines={count}
            data-declared="44"
          />
        ),
      )}
    </div>
  );
}

describe('useFitText', () => {
  const computed = window.getComputedStyle;
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return Number(this.dataset.box ?? 0);
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get(this: HTMLElement) {
        // Hộp bọc ngoài: cao bằng khối chữ bên trong.
        const text = this.matches('[data-fit],[data-fit-scroll]')
          ? this
          : this.querySelector<HTMLElement>('[data-fit]');
        return text ? fontOf(text) * Number(text.dataset.lines ?? 0) : 0;
      },
    });
    // Cỡ chữ "của CSS" là 44/56 khi không có kiểu nội tuyến.
    window.getComputedStyle = ((el: HTMLElement) => ({
      fontSize: el.style.fontSize || '44px',
      lineHeight: el.style.lineHeight || '56px',
    })) as unknown as typeof window.getComputedStyle;
  });
  afterAll(() => {
    window.getComputedStyle = computed;
    delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
    delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight;
  });

  it('chữ vừa hộp ở cỡ của CSS thì không đặt kiểu nội tuyến', () => {
    const { container } = render(<Fixture min={20} lines={[2]} />);
    const text = container.querySelector<HTMLElement>('[data-fit]');
    expect(text?.style.fontSize).toBe('');
    expect(text?.style.lineHeight).toBe('');
  });

  it('chữ tràn thì co tới cỡ lớn nhất còn vừa và giữ tỷ lệ cao dòng', () => {
    // 4 dòng trong hộp 100px (dung sai 1px): vừa khi cỡ chữ ≤ 25.
    const { container } = render(<Fixture min={20} lines={[4]} />);
    const text = container.querySelector<HTMLElement>('[data-fit]');
    expect(text?.style.fontSize).toBe('25px');
    expect(text?.style.lineHeight).toBe('32px');
  });

  it('không co dưới cỡ nhỏ nhất dù vẫn tràn', () => {
    const { container } = render(<Fixture min={20} lines={[10]} />);
    expect(
      container.querySelector<HTMLElement>('[data-fit]')?.style.fontSize,
    ).toBe('20px');
  });

  it('mọi khối chữ trong cùng gốc dùng chung cỡ vừa cho khối dài nhất', () => {
    const { container } = render(<Fixture min={20} lines={[1, 4, 2]} />);
    const sizes = Array.from(
      container.querySelectorAll<HTMLElement>('[data-fit]'),
    ).map((text) => text.style.fontSize);
    expect(sizes).toEqual(['25px', '25px', '25px']);
  });

  it('đo theo hộp data-fit-box bọc ngoài khi có', () => {
    const { container } = render(<Fixture min={20} lines={[4]} wrap />);
    expect(
      container.querySelector<HTMLElement>('[data-fit]')?.style.fontSize,
    ).toBe('25px');
  });

  it('nội dung đổi thì đo lại từ cỡ của CSS', () => {
    const { container, rerender } = render(<Fixture min={20} lines={[4]} />);
    rerender(<Fixture min={20} lines={[2]} />);
    expect(
      container.querySelector<HTMLElement>('[data-fit]')?.style.fontSize,
    ).toBe('');
  });

  it('min là null (máy người chơi, điện thoại) thì không đụng tới cỡ chữ', () => {
    const { container } = render(<Fixture min={null} lines={[10]} />);
    expect(container.querySelector<HTMLElement>('.text')?.style.fontSize).toBe(
      '',
    );
  });

  it('lần thử cuối của phép dò không vừa thì vẫn đặt cỡ vừa gần nhất', () => {
    // 4 dòng trong hộp 110px: vừa khi cỡ ≤ 27; lần thử cuối của phép chia đôi là 28.
    const { container } = render(<Fixture min={20} lines={[4]} box={110} />);
    expect(container.querySelector<HTMLElement>('.text')?.style.fontSize).toBe(
      '27px',
    );
  });

  it('chấp nhận lệch 1px do trình duyệt làm tròn', () => {
    // 4 dòng ở cỡ 25 cao 100px trong hộp 99px: lệch 1px vẫn tính là vừa.
    const { container } = render(<Fixture min={20} lines={[4]} box={99} />);
    expect(container.querySelector<HTMLElement>('.text')?.style.fontSize).toBe(
      '25px',
    );
  });

  it('nội dung ngắn lại thì dò lại từ cỡ của CSS, chữ to lên', () => {
    const { container, rerender } = render(<Fixture min={20} lines={[4]} />);
    rerender(<Fixture min={20} lines={[3]} />);
    expect(container.querySelector<HTMLElement>('.text')?.style.fontSize).toBe(
      '33px',
    );
  });

  it('tắt co chữ (min thành null, ví dụ xoay máy sang bố cục điện thoại) thì gỡ cỡ chữ đã đặt', () => {
    const { container, rerender } = render(<Fixture min={20} lines={[4]} />);
    const text = container.querySelector<HTMLElement>('.text');
    expect(text?.style.fontSize).toBe('25px');
    rerender(<Fixture min={null} lines={[4]} />);
    expect(text?.style.fontSize).toBe('');
    expect(text?.style.lineHeight).toBe('');
  });

  it('gỡ component thì gỡ cỡ chữ và dấu tràn đã đặt', () => {
    const { container, unmount } = render(<Fixture min={20} lines={[10]} />);
    const text = container.querySelector<HTMLElement>('.text');
    expect(text?.dataset.fitOverflow).toBe('');
    unmount();
    expect(text?.style.fontSize).toBe('');
    expect(text?.dataset.fitOverflow).toBeUndefined();
  });

  it('chỉ hộp còn tràn ở cỡ nhỏ nhất mới mang data-fit-overflow', () => {
    // Cỡ nhỏ nhất 20: khối 4 dòng cao 80 (vừa), khối 10 dòng cao 200 (tràn).
    const { container } = render(<Fixture min={20} lines={[4, 10]} />);
    const [short, long] = Array.from(
      container.querySelectorAll<HTMLElement>('.text'),
    );
    expect(short.dataset.fitOverflow).toBeUndefined();
    expect(long.dataset.fitOverflow).toBe('');
  });

  it('hộp lệch đúng 1px không bị coi là tràn', () => {
    const { container } = render(<Fixture min={20} lines={[4]} box={99} />);
    expect(
      container.querySelector<HTMLElement>('.text')?.dataset.fitOverflow,
    ).toBeUndefined();
  });

  it('đo khi hộp không thể hiện thanh cuộn, đo xong trả overflow về cho CSS', () => {
    const seen: string[] = [];
    const scroll = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'scrollHeight',
    );
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get(this: HTMLElement) {
        seen.push(this.style.overflowY);
        return scroll?.get?.call(this) as number;
      },
    });
    try {
      const { container } = render(<Fixture min={20} lines={[4, 10]} />);
      const text = container.querySelector<HTMLElement>('.text');
      expect(seen.length).toBeGreaterThan(0);
      // Mọi lượt đo vừa hay tràn của mọi hộp đều lúc đang ẩn thanh cuộn; chỉ lượt tính dải mờ (sau khi trả overflow
      // cho CSS) mới đọc ở trạng thái thường.
      expect(seen.filter((value) => value !== 'hidden')).toEqual(['']);
      expect(seen.lastIndexOf('hidden')).toBeGreaterThan(0);
      expect(text?.style.overflowY).toBe('');
    } finally {
      if (scroll)
        Object.defineProperty(HTMLElement.prototype, 'scrollHeight', scroll);
    }
  });

  it('nội dung đổi thì hộp đang cuộn dở về đầu', () => {
    const { container, rerender } = render(<Fixture min={20} lines={[10]} />);
    const text = container.querySelector<HTMLElement>('.text');
    if (text) text.scrollTop = 120;
    rerender(<Fixture min={20} lines={[11]} />);
    expect(text?.scrollTop).toBe(0);
  });

  describe('khi khung đổi kích thước', () => {
    type Fake = { run: () => void; observe: jest.Mock; disconnect: jest.Mock };
    const observers: Fake[] = [];
    const frame = window.requestAnimationFrame;
    beforeAll(() => {
      (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
        observe = jest.fn();
        disconnect = jest.fn();
        constructor(public run: () => void) {
          observers.push(this);
        }
      };
      window.requestAnimationFrame = ((run: FrameRequestCallback) => {
        run(0);
        return 1;
      }) as typeof window.requestAnimationFrame;
    });
    afterAll(() => {
      delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
      window.requestAnimationFrame = frame;
    });
    beforeEach(() => {
      observers.length = 0;
    });

    it('theo dõi phần tử gốc, đo lại khi nó đổi kích thước, ngừng theo dõi khi gỡ', () => {
      const { container, getByTestId, unmount } = render(
        <Fixture min={20} lines={[4]} />,
      );
      const text = container.querySelector<HTMLElement>('.text');
      expect(observers).toHaveLength(1);
      expect(observers[0].observe).toHaveBeenCalledWith(getByTestId('root'));
      expect(text?.style.fontSize).toBe('25px');
      // Khung cao gấp đôi: 4 dòng vừa ở cỡ 44 của CSS.
      if (text) text.dataset.box = '200';
      act(() => observers[0].run());
      expect(text?.style.fontSize).toBe('');
      unmount();
      expect(observers[0].disconnect).toHaveBeenCalled();
    });

    it('khung cao thêm một phần thì chữ to lên tới cỡ vừa mới (dò lại từ cỡ của CSS)', () => {
      const { container } = render(<Fixture min={20} lines={[4]} />);
      const text = container.querySelector<HTMLElement>('.text');
      expect(text?.style.fontSize).toBe('25px');
      if (text) text.dataset.box = '120';
      act(() => observers[0].run());
      expect(text?.style.fontSize).toBe('30px');
    });

    it('khung to ra hết tràn thì gỡ data-fit-overflow và dải mờ', () => {
      const { container } = render(<Fixture min={20} lines={[10]} />);
      const text = container.querySelector<HTMLElement>('.text');
      expect(text?.dataset.fitOverflow).toBe('');
      expect(text?.style.getPropertyValue('--fit-fade')).toBe('26px');
      if (text) text.dataset.box = '500';
      act(() => observers[0].run());
      expect(text?.dataset.fitOverflow).toBeUndefined();
      expect(text?.style.getPropertyValue('--fit-fade')).toBe('');
    });

    it('chỉ đổi kích thước thì hộp đang cuộn dở giữ nguyên vị trí', () => {
      const { container } = render(<Fixture min={20} lines={[10]} />);
      const text = container.querySelector<HTMLElement>('.text');
      if (text) text.scrollTop = 40;
      act(() => observers[0].run());
      expect(text?.scrollTop).toBe(40);
    });

    it('gỡ component thì huỷ lượt đo đang chờ', () => {
      const cancel = jest.spyOn(window, 'cancelAnimationFrame');
      const { unmount } = render(<Fixture min={20} lines={[4]} />);
      cancel.mockClear();
      unmount();
      expect(cancel).toHaveBeenCalled();
      cancel.mockRestore();
    });

    it('phông chữ tải xong thì đo lại', async () => {
      let done: () => void = () => undefined;
      const ready = new Promise<void>((resolve) => {
        done = resolve;
      });
      Object.defineProperty(document, 'fonts', {
        configurable: true,
        value: { ready },
      });
      try {
        const { container } = render(<Fixture min={20} lines={[4]} />);
        const text = container.querySelector<HTMLElement>('.text');
        // Phông thật rộng hơn phông dự phòng: cùng câu chữ thành 5 dòng.
        if (text) text.dataset.lines = '5';
        await act(async () => {
          done();
          await ready;
        });
        expect(text?.style.fontSize).toBe('20px');
      } finally {
        delete (document as { fonts?: unknown }).fonts;
      }
    });
  });

  it('data-fit-scroll: không co chữ, chỉ nhận dấu tràn khi cao quá khung, kể cả khi không có khối co chữ nào', () => {
    function Captions({ lines }: { lines: number[] }) {
      const ref = useRef<HTMLDivElement>(null);
      useFitText(ref, 20, [lines.join()]);
      return (
        <div ref={ref}>
          {lines.map((count, index) => (
            <p
              key={index}
              className="caption"
              data-fit-scroll=""
              data-box="60"
              data-lines={count}
              data-declared="20"
            />
          ))}
        </div>
      );
    }
    const { container, rerender } = render(<Captions lines={[2, 5]} />);
    const [short, long] = Array.from(
      container.querySelectorAll<HTMLElement>('.caption'),
    );
    expect(short.dataset.fitOverflow).toBeUndefined();
    expect(long.dataset.fitOverflow).toBe('');
    expect(long.style.fontSize).toBe('');
    expect(long.style.overflowY).toBe('');
    long.scrollTop = 30;
    rerender(<Captions lines={[2, 6]} />);
    expect(long.scrollTop).toBe(0);
  });

  it('hộp bọc ngoài: dấu tràn và cuộn về đầu đặt lên hộp, không lên chữ', () => {
    const { container, getByTestId, rerender } = render(
      <Fixture min={20} lines={[10]} wrap />,
    );
    const box = getByTestId('box');
    const text = container.querySelector<HTMLElement>('[data-fit]');
    expect(box.dataset.fitOverflow).toBe('');
    expect(text?.dataset.fitOverflow).toBeUndefined();
    box.scrollTop = 50;
    rerender(<Fixture min={20} lines={[11]} wrap />);
    expect(box.scrollTop).toBe(0);
  });

  it('dải mờ dài bằng phần chữ còn khuất: tràn ít thì mờ ít, cuộn tới cuối thì hết', () => {
    // Cỡ nhỏ nhất 20, 6 dòng cao 120px trong hộp 110px: còn khuất 10px.
    const { container } = render(<Fixture min={20} lines={[6]} box={110} />);
    const text = container.querySelector<HTMLElement>('.text');
    expect(text?.dataset.fitOverflow).toBe('');
    expect(text?.style.getPropertyValue('--fit-fade')).toBe('10px');
    if (text) text.scrollTop = 10;
    act(() => {
      text?.dispatchEvent(new Event('scroll'));
    });
    expect(text?.style.getPropertyValue('--fit-fade')).toBe('0px');
  });
});
