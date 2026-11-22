/**
 * Lưu trên máy giảng viên (localStorage) kết quả của công cụ trên lớp (BRD v1.0 RB-94): lượt chọn người và các nhóm
 * đã chia của từng lớp. Không gửi lên máy chủ; trình duyệt chặn lưu trữ thì chỉ mất khi tải lại trang.
 */

export interface SavedGroup {
  name: string;
  /** accountId của sinh viên trong nhóm. */
  members: string[];
}

export interface PickerState {
  picked: string[];
  absent: string[];
}

const groupsKey = (classId: string) => `aq-class-groups:${classId}`;
const pickerKey = (classId: string) => `aq-class-picker:${classId}`;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ giữ trong phiên hiện tại.
  }
}

export const loadGroups = (classId: string) =>
  read<SavedGroup[]>(groupsKey(classId), []);
export const saveGroups = (classId: string, groups: SavedGroup[]) =>
  write(groupsKey(classId), groups);

export const loadPicker = (classId: string) =>
  read<PickerState>(pickerKey(classId), { picked: [], absent: [] });
export const savePicker = (classId: string, state: PickerState) =>
  write(pickerKey(classId), state);
