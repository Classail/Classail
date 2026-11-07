// Quy ước chung của REST API (docs/backend/rest-api.md mục 1).

export type Id = string;
/** Thời gian ISO 8601 UTC, ví dụ 2026-11-07T08:00:00.000Z. */
export type IsoDate = string;

export interface PageQuery {
  /** Từ 1, mặc định 1. */
  page?: number;
  /** Mặc định 20, tối đa 100. */
  pageSize?: number;
  /** Tên trường, thêm "-" để giảm dần, ví dụ "-updatedAt". */
  sort?: string;
  /** Tìm theo chữ. */
  q?: string;
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

/** Response có mốc giờ máy chủ để tính timer theo giờ máy chủ (NFR-09). */
export interface WithServerTime {
  serverTime: IsoDate;
}

/** Bản chụp một câu hỏi khi mở hoạt động (RB-04). */
export interface QuestionSnapshot {
  text: string;
  options: [string, string, string, string];
  correctIndex: number;
}

/** Câu hỏi gửi cho người làm bài hay người chơi: không có đáp án đúng (RB-16). */
export interface QuestionForPlayer {
  index: number;
  text: string;
  options: [string, string, string, string];
}
