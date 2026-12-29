import type {
  AddClassMemberRequest,
  AddClassMemberResponse,
  AssignmentSummary,
  ClassDetail,
  ClassMemberRole,
  ClassMemberView,
  ImportStudentRow,
  ImportStudentsPreviewResponse,
  ImportStudentsResponse,
  Paginated,
  SetClassMemberRoleRequest,
} from '@classail/contracts';
import { api, ApiError, isApiError } from '@classail/web-core/api';
import { tr } from '@classail/web-core/i18n';
import { eClass } from '../../lib/i18n/messages/e-class';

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

/** Thêm một sinh viên vào lớp bằng form (BR-27, RB-106). */
export const addClassMember = (classId: string, body: AddClassMemberRequest) =>
  api<AddClassMemberResponse>(`/classes/${classId}/members`, {
    method: 'POST',
    body,
  });

/** Xem trước danh sách sinh viên import vào lớp (F11, SCRUM-146). */
export const previewImportStudents = (
  classId: string,
  students: ImportStudentRow[],
) =>
  api<ImportStudentsPreviewResponse>(
    `/classes/${classId}/members/import/preview`,
    {
      method: 'POST',
      body: { students },
    },
  );

/** Thực hiện import danh sách sinh viên vào lớp (F11, SCRUM-146). */
export const importStudents = (classId: string, students: ImportStudentRow[]) =>
  api<ImportStudentsResponse>(`/classes/${classId}/members/import`, {
    method: 'POST',
    body: { students },
  });

/** Gửi lại email kích hoạt cho 1 sinh viên (SCRUM-146). */
export const resendActivation = (classId: string, accountId: string) =>
  api<{ resent: true }>(
    `/classes/${classId}/members/${accountId}/resend-activation`,
    {
      method: 'POST',
    },
  );

/** Gửi lại email kích hoạt cho tất cả sinh viên chưa kích hoạt trong lớp (SCRUM-146). */
export const resendAllActivations = (classId: string) =>
  api<{ resentCount: number }>(
    `/classes/${classId}/members/resend-all-activations`,
    {
      method: 'POST',
    },
  );

/** Đặt hoặc thôi Admin, chỉ Chủ nhóm (RB-142). */
export const setMemberRole = (
  classId: string,
  accountId: string,
  role: ClassMemberRole,
) =>
  api<ClassMemberView>(`/classes/${classId}/members/${accountId}/role`, {
    method: 'PUT',
    body: { role } satisfies SetClassMemberRoleRequest,
  });

/** Rời nhóm: Admin và Thành viên (RB-143). */
export const leaveClass = (classId: string) =>
  api<void>(`/me/classes/${classId}`, { method: 'DELETE' });

/** Loại người học khỏi lớp (RB-23). */
export const removeMember = (classId: string, accountId: string) =>
  api<void>(`/classes/${classId}/members/${accountId}`, {
    method: 'DELETE',
  });

/**
 * Khoá truy vấn chung của các khung dựa trên một lớp (chi tiết lớp, Bảng điểm…). Thao tác làm đổi danh sách lớp
 * gọi `invalidateApiQueries(classQueryKey(id))` để mọi khung cùng làm mới, không vá riêng từng nút.
 */
export const classQueryKey = (classId: string) => ['class', classId] as const;

/** Bài tôi đã giao cho một lớp (GET /assignments lọc classId), mới giao trước. */
export async function getClassAssignments(classId: string) {
  const page = await api<Paginated<AssignmentSummary>>('/assignments', {
    query: { classId, pageSize: PAGE_SIZE },
  });
  return [...page.data].sort((a, b) => ts(b.openedAt) - ts(a.openedAt));
}

/** Lỗi tự tạo khi người học trên URL không có trong danh sách lớp (đi theo nhánh Không có quyền). */
export const memberNotFound = () =>
  new ApiError(404, 'MEMBER_NOT_FOUND', tr(eClass, 'learner.memberNotFound'));
