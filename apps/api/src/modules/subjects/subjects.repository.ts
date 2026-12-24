import type { Semester } from '@classail/contracts';
import type {
  Classroom,
  Organization,
  Quiz,
  Subject,
  SubjectQuiz,
} from '../../generated/prisma/client';

export const SUBJECTS_REPOSITORY = Symbol('SUBJECTS_REPOSITORY');

/** Lớp sau khi xếp vào môn: kèm chỗ chứa, số người học đang học (removedAt null) và môn để dựng ClassSummary. */
export type AssignedClass = Classroom & {
  org: Pick<Organization, 'name' | 'kind'>;
  _count: { members: number };
  subject: Pick<Subject, 'id' | 'code'> | null;
};

/** Một dòng ở trang Môn học của tôi: kèm số lớp, số quiz. */
export type SubjectListItem = Subject & {
  _count: { classes: number; quizzes: number };
};

/** Môn đầy đủ (F10): lớp kèm số người học, quiz trong kho kèm số câu. */
export type SubjectWithContent = SubjectListItem & {
  org: Pick<Organization, 'name' | 'kind'>;
  classes: (Classroom & {
    org: Pick<Organization, 'name' | 'kind'>;
    _count: { members: number };
  })[];
  quizzes: (SubjectQuiz & {
    quiz: Pick<Quiz, 'id' | 'title' | 'status' | 'updatedAt' | 'ownerId'> & {
      _count: { questions: number };
    };
  })[];
};

export interface SubjectListFilter {
  ownerId: string;
  archived?: boolean;
  q?: string;
  skip: number;
  take: number;
  orderBy: Partial<Record<'code' | 'name' | 'createdAt', 'asc' | 'desc'>>;
}

export interface NewSubject {
  orgId: string;
  ownerId: string;
  code: string;
  name: string;
}

export interface SubjectPatch {
  code?: string;
  name?: string;
  archivedAt?: Date | null;
}

export interface NewSubjectClass {
  orgId: string;
  ownerId: string;
  subjectId: string;
  name: string;
  code: string;
  semester: Semester;
  academicYear: string;
  liveForm: unknown;
}

/** Truy cập dữ liệu môn học. Service chỉ biết interface này (ADR-0002 mục 4). */
export interface SubjectsRepository {
  /** Id không gian cá nhân của `owner`, tạo khi chưa có (RB-122); cùng cài đặt với ClassesRepository. */
  ensurePersonalSpace(owner: { id: string; name: string }): Promise<string>;
  list(
    filter: SubjectListFilter,
  ): Promise<{ items: SubjectListItem[]; total: number }>;
  findById(id: string): Promise<SubjectWithContent | null>;
  findByCode(ownerId: string, code: string): Promise<Subject | null>;
  create(data: NewSubject): Promise<SubjectWithContent>;
  update(id: string, patch: SubjectPatch): Promise<SubjectWithContent>;
  /** Quiz của ownerId trong quizIds (quiz của người khác bị bỏ qua). */
  findOwnedQuizIds(ownerId: string, quizIds: string[]): Promise<string[]>;
  /** Thêm quiz vào kho, quiz đã có thì bỏ qua (createMany skipDuplicates). */
  addQuizzes(subjectId: string, quizIds: string[]): Promise<void>;
  removeQuiz(subjectId: string, quizId: string): Promise<void>;
  findClassById(classId: string): Promise<Classroom | null>;
  /** Tạo lớp của môn với mã lớp đã sinh; mã trùng thì service sinh lại (giống ClassesService.create). */
  createClass(data: NewSubjectClass): Promise<Classroom>;
  /** Xếp lớp vào môn; trả lớp kèm số người học đang học và môn vừa xếp để dựng ClassSummary. */
  assignClass(
    classId: string,
    subjectId: string,
    semester: Semester,
    academicYear: string,
  ): Promise<AssignedClass>;
}
