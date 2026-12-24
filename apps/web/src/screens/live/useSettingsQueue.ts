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
 * `send` tự báo lỗi, không ném. Lưu xong lượt cuối (kể cả lỗi) thì bỏ `draft`, màn trở về giá trị máy chủ.
 */
export function useSettingsQueue(
  send: (patch: UpdateLiveRequest) => Promise<void>,
) {
  const [draft, setDraft] = useState<UpdateLiveRequest>({});
  const queue = useRef<Promise<void>>(Promise.resolve());
  const waiting = useRef(0);
  const save = useCallback(
    (patch: UpdateLiveRequest) => {
      waiting.current += 1;
      setDraft((current) => ({ ...current, ...patch }));
      queue.current = queue.current
        .then(() => send(patch))
        .finally(() => {
          waiting.current -= 1;
          if (waiting.current === 0) setDraft({});
        });
    },
    [send],
  );
  /** Chờ các lần lưu đang chạy, để Bắt đầu phiên không vượt lên trước cài đặt vừa đổi. */
  const settled = useCallback(() => queue.current, []);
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
