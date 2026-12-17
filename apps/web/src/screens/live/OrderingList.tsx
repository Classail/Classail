'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { bLivePlayer } from '../../lib/i18n/messages/b-live-player';

/**
 * Danh sách câu Sắp xếp với nút Lên/Xuống cho từng mục, dùng bằng bàn phím và chạm trên điện thoại.
 * Dùng chung cho màn chơi live (LiveAnswerEditor) và màn Xem trước của trang soạn quiz (QuestionPreview).
 * `order` là vị trí trong `items` theo thứ tự đang hiện; `onChange` nhận thứ tự mới sau mỗi lần đổi chỗ.
 * `describedBy` trỏ tới đoạn hướng dẫn của màn gọi (nếu có).
 */
export function OrderingList({
  items,
  order,
  onChange,
  disabled = false,
  describedBy,
}: {
  items: string[];
  order: number[];
  onChange: (next: number[]) => void;
  disabled?: boolean;
  describedBy?: string;
}) {
  const t = useT(bLivePlayer);
  /** Câu báo vị trí mới sau khi đổi chỗ, cho trình đọc màn hình (focus vẫn ở nút vừa bấm). */
  const [note, setNote] = useState('');
  // Sau khi đổi chỗ, giữ focus trên mục vừa di chuyển; tới đầu hoặc cuối danh sách (nút cùng chiều bị khoá) thì
  // chuyển sang nút ngược chiều để người dùng bàn phím không mất focus.
  const list = useRef<HTMLOListElement>(null);
  const [moved, setMoved] = useState<{ item: number; dir: 'up' | 'down' }>();
  useEffect(() => {
    if (!moved) return;
    const find = (dir: 'up' | 'down') =>
      list.current?.querySelector<HTMLButtonElement>(
        `[data-move="${moved.item}-${dir}"]`,
      );
    const same = find(moved.dir);
    (same && !same.disabled
      ? same
      : find(moved.dir === 'up' ? 'down' : 'up')
    )?.focus();
  }, [order, moved]);
  const move = (position: number, dir: 'up' | 'down') => {
    const target = dir === 'up' ? position - 1 : position + 1;
    const next = [...order];
    [next[target], next[position]] = [next[position], next[target]];
    onChange(next);
    setMoved({ item: order[position], dir });
    setNote(
      t('answer.movedTo', {
        item: items[order[position]],
        position: target + 1,
        total: order.length,
      }),
    );
  };
  return (
    <>
      <p role="status" className="sr-only">
        {note}
      </p>
      <ol
        ref={list}
        aria-describedby={describedBy}
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          display: 'grid',
          gap: 12,
        }}
      >
        {order.map((item, position) => (
          <li
            key={item}
            className="card"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '8px 8px 8px 16px',
            }}
          >
            <span className="num" style={{ fontWeight: 700, minWidth: 24 }}>
              {position + 1}.
            </span>
            <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
              {items[item]}
            </span>
            <span style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
              <Button
                iconOnly
                variant="secondary"
                data-move={`${item}-up`}
                disabled={disabled || position === 0}
                aria-label={t('answer.moveUp', { item: items[item] })}
                onClick={() => move(position, 'up')}
              >
                ↑
              </Button>
              <Button
                iconOnly
                variant="secondary"
                data-move={`${item}-down`}
                disabled={disabled || position === order.length - 1}
                aria-label={t('answer.moveDown', { item: items[item] })}
                onClick={() => move(position, 'down')}
              >
                ↓
              </Button>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}
