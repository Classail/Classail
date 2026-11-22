import type { GradebookActivityType } from '@aquora/contracts';

export const activityLabel: Record<GradebookActivityType, string> = {
  ASSIGNMENT: 'Bài về nhà',
  LIVE: 'Phiên trực tiếp',
  PAPER_EXAM: 'Kiểm tra giấy',
  ESSAY_EXAM: 'Bài tự luận',
};
