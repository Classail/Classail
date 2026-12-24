import { Injectable } from '@nestjs/common';
import type { Semester } from '@classail/contracts';
import { Prisma } from '../../generated/prisma/client';
import type { Classroom, Subject } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ensurePersonalSpace } from '../classes/classes.prisma-repository';
import type {
  AssignedClass,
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

  ensurePersonalSpace(owner: { id: string; name: string }): Promise<string> {
    return ensurePersonalSpace(this.prisma.db, owner);
  }

  private readonly contentInclude = {
    org: { select: { name: true, kind: true } },
    _count: { select: { classes: true, quizzes: true } },
    classes: {
      orderBy: { createdAt: 'desc' as const },
      include: {
        org: { select: { name: true, kind: true } },
        _count: { select: { members: { where: { removedAt: null } } } },
      },
    },
    quizzes: {
      orderBy: { addedAt: 'desc' as const },
      include: {
        quiz: {
          select: {
            id: true,
            title: true,
            status: true,
            updatedAt: true,
            ownerId: true,
            _count: { select: { questions: true } },
          },
        },
      },
    },
  } as const;

  list(
    filter: SubjectListFilter,
  ): Promise<{ items: SubjectListItem[]; total: number }> {
    const where = {
      ownerId: filter.ownerId,
      archivedAt:
        filter.archived === undefined
          ? undefined
          : filter.archived
            ? { not: null }
            : null,
      ...(filter.q
        ? {
            OR: [
              { code: { contains: filter.q, mode: 'insensitive' as const } },
              { name: { contains: filter.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const include = {
      _count: { select: { classes: true, quizzes: true } },
    } as const;
    return Promise.all([
      this.prisma.db.subject.findMany({
        where,
        orderBy: filter.orderBy,
        skip: filter.skip,
        take: filter.take,
        include,
      }),
      this.prisma.db.subject.count({ where }),
    ]).then(([items, total]) => ({ items, total }));
  }

  findById(id: string): Promise<SubjectWithContent | null> {
    return this.prisma.db.subject.findUnique({
      where: { id },
      include: this.contentInclude,
    });
  }

  findByCode(ownerId: string, code: string): Promise<Subject | null> {
    return this.prisma.db.subject.findUnique({
      where: { ownerId_code: { ownerId, code } },
    });
  }

  create(data: NewSubject): Promise<SubjectWithContent> {
    return this.prisma.db.subject.create({
      data,
      include: this.contentInclude,
    });
  }

  update(id: string, patch: SubjectPatch): Promise<SubjectWithContent> {
    return this.prisma.db.subject.update({
      where: { id },
      data: patch,
      include: this.contentInclude,
    });
  }

  findOwnedQuizIds(ownerId: string, quizIds: string[]): Promise<string[]> {
    if (quizIds.length === 0) return Promise.resolve([]);
    return this.prisma.db.quiz
      .findMany({
        where: { ownerId, id: { in: quizIds } },
        select: { id: true },
      })
      .then((quizzes) => quizzes.map((quiz) => quiz.id));
  }

  addQuizzes(subjectId: string, quizIds: string[]): Promise<void> {
    if (quizIds.length === 0) return Promise.resolve();
    return this.prisma.db.subjectQuiz
      .createMany({
        data: quizIds.map((quizId) => ({ subjectId, quizId })),
        skipDuplicates: true,
      })
      .then(() => undefined);
  }

  removeQuiz(subjectId: string, quizId: string): Promise<void> {
    return this.prisma.db.subjectQuiz
      .deleteMany({ where: { subjectId, quizId } })
      .then(() => undefined);
  }

  findClassById(classId: string): Promise<Classroom | null> {
    return this.prisma.db.classroom.findUnique({ where: { id: classId } });
  }

  createClass(data: NewSubjectClass): Promise<Classroom> {
    return this.prisma.db.classroom.create({
      data: {
        orgId: data.orgId,
        ownerId: data.ownerId,
        subjectId: data.subjectId,
        name: data.name,
        code: data.code,
        semester: data.semester,
        academicYear: data.academicYear,
        liveForm:
          data.liveForm === null || data.liveForm === undefined
            ? Prisma.JsonNull
            : (data.liveForm as Prisma.InputJsonValue),
      },
    });
  }

  assignClass(
    classId: string,
    subjectId: string,
    semester: Semester,
    academicYear: string,
  ): Promise<AssignedClass> {
    return this.prisma.db.classroom.update({
      where: { id: classId },
      data: { subjectId, semester, academicYear },
      include: {
        org: { select: { name: true, kind: true } },
        _count: { select: { members: { where: { removedAt: null } } } },
        subject: { select: { id: true, code: true } },
      },
    });
  }
}
