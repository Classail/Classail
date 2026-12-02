'use client';

import { useState } from 'react';

/**
 * Bảng màu ảnh bìa mặc định (quiz chưa có ảnh, BR-22): khối màu phẳng theo theme biển, hai lớp sóng và chữ cái đầu
 * của tên quiz. Màu vật liệu như minh hoạ (ui/Illustrations.tsx), giữ nguyên ở Sáng và Tối; không gradient.
 */
const DEFAULT_COVERS = [
  { bg: '#b1e3fd', back: '#40c2fb', front: '#1d9bcd' },
  { bg: '#cdeff8', back: '#85b7d6', front: '#1478a0' },
  { bg: '#c2daea', back: '#85b7d6', front: '#0b5471' },
  { bg: '#f6f0e7', back: '#dec6a2', front: '#85b7d6' },
  { bg: '#ffd27a', back: '#40c2fb', front: '#0b5471' },
  { bg: '#ffb8a6', back: '#7fe0f5', front: '#1478a0' },
] as const;

/** Chọn màu ổn định theo id quiz: cùng quiz luôn cùng màu ở mọi màn. */
function pick(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return DEFAULT_COVERS[Math.abs(h) % DEFAULT_COVERS.length];
}

/** Chữ cái đầu (bỏ ký tự không phải chữ hay số ở đầu tên); tên rỗng thì "?". */
function initial(title: string) {
  const m = title.trim().match(/[\p{L}\p{N}]/u);
  return m ? m[0].toLocaleUpperCase('vi') : '?';
}

/**
 * Ảnh bìa quiz tỉ lệ 16:9 (RB-101): ảnh giảng viên tải lên (`object-fit: cover`, `alt` là tên quiz) hoặc ảnh mặc
 * định. URL ký hết hạn sau 1 giờ: ảnh tải lỗi thì hiện ảnh mặc định, tải lại danh sách để có URL mới.
 */
export function QuizCover({
  id,
  title,
  url,
  className = '',
  style,
  decorative = false,
}: {
  id: string;
  title: string;
  url: string | null;
  className?: string;
  style?: React.CSSProperties;
  /** Ảnh nhỏ cạnh tên quiz (bảng): `alt` rỗng để trình đọc màn hình không đọc tên hai lần. */
  decorative?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = !!url && failed !== url;
  const c = pick(id);
  return (
    <div className={`quiz-cover ${className}`} style={style}>
      {showImage ? (
        <img
          src={url}
          alt={decorative ? '' : title}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(url)}
        />
      ) : (
        <svg
          viewBox="0 0 320 180"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          focusable="false"
        >
          <rect width="320" height="180" fill={c.bg} />
          <path
            d="M0 128 Q40 108 80 128 T160 128 T240 128 T320 128 V180 H0Z"
            fill={c.back}
          />
          <path
            d="M0 150 Q40 132 80 150 T160 150 T240 150 T320 150 V180 H0Z"
            fill={c.front}
          />
          <text
            x="160"
            y="98"
            textAnchor="middle"
            fontSize="76"
            fontWeight="700"
            fill="#043042"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {initial(title)}
          </text>
        </svg>
      )}
    </div>
  );
}
