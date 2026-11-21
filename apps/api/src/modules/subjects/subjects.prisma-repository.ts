import { Injectable, NotImplementedException } from '@nestjs/common';
import type { Semester } from '@aquora/contracts';
import type { Classroom, Subject } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  NewSubject,
  NewSubjectClass,
  SubjectListFilter,
  SubjectListItem,
  SubjectPatch,
  SubjectsRepository,
  SubjectWithContent,
} from './subjects.repository';

/** Cài đặt Prisma (F10). Mẫu: ClassesPrismaRepository; danh sách chạy findMany và count song song. */
@Injectable()
export class SubjectsPrismaRepository implements SubjectsRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(
    filter: SubjectListFilter,
  ): Promise<{ items: SubjectListItem[]; total: number }> {
    throw new NotImplementedException(
      `TODO(SCRUM-145): subject.findMany where ownerId ${filter.ownerId}, orgId ${filter.orgId}, archived ${filter.archived ?? false}, q "${filter.q ?? ''}", include _count classes, quizzes; và count (database ${this.prisma.isConfigured ? 'đã nối' : 'chưa nối'})`,
    );
  }

  findById(id: string): Promise<SubjectWithContent | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-145): subject.findUnique ${id} include _count, classes (kèm _count members chưa bị loại), quizzes (kèm quiz và _count questions)`,
    );
  }

  findByCode(ownerId: string, code: string): Promise<Subject | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-145): subject.findUnique where ownerId_code (${ownerId}, ${code})`,
    );
  }

  create(data: NewSubject): Promise<SubjectWithContent> {
    throw new NotImplementedException(
      `TODO(SCRUM-145): subject.create ${data.code} cho ${data.ownerId}`,
    );
  }

  update(id: string, patch: SubjectPatch): Promise<SubjectWithContent> {
    throw new NotImplementedException(
      `TODO(SCRUM-145): subject.update ${id} ${JSON.stringify(patch)}`,
    );
  }

  findOwnedQuizIds(ownerId: string, quizIds: string[]): Promise<string[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-145): quiz.findMany where ownerId ${ownerId}, id in ${quizIds.length} id, select id`,
    );
  }

  addQuizzes(subjectId: string, quizIds: string[]): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-145): subjectQuiz.createMany skipDuplicates cho môn ${subjectId}, ${quizIds.length} quiz`,
    );
  }

  removeQuiz(subjectId: string, quizId: string): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-145): subjectQuiz.deleteMany where subjectId ${subjectId}, quizId ${quizId}`,
    );
  }

  findClassById(classId: string): Promise<Classroom | null> {
    return this.prisma.db.classroom.findUnique({ where: { id: classId } });
  }

  createClass(data: NewSubjectClass): Promise<Classroom> {
    throw new NotImplementedException(
      `TODO(SCRUM-145): classroom.create "${data.name}" mã ${data.code} cho môn ${data.subjectId}, ${data.semester} ${data.academicYear}`,
    );
  }

  assignClass(
    classId: string,
    subjectId: string,
    semester: Semester,
    academicYear: string,
  ): Promise<Classroom> {
    throw new NotImplementedException(
      `TODO(SCRUM-145): classroom.update ${classId} subjectId ${subjectId}, ${semester} ${academicYear}`,
    );
  }
}
