import { act, renderHook } from '@testing-library/react';
import type { SoundPlayer } from '@/lib/sound/player';
import { TICK_SECONDS, useHostLiveSounds } from './liveSounds';

type View = Parameters<typeof useHostLiveSounds>[1];

function fakePlayer() {
  return {
    play: jest.fn(),
    playCoalesced: jest.fn(),
    setLoop: jest.fn(),
  };
}

const base: View = {
  status: 'WAITING',
  advanceMode: 'TEACHER',
  currentIndex: null,
  questionEndsAt: null,
  clockOffset: 0,
  peopleCount: 0,
  resultsIndex: null,
  boardShown: false,
};

function setup(initial: View) {
  const player = fakePlayer();
  const hook = renderHook(
    (view: View) => useHostLiveSounds(player as unknown as SoundPlayer, view),
    { initialProps: initial },
  );
  return { player, ...hook };
}

describe('useHostLiveSounds', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('phòng chờ phát nhạc lobby, có người vào thì tiếng join (bộ phát gộp), lần đọc đầu không phát', () => {
    const { player, rerender } = setup({ ...base, peopleCount: 3 });
    expect(player.setLoop).toHaveBeenLastCalledWith('lobby');
    expect(player.playCoalesced).not.toHaveBeenCalled();
    rerender({ ...base, peopleCount: 5 });
    expect(player.playCoalesced).toHaveBeenCalledWith('join');
    rerender({ ...base, peopleCount: 4 });
    expect(player.playCoalesced).toHaveBeenCalledTimes(1);
  });

  it('giáo viên chuyển câu: tích tắc 5 giây cuối, hết giờ tắt nhạc và phát time-up rồi reveal', () => {
    const endsAt = new Date(Date.now() + 8000).toISOString();
    const offset = Date.now() - performance.now();
    const running: View = {
      ...base,
      status: 'RUNNING',
      currentIndex: 0,
      questionEndsAt: endsAt,
      clockOffset: offset,
      peopleCount: 2,
    };
    const { player, rerender } = setup(running);
    expect(player.setLoop).toHaveBeenLastCalledWith('question');

    act(() => jest.advanceTimersByTime(2900));
    expect(player.play).not.toHaveBeenCalledWith('tick');
    act(() => jest.advanceTimersByTime(5200));
    const ticks = player.play.mock.calls.filter(([name]) => name === 'tick');
    expect(ticks).toHaveLength(5);
    expect(player.play).toHaveBeenCalledWith('time-up');
    expect(player.setLoop).toHaveBeenLastCalledWith(null);

    rerender({ ...running, resultsIndex: 0 });
    expect(player.play).toHaveBeenCalledWith('reveal', { delay: 0.6 });
    rerender({ ...running, resultsIndex: 0, peopleCount: 3 });
    expect(
      player.play.mock.calls.filter(([name]) => name === 'reveal'),
    ).toHaveLength(1);
  });

  it('đồng hồ lệch sau hạn (refresh đặt lại clockOffset 50 ms sau hết giờ): vẫn một tiếng time-up rồi reveal', () => {
    // Hạn không rơi đúng nhịp 200 ms của bộ đếm để lần đọc sau hạn chưa kịp xảy ra khi màn vẽ lại.
    const endsAt = new Date(Date.now() + 8050).toISOString();
    const offset = Date.now() - performance.now();
    const running: View = {
      ...base,
      status: 'RUNNING',
      currentIndex: 3,
      questionEndsAt: endsAt,
      clockOffset: offset,
      peopleCount: 2,
    };
    const { player, rerender } = setup(running);
    act(() => jest.advanceTimersByTime(8100));
    expect(player.play).not.toHaveBeenCalledWith('time-up');
    rerender({ ...running, clockOffset: offset + 7 });
    act(() => jest.advanceTimersByTime(400));
    expect(
      player.play.mock.calls.filter(([name]) => name === 'time-up'),
    ).toHaveLength(1);
    expect(player.setLoop).toHaveBeenLastCalledWith(null);

    rerender({ ...running, clockOffset: offset + 11 });
    act(() => jest.advanceTimersByTime(400));
    expect(
      player.play.mock.calls.filter(([name]) => name === 'time-up'),
    ).toHaveLength(1);

    rerender({ ...running, clockOffset: offset + 11, resultsIndex: 3 });
    expect(player.play).toHaveBeenCalledWith('reveal', { delay: 0.6 });
  });

  it('đúng 5 tiếng tích tắc ở 5 giây cuối dù clockOffset đổi giữa các nhịp', () => {
    const endsAt = new Date(Date.now() + 8000).toISOString();
    const offset = Date.now() - performance.now();
    const running: View = {
      ...base,
      status: 'RUNNING',
      currentIndex: 0,
      questionEndsAt: endsAt,
      clockOffset: offset,
    };
    const { player, rerender } = setup(running);
    act(() => jest.advanceTimersByTime(2950));
    // Mỗi giây máy chủ báo đồng hồ lệch thêm 100 ms: hạn gần lại, lần vẽ lại rơi giữa hai nhịp đếm.
    for (let drift = 1; drift <= 5; drift++) {
      rerender({ ...running, clockOffset: offset + drift * 100 });
      act(() => jest.advanceTimersByTime(1000));
    }
    act(() => jest.advanceTimersByTime(1000));
    const ticks = player.play.mock.calls.filter(([name]) => name === 'tick');
    expect(ticks).toHaveLength(TICK_SECONDS);
    expect(
      player.play.mock.calls.filter(([name]) => name === 'time-up'),
    ).toHaveLength(1);
  });

  it('mở màn khi câu đã khoá (tải lại trang) thì không phát reveal', () => {
    const { player } = setup({
      ...base,
      status: 'RUNNING',
      currentIndex: 2,
      questionEndsAt: new Date(Date.now() - 1000).toISOString(),
      clockOffset: Date.now() - performance.now(),
      resultsIndex: 2,
    });
    expect(player.play).not.toHaveBeenCalled();
    expect(player.setLoop).toHaveBeenLastCalledWith(null);
  });

  it('tự chuyển câu: chỉ có nhạc, không tích tắc', () => {
    const { player } = setup({
      ...base,
      status: 'RUNNING',
      advanceMode: 'AUTO',
      questionEndsAt: new Date(Date.now() + 3000).toISOString(),
    });
    act(() => jest.advanceTimersByTime(4000));
    expect(player.setLoop).toHaveBeenLastCalledWith('question');
    expect(player.play).not.toHaveBeenCalled();
  });

  it('kết thúc lúc màn đang mở: tiếng end rồi leaderboard khi bảng hiện; mở lại phiên đã kết thúc thì im', () => {
    const { player, rerender } = setup({ ...base, status: 'RUNNING' });
    rerender({ ...base, status: 'ENDED' });
    expect(player.play).toHaveBeenCalledWith('end');
    expect(player.setLoop).toHaveBeenLastCalledWith(null);
    rerender({ ...base, status: 'ENDED', boardShown: true });
    expect(player.play).toHaveBeenCalledWith('leaderboard', { delay: 1.2 });

    const reopened = setup({ ...base, status: 'ENDED', boardShown: true });
    expect(reopened.player.play).not.toHaveBeenCalled();
  });

  it('rời màn thì tắt nhạc lặp', () => {
    const { player, unmount } = setup(base);
    unmount();
    expect(player.setLoop).toHaveBeenLastCalledWith(null);
  });
});
