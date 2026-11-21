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

export function toGradebookCell(
  correctCount: number,
  questionCount: number,
): GradebookCell {
  return {
    correctCount,
    score: correctCount * POINTS_PER_CORRECT,
    grade10:
      questionCount > 0 ? round2((correctCount / questionCount) * 10) : 0,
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
  };
}

/** Cột xếp theo mốc công bố; dòng theo thứ tự danh sách lớp. */
export function toClassGradebook(
  classroom: { id: string; name: string },
  students: readonly GradebookStudent[],
  activities: readonly GradebookActivity[],
): ClassGradebook {
  const sorted = [...activities].sort(
    (a, b) => a.publishedAt.getTime() - b.publishedAt.getTime(),
  );
  const lookup = sorted.map(
    (a) => new Map(a.results.map((r) => [r.accountId, r.correctCount])),
  );
  return {
    classId: classroom.id,
    className: classroom.name,
    columns: sorted.map(toGradebookColumn),
    rows: students.map((s) => {
      const cells = sorted.map((a, k) => {
        const correct = lookup[k].get(s.accountId);
        return correct === undefined
          ? null
          : toGradebookCell(correct, a.questionCount);
      });
      return {
        accountId: s.accountId,
        studentId: s.studentId,
        name: s.name,
        activated: s.activated,
        cells,
        average10: average10(cells),
      };
    }),
  };
}
