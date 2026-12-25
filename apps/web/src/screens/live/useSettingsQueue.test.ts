import { act, renderHook } from '@testing-library/react';
import type { LiveHostView, UpdateLiveRequest } from '@classail/contracts';
import { useSettingsQueue, withSettingsDraft } from './useSettingsQueue';

/** Máy chủ giả: mỗi lần lưu chờ tới khi test gọi `finish`. */
function setup() {
  const sent: UpdateLiveRequest[] = [];
  const pending: ((saved: boolean) => void)[] = [];
  const send = (patch: UpdateLiveRequest) => {
    sent.push(patch);
    return new Promise<boolean>((resolve) => pending.push(resolve));
  };
  const { result } = renderHook(() => useSettingsQueue(send));
  const finish = (saved = true) =>
    act(async () => {
      pending.shift()?.(saved);
      await new Promise((resolve) => setTimeout(resolve));
    });
  return { result, sent, finish };
}

it('hiện ngay giá trị mới, lưu lần lượt, xong lượt cuối mới bỏ bản nháp', async () => {
  const { result, sent, finish } = setup();
  await act(async () => {
    result.current.save({ speedScoring: true });
    result.current.save({ hideAvatars: true });
  });
  expect(result.current.draft).toEqual({
    speedScoring: true,
    hideAvatars: true,
  });
  expect(sent).toEqual([{ speedScoring: true }]);

  await finish();
  expect(sent).toEqual([{ speedScoring: true }, { hideAvatars: true }]);
  expect(result.current.draft.speedScoring).toBe(true);

  await finish();
  expect(result.current.draft).toEqual({});
});

it('settled chờ hết các lần lưu đang chạy', async () => {
  const { result, finish } = setup();
  const done = jest.fn();
  await act(async () => {
    result.current.save({ questionDuration: 60 });
    void result.current.settled().then(done);
  });
  expect(done).not.toHaveBeenCalled();
  await finish();
  expect(done).toHaveBeenCalledWith(true);
});

it('có lần lưu lỗi thì settled báo false để không bắt đầu phiên với cài đặt cũ; lượt sau tính lại từ đầu', async () => {
  const { result, finish } = setup();
  const done = jest.fn();
  await act(async () => {
    result.current.save({ questionDuration: 60 });
    result.current.save({ speedScoring: true });
    void result.current.settled().then(done);
  });
  await finish(false);
  await finish();
  expect(done).toHaveBeenCalledWith(false);
  expect(result.current.draft).toEqual({});
  expect(await result.current.settled()).toBe(true);

  await act(async () => {
    result.current.save({ questionDuration: 60 });
    void result.current.settled().then(done);
  });
  await finish();
  expect(done).toHaveBeenLastCalledWith(true);
});

it('chọn chủ đề cụ thể thì đổi màu ngay, chọn tự động thì chờ máy chủ', () => {
  const session = {
    theme: 'WINTER',
    themeChoice: 'AUTO',
    hideAvatars: false,
  } as LiveHostView;
  expect(withSettingsDraft(session, { themeChoice: 'TET' })).toMatchObject({
    theme: 'TET',
    themeChoice: 'TET',
  });
  expect(
    withSettingsDraft(
      { ...session, theme: 'TET', themeChoice: 'TET' },
      { themeChoice: 'AUTO', hideAvatars: true },
    ),
  ).toMatchObject({ theme: 'TET', themeChoice: 'AUTO', hideAvatars: true });
});
