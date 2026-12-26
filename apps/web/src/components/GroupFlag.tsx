/** Chín hoạ tiết cờ (canvas NH, khung 64×64): nền và hình ghép bằng khối phẳng theo bảng màu biển. */
const FLAGS: { bg: string; art: React.ReactNode }[] = [
  {
    bg: '#FFC94D',
    art: <rect x="18" y="18" width="28" height="28" fill="#0B5471" />,
  },
  { bg: '#40C2FB', art: <path d="M0 0L44 32L0 64Z" fill="#0B5471" /> },
  {
    bg: '#0B5471',
    art: (
      <g fill="#40C2FB">
        <rect x="25" width="14" height="64" />
        <rect y="25" width="64" height="14" />
      </g>
    ),
  },
  {
    bg: '#CDEFF8',
    art: (
      <g fill="#40C2FB">
        <rect y="16" width="64" height="16" />
        <rect y="48" width="64" height="16" />
      </g>
    ),
  },
  {
    bg: '#CDEFF8',
    art: (
      <path
        d="M0 0H11L64 53V64H53L0 11Z M64 0V11L11 64H0V53L53 0Z"
        fill="#0B5471"
      />
    ),
  },
  {
    bg: '#0B5471',
    art: (
      <g fill="#40C2FB">
        <rect width="32" height="32" />
        <rect x="32" y="32" width="32" height="32" />
      </g>
    ),
  },
  { bg: '#CDEFF8', art: <path d="M32 8L56 32L32 56L8 32Z" fill="#F0705A" /> },
  { bg: '#F0705A', art: <path d="M0 0H64L0 64Z" fill="#FFC94D" /> },
  {
    bg: '#0B5471',
    art: <rect x="21.3" width="21.4" height="64" fill="#FFC94D" />,
  },
];

/** Cùng một id luôn ra cùng một cờ, trên mọi thiết bị. */
export function flagOf(id: string): number {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % FLAGS.length;
}

/** Cờ nhóm do hệ thống tự gán theo id nhóm (RB-149). Chỉ trang trí: tên nhóm luôn đứng cạnh. */
export function GroupFlag({ id, size = 44 }: { id: string; size?: number }) {
  const flag = FLAGS[flagOf(id)];
  return (
    <svg
      className="group-flag"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="64" height="64" fill={flag.bg} />
      {flag.art}
    </svg>
  );
}
