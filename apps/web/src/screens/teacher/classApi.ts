import type {
  AssignmentSummary,
  ClassDetail,
  ClassMemberView,
  Paginated,
} from '@aquora/contracts';
import { api, ApiError, isApiError } from '../../lib/api';

/** Mốc giờ ISO từ API đổi sang số mili giây cho các hàm trong ./format. */
export const ts = (iso: string) => Date.parse(iso);

/**
 * Lỗi nghĩa là người xem không được thấy lớp (hoặc người học trong lớp): không phải chủ lớp, lớp không tồn tại,
 * id trên URL sai định dạng, người học không thuộc lớp. Màn chuyển sang trang Không có quyền, không lộ việc lớp
 * hay người học có tồn tại (RB-19).
 */
export const isClassForbidden = (e: unknown) =>
  isApiError(
    e,
    'NOT_OWNER',
    'CLASS_NOT_FOUND',
    'MEMBER_NOT_FOUND',
    'ORG_ROLE_REQUIRED',
    'VALIDATION_FAILED',
  );

/** Bài giao một lần lấy tối đa (giới hạn pageSize của API). */
const PAGE_SIZE = 100;

export const getClass = (classId: string) =>
  api<ClassDetail>(`/classes/${classId}`);

export const getClassMembers = (classId: string) =>
  api<ClassMemberView[]>(`/classes/${classId}/members`);

/** Bài tôi đã giao cho một lớp (GET /assignments lọc classId), mới giao trước. */
export async function getClassAssignments(classId: string) {
  const page = await api<Paginated<AssignmentSummary>>('/assignments', {
    query: { classId, pageSize: PAGE_SIZE },
  });
  return [...page.data].sort((a, b) => ts(b.openedAt) - ts(a.openedAt));
}

/** Lỗi tự tạo khi người học trên URL không có trong danh sách lớp (đi theo nhánh Không có quyền). */
export const memberNotFound = () =>
  new ApiError(404, 'MEMBER_NOT_FOUND', 'Không tìm thấy người học trong lớp.');
