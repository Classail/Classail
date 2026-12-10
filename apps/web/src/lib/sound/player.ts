/**
 * Bộ phát âm thanh của quiz live (SCRUM-344). Âm thanh chỉ là báo hiệu: mọi thông tin vẫn hiện bằng chữ và hình,
 * tắt tiếng không mất gì.
 *
 * Quy tắc:
 * - Hai hồ sơ: `host` (màn chiếu, mặc định bật, có nhạc lặp) và `player` (máy người học, mặc định tắt để lớp không ồn,
 *   chỉ tiếng ngắn). Bật tắt và âm lượng lưu trong localStorage của từng máy, không lưu lên API.
 * - Chỉ phát khi AudioContext đang chạy. Trình duyệt chặn tự phát (chưa có thao tác nào) thì `blocked` bật lên để màn
 *   hình hiện nút "Bật âm thanh"; thao tác đầu tiên trên trang (bấm, gõ phím) tự mở khoá. Không báo lỗi.
 * - Tab bị ẩn thì tạm dừng hẳn (dừng cả nhạc lặp) và bỏ qua mọi tiếng; hiện lại thì nhạc lặp phát lại từ đầu.
 * - Tải lười: chỉ tải tệp khi màn live gọi `preload` và âm thanh đang bật. Tệp tĩnh ở `/sounds/` (CDN của Vercel),
 *   `.ogg` (Opus) nếu trình duyệt đọc được, không thì `.mp3`.
 * - `playCoalesced` gộp tiếng lặp lại dồn dập (nhiều người vào phòng liền): phát ngay lần đầu, các lần sau trong cửa sổ
 *   gộp thành đúng một tiếng ở cuối cửa sổ.
 * - Hệ điều hành bật giảm chuyển động (prefers-reduced-motion) thì màn chiếu mặc định tắt; người dùng vẫn bật lại được.
 * - Thiếu Web Audio (trình duyệt cũ, môi trường test) hay tải tệp lỗi thì im lặng, không ném lỗi ra màn hình.
 */

export type SoundName =
  | 'lobby'
  | 'question'
  | 'tick'
  | 'join'
  | 'time-up'
  | 'reveal'
  | 'leaderboard'
  | 'end'
  | 'tap'
  | 'correct'
  | 'wrong';

/** Nhạc phát lặp (chỉ màn chiếu). */
export type LoopName = Extract<SoundName, 'lobby' | 'question'>;

export type SoundProfile = 'host' | 'player';

export interface SoundSettings {
  enabled: boolean;
  /** 0..1 */
  volume: number;
}

export interface SoundState extends SoundSettings {
  /** Trình duyệt có Web Audio. */
  supported: boolean;
  /** Đang bật nhưng trình duyệt chưa cho phát (chưa có thao tác của người dùng). */
  blocked: boolean;
}

/** Âm lượng riêng từng tiếng so với âm lượng chung: nhạc nền nhỏ để giảng viên vẫn nói được. */
const LEVEL: Record<SoundName, number> = {
  lobby: 0.45,
  question: 0.4,
  tick: 0.8,
  join: 0.7,
  'time-up': 0.9,
  reveal: 0.85,
  leaderboard: 0.9,
  end: 0.9,
  tap: 0.6,
  correct: 0.8,
  wrong: 0.7,
};

const STORAGE_KEY = (profile: SoundProfile) => `aq-sound-${profile}`;
const LOOP_FADE = 0.4;

/** Phần Web Audio bộ phát dùng; test thay bằng bản giả. */
export interface AudioContextLike {
  readonly state: string;
  readonly currentTime: number;
  readonly destination: unknown;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
  createGain(): GainNodeLike;
  createBufferSource(): BufferSourceLike;
  decodeAudioData(data: ArrayBuffer): Promise<unknown>;
}

export interface GainNodeLike {
  gain: {
    value: number;
    setValueAtTime(value: number, time: number): unknown;
    linearRampToValueAtTime(value: number, time: number): unknown;
  };
  connect(target: unknown): unknown;
  disconnect(): void;
}

export interface BufferSourceLike {
  buffer: unknown;
  loop: boolean;
  /** Gọi khi phát xong (nút thật có; bản giả trong test không cần). */
  onended?: (() => void) | null;
  connect(target: unknown): unknown;
  start(when?: number): void;
  stop(when?: number): void;
  disconnect(): void;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SoundEnv {
  /** Trình duyệt có Web Audio. */
  supported(): boolean;
  createContext(): AudioContextLike | null;
  fetchSound(url: string): Promise<ArrayBuffer>;
  storage: StorageLike | null;
  isHidden(): boolean;
  /** Đăng ký nghe đổi trạng thái ẩn hiện của tab; trả hàm huỷ. */
  onVisibilityChange(listener: () => void): () => void;
  /** Đăng ký nghe thao tác đầu tiên của người dùng (bấm, chạm, gõ phím); trả hàm huỷ. */
  onUserGesture(listener: () => void): () => void;
  prefersReducedMotion(): boolean;
  canPlayOpus(): boolean;
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** Môi trường trình duyệt thật. Không có window (máy chủ) thì mọi thứ thành không làm gì. */
export function browserEnv(): SoundEnv {
  const hasWindow = typeof window !== 'undefined';
  const audioContextClass = () =>
    hasWindow
      ? (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext)
      : undefined;
  return {
    supported: () => !!audioContextClass(),
    createContext() {
      const Ctor = audioContextClass();
      if (!Ctor) return null;
      try {
        return new Ctor() as unknown as AudioContextLike;
      } catch {
        // Máy không có thiết bị âm thanh, hoặc trình duyệt giới hạn số AudioContext.
        return null;
      }
    },
    async fetchSound(url) {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.arrayBuffer();
    },
    storage: (() => {
      try {
        return hasWindow ? window.localStorage : null;
      } catch {
        return null;
      }
    })(),
    isHidden: () => typeof document !== 'undefined' && document.hidden,
    onVisibilityChange(listener) {
      if (typeof document === 'undefined') return () => undefined;
      document.addEventListener('visibilitychange', listener);
      return () => document.removeEventListener('visibilitychange', listener);
    },
    onUserGesture(listener) {
      if (!hasWindow) return () => undefined;
      const events = ['pointerdown', 'keydown', 'touchend'] as const;
      for (const name of events)
        window.addEventListener(name, listener, { capture: true });
      return () => {
        for (const name of events)
          window.removeEventListener(name, listener, { capture: true });
      };
    },
    prefersReducedMotion: () =>
      hasWindow &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    canPlayOpus() {
      if (typeof document === 'undefined') return false;
      try {
        return (
          document
            .createElement('audio')
            .canPlayType('audio/ogg; codecs="opus"') !== ''
        );
      } catch {
        return false;
      }
    },
    now: () => (typeof performance === 'undefined' ? 0 : performance.now()),
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (handle) =>
      clearTimeout(handle as ReturnType<typeof setTimeout>),
  };
}

function defaults(profile: SoundProfile, env: SoundEnv): SoundSettings {
  if (profile === 'player') return { enabled: false, volume: 0.8 };
  return { enabled: !env.prefersReducedMotion(), volume: 0.7 };
}

function clampVolume(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : fallback;
}

export class SoundPlayer {
  private settings: SoundSettings;
  private snapshot: SoundState;
  private readonly listeners = new Set<() => void>();
  private ctx: AudioContextLike | null = null;
  private master: GainNodeLike | null = null;
  /** Các tiếng màn live đã xin tải trước; tải thật khi có AudioContext. */
  private readonly wanted = new Set<SoundName>();
  private readonly decoded = new Map<SoundName, Promise<unknown>>();
  private wantedLoop: LoopName | null = null;
  private loop: {
    name: LoopName;
    source: BufferSourceLike;
    gain: GainNodeLike;
  } | null = null;
  private loopStarting: LoopName | null = null;
  private readonly coalesce = new Map<
    SoundName,
    { last: number; timer: unknown }
  >();
  private cleanups: Array<() => void> = [];
  private users = 0;

  constructor(
    readonly profile: SoundProfile,
    private readonly env: SoundEnv = browserEnv(),
  ) {
    this.settings = this.load();
    this.snapshot = this.makeSnapshot();
  }

  // ---- trạng thái cho React (useSyncExternalStore) ----

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = (): SoundState => this.snapshot;

  private makeSnapshot(): SoundState {
    return {
      ...this.settings,
      supported: this.env.supported(),
      blocked:
        this.settings.enabled &&
        this.ctx !== null &&
        this.ctx.state !== 'running' &&
        !this.env.isHidden(),
    };
  }

  private emit() {
    const next = this.makeSnapshot();
    const prev = this.snapshot;
    if (
      prev.enabled === next.enabled &&
      prev.volume === next.volume &&
      prev.blocked === next.blocked &&
      prev.supported === next.supported
    )
      return;
    this.snapshot = next;
    for (const listener of this.listeners) listener();
  }

  // ---- vòng đời: màn live giữ bộ phát khi đang mở ----

  /**
   * Màn live bắt đầu dùng bộ phát. Lần đầu: nghe thao tác người dùng và ẩn hiện tab, tạo AudioContext nếu đang bật
   * (trình duyệt có thể để ở trạng thái chờ tới khi có thao tác). Trả hàm nhả; nhả hết thì đóng AudioContext.
   */
  retain(): () => void {
    this.users++;
    if (this.users === 1) {
      this.cleanups.push(
        this.env.onUserGesture(() => void this.unlock()),
        this.env.onVisibilityChange(() => void this.onVisibility()),
      );
      if (this.settings.enabled) void this.unlock();
    }
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.users--;
      if (this.users === 0) this.shutdown();
    };
  }

  private shutdown() {
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups = [];
    for (const entry of this.coalesce.values())
      this.env.clearTimeout(entry.timer);
    this.coalesce.clear();
    this.wantedLoop = null;
    this.stopLoop(false);
    this.decoded.clear();
    this.wanted.clear();
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    if (ctx) void ctx.close().catch(() => undefined);
    this.emit();
  }

  // ---- cài đặt ----

  private load(): SoundSettings {
    const fallback = defaults(this.profile, this.env);
    try {
      const text = this.env.storage?.getItem(STORAGE_KEY(this.profile));
      if (!text) return fallback;
      const parsed = JSON.parse(text) as Partial<SoundSettings>;
      return {
        enabled:
          typeof parsed.enabled === 'boolean'
            ? parsed.enabled
            : fallback.enabled,
        volume: clampVolume(parsed.volume, fallback.volume),
      };
    } catch {
      return fallback;
    }
  }

  private save() {
    try {
      this.env.storage?.setItem(
        STORAGE_KEY(this.profile),
        JSON.stringify(this.settings),
      );
    } catch {
      // Trình duyệt chặn localStorage (chế độ riêng tư): vẫn dùng được trong phiên này.
    }
  }

  /** Bật hoặc tắt. Gọi từ thao tác của người dùng (bấm nút) nên bật là mở khoá luôn. */
  setEnabled(enabled: boolean): Promise<void> {
    this.settings = { ...this.settings, enabled };
    this.save();
    if (!enabled) {
      this.stopLoop(true);
      this.emit();
      return Promise.resolve();
    }
    this.emit();
    return this.unlock();
  }

  setVolume(volume: number) {
    this.settings = {
      ...this.settings,
      volume: clampVolume(volume, this.settings.volume),
    };
    this.save();
    if (this.master && this.ctx)
      this.master.gain.setValueAtTime(
        this.settings.volume,
        this.ctx.currentTime,
      );
    this.emit();
  }

  // ---- mở khoá, ẩn hiện ----

  /**
   * Tạo hoặc đánh thức AudioContext. Gọi khi có thao tác của người dùng; trình duyệt vẫn chặn thì `blocked` giữ
   * nguyên, không ném lỗi.
   */
  async unlock(): Promise<void> {
    if (!this.settings.enabled || this.users === 0) return;
    if (!this.ctx) {
      const ctx = this.env.createContext();
      if (!ctx) {
        this.emit();
        return;
      }
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.settings.volume;
      this.master.connect(ctx.destination);
      for (const name of this.wanted) void this.buffer(name);
    }
    if (this.ctx.state !== 'running' && !this.env.isHidden()) {
      try {
        await this.ctx.resume();
      } catch {
        // Bị chặn tự phát: giữ trạng thái chờ, màn hình hiện nút "Bật âm thanh".
      }
    }
    this.emit();
    this.syncLoop();
  }

  private async onVisibility() {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      if (this.env.isHidden()) await ctx.suspend();
      else if (this.settings.enabled) await ctx.resume();
    } catch {
      // Bỏ qua: lần thao tác sau sẽ thử lại.
    }
    this.emit();
    this.syncLoop();
  }

  private canPlay(): boolean {
    return (
      this.settings.enabled &&
      this.ctx !== null &&
      this.master !== null &&
      this.ctx.state === 'running' &&
      !this.env.isHidden()
    );
  }

  // ---- tải tệp ----

  private url(name: SoundName, ext: 'ogg' | 'mp3') {
    return `/sounds/${name}.${ext}`;
  }

  /** Tải trước các tiếng màn live cần. Chỉ tải khi đang bật; bật sau thì `unlock` tải tiếp danh sách đã đăng ký. */
  preload(names: readonly SoundName[]) {
    for (const name of names) {
      this.wanted.add(name);
      if (this.ctx && this.settings.enabled) void this.buffer(name);
    }
  }

  private fetchRaw(name: SoundName): Promise<ArrayBuffer | null> {
    const first: 'ogg' | 'mp3' = this.env.canPlayOpus() ? 'ogg' : 'mp3';
    return this.env
      .fetchSound(this.url(name, first))
      .catch(() =>
        first === 'ogg' ? this.env.fetchSound(this.url(name, 'mp3')) : null,
      )
      .catch(() => null);
  }

  /** Bộ đệm đã giải mã của một tiếng; null khi không tải hoặc không giải mã được. */
  private buffer(name: SoundName): Promise<unknown> {
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve(null);
    const cached = this.decoded.get(name);
    if (cached) return cached;
    const task = this.fetchRaw(name)
      .then(async (data) => {
        if (!data) return null;
        try {
          // decodeAudioData làm hỏng ArrayBuffer đã truyền vào: giải mã một bản sao.
          return await ctx.decodeAudioData(data.slice(0));
        } catch {
          // Không đọc được Opus dù canPlayType báo được: thử MP3.
          const mp3 = await this.env
            .fetchSound(this.url(name, 'mp3'))
            .catch(() => null);
          return mp3 ? await ctx.decodeAudioData(mp3).catch(() => null) : null;
        }
      })
      .catch(() => null);
    this.decoded.set(name, task);
    return task;
  }

  // ---- phát ----

  /**
   * Phát một tiếng ngắn. Bỏ qua (trả false) khi đang tắt, bị chặn, tab ẩn hoặc tệp chưa tải xong trong 400 ms:
   * tiếng tới trễ còn gây rối hơn không có.
   */
  play(name: SoundName, options: { delay?: number } = {}): boolean {
    if (!this.canPlay()) return false;
    const requestedAt = this.env.now();
    void this.buffer(name).then((buffer) => {
      if (!buffer || !this.canPlay() || !this.ctx || !this.master) return;
      if (this.env.now() - requestedAt > 400 + (options.delay ?? 0) * 1000)
        return;
      try {
        const source = this.ctx.createBufferSource();
        const gain = this.ctx.createGain();
        source.buffer = buffer;
        gain.gain.value = LEVEL[name];
        source.connect(gain);
        gain.connect(this.master);
        // Phát xong thì tháo khỏi đồ thị âm thanh để không giữ nút tới khi dọn rác.
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
        };
        source.start(this.ctx.currentTime + (options.delay ?? 0));
      } catch {
        // Thiết bị âm thanh mất giữa chừng: bỏ qua tiếng này.
      }
    });
    return true;
  }

  /**
   * Gộp tiếng: lần đầu phát ngay; các lần gọi tiếp trong `windowMs` không phát dồn mà gộp thành một tiếng ở cuối
   * cửa sổ. Trả số tiếng đã phát hoặc hẹn phát ngay bây giờ (0 hoặc 1).
   */
  playCoalesced(name: SoundName, windowMs = 1500): number {
    const now = this.env.now();
    const entry = this.coalesce.get(name);
    if (!entry || now - entry.last >= windowMs) {
      this.coalesce.set(name, { last: now, timer: null });
      this.play(name);
      return 1;
    }
    if (entry.timer === null) {
      entry.timer = this.env.setTimeout(
        () => {
          entry.timer = null;
          entry.last = this.env.now();
          this.play(name);
        },
        Math.max(0, entry.last + windowMs - now),
      );
    }
    return 0;
  }

  /** Đặt nhạc lặp đang cần (null: không nhạc). Đổi bài thì giảm dần bài cũ rồi tăng dần bài mới. */
  setLoop(name: LoopName | null) {
    this.wantedLoop = name;
    this.syncLoop();
  }

  private syncLoop() {
    const wanted = this.canPlay() ? this.wantedLoop : null;
    if (this.loop?.name === wanted && wanted !== null) return;
    if (this.loop && this.loop.name !== wanted) this.stopLoop(true);
    if (!wanted || this.loopStarting === wanted) return;
    this.loopStarting = wanted;
    void this.buffer(wanted).then((buffer) => {
      if (this.loopStarting === wanted) this.loopStarting = null;
      const ctx = this.ctx;
      if (
        !buffer ||
        !ctx ||
        !this.master ||
        this.wantedLoop !== wanted ||
        !this.canPlay() ||
        this.loop
      )
        return;
      try {
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        source.loop = true;
        gain.gain.setValueAtTime(0, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(
          LEVEL[wanted],
          ctx.currentTime + LOOP_FADE,
        );
        source.connect(gain);
        gain.connect(this.master);
        source.start(ctx.currentTime);
        this.loop = { name: wanted, source, gain };
      } catch {
        // Bỏ qua: lần đổi trạng thái sau thử lại.
      }
    });
  }

  private stopLoop(fade: boolean) {
    const loop = this.loop;
    this.loop = null;
    this.loopStarting = null;
    if (!loop) return;
    const ctx = this.ctx;
    try {
      if (fade && ctx && ctx.state === 'running') {
        loop.gain.gain.setValueAtTime(loop.gain.gain.value, ctx.currentTime);
        loop.gain.gain.linearRampToValueAtTime(0, ctx.currentTime + LOOP_FADE);
        loop.source.stop(ctx.currentTime + LOOP_FADE);
      } else loop.source.stop();
    } catch {
      // Nguồn đã dừng.
    }
  }

  /** Nhạc lặp đang phát (để test và gỡ lỗi). */
  get currentLoop(): LoopName | null {
    return this.loop?.name ?? null;
  }
}

const players = new Map<SoundProfile, SoundPlayer>();

/** Bộ phát dùng chung của một hồ sơ trên trang, để mọi nút và màn cùng hồ sơ thấy cùng trạng thái. */
export function getSoundPlayer(profile: SoundProfile): SoundPlayer {
  let player = players.get(profile);
  if (!player) {
    player = new SoundPlayer(profile);
    players.set(profile, player);
  }
  return player;
}
