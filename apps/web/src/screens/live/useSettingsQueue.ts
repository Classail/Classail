import { useCallback, useRef, useState } from 'react';
import {
  LIVE_THEME_AUTO,
  type LiveHostView,
  type UpdateLiveRequest,
} from '@classail/contracts';

/**
 * Lưu cài đặt sảnh chờ (RB-132) mà không khoá màn: giá trị mới hiện ngay từ `draft`, các lần lưu chạy lần lượt ở nền.
 * Trước đây mỗi lần gạt khoá cả cột cài đặt tới khi máy chủ trả lời nên mọi nút cùng mờ rồi sáng lại.
 *
 * `send` tự báo lỗi, không ném, trả về có lưu được không. Lưu xong lượt cuối (kể cả lỗi) thì bỏ `draft`, màn trở về giá trị máy chủ.
 */
export function useSettingsQueue(
  send: (patch: UpdateLiveRequest) => Promise<boolean>,
) {
  const [draft, setDraft] = useState<UpdateLiveRequest>({});
  /** Kết quả của các lần lưu đang chờ: false khi có một lần lỗi. Hết lần chờ thì tính lại từ đầu. */
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const waiting = useRef(0);
  const save = useCallback(
    (patch: UpdateLiveRequest) => {
      if (waiting.current === 0) queue.current = Promise.resolve(true);
      waiting.current += 1;
      setDraft((current) => ({ ...current, ...patch }));
      queue.current = queue.current
        .then(async (ok) => (await send(patch)) && ok)
        .finally(() => {
          waiting.current -= 1;
          if (waiting.current === 0) setDraft({});
        });
    },
    [send],
  );
  /**
   * Chờ các lần lưu đang chạy, để Bắt đầu phiên không vượt lên trước cài đặt vừa đổi. Trả về false khi có lần lưu lỗi:
   * lối chơi khoá khi phòng bắt đầu nên không được bắt đầu với cài đặt khác điều chủ phòng vừa chọn.
   */
  const settled = useCallback(
    async () => waiting.current === 0 || (await queue.current),
    [],
  );
  return { draft, save, settled };
}

/** Phiên như chủ phòng vừa chọn. Chủ đề tự động do máy chủ tính (RB-140) nên giữ chủ đề cũ tới khi có trả lời. */
export function withSettingsDraft(
  session: LiveHostView,
  draft: UpdateLiveRequest,
): LiveHostView {
  const { themeChoice } = draft;
  return {
    ...session,
    ...draft,
    theme:
      themeChoice && themeChoice !== LIVE_THEME_AUTO
        ? themeChoice
        : session.theme,
  };
}
