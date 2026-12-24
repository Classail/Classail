'use client';

import { Info } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button as AriaButton } from 'react-aria-components/Button';
import { Tooltip, TooltipTrigger } from 'react-aria-components/Tooltip';
import { useT } from '@classail/web-core/i18n';
import { aUi } from '@classail/web-core/i18n/messages/a-ui';
import { Ic } from './Ic';

/**
 * Nút icon info mở lời giải thích ngắn. Rê chuột và focus bằng bàn phím do React Aria lo (Esc đóng); màn cảm ứng không
 * có rê chuột nên chạm vào nút để mở, chạm lại hay chạm ra ngoài để đóng. Đặt cạnh nhãn, không đặt trong `<label>`.
 * Chỉ dùng cho phần giải thích thêm: lỗi và điều bắt buộc phải biết thì vẫn hiện thẳng trên màn.
 */
export function InfoTip({
  label,
  children,
}: {
  /** Tên của phần được giải thích, đọc thành "Giải thích: …". */
  label: string;
  children: React.ReactNode;
}) {
  const t = useT(aUi);
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () =>
      document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open]);

  return (
    <TooltipTrigger
      delay={150}
      closeDelay={150}
      isOpen={open}
      onOpenChange={setOpen}
      shouldCloseOnPress={false}
    >
      <AriaButton
        ref={ref}
        aria-label={t('layout.explain', { label })}
        className="info-tip"
        onPress={(event) =>
          setOpen((shown) => (event.pointerType === 'touch' ? !shown : true))
        }
      >
        <Ic i={Info} size={16} />
      </AriaButton>
      {/* Phòng Live đổi bộ màu theo `data-live-theme`: gắn vào khung đó để chú thích theo màu của chủ đề. */}
      <Tooltip
        className="tip"
        placement="top"
        offset={6}
        UNSTABLE_portalContainer={
          ref.current?.closest<HTMLElement>('[data-live-theme]') ?? undefined
        }
      >
        {children}
      </Tooltip>
    </TooltipTrigger>
  );
}
