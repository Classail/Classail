#!/usr/bin/env node
// Tạo bộ âm thanh live (SCRUM-344) bằng tổng hợp số, không dùng mẫu thu âm hay nhạc của ai: mọi nốt, hợp âm và
// tiếng động được tính từ sóng sin, nhiễu giả ngẫu nhiên có hạt giống cố định và đường bao âm lượng trong tệp này.
// Giai điệu do nhóm tự soạn (vòng hợp âm phổ thông, tiết tấu đơn giản), không chép hay mô phỏng nhạc của app khác.
//
// Đầu ra: apps/web/public/sounds/<tên>.ogg (Opus) và <tên>.mp3 (dự phòng cho trình duyệt không đọc được Opus).
// Cần ffmpeg có libopus và libmp3lame. Chạy lại cho ra cùng kết quả: node apps/web/scripts/generate-sounds.mjs
// Giấy phép và cách tạo từng tệp: apps/web/public/sounds/LICENSES.md.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 48_000;
const OUT = fileURLToPath(new URL('../public/sounds/', import.meta.url));

/** Tần số của nốt theo tên kiểu "A4", "F#3", "Bb2". */
function hz(note) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(note);
  if (!m) throw new Error(`Nốt không hợp lệ: ${note}`);
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]];
  const shift = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const midi = (Number(m[3]) + 1) * 12 + base + shift;
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Bộ sinh số giả ngẫu nhiên có hạt giống cố định (mulberry32) để chạy lại ra cùng tệp. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Bộ đệm mono. `loop`: phần đuôi nốt vượt quá cuối bộ đệm được cộng vòng về đầu, nên khi phát lặp không có chỗ nối.
 */
class Track {
  constructor(seconds, loop = false) {
    this.data = new Float32Array(Math.round(seconds * RATE));
    this.loop = loop;
  }
  add(i, v) {
    const n = this.data.length;
    if (this.loop) this.data[((i % n) + n) % n] += v;
    else if (i >= 0 && i < n) this.data[i] += v;
  }
  /** Mõ gỗ, marimba: sin cơ bản + bội 4 tắt nhanh, đường bao tắt dần theo hàm mũ. */
  mallet(at, freq, { gain = 0.5, decay = 0.35, length = 1.2 } = {}) {
    const start = Math.round(at * RATE);
    const n = Math.round(length * RATE);
    for (let k = 0; k < n; k++) {
      const t = k / RATE;
      const attack = Math.min(1, t / 0.004);
      const env = attack * Math.exp(-t / decay);
      const v =
        Math.sin(2 * Math.PI * freq * t) +
        0.25 * Math.exp(-t / 0.04) * Math.sin(2 * Math.PI * freq * 4 * t) +
        0.1 * Math.sin(2 * Math.PI * freq * 2 * t);
      this.add(start + k, gain * env * v);
    }
  }
  /** Chuông nhỏ: các bội không nguyên làm tiếng trong và ngân. */
  bell(at, freq, { gain = 0.35, decay = 0.8, length = 2 } = {}) {
    const start = Math.round(at * RATE);
    const n = Math.round(length * RATE);
    const partials = [
      [1, 1],
      [2.76, 0.35],
      [5.4, 0.12],
    ];
    for (let k = 0; k < n; k++) {
      const t = k / RATE;
      const attack = Math.min(1, t / 0.003);
      let v = 0;
      for (const [ratio, amp] of partials)
        v +=
          amp *
          Math.exp((-t * ratio) / (decay * 1.5)) *
          Math.sin(2 * Math.PI * freq * ratio * t);
      this.add(start + k, gain * attack * Math.exp(-t / decay) * v);
    }
  }
  /** Nền êm: sin hơi lệch nhau (chorus) với đầu và cuối mềm. */
  pad(at, freqs, seconds, { gain = 0.08 } = {}) {
    const start = Math.round(at * RATE);
    const n = Math.round(seconds * RATE);
    const fade = Math.min(0.4, seconds / 3);
    for (let k = 0; k < n; k++) {
      const t = k / RATE;
      const env = Math.min(1, t / fade, (seconds - t) / fade);
      let v = 0;
      for (const f of freqs)
        v +=
          Math.sin(2 * Math.PI * f * t) +
          0.6 * Math.sin(2 * Math.PI * f * 1.003 * t + 1);
      this.add(start + k, (gain * env * v) / freqs.length);
    }
  }
  /** Trầm: sin với đầu nhanh, tắt dần vừa phải. */
  bass(at, freq, seconds, { gain = 0.35 } = {}) {
    const start = Math.round(at * RATE);
    const n = Math.round(seconds * RATE);
    for (let k = 0; k < n; k++) {
      const t = k / RATE;
      const env =
        Math.min(1, t / 0.01) *
        Math.exp(-t / (seconds * 0.8)) *
        Math.min(1, (seconds - t) / 0.03);
      this.add(
        start + k,
        gain *
          env *
          (Math.sin(2 * Math.PI * freq * t) +
            0.2 * Math.sin(2 * Math.PI * freq * 2 * t)),
      );
    }
  }
  /** Tiếng gõ nhẹ bằng nhiễu đã lọc thông thấp một bậc (hi-hat mềm, tiếng bấm). */
  noise(
    at,
    seconds,
    { gain = 0.2, decay = 0.02, smooth = 0.5, seed = 1 } = {},
  ) {
    const random = rng(seed);
    const start = Math.round(at * RATE);
    const n = Math.round(seconds * RATE);
    let last = 0;
    for (let k = 0; k < n; k++) {
      const t = k / RATE;
      last = smooth * last + (1 - smooth) * (random() * 2 - 1);
      this.add(start + k, gain * Math.exp(-t / decay) * last);
    }
  }
  /** Bọt nước: sin trượt tần số lên nhanh. */
  bubble(at, from, to, { gain = 0.5, seconds = 0.16 } = {}) {
    const start = Math.round(at * RATE);
    const n = Math.round(seconds * RATE);
    let phase = 0;
    for (let k = 0; k < n; k++) {
      const t = k / RATE;
      const f = from + (to - from) * Math.min(1, t / (seconds * 0.6));
      phase += (2 * Math.PI * f) / RATE;
      const env = Math.min(1, t / 0.005) * Math.exp(-t / (seconds * 0.35));
      this.add(start + k, gain * env * Math.sin(phase));
    }
  }
  /** Đưa đỉnh về `peak` để mọi tệp có mức âm lượng dự tính trước; bộ phát chỉnh thêm theo từng loại. */
  normalize(peak) {
    let max = 0;
    for (const v of this.data) max = Math.max(max, Math.abs(v));
    if (max > 0)
      for (let i = 0; i < this.data.length; i++) this.data[i] *= peak / max;
    return this;
  }
}

/** Phòng chờ: 90 nhịp/phút, 4 ô nhịp Fa trưởng (F – Dm – Bb – C), marimba rải hợp âm trên nền êm. */
function lobby() {
  const beat = 60 / 90;
  const bar = beat * 4;
  const tr = new Track(bar * 4, true);
  const chords = [
    ['F3', ['F4', 'A4', 'C5', 'A4', 'F5', 'C5', 'A4', 'C5']],
    ['D3', ['D4', 'F4', 'A4', 'F4', 'D5', 'A4', 'F4', 'A4']],
    ['Bb2', ['Bb3', 'D4', 'F4', 'D4', 'Bb4', 'F4', 'D4', 'F4']],
    ['C3', ['C4', 'E4', 'G4', 'E4', 'C5', 'G4', 'E4', 'G4']],
  ];
  chords.forEach(([root, arp], i) => {
    const at = i * bar;
    tr.bass(at, hz(root), beat * 2);
    tr.bass(at + beat * 2, hz(root), beat * 2, { gain: 0.25 });
    tr.pad(at, arp.slice(0, 3).map(hz), bar, { gain: 0.06 });
    arp.forEach((note, j) =>
      tr.mallet(at + (j * beat) / 2, hz(note), {
        gain: j % 2 ? 0.22 : 0.3,
        decay: 0.3,
      }),
    );
  });
  // Câu nhạc chuông ngắn ở ô thứ hai và thứ tư cho đỡ đều.
  tr.bell(bar * 1 + beat * 3, hz('A5'), { gain: 0.12 });
  tr.bell(bar * 3 + beat * 2.5, hz('G5'), { gain: 0.1 });
  tr.bell(bar * 3 + beat * 3, hz('E5'), { gain: 0.1 });
  return tr.normalize(0.6);
}

/** Đang trả lời: 120 nhịp/phút, 4 ô nhịp La thứ (Am – F – C – G), trầm móc đều, gõ nhẹ, hợp âm ngắn. */
function question() {
  const beat = 60 / 120;
  const bar = beat * 4;
  const tr = new Track(bar * 4, true);
  const chords = [
    ['A2', ['A3', 'C4', 'E4']],
    ['F2', ['F3', 'A3', 'C4']],
    ['C3', ['C4', 'E4', 'G4']],
    ['G2', ['G3', 'B3', 'D4']],
  ];
  chords.forEach(([root, triad], i) => {
    const at = i * bar;
    for (let e = 0; e < 8; e++)
      tr.bass(at + (e * beat) / 2, hz(root), beat * 0.42, {
        gain: e % 2 ? 0.18 : 0.3,
      });
    for (const offset of [beat * 0.5, beat * 2.5])
      for (const note of triad)
        tr.mallet(at + offset, hz(note), { gain: 0.12, decay: 0.12 });
    for (let s = 0; s < 4; s++)
      tr.noise(at + s * beat + beat / 2, 0.08, {
        gain: 0.1,
        decay: 0.018,
        smooth: 0.1,
        seed: i * 10 + s + 1,
      });
  });
  // Nốt cao lặp lại nhẹ ở nửa sau mỗi ô để giữ nhịp chờ.
  ['E5', 'C5', 'G5', 'D5'].forEach((note, i) =>
    tr.mallet(i * bar + beat * 3.5, hz(note), { gain: 0.12, decay: 0.2 }),
  );
  return tr.normalize(0.6);
}

function tick() {
  const tr = new Track(0.12);
  tr.mallet(0, 1568, { gain: 0.6, decay: 0.025, length: 0.12 });
  tr.noise(0, 0.03, { gain: 0.25, decay: 0.006, smooth: 0.2, seed: 7 });
  return tr.normalize(0.8);
}

function join_() {
  const tr = new Track(0.35);
  tr.bubble(0, 380, 900, { gain: 0.6, seconds: 0.14 });
  tr.bubble(0.09, 560, 1250, { gain: 0.35, seconds: 0.12 });
  return tr.normalize(0.75);
}

function timeUp() {
  const tr = new Track(1.4);
  tr.mallet(0, hz('G4'), { gain: 0.5, decay: 0.25 });
  tr.mallet(0.16, hz('D4'), { gain: 0.5, decay: 0.3 });
  tr.bell(0.32, hz('G3'), { gain: 0.5, decay: 0.5, length: 1.05 });
  tr.bass(0.32, hz('G2'), 0.9, { gain: 0.3 });
  return tr.normalize(0.85);
}

function reveal() {
  const tr = new Track(1.1);
  ['C5', 'E5', 'G5'].forEach((n, i) =>
    tr.bell(i * 0.08, hz(n), { gain: 0.35, decay: 0.45, length: 0.9 }),
  );
  tr.pad(0, ['C4', 'G4'].map(hz), 0.9, { gain: 0.08 });
  return tr.normalize(0.8);
}

function leaderboard() {
  const tr = new Track(1.8);
  ['C4', 'E4', 'G4', 'C5', 'E5'].forEach((n, i) =>
    tr.mallet(i * 0.09, hz(n), { gain: 0.4, decay: 0.3 }),
  );
  ['C5', 'E5', 'G5'].forEach((n) =>
    tr.bell(0.5, hz(n), { gain: 0.25, decay: 0.6, length: 1.3 }),
  );
  tr.bass(0.5, hz('C3'), 1.1, { gain: 0.3 });
  return tr.normalize(0.85);
}

function end() {
  const tr = new Track(2.4);
  // Cadence IV – V – I của Fa trưởng, như câu kết của nhạc phòng chờ.
  tr.pad(0, ['Bb3', 'D4', 'F4'].map(hz), 0.5, { gain: 0.12 });
  tr.pad(0.45, ['C4', 'E4', 'G4'].map(hz), 0.5, { gain: 0.12 });
  tr.pad(0.9, ['F3', 'A3', 'C4', 'F4'].map(hz), 1.5, { gain: 0.14 });
  tr.mallet(0, hz('F5'), { gain: 0.3 });
  tr.mallet(0.45, hz('E5'), { gain: 0.3 });
  tr.bell(0.9, hz('F5'), { gain: 0.3, decay: 0.8, length: 1.5 });
  tr.bass(0.9, hz('F2'), 1.4, { gain: 0.3 });
  return tr.normalize(0.85);
}

function tap() {
  const tr = new Track(0.08);
  tr.mallet(0, 880, { gain: 0.5, decay: 0.018, length: 0.08 });
  tr.noise(0, 0.02, { gain: 0.15, decay: 0.004, smooth: 0.3, seed: 3 });
  return tr.normalize(0.7);
}

function correct() {
  const tr = new Track(0.7);
  tr.bell(0, hz('E5'), { gain: 0.4, decay: 0.25, length: 0.4 });
  tr.bell(0.11, hz('A5'), { gain: 0.45, decay: 0.4, length: 0.58 });
  return tr.normalize(0.75);
}

function wrong() {
  const tr = new Track(0.7);
  tr.mallet(0, hz('A3'), { gain: 0.45, decay: 0.18, length: 0.4 });
  tr.mallet(0.14, hz('F3'), { gain: 0.45, decay: 0.3, length: 0.55 });
  return tr.normalize(0.65);
}

/** Tên tệp, hàm tạo, bitrate Opus và MP3 (kbps). Nhạc lặp cần chất lượng cao hơn tiếng ngắn. */
const SOUNDS = [
  ['lobby', lobby, 40, 64],
  ['question', question, 40, 64],
  ['tick', tick, 32, 48],
  ['join', join_, 32, 48],
  ['time-up', timeUp, 32, 48],
  ['reveal', reveal, 32, 48],
  ['leaderboard', leaderboard, 32, 48],
  ['end', end, 32, 48],
  ['tap', tap, 32, 48],
  ['correct', correct, 32, 48],
  ['wrong', wrong, 32, 48],
];

function wav(samples) {
  const bytes = Buffer.alloc(44 + samples.length * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + samples.length * 2, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(RATE, 24);
  bytes.writeUInt32LE(RATE * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) =>
    bytes.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, v)) * 32767),
      44 + i * 2,
    ),
  );
  return bytes;
}

const temp = mkdtempSync(join(tmpdir(), 'aq-sounds-'));
let total = 0;
try {
  for (const [name, make, opusKbps, mp3Kbps] of SOUNDS) {
    const source = join(temp, `${name}.wav`);
    writeFileSync(source, wav(make().data));
    const ogg = join(OUT, `${name}.ogg`);
    const mp3 = join(OUT, `${name}.mp3`);
    const ffmpeg = (args) =>
      execFileSync('ffmpeg', [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        ...args,
      ]);
    ffmpeg([
      '-i',
      source,
      '-c:a',
      'libopus',
      '-b:a',
      `${opusKbps}k`,
      '-map_metadata',
      '-1',
      // Số hiệu luồng Ogg cố định và bỏ chữ ký phiên bản để chạy lại ra cùng tệp.
      '-fflags',
      '+bitexact',
      '-serial_offset',
      '1',
      ogg,
    ]);
    ffmpeg([
      '-i',
      source,
      '-ar',
      '44100',
      '-c:a',
      'libmp3lame',
      '-b:a',
      `${mp3Kbps}k`,
      '-map_metadata',
      '-1',
      '-fflags',
      '+bitexact',
      mp3,
    ]);
    const size = statSync(ogg).size + statSync(mp3).size;
    total += size;
    console.log(`${name}: ${(size / 1024).toFixed(1)} KB`);
  }
  console.log(`Tổng: ${(total / 1024).toFixed(1)} KB`);
  if (total > 1.5 * 1024 * 1024) {
    console.error('Vượt 1,5 MB: giảm bitrate hoặc độ dài nhạc.');
    process.exitCode = 1;
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
