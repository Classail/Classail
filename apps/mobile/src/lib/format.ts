import type {
  EssayExamStatus,
  PaperExamStatus,
  Semester,
} from '@classail/contracts';

const SEMESTER_LABEL: Record<Semester, string> = {
  HK1: 'HK1',
  HK2: 'HK2',
  HK3: 'HK hè',
};

/** "CSC10004 · HK1 2026-2027"; bỏ phần không có. */
export function classMeta(c: {
  subjectCode?: string | null;
  semester?: Semester | null;
  academicYear?: string | null;
}): string {
  const term = [c.semester ? SEMESTER_LABEL[c.semester] : null, c.academicYear]
    .filter(Boolean)
    .join(' ');
  return [c.subjectCode, term].filter(Boolean).join(' · ');
}

export const PAPER_EXAM_STATUS_LABEL: Record<PaperExamStatus, string> = {
  DRAFT: 'Nháp',
  SCANNING: 'Đang nhận phiếu',
  PUBLISHED: 'Đã công bố',
};

export const ESSAY_EXAM_STATUS_LABEL: Record<EssayExamStatus, string> = {
  DRAFT: 'Nháp',
  COLLECTING: 'Đang nhận bài',
  PUBLISHED: 'Đã công bố',
};

/** Điểm kiểu Việt Nam: 8,25. */
export function formatPoints(n: number): string {
  return n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
}
