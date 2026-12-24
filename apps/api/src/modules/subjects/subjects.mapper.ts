import type {
  ClassSummary,
  Semester,
  SubjectDetail,
  SubjectSummary,
  SubjectTermGroup,
} from '@classail/contracts';
import { orgNameOf } from '../classes/classes.mapper';
import type {
  SubjectListItem,
  SubjectWithContent,
} from './subjects.repository';

// Đổi bản ghi database sang response ở @classail/contracts. Làm sẵn vì chỉ chép trường và gom nhóm.

export function toSubjectSummary(subject: SubjectListItem): SubjectSummary {
  return {
    id: subject.id,
    code: subject.code,
    name: subject.name,
    archived: subject.archivedAt !== null,
    classCount: subject._count.classes,
    quizCount: subject._count.quizzes,
    createdAt: subject.createdAt.toISOString(),
  };
}

const SEMESTER_ORDER: Record<Semester, number> = { HK1: 1, HK2: 2, HK3: 3 };

/** Gom lớp theo năm học và học kỳ, mới nhất trước; lớp thiếu học kỳ ở nhóm cuối. */
export function toSubjectDetail(subject: SubjectWithContent): SubjectDetail {
  const groups = new Map<string, SubjectTermGroup>();
  for (const c of subject.classes) {
    const key = `${c.academicYear ?? ''}|${c.semester ?? ''}`;
    const group = groups.get(key) ?? {
      academicYear: c.academicYear,
      semester: c.semester,
      classes: [],
    };
    const summary: ClassSummary = {
      id: c.id,
      name: c.name,
      code: c.code,
      archived: c.archivedAt !== null,
      memberCount: c._count.members,
      createdAt: c.createdAt.toISOString(),
      subjectId: subject.id,
      subjectCode: subject.code,
      semester: c.semester,
      academicYear: c.academicYear,
      orgName: orgNameOf(c.org),
    };
    group.classes.push(summary);
    groups.set(key, group);
  }
  const rank = (g: SubjectTermGroup) =>
    g.academicYear
      ? Number(g.academicYear.slice(0, 4)) * 10 +
        (g.semester ? SEMESTER_ORDER[g.semester] : 0)
      : -1;
  return {
    ...toSubjectSummary(subject),
    orgId: subject.orgId,
    orgName: orgNameOf(subject.org),
    terms: [...groups.values()].sort((a, b) => rank(b) - rank(a)),
    quizzes: subject.quizzes.map((sq) => ({
      id: sq.quiz.id,
      title: sq.quiz.title,
      status: sq.quiz.status,
      questionCount: sq.quiz._count.questions,
      updatedAt: sq.quiz.updatedAt.toISOString(),
      addedAt: sq.addedAt.toISOString(),
    })),
  };
}
