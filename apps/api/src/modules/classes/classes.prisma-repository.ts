import { Injectable } from '@nestjs/common';
import type { LiveForm } from '@aquora/contracts';
import { Prisma } from '../../generated/prisma/client';
import type { ClassMember, Classroom } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  ClassesRepository,
  ClassListFilter,
  ClassListItem,
  ClassMemberWithAccount,
  ClassroomWithStats,
  MyClassItem,
  NewClassroom,
} from './classes.repository';

@Injectable()
export class ClassesPrismaRepository implements ClassesRepository {
  // `protected` thay cho `private` (khác quizzes): khi mọi hàm còn TODO, tsc (noUnusedLocals) báo lỗi thuộc tính private chưa đọc.
  constructor(protected readonly prisma: PrismaService) {}

  async listByOwner(
    filter: ClassListFilter,
  ): Promise<{ items: ClassListItem[]; total: number }> {
    const where = {
      ownerId: filter.ownerId,
      orgId: filter.orgId,
      ...(filter.archived === undefined
        ? {}
        : { archivedAt: filter.archived ? { not: null } : null }),
      ...(filter.q
        ? { name: { contains: filter.q, mode: 'insensitive' as const } }
        : {}),
    };
    const include = {
      _count: { select: { members: { where: { removedAt: null } } } },
    } as const;
    const [items, total] = await this.prisma.db.$transaction([
      this.prisma.db.classroom.findMany({
        where,
        orderBy: filter.orderBy,
        skip: filter.skip,
        take: filter.take,
        include,
      }),
      this.prisma.db.classroom.count({ where }),
    ]);
    return { items, total };
  }

  findById(id: string): Promise<ClassroomWithStats | null> {
    return this.prisma.db.classroom.findUnique({
      where: { id },
      include: {
        org: { select: { name: true } },
        _count: { select: { members: { where: { removedAt: null } } } },
      },
    });
  }

  findByCode(code: string): Promise<Classroom | null> {
    return this.prisma.db.classroom.findUnique({ where: { code } });
  }

  async codeExists(code: string): Promise<boolean> {
    const count = await this.prisma.db.classroom.count({ where: { code } });
    return count > 0;
  }

  create(data: NewClassroom): Promise<ClassroomWithStats> {
    return this.prisma.db.classroom.create({
      data,
      include: {
        org: { select: { name: true } },
        _count: { select: { members: { where: { removedAt: null } } } },
      },
    });
  }

  rename(id: string, name: string): Promise<ClassroomWithStats> {
    return this.prisma.db.classroom.update({
      where: { id },
      data: { name },
      include: {
        org: { select: { name: true } },
        _count: { select: { members: { where: { removedAt: null } } } },
      },
    });
  }

  setLiveForm(id: string, form: LiveForm): Promise<ClassroomWithStats> {
    return this.prisma.db.classroom.update({
      where: { id },
      data: { liveForm: form as unknown as Prisma.InputJsonValue },
      include: {
        org: { select: { name: true } },
        _count: { select: { members: { where: { removedAt: null } } } },
      },
    });
  }

  archive(id: string, at: Date): Promise<ClassroomWithStats> {
    return this.prisma.db.classroom.update({
      where: { id },
      data: { archivedAt: at },
      include: {
        org: { select: { name: true } },
        _count: { select: { members: { where: { removedAt: null } } } },
      },
    });
  }

  async setCode(id: string, code: string): Promise<void> {
    await this.prisma.db.classroom.update({ where: { id }, data: { code } });
  }

  listMembers(classId: string): Promise<ClassMemberWithAccount[]> {
    return this.prisma.db.classMember.findMany({
      where: { classId, removedAt: null },
      include: { account: { select: { name: true, email: true } } },
      orderBy: { account: { name: 'asc' } },
    });
  }

  findMember(classId: string, accountId: string): Promise<ClassMember | null> {
    return this.prisma.db.classMember.findUnique({
      where: { classId_accountId: { classId, accountId } },
    });
  }

  upsertMember(classId: string, accountId: string, at: Date): Promise<void> {
    return this.prisma.db.classMember
      .upsert({
        where: { classId_accountId: { classId, accountId } },
        create: { classId, accountId, joinedAt: at },
        update: { removedAt: null, joinedAt: at },
      })
      .then(() => undefined);
  }

  markMemberRemoved(
    classId: string,
    accountId: string,
    at: Date,
  ): Promise<void> {
    return this.prisma.db.classMember
      .update({
        where: { classId_accountId: { classId, accountId } },
        data: { removedAt: at },
      })
      .then(() => undefined);
  }

  listByMember(accountId: string): Promise<MyClassItem[]> {
    return this.prisma.db.classMember.findMany({
      where: { accountId, removedAt: null },
      include: {
        classroom: {
          include: {
            owner: { select: { name: true } },
            org: { select: { name: true } },
            _count: { select: { members: { where: { removedAt: null } } } },
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });
  }
}
