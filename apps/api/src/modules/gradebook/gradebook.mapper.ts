import type {
  ClassGradebook,
  GradebookCell,
  GradebookColumn,
} from '@aquora/contracts';
import { POINTS_PER_CORRECT } from '@aquora/contracts';
import type {
  GradebookActivity,
  GradebookStudent,
} from './gradebook.repository';

// Dựng bảng điểm từ danh sách sinh viên và hoạt động (RB-60). Làm sẵn vì là phép tính thuần, có test.

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Ô từ số câu đúng; kết quả có sẵn điểm (bài tự luận) thì dùng điểm đó. */
export function toGradebookCell(
  correctCount: number,
  questionCount: number,
  gradedQuestionCount = questionCount,
  graded?: { points?: number; grade10?: number },
): GradebookCell {
  if (graded?.grade10 !== undefined)
    return {
      correctCount,
      score: graded.points ?? 0,
      grade10: round2(graded.grade10),
    };
  return {
    correctCount,
    score: correctCount * POINTS_PER_CORRECT,
    grade10:
      gradedQuestionCount > 0
        ? round2((correctCount / gradedQuestionCount) * 10)
        : 0,
  };
}

/** Trung bình thang 10 của các ô có điểm; ô trống không tính 0 (RB-60). */
export function average10(
  cells: readonly (GradebookCell | null)[],
): number | null {
  const graded = cells.filter((c): c is GradebookCell => c !== null);
  if (graded.length === 0) return null;
  return round2(graded.reduce((sum, c) => sum + c.grade10, 0) / graded.length);
}

export function toGradebookColumn(
  activity: GradebookActivity,
): GradebookColumn {
  return {
    activityId: activity.activityId,
    type: activity.type,
    title: activity.title,
    publishedAt: activity.publishedAt.toISOString(),
    questionCount: activity.questionCount,
    gradedQuestionCount: activity.gradedQuestionCount,
  };
}

/**
 * Cột xếp theo mốc công bố; dòng theo thứ tự danh sách lớp. Người đã rời lớp chỉ có dòng khi có ít nhất một điểm,
 * gắn `left` và xếp sau người đang học (RB-60, G9).
 */
export function toClassGradebook(
  classroom: { id: string; name: string },
  students: readonly GradebookStudent[],
  activities: readonly GradebookActivity[],
): ClassGradebook {
  const sorted = [...activities].sort(
    (a, b) => a.publishedAt.getTime() - b.publishedAt.getTime(),
  );
  const lookup = sorted.map(
    (a) => new Map(a.results.map((r) => [r.accountId, r])),
  );
  return {
    classId: classroom.id,
    className: classroom.name,
    columns: sorted.map(toGradebookColumn),
    rows: [
      ...students.filter((s) => !s.left),
      ...students.filter((s) => s.left),
    ]
      .map((s) => {
        const cells = sorted.map((a, k) => {
          const result = lookup[k].get(s.accountId);
          return result === undefined ? null : toActivityCell(a, result);
        });
        return {
          accountId: s.accountId,
          studentId: s.studentId,
          name: s.name,
          activated: s.activated,
          left: s.left,
          cells,
          average10: average10(cells),
        };
      })
      .filter((row) => !row.left || row.cells.some((c) => c !== null)),
  };
}

/** Ô của một kết quả ở một hoạt động: chấm theo số câu có chấm, bài tự luận dùng điểm đã duyệt. */
export function toActivityCell(
  activity: GradebookActivity,
  result: GradebookActivity['results'][number],
): GradebookCell {
  return toGradebookCell(
    result.correctCount,
    activity.questionCount,
    activity.gradedQuestionCount ?? activity.questionCount,
    result,
  );
}
