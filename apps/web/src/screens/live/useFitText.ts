'use client';

import { useEffect, useLayoutEffect, type RefObject } from 'react';

// Máy chủ (SSR) không có layout: dùng useEffect để React không cảnh báo, trình duyệt đo trước khi vẽ.
const useBrowserLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Cỡ chữ nguyên lớn nhất trong [min, max] mà `fits` trả true. `fits` phải đơn điệu: vừa ở một cỡ thì vừa ở mọi cỡ
 * nhỏ hơn. Không cỡ nào vừa thì trả `min`.
 */
export function largestFittingSize(
  min: number,
  max: number,
  fits: (size: number) => boolean,
): number {
  if (max <= min || fits(max)) return max;
  if (!fits(min)) return min;
  let low = min;
  let high = max;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}

const TEXT = '[data-fit]';
const BOX = '[data-fit-box]';
const SCROLL = '[data-fit-scroll]';

/** Hộp giới hạn chiều cao của một khối chữ: tổ tiên gần nhất có `data-fit-box`, không có thì chính nó. */
const boxOf = (text: HTMLElement) => text.closest<HTMLElement>(BOX) ?? text;

/** Dải mờ ở đáy hộp còn tràn dài tối đa ngần này px (khoảng một dòng chữ 20px). */
const FADE = 26;

/** Nội dung cao hơn hộp quá 1px (sai số làm tròn của trình duyệt) mới tính là tràn. */
const overflows = (box: HTMLElement) => box.scrollHeight > box.clientHeight + 1;

/**
 * Co chữ cho vừa hộp trên màn chiếu của chủ phiên, nơi cả phòng nhìn một màn và không ai cuộn được.
 *
 * Mọi phần tử `data-fit` trong `ref` dùng chung một cỡ chữ: cỡ lớn nhất, không quá cỡ khai báo trong CSS và không
 * dưới `min`, sao cho không hộp nào (`data-fit-box`, mặc định là chính phần tử) có nội dung cao hơn nó. Giữ nguyên
 * tỷ lệ cao dòng của CSS. Tới `min` mà vẫn tràn thì hộp đó được gắn `data-fit-overflow` để CSS của nơi dùng cho cuộn
 * và làm mờ đáy hộp; biến `--fit-fade` là số px chữ còn khuất bên dưới (tối đa 26), cập nhật khi cuộn, để tràn vài
 * px chỉ mờ vài px và cuộn tới cuối thì hết mờ. Đo lại khi `deps` đổi (khi đó hộp cuộn về đầu), khi khung đổi kích
 * thước và khi phông chữ tải xong. Phần tử `data-fit-scroll` (chữ dưới ảnh của lựa chọn, vốn đã ở cỡ nhỏ nhất) không
 * co chữ, chỉ nhận dấu tràn và dải mờ khi cao quá khung. `min` là `null` thì không làm gì và gỡ mọi thứ lượt trước đã đặt.
 */
export function useFitText(
  ref: RefObject<HTMLElement | null>,
  min: number | null,
  deps: readonly unknown[],
) {
  useBrowserLayoutEffect(() => {
    const root = ref.current;
    if (!root || min === null) return;
    let frame = 0;
    const sized = new Set<HTMLElement>();
    // Hộp đang mang dấu tràn, kèm hàm cập nhật dải mờ đang nghe sự kiện cuộn của nó.
    const marked = new Map<HTMLElement, () => void>();
    // Trả phần tử về đúng cỡ chữ của CSS: React không quản lý các thuộc tính này nên phải tự gỡ.
    const clear = () => {
      for (const text of sized) {
        text.style.fontSize = '';
        text.style.lineHeight = '';
      }
      sized.clear();
      for (const [box, fade] of marked) {
        box.removeEventListener('scroll', fade);
        box.style.removeProperty('--fit-fade');
        delete box.dataset.fitOverflow;
      }
      marked.clear();
    };
    /** Đặt cho mọi khối chữ cỡ lớn nhất mà không hộp nào tràn. */
    const shrink = (
      texts: HTMLElement[],
      boxes: HTMLElement[],
      smallest: number,
    ) => {
      const first = texts[0];
      if (!first) return;
      const style = getComputedStyle(first);
      const declared = Math.round(parseFloat(style.fontSize));
      if (!Number.isFinite(declared) || declared <= 0) return;
      const leading = parseFloat(style.lineHeight) / declared;
      const ratio = Number.isFinite(leading) && leading > 0 ? leading : 1.3;
      const apply = (size: number) => {
        for (const text of texts) {
          text.style.fontSize = `${size}px`;
          text.style.lineHeight = `${Math.round(size * ratio)}px`;
          sized.add(text);
        }
      };
      const fits = (size: number) => {
        apply(size);
        return !boxes.some(overflows);
      };
      const size = largestFittingSize(
        Math.min(smallest, declared),
        declared,
        fits,
      );
      if (size === declared) {
        for (const text of texts) {
          text.style.fontSize = '';
          text.style.lineHeight = '';
        }
        sized.clear();
      } else apply(size);
    };
    const fit = () => {
      clear();
      const texts = Array.from(root.querySelectorAll<HTMLElement>(TEXT));
      const boxes = Array.from(new Set(texts.map(boxOf)));
      const scrollers = Array.from(root.querySelectorAll<HTMLElement>(SCROLL));
      // Đo khi hộp không thể hiện thanh cuộn: thanh cuộn chiếm chỗ (Chrome, Edge trên Windows) làm hộp hẹp đi ở cỡ
      // thử lớn rồi kẹt lại ở cỡ vừa, khiến chữ xuống thêm dòng và bị khuất.
      for (const box of [...boxes, ...scrollers])
        box.style.overflowY = 'hidden';
      shrink(texts, boxes, min);
      for (const box of [...boxes, ...scrollers]) {
        const over = overflows(box);
        box.style.overflowY = '';
        if (!over) continue;
        box.dataset.fitOverflow = '';
        // Đọc sau khi trả overflow cho CSS: thanh cuộn chiếm chỗ (nếu có) đã tính vào chiều cao nội dung.
        const fade = () => {
          const below = box.scrollHeight - box.clientHeight - box.scrollTop;
          box.style.setProperty(
            '--fit-fade',
            `${Math.min(FADE, Math.max(0, Math.round(below)))}px`,
          );
        };
        fade();
        box.addEventListener('scroll', fade, { passive: true });
        marked.set(box, fade);
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    // Nội dung hoặc bố cục vừa đổi: hộp đang cuộn dở của câu trước về đầu.
    for (const text of root.querySelectorAll<HTMLElement>(TEXT))
      boxOf(text).scrollTop = 0;
    for (const box of root.querySelectorAll<HTMLElement>(SCROLL))
      box.scrollTop = 0;
    fit();
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(schedule);
    observer?.observe(root);
    let alive = true;
    void document.fonts?.ready.then(() => {
      if (alive) schedule();
    });
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      clear();
    };
    // `deps` là danh sách phụ thuộc của nơi gọi (nội dung chữ, cờ đổi bố cục), như tham số thứ hai của useEffect.
  }, [ref, min, ...deps]);
}
