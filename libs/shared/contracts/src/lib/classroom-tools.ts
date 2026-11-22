// Công cụ trên lớp chạy ở máy giảng viên (BRD v1.0 BR-TEA-23, RB-94): chọn người trả lời, chia nhóm. Thuần hàm,
// không gọi máy chủ; nguồn ngẫu nhiên truyền vào để test được.

/** Nguồn ngẫu nhiên trả số trong [0, 1), mặc định Math.random. */
export type Rng = () => number;

/** Trộn ngẫu nhiên (Fisher–Yates), không đổi mảng gốc. */
export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Chọn ngẫu nhiên một người chưa được chọn trong lượt (RB-94). `eligible` là người được chọn (đã bỏ người vắng),
 * `picked` là người đã chọn trong lượt. Trả null khi đã hết người trong lượt.
 */
export function pickNext<T>(
  eligible: readonly T[],
  picked: readonly T[],
  rng: Rng = Math.random,
): T | null {
  const left = eligible.filter((x) => !picked.includes(x));
  if (!left.length) return null;
  return left[Math.floor(rng() * left.length)];
}

/** Giới hạn chia nhóm (RB-94): 2 đến 20 nhóm, hoặc 2 đến 20 người mỗi nhóm. */
export const GROUP_LIMITS = { min: 2, max: 20 } as const;

export type GroupSplit =
  { by: 'count'; groups: number } | { by: 'size'; size: number };

/**
 * Số nhóm cho một cách chia, hoặc thông báo lỗi tiếng Việt khi không chia được. Chia theo số người mỗi nhóm thì số
 * nhóm làm tròn lên để không nhóm nào quá số người đã chọn (30 người, 8 người mỗi nhóm: 4 nhóm 8, 8, 7, 7).
 */
export function groupCount(
  people: number,
  split: GroupSplit,
): { groups: number } | { error: string } {
  const value = split.by === 'count' ? split.groups : split.size;
  if (
    !Number.isInteger(value) ||
    value < GROUP_LIMITS.min ||
    value > GROUP_LIMITS.max
  )
    return {
      error:
        split.by === 'count'
          ? `Số nhóm phải từ ${GROUP_LIMITS.min} đến ${GROUP_LIMITS.max}.`
          : `Số người mỗi nhóm phải từ ${GROUP_LIMITS.min} đến ${GROUP_LIMITS.max}.`,
    };
  if (people < 2) return { error: 'Cần ít nhất 2 người để chia nhóm.' };
  const groups =
    split.by === 'count' ? split.groups : Math.ceil(people / split.size);
  if (groups > people)
    return { error: `Chỉ có ${people} người, không chia được ${groups} nhóm.` };
  if (groups < 2)
    return { error: 'Số người mỗi nhóm lớn quá, chỉ ra được một nhóm.' };
  return { groups };
}

/**
 * Chia ngẫu nhiên thành nhóm, số người giữa các nhóm chênh nhau tối đa 1 (RB-94); nhóm đông hơn đứng trước. Ném
 * lỗi khi `groupCount` báo lỗi.
 */
export function splitIntoGroups<T>(
  people: readonly T[],
  split: GroupSplit,
  rng: Rng = Math.random,
): T[][] {
  const r = groupCount(people.length, split);
  if ('error' in r) throw new Error(r.error);
  const mixed = shuffle(people, rng);
  const base = Math.floor(mixed.length / r.groups);
  const extra = mixed.length % r.groups;
  const out: T[][] = [];
  let at = 0;
  for (let g = 0; g < r.groups; g++) {
    const n = base + (g < extra ? 1 : 0);
    out.push(mixed.slice(at, at + n));
    at += n;
  }
  return out;
}

/** Tên mặc định của nhóm thứ i (từ 0): "Nhóm 1", "Nhóm 2"… */
export const defaultGroupName = (i: number) => `Nhóm ${i + 1}`;

/**
 * Khoá sắp xếp tên tiếng Việt theo tên rồi họ đệm ("Trần Minh Khoa" xếp theo "Khoa", rồi "Trần Minh"). So sánh
 * bằng `localeCompare(…, 'vi')`.
 */
export function vietnameseNameKey(name: string): string {
  const parts = name.trim().split(/\s+/);
  const given = parts.pop() ?? '';
  return `${given} ${parts.join(' ')}`.trim();
}
