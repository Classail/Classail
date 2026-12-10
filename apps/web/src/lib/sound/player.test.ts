import {
  SoundPlayer,
  type AudioContextLike,
  type BufferSourceLike,
  type GainNodeLike,
  type SoundEnv,
} from './player';

/** AudioContext giả: ghi lại tiếng đã start; `allowResume` false giả lập trình duyệt chặn tự phát. */
class FakeContext implements AudioContextLike {
  state = 'suspended';
  currentTime = 0;
  destination = {};
  started: Array<{ buffer: unknown; loop: boolean; when?: number }> = [];
  stopped: unknown[] = [];
  closed = false;
  constructor(private readonly env: FakeEnv) {}
  async resume() {
    if (this.env.allowResume) this.state = 'running';
  }
  async suspend() {
    this.state = 'suspended';
  }
  async close() {
    this.closed = true;
    this.state = 'closed';
  }
  createGain(): GainNodeLike {
    return {
      gain: {
        value: 1,
        setValueAtTime: () => undefined,
        linearRampToValueAtTime: () => undefined,
      },
      connect: () => undefined,
      disconnect: () => undefined,
    };
  }
  createBufferSource(): BufferSourceLike {
    const source: BufferSourceLike = {
      buffer: null,
      loop: false,
      connect: () => undefined,
      start: (when?: number) =>
        this.started.push({ buffer: source.buffer, loop: source.loop, when }),
      stop: () => this.stopped.push(source.buffer),
      disconnect: () => undefined,
    };
    return source;
  }
  /** "Giải mã" trả lại đường dẫn tệp đã tải để test biết tiếng nào được phát. */
  async decodeAudioData(data: ArrayBuffer) {
    return String.fromCharCode(...new Uint8Array(data));
  }
}

class FakeEnv implements SoundEnv {
  allowResume = true;
  hidden = false;
  reducedMotion = false;
  opus = true;
  clock = 0;
  store = new Map<string, string>();
  fetched: string[] = [];
  contexts: FakeContext[] = [];
  gesture: (() => void) | null = null;
  visibility: (() => void) | null = null;
  timers: Array<{ at: number; fn: () => void }> = [];

  supported = () => true;
  createContext() {
    const ctx = new FakeContext(this);
    this.contexts.push(ctx);
    return ctx;
  }
  async fetchSound(url: string) {
    this.fetched.push(url);
    return Uint8Array.from(url, (c) => c.charCodeAt(0)).buffer;
  }
  storage = {
    getItem: (key: string) => this.store.get(key) ?? null,
    setItem: (key: string, value: string) => void this.store.set(key, value),
  };
  isHidden = () => this.hidden;
  onVisibilityChange(listener: () => void) {
    this.visibility = listener;
    return () => (this.visibility = null);
  }
  onUserGesture(listener: () => void) {
    this.gesture = listener;
    return () => (this.gesture = null);
  }
  prefersReducedMotion = () => this.reducedMotion;
  canPlayOpus = () => this.opus;
  now = () => this.clock;
  setTimeout(fn: () => void, ms: number) {
    const timer = { at: this.clock + ms, fn };
    this.timers.push(timer);
    return timer;
  }
  clearTimeout(handle: unknown) {
    this.timers = this.timers.filter((timer) => timer !== handle);
  }
  /** Tiến đồng hồ giả và chạy các hẹn giờ tới hạn. */
  advance(ms: number) {
    this.clock += ms;
    const due = this.timers.filter((timer) => timer.at <= this.clock);
    this.timers = this.timers.filter((timer) => timer.at > this.clock);
    for (const timer of due) timer.fn();
  }
  get ctx() {
    return this.contexts[this.contexts.length - 1];
  }
}

/** Chờ các promise (resume, tải, giải mã) chạy xong. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function playedNames(env: FakeEnv) {
  return (env.ctx?.started ?? []).map((entry) =>
    String(entry.buffer).replace(/^\/sounds\/|\.(ogg|mp3)$/g, ''),
  );
}

describe('SoundPlayer: bật tắt và lưu theo máy', () => {
  it('màn chiếu mặc định bật, máy người học mặc định tắt', () => {
    const env = new FakeEnv();
    expect(new SoundPlayer('host', env).getState().enabled).toBe(true);
    expect(new SoundPlayer('player', env).getState().enabled).toBe(false);
  });

  it('hệ điều hành giảm chuyển động thì màn chiếu mặc định tắt', () => {
    const env = new FakeEnv();
    env.reducedMotion = true;
    expect(new SoundPlayer('host', env).getState().enabled).toBe(false);
  });

  it('lưu bật tắt và âm lượng vào localStorage, tải lại trang vẫn giữ', async () => {
    const env = new FakeEnv();
    const first = new SoundPlayer('player', env);
    const release = first.retain();
    await first.setEnabled(true);
    first.setVolume(0.35);
    release();
    expect(JSON.parse(env.store.get('aq-sound-player') ?? '{}')).toEqual({
      enabled: true,
      volume: 0.35,
    });
    const reloaded = new SoundPlayer('player', env).getState();
    expect(reloaded.enabled).toBe(true);
    expect(reloaded.volume).toBe(0.35);
  });

  it('localStorage hỏng thì dùng mặc định, âm lượng ngoài khoảng bị kẹp về 0..1', () => {
    const env = new FakeEnv();
    env.store.set('aq-sound-host', '{không phải json');
    expect(new SoundPlayer('host', env).getState().volume).toBe(0.7);
    env.store.set(
      'aq-sound-host',
      JSON.stringify({ enabled: true, volume: 7 }),
    );
    expect(new SoundPlayer('host', env).getState().volume).toBe(1);
  });

  it('tắt thì không phát gì và dừng nhạc lặp', async () => {
    const env = new FakeEnv();
    const player = new SoundPlayer('host', env);
    player.retain();
    player.preload(['join', 'lobby']);
    await settle();
    player.setLoop('lobby');
    await settle();
    expect(player.currentLoop).toBe('lobby');
    await player.setEnabled(false);
    expect(player.currentLoop).toBeNull();
    expect(player.play('join')).toBe(false);
    await settle();
    expect(playedNames(env)).toEqual(['lobby']);
  });

  it('máy người học đang tắt thì không tạo AudioContext, không tải tệp', async () => {
    const env = new FakeEnv();
    const player = new SoundPlayer('player', env);
    player.retain();
    player.preload(['tap', 'correct', 'wrong']);
    env.gesture?.();
    await settle();
    expect(env.contexts).toHaveLength(0);
    expect(env.fetched).toEqual([]);
    expect(player.play('tap')).toBe(false);
  });

  it('bật thì tải lười các tiếng đã đăng ký, ưu tiên .ogg, không đọc được Opus thì .mp3', async () => {
    const env = new FakeEnv();
    env.opus = false;
    const player = new SoundPlayer('player', env);
    player.retain();
    player.preload(['tap']);
    await player.setEnabled(true);
    await settle();
    expect(env.fetched).toEqual(['/sounds/tap.mp3']);
    player.play('tap');
    await settle();
    expect(playedNames(env)).toEqual(['tap']);
  });
});

describe('SoundPlayer: trình duyệt chặn tự phát', () => {
  it('chưa có thao tác thì báo blocked, không phát; thao tác đầu tiên mở khoá', async () => {
    const env = new FakeEnv();
    env.allowResume = false;
    const player = new SoundPlayer('host', env);
    player.retain();
    player.preload(['join']);
    await settle();
    expect(player.getState().blocked).toBe(true);
    expect(player.play('join')).toBe(false);

    env.allowResume = true;
    env.gesture?.();
    await settle();
    expect(player.getState().blocked).toBe(false);
    expect(player.play('join')).toBe(true);
    await settle();
    expect(playedNames(env)).toEqual(['join']);
  });

  it('nút "Bật âm thanh" gọi unlock, trình duyệt vẫn chặn thì không ném lỗi', async () => {
    const env = new FakeEnv();
    env.allowResume = false;
    const player = new SoundPlayer('host', env);
    player.retain();
    await expect(player.unlock()).resolves.toBeUndefined();
    expect(player.getState().blocked).toBe(true);
  });

  it('nhạc lặp đặt khi đang bị chặn thì bắt đầu ngay sau khi mở khoá', async () => {
    const env = new FakeEnv();
    env.allowResume = false;
    const player = new SoundPlayer('host', env);
    player.retain();
    player.setLoop('lobby');
    await settle();
    expect(player.currentLoop).toBeNull();
    env.allowResume = true;
    env.gesture?.();
    await settle();
    await settle();
    expect(player.currentLoop).toBe('lobby');
  });

  it('không có Web Audio thì im lặng, không ném lỗi', async () => {
    const env = new FakeEnv();
    env.createContext = () => null as unknown as FakeContext;
    env.supported = () => false;
    const player = new SoundPlayer('host', env);
    player.retain();
    await settle();
    expect(player.getState()).toMatchObject({
      supported: false,
      blocked: false,
    });
    expect(player.play('join')).toBe(false);
    player.setLoop('lobby');
    expect(player.currentLoop).toBeNull();
  });

  it('tải tệp lỗi thì không phát, không ném lỗi', async () => {
    const env = new FakeEnv();
    env.fetchSound = async () => {
      throw new Error('404');
    };
    const player = new SoundPlayer('host', env);
    player.retain();
    await settle();
    expect(player.play('join')).toBe(true);
    await settle();
    expect(env.ctx.started).toEqual([]);
  });
});

describe('SoundPlayer: tab ẩn', () => {
  it('tab ẩn thì không phát, tạm dừng AudioContext; hiện lại thì chạy tiếp', async () => {
    const env = new FakeEnv();
    const player = new SoundPlayer('host', env);
    player.retain();
    await settle();
    env.hidden = true;
    env.visibility?.();
    await settle();
    expect(env.ctx.state).toBe('suspended');
    expect(player.play('join')).toBe(false);
    expect(player.getState().blocked).toBe(false);

    env.hidden = false;
    env.visibility?.();
    await settle();
    expect(env.ctx.state).toBe('running');
    expect(player.play('join')).toBe(true);
  });
});

describe('SoundPlayer: gộp tiếng người vào phòng', () => {
  it('nhiều người vào liền: phát ngay một tiếng, các lần sau gộp thành một tiếng cuối cửa sổ', async () => {
    const env = new FakeEnv();
    const player = new SoundPlayer('host', env);
    player.retain();
    player.preload(['join']);
    await settle();

    expect(player.playCoalesced('join', 1500)).toBe(1);
    // Tiếng đã tải thì phát ngay; tiếng tới tay sau 400 ms bị bỏ (đã quá trễ).
    await settle();
    for (let i = 0; i < 9; i++) {
      env.advance(100);
      expect(player.playCoalesced('join', 1500)).toBe(0);
    }
    await settle();
    expect(playedNames(env)).toEqual(['join']);

    env.advance(600);
    await settle();
    expect(playedNames(env)).toEqual(['join', 'join']);
    expect(env.timers).toHaveLength(0);
  });

  it('người vào cách nhau lâu hơn cửa sổ gộp thì mỗi người một tiếng', async () => {
    const env = new FakeEnv();
    const player = new SoundPlayer('host', env);
    player.retain();
    await settle();
    expect(player.playCoalesced('join', 1500)).toBe(1);
    await settle();
    env.advance(2000);
    expect(player.playCoalesced('join', 1500)).toBe(1);
    await settle();
    expect(playedNames(env)).toEqual(['join', 'join']);
  });

  it('rời màn live thì huỷ tiếng gộp đang chờ và đóng AudioContext', async () => {
    const env = new FakeEnv();
    const player = new SoundPlayer('host', env);
    const release = player.retain();
    await settle();
    player.playCoalesced('join', 1500);
    env.advance(100);
    player.playCoalesced('join', 1500);
    expect(env.timers).toHaveLength(1);
    release();
    expect(env.timers).toHaveLength(0);
    expect(env.ctx.closed).toBe(true);
    expect(env.gesture).toBeNull();
  });
});

describe('SoundPlayer: tiếng tới trễ', () => {
  it('tệp tải xong sau hơn 400 ms thì bỏ tiếng đó, không phát muộn', async () => {
    const env = new FakeEnv();
    const player = new SoundPlayer('host', env);
    player.retain();
    await settle();
    let finish: () => void = () => undefined;
    const fetchSound = env.fetchSound.bind(env);
    env.fetchSound = (url) =>
      new Promise((resolve) => {
        finish = () => void fetchSound(url).then(resolve);
      });
    expect(player.play('reveal')).toBe(true);
    env.advance(1000);
    finish();
    await settle();
    expect(env.ctx.started).toEqual([]);
  });
});

describe('SoundPlayer: nhạc lặp', () => {
  it('đổi bài thì dừng bài cũ, phát bài mới ở chế độ lặp', async () => {
    const env = new FakeEnv();
    const player = new SoundPlayer('host', env);
    player.retain();
    await settle();
    player.setLoop('lobby');
    await settle();
    player.setLoop('question');
    await settle();
    expect(player.currentLoop).toBe('question');
    expect(env.ctx.started.map((entry) => entry.loop)).toEqual([true, true]);
    expect(env.ctx.stopped).toEqual(['/sounds/lobby.ogg']);
    player.setLoop(null);
    expect(player.currentLoop).toBeNull();
  });
});
