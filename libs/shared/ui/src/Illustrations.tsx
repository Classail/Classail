/**
 * Bộ hình minh hoạ khối phẳng theo logo buồm bốn ô (canvas Classail Design bản 192, page Thương hiệu, artboard
 * `Ill-Flat-2312`; chủ dự án duyệt 23/12/2026, thay bộ nét vẽ tay v3.0 "Biển"). Mỗi hình có một khối chính đậm (lớp a)
 * và tối đa hai màu nhấn; không viền mực, không bóng, không gradient. Hình lặp lại dáng của logo: buồm phần tư chia 2×2,
 * ô 2×2 như lưới đáp án Phòng Live, thân thuyền hình thang. Thuyền trong `IllPaperBoat` và `IllBoatAshore` vẫn là
 * thuyền gấp phẳng 09/12 (`FLAT_BOAT` ở Brand.tsx).
 *
 * Màu theo lớp `il-f-*` (tô) và `il-s-*` (nét) ở styles/clay.css, đọc token `--ill-*` ở styles/tokens.css nên tự đổi
 * theo Sáng, Tối và Sân khấu: `a` khối chính, `b` nhấn xanh, `c` nền mềm, `s` khối phụ, `d` vàng, `e` san hô (chỉ cho
 * lỗi, hết giờ), `g` xanh lá (chỉ cho đã xong), `cw` đá trong khối, `on-a` chi tiết trên khối, `hole` ô khoét (màu nền
 * nơi đặt hình), `ink` nét đậm trên nền vàng hoặc xanh lá (luôn #043042), `glint` vệt sáng trên giọt nước.
 *
 * Hình học chép nguyên từ canvas (tệp `ill-flat.json` của hộp thư design). Sửa hình thì sửa trên canvas trước rồi chép
 * lại vào đây, để canvas và code không lệch nhau. Hình đi kèm tiêu đề và mô tả để aria-hidden (mặc định); hình mang nghĩa
 * riêng thì truyền `label`.
 */

import { FLAT_BOAT } from './Brand';

type IllProps = {
  size?: number;
  /** Có nhãn thì hình mang nghĩa (role="img"); không có thì là trang trí. */
  label?: string;
};

function Svg({
  size,
  viewBox,
  label,
  children,
}: {
  size: number;
  viewBox: string;
  label?: string;
  children: React.ReactNode;
}) {
  const [, , w, h] = viewBox.split(' ').map(Number);
  return (
    <svg
      className="ill"
      viewBox={viewBox}
      width={size}
      height={Math.round((size * h) / w)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {children}
    </svg>
  );
}

/**
 * Thuyền gấp phẳng 09/12 (lưới 64, `FLAT_BOAT` ở Brand.tsx), chia đôi ở x = 32: nửa trái buồm và thân là khối chính,
 * buồm phải nhấn xanh, thân phải khối phụ. `transform` đặt thuyền vào khung 100.
 */
function FlatBoat({ transform }: { transform: string }) {
  return (
    <g transform={transform}>
      <polygon className="il-f-b" points={FLAT_BOAT.sail} />
      <polygon className="il-f-a" points={FLAT_BOAT.sailLeft} />
      <polygon className="il-f-s" points={FLAT_BOAT.hull} />
      <polygon className="il-f-a" points={FLAT_BOAT.hullLeft} />
    </g>
  );
}

/** Giọt nước rơi xuống, sóng lan ra hai bên: đang tải. Đứng yên khi bật giảm chuyển động. */
export function IllLoadingDrop({ size = 64, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <g className="aq-drop">
        <path
          className="il-f-b"
          d="M50 12C61 29 71 42 71 57A21 21 0 0 1 29 57C29 42 39 29 50 12Z"
        />
        <path
          className="il-s-glint"
          d="M38 56a12 12 0 0 1 4-10"
          fill="none"
          strokeWidth={4.5}
          strokeLinecap="round"
        />
      </g>
      <path
        className="il-s-a aq-rip"
        d="M14 86C22 81 30 91 38 86M62 86C70 81 78 91 86 86"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Thuyền gấp phẳng 09/12 (`FLAT_BOAT`) trên nét sóng: hoạt động trống, kết quả của người học. */
export function IllPaperBoat({ size = 150, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <FlatBoat transform="translate(-1.2 -2.8) scale(1.6)" />
      <path
        className="il-s-b"
        d="M8 89C16 83 24 95 32 89S48 83 56 89S72 95 80 89S92 85 96 87"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Ly trà đá có ống hút và đá viên: giảng viên đã xử lý hết việc. */
export function IllIcedTea({ size = 64, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path className="il-f-c" d="M26 20H74L67 90H33Z" />
      <path className="il-f-d" d="M29.5 44H70.5L67 90H33Z" />
      <rect
        className="il-f-cw"
        x="36"
        y="50"
        width="13"
        height="13"
        rx="3"
        transform="rotate(-12 42 56)"
      />
      <rect
        className="il-f-cw"
        x="52"
        y="58"
        width="12"
        height="12"
        rx="3"
        transform="rotate(10 58 64)"
      />
      <rect
        className="il-f-cw"
        x="40"
        y="68"
        width="11"
        height="11"
        rx="3"
        transform="rotate(4 45 73)"
      />
      <path
        className="il-s-a"
        d="M60 50L66 12H76"
        fill="none"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-a" x="22" y="16" width="56" height="7" rx="3.5" />
    </Svg>
  );
}

/** Bông lau bảng, vệt lau và bụi phấn: người học chưa nộp bài nào. */
export function IllBoardEraser({ size = 88, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-a" x="22" y="30" width="56" height="22" rx="7" />
      <rect className="il-f-b" x="18" y="50" width="64" height="14" rx="4" />
      <path
        className="il-s-s"
        d="M16 76C30 70 44 82 58 76S80 72 86 74"
        fill="none"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-s" cx="26" cy="86" r="2.5" />
      <circle className="il-f-s" cx="38" cy="88" r="2" />
      <circle className="il-f-s" cx="70" cy="86" r="2.2" />
      <path
        className="il-s-d"
        d="M84 22l4-4M86 30h6M78 16v-6"
        fill="none"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Máy tính cầm tay, phím bằng vàng: chưa có điểm được công bố. */
export function IllCalculator({ size = 88, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-a" x="24" y="8" width="52" height="84" rx="11" />
      <rect className="il-f-c" x="32" y="16" width="36" height="18" rx="4" />
      <rect className="il-f-on-a" x="54" y="22" width="10" height="6" rx="2" />
      <rect className="il-f-s" x="32" y="40" width="10" height="8" rx="2.5" />
      <rect className="il-f-s" x="45" y="40" width="10" height="8" rx="2.5" />
      <rect className="il-f-s" x="58" y="40" width="10" height="8" rx="2.5" />
      <rect className="il-f-s" x="32" y="52" width="10" height="8" rx="2.5" />
      <rect className="il-f-s" x="45" y="52" width="10" height="8" rx="2.5" />
      <rect className="il-f-s" x="58" y="52" width="10" height="8" rx="2.5" />
      <rect className="il-f-s" x="32" y="64" width="10" height="8" rx="2.5" />
      <rect className="il-f-s" x="45" y="64" width="10" height="8" rx="2.5" />
      <rect className="il-f-s" x="32" y="76" width="10" height="8" rx="2.5" />
      <rect className="il-f-s" x="45" y="76" width="10" height="8" rx="2.5" />
      <rect className="il-f-d" x="58" y="64" width="10" height="20" rx="3" />
    </Svg>
  );
}

/** Thẻ quiz 2×2 như lưới đáp án, dấu cộng vàng ở góc: chưa có quiz. */
export function IllNoQuizzes({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-c" x="14" y="12" width="68" height="72" rx="14" />
      <rect className="il-f-a" x="24" y="24" width="22" height="22" rx="6" />
      <rect className="il-f-s" x="50" y="24" width="22" height="22" rx="6" />
      <rect className="il-f-s" x="24" y="50" width="22" height="22" rx="6" />
      <rect className="il-f-s" x="50" y="50" width="22" height="22" rx="6" />
      <circle className="il-f-hole" cx="80" cy="80" r="16" />
      <circle className="il-f-d" cx="80" cy="80" r="12" />
      <path
        className="il-s-ink"
        d="M80 74v12M74 80h12"
        fill="none"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Bảng có buồm bốn ô, hai dãy bàn trống: chưa có lớp. */
export function IllNoClasses({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-a" x="12" y="14" width="76" height="48" rx="8" />
      <path
        className="il-f-cw"
        d="M34 39.12V26A28 28 0 0 1 46.88 29.14V39.12Z"
      />
      <path
        className="il-f-cw"
        d="M48.88 39.12V30.28A28 28 0 0 1 57.72 39.12Z"
      />
      <path className="il-f-cw" d="M34 41.12H46.88V54H34Z" />
      <path className="il-f-cw" d="M48.88 54V41.12H58.86A28 28 0 0 1 62 54Z" />
      <rect className="il-f-s" x="16" y="72" width="30" height="7" rx="3.5" />
      <rect className="il-f-s" x="54" y="72" width="30" height="7" rx="3.5" />
      <path
        className="il-s-s"
        d="M22 79v9M40 79v9M60 79v9M78 79v9"
        fill="none"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Cặp sách mở, bên trong trống: chưa có bài được giao. */
export function IllNoAssignments({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path className="il-f-c" d="M22 40L30 16H70L78 40Z" />
      <rect className="il-f-a" x="14" y="38" width="72" height="48" rx="10" />
      <rect className="il-f-s" x="24" y="48" width="52" height="6" rx="3" />
      <rect className="il-f-d" x="44" y="34" width="12" height="12" rx="3" />
      <path
        className="il-s-a"
        d="M40 16V10H60V16"
        fill="none"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Lịch bloc, vài tờ bay ra: chưa có lịch sử. */
export function IllNoHistory({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-c" x="16" y="26" width="56" height="60" rx="8" />
      <path
        className="il-f-a"
        d="M16 34a8 8 0 0 1 8-8h40a8 8 0 0 1 8 8v8H16Z"
      />
      <rect className="il-f-d" x="28" y="20" width="5" height="12" rx="2.5" />
      <rect className="il-f-d" x="55" y="20" width="5" height="12" rx="2.5" />
      <rect className="il-f-s" x="26" y="52" width="36" height="5" rx="2.5" />
      <rect className="il-f-s" x="26" y="62" width="28" height="5" rx="2.5" />
      <rect className="il-f-s" x="26" y="72" width="20" height="5" rx="2.5" />
      <rect
        className="il-f-b"
        x="72"
        y="14"
        width="18"
        height="22"
        rx="3"
        transform="rotate(18 81 25)"
      />
      <rect
        className="il-f-s"
        x="80"
        y="40"
        width="12"
        height="15"
        rx="2.5"
        transform="rotate(-14 86 47)"
      />
    </Svg>
  );
}

/** Kệ sách còn ô trống: không có kết quả tìm kiếm. */
export function IllNoResults({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-c" x="14" y="12" width="72" height="78" rx="6" />
      <rect className="il-f-a" x="14" y="12" width="72" height="6" rx="3" />
      <rect className="il-f-a" x="14" y="48" width="72" height="6" rx="3" />
      <rect className="il-f-a" x="14" y="84" width="72" height="6" rx="3" />
      <rect className="il-f-b" x="22" y="24" width="8" height="24" rx="2" />
      <rect className="il-f-d" x="32" y="28" width="8" height="20" rx="2" />
      <rect className="il-f-s" x="42" y="22" width="7" height="26" rx="2" />
      <rect
        className="il-f-e"
        x="51"
        y="30"
        width="9"
        height="18"
        rx="2"
        transform="rotate(14 55 48)"
      />
      <rect className="il-f-s" x="22" y="60" width="8" height="24" rx="2" />
      <rect className="il-f-b" x="32" y="62" width="8" height="22" rx="2" />
      <path
        className="il-s-s"
        d="M56 66h20M56 76h14"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="3 4"
      />
    </Svg>
  );
}

/** Chuông đang ngủ (chữ z vàng): chưa có thông báo. */
export function IllNoNotifications({ size = 88, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path className="il-f-a" d="M26 64V46A24 24 0 0 1 74 46V64L81 72H19Z" />
      <rect className="il-f-a" x="45" y="14" width="10" height="10" rx="5" />
      <path className="il-f-b" d="M41 76H59A9 9 0 0 1 41 76Z" />
      <path className="il-f-s" d="M35 47A15 15 0 0 1 50 32V47Z" />
      <path
        className="il-s-d"
        d="M74 16h10l-10 10h10M86 32h6l-6 6h6"
        fill="none"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Bàn hai chỗ, hai ghế còn trống: chưa có thành viên. */
export function IllNoMembers({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-s" x="20" y="22" width="22" height="22" rx="6" />
      <rect className="il-f-s" x="58" y="22" width="22" height="22" rx="6" />
      <rect className="il-f-a" x="10" y="42" width="80" height="10" rx="3" />
      <rect className="il-f-c" x="16" y="52" width="68" height="18" rx="2" />
      <path
        className="il-s-a"
        d="M18 52v34M82 52v34"
        fill="none"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Khay hồ sơ đã trống, dấu tích xanh lá: hàng chờ duyệt trống. */
export function IllEmptyTray({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-c" x="18" y="34" width="64" height="24" rx="4" />
      <rect className="il-f-s" x="24" y="28" width="52" height="10" rx="3" />
      <path className="il-f-a" d="M10 54H90L82 82H18Z" />
      <rect className="il-f-on-a" x="36" y="62" width="28" height="6" rx="3" />
      <circle className="il-f-hole" cx="80" cy="24" r="16" />
      <circle className="il-f-g" cx="80" cy="24" r="12" />
      <path
        className="il-s-ink"
        d="M74.5 24l4 4 7.5-8"
        fill="none"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Hải đăng rọi đèn đi tìm: không tìm thấy trang. */
export function IllNotFound({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path className="il-f-d" d="M50 26L90 14V38Z" />
      <path className="il-f-d" d="M50 26L10 14V38Z" opacity={0.5} />
      <path className="il-f-a" d="M40 18A10 10 0 0 1 60 18Z" />
      <rect className="il-f-a" x="40" y="18" width="20" height="10" rx="2" />
      <path className="il-f-c" d="M40 32h20l6 50H34Z" />
      <path className="il-f-a" d="M38.6 44h22.8l1.2 10H37.4Z" />
      <path className="il-f-a" d="M36.2 64h27.6l1.2 10H35Z" />
      <rect className="il-f-a" x="24" y="82" width="52" height="7" rx="3.5" />
    </Svg>
  );
}

/** Ổ khoá có lỗ khoá hình buồm: không có quyền. */
export function IllForbidden({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path
        className="il-s-a"
        d="M34 46V34a16 16 0 0 1 32 0v12"
        fill="none"
        strokeWidth={8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-a" x="22" y="44" width="56" height="44" rx="10" />
      <path className="il-f-b" d="M46 74V56A14 14 0 0 1 60 70H50Z" />
    </Svg>
  );
}

/** Sóng wifi bị gạch chéo san hô: mất kết nối (vẽ cho nền sân khấu). */
export function IllOffline({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path
        className="il-s-a"
        d="M18 50A44 44 0 0 1 82 50"
        fill="none"
        strokeWidth={8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-b"
        d="M31 63A26 26 0 0 1 69 63"
        fill="none"
        strokeWidth={8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-a" cx="50" cy="77" r="7" />
      <path
        className="il-s-hole"
        d="M20 20L80 80"
        fill="none"
        strokeWidth={14}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-e"
        d="M20 20L80 80"
        fill="none"
        strokeWidth={7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Trống trường kèm đồng hồ san hô: bài được giao đã đóng. */
export function IllClosed({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path
        className="il-s-a"
        d="M28 66L20 92M72 66L80 92M50 70V92"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-a" x="22" y="40" width="56" height="32" rx="6" />
      <rect className="il-f-b" x="22" y="50" width="56" height="8" rx="0" />
      <path className="il-f-c" d="M22 40a28 9 0 0 1 56 0a28 9 0 0 1-56 0Z" />
      <path
        className="il-s-a"
        d="M58 34L80 12"
        fill="none"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-hole" cx="76" cy="70" r="17" />
      <circle className="il-f-e" cx="76" cy="70" r="13" />
      <path
        className="il-s-ink"
        d="M76 63v7h6"
        fill="none"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Màn hình 2×2 có một ô lỗi san hô: máy chủ lỗi hoặc đang bận. */
export function IllServerError({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-c" x="12" y="16" width="76" height="58" rx="12" />
      <rect className="il-f-a" x="22" y="26" width="26" height="17" rx="4" />
      <rect className="il-f-s" x="52" y="26" width="26" height="17" rx="4" />
      <rect className="il-f-s" x="22" y="47" width="26" height="17" rx="4" />
      <rect className="il-f-e" x="52" y="47" width="26" height="17" rx="4" />
      <rect className="il-f-a" x="36" y="80" width="28" height="7" rx="3.5" />
      <path
        className="il-s-ink"
        d="M65 50v6M65 60v.5"
        fill="none"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Biển số phòng để trống: mã PIN sai hoặc phòng đã đóng. */
export function IllEmptyRoomPlate({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path
        className="il-s-a"
        d="M38 30L50 14L62 30"
        fill="none"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-a" cx="50" cy="13" r="3.5" />
      <rect className="il-f-a" x="12" y="30" width="76" height="46" rx="9" />
      <rect className="il-f-c" x="20" y="38" width="60" height="30" rx="5" />
      <rect className="il-f-s" x="27" y="56" width="9" height="4" rx="2" />
      <rect className="il-f-s" x="39" y="56" width="9" height="4" rx="2" />
      <rect className="il-f-s" x="51" y="56" width="9" height="4" rx="2" />
      <rect className="il-f-s" x="63" y="56" width="9" height="4" rx="2" />
    </Svg>
  );
}

/** Biển số phòng bốn ô màu đáp án, chấm san hô đang chạy: phòng đang chạy, không nhận thêm người. */
export function IllRoomPlate({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path
        className="il-s-a"
        d="M38 30L50 14L62 30"
        fill="none"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-a" cx="50" cy="13" r="3.5" />
      <rect className="il-f-a" x="12" y="30" width="76" height="46" rx="9" />
      <rect className="il-f-c" x="20" y="38" width="60" height="30" rx="5" />
      <rect className="il-f-b" x="27" y="44" width="9" height="16" rx="2.5" />
      <rect className="il-f-d" x="39" y="44" width="9" height="16" rx="2.5" />
      <rect className="il-f-e" x="51" y="44" width="9" height="16" rx="2.5" />
      <rect className="il-f-g" x="63" y="44" width="9" height="16" rx="2.5" />
      <circle className="il-f-hole" cx="84" cy="32" r="8" />
      <circle className="il-f-e" cx="84" cy="32" r="5" />
    </Svg>
  );
}

/** Trống trường vừa đánh: hết giờ, hoặc cả phòng đã làm xong. */
export function IllSchoolDrum({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path
        className="il-s-a"
        d="M28 66L20 92M72 66L80 92M50 70V92"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-a" x="22" y="40" width="56" height="32" rx="6" />
      <rect className="il-f-b" x="22" y="50" width="56" height="8" rx="0" />
      <path className="il-f-c" d="M22 40a28 9 0 0 1 56 0a28 9 0 0 1-56 0Z" />
      <path
        className="il-s-a"
        d="M58 34L80 12"
        fill="none"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-d"
        d="M14 26a14 14 0 0 1 8-12M8 34a24 24 0 0 1 10-22M86 30a14 14 0 0 1 2 12"
        fill="none"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Cặp sách đã đóng: bị mời ra khỏi phòng. */
export function IllSchoolBag({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path
        className="il-s-a"
        d="M40 26V18H60V26"
        fill="none"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-a" x="14" y="26" width="72" height="58" rx="10" />
      <path
        className="il-f-b"
        d="M14 36a10 10 0 0 1 10-10h52a10 10 0 0 1 10 10v16H14Z"
      />
      <rect className="il-f-d" x="43" y="46" width="14" height="14" rx="3" />
      <rect className="il-f-on-a" x="47" y="51" width="6" height="4" rx="1" />
    </Svg>
  );
}

/** Lớp học có máy chiếu, bốn ô đáp án trên bảng, ba dãy bàn: đăng nhập, đăng ký. */
export function IllClassroom({ size = 600, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 300 204" label={label}>
      <rect className="il-f-a" x="40" y="10" width="6" height="22" rx="3" />
      <rect className="il-f-a" x="26" y="30" width="34" height="16" rx="5" />
      <path className="il-f-d" d="M60 34L84 28V48L60 42Z" opacity={0.6} />
      <rect className="il-f-c" x="86" y="14" width="170" height="108" rx="12" />
      <rect className="il-f-b" x="100" y="26" width="68" height="38" rx="7" />
      <rect className="il-f-d" x="174" y="26" width="68" height="38" rx="7" />
      <rect className="il-f-e" x="100" y="70" width="68" height="38" rx="7" />
      <rect className="il-f-g" x="174" y="70" width="68" height="38" rx="7" />
      <rect className="il-f-a" x="36" y="146" width="64" height="10" rx="4" />
      <path
        className="il-s-s"
        d="M44 156v30M92 156v30"
        fill="none"
        strokeWidth={6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-a" x="118" y="146" width="64" height="10" rx="4" />
      <path
        className="il-s-s"
        d="M126 156v30M174 156v30"
        fill="none"
        strokeWidth={6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-a" x="200" y="146" width="64" height="10" rx="4" />
      <path
        className="il-s-s"
        d="M208 156v30M256 156v30"
        fill="none"
        strokeWidth={6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-s" x="54" y="124" width="28" height="18" rx="6" />
      <rect className="il-f-s" x="136" y="124" width="28" height="18" rx="6" />
      <rect className="il-f-s" x="218" y="124" width="28" height="18" rx="6" />
    </Svg>
  );
}

/** Chìa khoá trên móc tròn: quên mật khẩu. */
export function IllKeyRing({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <g transform="rotate(-35 50 50)">
        <path
          className="il-f-a"
          d="M14 50a18 18 0 1 0 36 0a18 18 0 1 0-36 0ZM24 50a8 8 0 1 1 16 0a8 8 0 1 1-16 0Z"
          fillRule="evenodd"
        />
        <path className="il-f-a" d="M48 45h40v10h-6v10h-9V55h-6v8h-9v-8H48Z" />
      </g>
      <circle
        className="il-s-b"
        cx="26"
        cy="24"
        r="10"
        fill="none"
        strokeWidth={5}
      />
    </Svg>
  );
}

/** Phong bì vàng làm buồm trên thân thuyền, trôi trên sóng: đã gửi email. */
export function IllMailBoat({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path
        className="il-s-b"
        d="M4 40h12M0 50h14M6 60h8"
        fill="none"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-a"
        d="M50 14V70"
        fill="none"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform="rotate(-6 52 42)">
        <rect className="il-f-d" x="24" y="24" width="56" height="38" rx="6" />
        <path
          className="il-s-ink"
          d="M28 29l24 17 24-17"
          fill="none"
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <path className="il-f-a" d="M12 70H88L77 83H23Z" />
      <path
        className="il-s-b"
        d="M8 89C16 83 24 95 32 89S48 83 56 89S72 95 80 89S92 85 96 87"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Tờ quiz 2×2 và bút chì: giới thiệu chế độ soạn quiz. */
export function IllModeAuthor({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-c" x="14" y="12" width="58" height="76" rx="8" />
      <rect className="il-f-a" x="22" y="22" width="42" height="6" rx="3" />
      <rect className="il-f-a" x="22" y="34" width="18" height="14" rx="3" />
      <rect className="il-f-s" x="44" y="34" width="18" height="14" rx="3" />
      <rect className="il-f-s" x="22" y="52" width="18" height="14" rx="3" />
      <rect className="il-f-s" x="44" y="52" width="18" height="14" rx="3" />
      <g transform="rotate(35 70 56)">
        <rect className="il-f-d" x="63" y="18" width="14" height="56" rx="3" />
        <path className="il-f-a" d="M63 74h14l-7 13Z" />
        <rect className="il-f-e" x="63" y="12" width="14" height="8" rx="3" />
      </g>
    </Svg>
  );
}

/** Màn chiếu bốn ô đáp án, sóng phát: giới thiệu chế độ tổ chức trực tiếp. */
export function IllModeLive({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-a" x="10" y="18" width="64" height="46" rx="8" />
      <rect className="il-f-b" x="17" y="25" width="23" height="15" rx="3" />
      <rect className="il-f-d" x="44" y="25" width="23" height="15" rx="3" />
      <rect className="il-f-e" x="17" y="43" width="23" height="15" rx="3" />
      <rect className="il-f-g" x="44" y="43" width="23" height="15" rx="3" />
      <rect className="il-f-a" x="34" y="64" width="16" height="12" rx="0" />
      <rect className="il-f-a" x="24" y="76" width="36" height="6" rx="3" />
      <path
        className="il-s-b"
        d="M82 34a12 12 0 0 1 0 18M89 27a22 22 0 0 1 0 32"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Bìa kẹp danh sách đã tích, lịch hạn nộp: giới thiệu chế độ giao bài cho lớp. */
export function IllModeAssign({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-a" x="18" y="16" width="52" height="72" rx="8" />
      <rect className="il-f-c" x="24" y="24" width="40" height="58" rx="4" />
      <rect className="il-f-on-a" x="34" y="10" width="20" height="12" rx="4" />
      <path
        className="il-s-b"
        d="M30 38l3 3 6-6"
        fill="none"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-s" x="44" y="35" width="14" height="5" rx="2.5" />
      <path
        className="il-s-b"
        d="M30 52l3 3 6-6"
        fill="none"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-s" x="44" y="49" width="14" height="5" rx="2.5" />
      <path
        className="il-s-b"
        d="M30 66l3 3 6-6"
        fill="none"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-s" x="44" y="63" width="14" height="5" rx="2.5" />
      <rect
        className="il-f-hole"
        x="58"
        y="56"
        width="34"
        height="34"
        rx="10"
      />
      <rect className="il-f-d" x="62" y="60" width="26" height="26" rx="6" />
      <rect className="il-f-on-a" x="62" y="60" width="26" height="8" rx="0" />
      <path
        className="il-s-ink"
        d="M70 76h10"
        fill="none"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Quạt trần đang quay: khách chờ giảng viên bắt đầu. */
export function IllCeilingFan({ size = 104, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-a" x="47.5" y="4" width="5" height="34" rx="2.5" />
      <path
        className="il-f-s"
        d="M50 50C58 41 82 40 92 47C84 56 60 57 50 50Z"
        transform="rotate(0 50 50)"
      />
      <path
        className="il-f-b"
        d="M50 50C58 41 82 40 92 47C84 56 60 57 50 50Z"
        transform="rotate(120 50 50)"
      />
      <path
        className="il-f-s"
        d="M50 50C58 41 82 40 92 47C84 56 60 57 50 50Z"
        transform="rotate(240 50 50)"
      />
      <circle className="il-f-a" cx="50" cy="50" r="10" />
      <circle className="il-f-hole" cx="50" cy="50" r="3.5" />
      <path
        className="il-s-b"
        d="M84 70a40 40 0 0 1-22 16M16 70a40 40 0 0 0 22 16"
        fill="none"
        strokeWidth={4}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Bàn tay giơ lên, ô tích vàng: đã nhận câu trả lời. */
export function IllRaiseHand({ size = 104, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-a" x="34" y="70" width="30" height="24" rx="4" />
      <rect className="il-f-b" x="32" y="40" width="34" height="34" rx="10" />
      <rect
        className="il-f-b"
        x="33.0"
        y="22"
        width="7.6"
        height="34"
        rx="3.8"
      />
      <rect
        className="il-f-b"
        x="41.6"
        y="14"
        width="7.6"
        height="34"
        rx="3.8"
      />
      <rect
        className="il-f-b"
        x="50.2"
        y="18"
        width="7.6"
        height="34"
        rx="3.8"
      />
      <rect
        className="il-f-b"
        x="58.8"
        y="26"
        width="7.6"
        height="34"
        rx="3.8"
      />
      <rect
        className="il-f-b"
        x="22"
        y="44"
        width="20"
        height="9"
        rx="4.5"
        transform="rotate(-38 32 48)"
      />
      <rect className="il-f-hole" x="62" y="6" width="34" height="30" rx="9" />
      <rect className="il-f-d" x="66" y="10" width="26" height="22" rx="6" />
      <path
        className="il-s-ink"
        d="M72 21l4 4 8-8"
        fill="none"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Giấy khen có huy chương sao: bảng xếp hạng cuối phiên. */
export function IllCertificate({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-c" x="10" y="16" width="68" height="56" rx="6" />
      <rect className="il-f-a" x="10" y="16" width="68" height="12" rx="6" />
      <rect className="il-f-a" x="10" y="22" width="68" height="6" rx="0" />
      <rect className="il-f-s" x="20" y="38" width="40" height="5" rx="2.5" />
      <rect className="il-f-s" x="20" y="48" width="30" height="5" rx="2.5" />
      <rect className="il-f-s" x="20" y="58" width="36" height="5" rx="2.5" />
      <path className="il-f-e" d="M66 66l-6 26 8-5 6 7 2-26Z" />
      <path className="il-f-e" d="M78 66l6 26-8-5-6 7-2-26Z" opacity={0.75} />
      <circle className="il-f-hole" cx="72" cy="60" r="16" />
      <circle className="il-f-d" cx="72" cy="60" r="12" />
      <path
        className="il-f-on-a"
        d="M72 52l2.4 5 5.4.6-4 3.7 1.1 5.3-4.9-2.7-4.9 2.7 1.1-5.3-4-3.7 5.4-.6Z"
      />
    </Svg>
  );
}

/** Thuyền gấp phẳng 09/12 (`FLAT_BOAT`) cập bờ cát: phiên live đã kết thúc. */
export function IllBoatAshore({ size = 150, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path className="il-f-d" d="M44 84C60 72 80 70 100 72V100H44Z" />
      <circle className="il-f-on-a" cx="80" cy="88" r="1.8" />
      <circle className="il-f-on-a" cx="90" cy="92" r="1.6" />
      <circle className="il-f-on-a" cx="72" cy="94" r="1.5" />
      <g transform="translate(26 16) rotate(-10 40 50) scale(0.66)">
        <FlatBoat transform="translate(-1.2 2.2) scale(1.6)" />
      </g>
      <path
        className="il-s-b"
        d="M4 90C12 85 20 95 28 90S40 86 46 88"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Ống thăm đựng que tên, một que đầu san hô được rút lên: chọn người ngẫu nhiên. */
export function IllDrawSticks({ size = 104, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect
        className="il-f-s"
        x="34"
        y="26"
        width="7"
        height="46"
        rx="3.5"
        transform="rotate(-14 37.5 72)"
      />
      <rect
        className="il-f-b"
        x="44"
        y="20"
        width="7"
        height="46"
        rx="3.5"
        transform="rotate(-4 47.5 66)"
      />
      <rect
        className="il-f-e"
        x="54"
        y="24"
        width="7"
        height="46"
        rx="3.5"
        transform="rotate(8 57.5 70)"
      />
      <rect
        className="il-f-s"
        x="62"
        y="28"
        width="7"
        height="46"
        rx="3.5"
        transform="rotate(18 65.5 74)"
      />
      <rect
        className="il-f-d"
        x="52"
        y="4"
        width="7"
        height="42"
        rx="3.5"
        transform="rotate(4 55 46)"
      />
      <rect
        className="il-f-e"
        x="52"
        y="4"
        width="7"
        height="10"
        rx="3.5"
        transform="rotate(4 55 46)"
      />
      <path className="il-f-a" d="M26 50H74L69 92H31Z" />
      <rect
        className="il-f-on-a"
        x="30"
        y="58"
        width="40"
        height="5"
        rx="2.5"
      />
    </Svg>
  );
}

/** Bốn bàn ghép thành nhóm: chia nhóm. */
export function IllGroupDesks({ size = 104, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-s" x="14" y="8" width="14" height="12" rx="4" />
      <rect className="il-f-s" x="72" y="8" width="14" height="12" rx="4" />
      <rect className="il-f-s" x="14" y="80" width="14" height="12" rx="4" />
      <rect className="il-f-s" x="72" y="80" width="14" height="12" rx="4" />
      <rect className="il-f-a" x="12" y="22" width="36" height="26" rx="4" />
      <rect className="il-f-a" x="52" y="22" width="36" height="26" rx="4" />
      <rect className="il-f-a" x="12" y="52" width="36" height="26" rx="4" />
      <rect className="il-f-a" x="52" y="52" width="36" height="26" rx="4" />
      <circle className="il-f-d" cx="50" cy="50" r="6" />
    </Svg>
  );
}
