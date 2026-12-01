/**
 * Logo Aquora "Giọt hỏi" (canvas Aquora Design, trang Thương hiệu, 30/11/2026): giọt nước trắng chứa dấu hỏi trên ô
 * xanh biển bo góc. "Mỗi câu hỏi là một giọt, góp lại thành biển." Dưới 24px dùng nét dày hơn để còn đọc được.
 * Màu cố định (không theo theme) để logo giống nhau ở mọi nơi; ô xanh #0B5471 đủ tương phản trên nền kem và nền tối.
 */
export function DropMark({
  size = 36,
  label,
}: {
  size?: number;
  /** Có nhãn thì logo mang nghĩa (role="img"); không có thì là trang trí, đi kèm chữ "Aquora". */
  label?: string;
}) {
  const small = size < 24;
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      style={{ flex: 'none', display: 'block' }}
    >
      <rect width="64" height="64" rx="16" fill="#0B5471" />
      <path
        d="M32 9 C26 17 15 29 15 40 A17 17 0 0 0 49 40 C49 29 38 17 32 9 Z"
        fill="#FFFFFF"
      />
      <path
        d="M26.5 35 A5.5 5.5 0 1 1 34.7 39.8 C32.9 40.8 32 42 32 44.2"
        fill="none"
        stroke="#0B5471"
        strokeWidth={small ? 6 : 4.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="50.5" r={small ? 3.4 : 2.6} fill="#0B5471" />
    </svg>
  );
}
