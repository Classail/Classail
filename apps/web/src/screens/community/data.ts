import type {
  ClassPrivacy,
  JoinClassRequest,
  JoinClassResponse,
  Paginated,
  PublicClassAssignment,
  PublicClassDetail,
  PublicClassPostView,
  PublicClassSummary,
} from '@classail/contracts';
import { api } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';

/** Số nhóm, số bài mỗi lần tải; nút Tải thêm lấy trang tiếp theo. */
const PAGE_SIZE = 24;

/** Nhóm trong Cộng đồng (RB-145); máy chủ lọc nhóm ẩn, lưu trữ và chưa bật hiện. */
export const fetchCommunity = (query: {
  q?: string;
  privacy?: ClassPrivacy;
  page: number;
}) =>
  api<Paginated<PublicClassSummary>>('/public-classes', {
    query: { ...query, pageSize: PAGE_SIZE },
  });

/** Trang giới thiệu một nhóm; nhóm bị ẩn hay không tồn tại đều trả CLASS_NOT_FOUND. */
export const fetchCommunityGroup = (id: string) =>
  api<PublicClassDetail>(`/public-classes/${id}`);

/** Bài của nhóm Công khai, không có câu hỏi, đáp án hay điểm. */
export const fetchCommunityAssignments = (id: string, page: number) =>
  api<Paginated<PublicClassAssignment>>(`/public-classes/${id}/assignments`, {
    query: { page, pageSize: PAGE_SIZE },
  });

/** Bảng tin của nhóm Công khai, không có PIN hay điểm (RB-147). */
export const fetchCommunityPosts = (id: string, page: number) =>
  api<Paginated<PublicClassPostView>>(`/public-classes/${id}/posts`, {
    query: { page, pageSize: PAGE_SIZE },
  });

/** Tham gia hoặc xin vào; máy chủ quyết theo loại nhóm lúc nhận (RB-144). */
export const joinGroup = (id: string, message?: string) =>
  api<JoinClassResponse>(`/public-classes/${id}/join`, {
    method: 'POST',
    body: (message ? { message } : {}) satisfies JoinClassRequest,
  });

export const cancelJoin = (id: string) =>
  api<void>(`/public-classes/${id}/join`, { method: 'DELETE' });

/** Máy chủ đã có Cộng đồng của nhóm chưa; chưa thì Tạo nhóm chưa mở phần mô tả và Công khai. */
export function useCommunityReady(): boolean {
  const q = useApiQuery(['community-ready'], () =>
    api<Paginated<PublicClassSummary>>('/public-classes', {
      query: { pageSize: 1 },
    }),
  );
  return q.data !== undefined;
}
