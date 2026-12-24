import { act, renderHook } from '@testing-library/react';
import type { LiveHostView, UpdateLiveRequest } from '@classail/contracts';
import { useSettingsQueue, withSettingsDraft } from './useSettingsQueue';

/** Máy chủ giả: mỗi lần lưu chờ tới khi test gọi `finish`. */
function setup() {
  const sent: UpdateLiveRequest[] = [];
  const pending: (() => void)[] = [];
  const send = (patch: UpdateLiveRequest) => {
    sent.push(patch);
    return new Promise<void>((resolve) => pending.push(resolve));
  };
  const { result } = renderHook(() => useSettingsQueue(send));
  const finish = () =>
    act(async () => {
      pending.shift()?.();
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
  expect(done).toHaveBeenCalled();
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
