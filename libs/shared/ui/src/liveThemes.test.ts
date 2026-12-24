import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Tương phản chữ của các chủ đề Phòng Live (WCAG 2.1 AA, 4,5:1), tính thẳng từ tokens.css. Khối `[data-live-theme]` mới
 * thêm vào là tự được kiểm, không phải sửa test.
 */
const css = readFileSync(join(__dirname, 'styles/tokens.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

type Tokens = Record<string, string>;
type Rgba = [number, number, number, number];

function tokensOf(selector: string): Tokens {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) throw new Error(`Không thấy khối ${selector}`);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return Object.fromEntries(
    body
      .split(';')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('--'))
      .map((line) => {
        const colon = line.indexOf(':');
        return [
          line.slice(0, colon),
          line
            .slice(colon + 1)
            .trim()
            .replace(/\s+/g, ' '),
        ];
      }),
  );
}

const stage = tokensOf('.theme-stage');
const derived = tokensOf(
  ".theme-stage[data-live-theme]:not([data-live-theme='DEEP_SEA'])",
);
const themeNames = [
  ...css.matchAll(/^\.theme-stage\[data-live-theme='(\w+)'\] \{/gm),
].map((match) => match[1]);
const themes: Record<string, Tokens> = {
  DEEP_SEA: stage,
  ...Object.fromEntries(
    themeNames.map((name) => [
      name,
      {
        ...stage,
        ...derived,
        ...tokensOf(`.theme-stage[data-live-theme='${name}']`),
      },
    ]),
  ),
};

/** Hiểu đúng các dạng màu tokens.css dùng ở Sân khấu: hex, rgba(), var(), transparent, color-mix(in srgb, A p%, B). */
function color(value: string, tokens: Tokens): Rgba {
  const ref = /^var\((--[\w-]+)\)$/.exec(value);
  if (ref) return color(tokens[ref[1]], tokens);
  if (value === 'transparent') return [0, 0, 0, 0];
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex)
    return [
      ...[0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)),
      1,
    ] as Rgba;
  const rgba = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(value);
  if (rgba) return rgba.slice(1).map(Number) as Rgba;
  const mix = /^color-mix\(in srgb, (.+) (\d+)%, (.+)\)$/.exec(value);
  if (mix) {
    const [a, b] = [color(mix[1], tokens), color(mix[3], tokens)];
    const p = Number(mix[2]) / 100;
    const alpha = a[3] * p + b[3] * (1 - p);
    return [
      ...[0, 1, 2].map(
        (i) => (a[i] * a[3] * p + b[i] * b[3] * (1 - p)) / alpha,
      ),
      alpha,
    ] as Rgba;
  }
  throw new Error(`Chưa hiểu màu "${value}"`);
}

const over = (top: Rgba, under: Rgba): Rgba =>
  [
    ...[0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])),
    1,
  ] as Rgba;

function luminance([r, g, b]: Rgba) {
  const [R, G, B] = [r, g, b].map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function contrast(a: Rgba, b: Rgba) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe.each(Object.entries(themes))('chủ đề Phòng Live %s', (_, tokens) => {
  const get = (name: string) => color(`var(${name})`, tokens);
  const ratio = (text: string, ...layers: string[]) => {
    const background = layers
      .map(get)
      .reduceRight((under, top) => over(top, under));
    return contrast(over(get(text), background), background);
  };

  it.each(['--bg', '--surface', '--muted'])(
    'chữ trên nền %s đạt 4,5:1',
    (background) => {
      for (const text of ['--ink', '--text-muted', '--text-subtle'])
        expect([text, ratio(text, background)]).toEqual([
          text,
          expect.toBeAtLeast(4.5),
        ]);
    },
  );

  it.each(['--bg', '--surface'])(
    'màu chính và màu trạng thái trên nền %s đạt 4,5:1',
    (background) => {
      for (const text of [
        '--primary',
        '--role-ink',
        '--success',
        '--warning',
        '--danger',
        '--live',
        '--info',
        '--neutral',
      ])
        expect([text, ratio(text, background)]).toEqual([
          text,
          expect.toBeAtLeast(4.5),
        ]);
    },
  );

  it('chữ trong nhãn có nền nhạt đạt 4,5:1 trên nền màn và trên thẻ', () => {
    for (const [text, tint] of [
      ['--primary', '--info-bg'],
      ['--role-ink', '--role-bg'],
      ['--success', '--success-bg'],
      ['--warning', '--warning-bg'],
      ['--danger', '--danger-bg'],
      ['--live', '--live-bg'],
      ['--neutral', '--neutral-bg'],
    ])
      for (const under of ['--bg', '--surface'])
        expect([text, under, ratio(text, tint, under)]).toEqual([
          text,
          under,
          expect.toBeAtLeast(4.5),
        ]);
  });

  it('chữ trên nút chính, nút nguy hiểm đạt 4,5:1; nút khoá đọc được', () => {
    expect(ratio('--on-primary', '--c-primary')).toBeGreaterThanOrEqual(4.5);
    expect(ratio('--on-danger', '--c-danger')).toBeGreaterThanOrEqual(4.5);
    expect(ratio('--on-disabled', '--c-disabled')).toBeGreaterThanOrEqual(3);
  });

  it('chữ vẫn đạt 4,5:1 khi icon nền (mờ 20%) trượt qua phía sau', () => {
    for (const icon of ['--primary', '--live-c2']) {
      const [r, g, b] = get(icon);
      const behind = over([r, g, b, 0.2], get('--bg'));
      for (const text of ['--ink', '--text-muted'])
        expect([text, icon, contrast(get(text), behind)]).toEqual([
          text,
          icon,
          expect.toBeAtLeast(4.5),
        ]);
    }
  });

  it('không đổi màu đáp án A–D và chữ trên đáp án', () => {
    for (const token of [
      '--choice-a',
      '--choice-b',
      '--choice-c',
      '--choice-d',
      '--on-choice',
    ])
      expect(tokens[token]).toBe(stage[token]);
    expect(stage['--choice-a']).toBe('#40c2fb');
  });
});

it('có khối màu của chủ đề ngoài Biển đêm', () => {
  expect(themeNames.length).toBeGreaterThan(0);
  expect(new Set(themeNames).size).toBe(themeNames.length);
});

expect.extend({
  toBeAtLeast(received: number, floor: number) {
    return {
      pass: received >= floor,
      message: () => `${received.toFixed(2)} phải từ ${floor} trở lên`,
    };
  },
});

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace jest {
    interface Expect {
      toBeAtLeast(floor: number): number;
    }
  }
}
