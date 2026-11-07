import { Injectable, NotImplementedException } from '@nestjs/common';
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

  listByOwner(
    filter: ClassListFilter,
  ): Promise<{ items: ClassListItem[]; total: number }> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): trong một $transaction, findMany + count classroom where ownerId ${filter.ownerId}, orgId ${filter.orgId}, archivedAt ${filter.archived === undefined ? 'bất kỳ' : filter.archived ? 'not null' : 'null'}, name contains "${filter.q ?? ''}" mode insensitive; orderBy ${JSON.stringify(filter.orderBy)}, skip ${filter.skip}, take ${filter.take}; include _count select { members: { where: { removedAt: null } } }`,
    );
  }

  findById(id: string): Promise<ClassroomWithStats | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): findUnique classroom ${id}, include org select { name } và _count select { members: { where: { removedAt: null } } }`,
    );
  }

  findByCode(code: string): Promise<Classroom | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): findUnique classroom where code = "${code}" (cột code @unique)`,
    );
  }

  codeExists(code: string): Promise<boolean> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): count classroom where code = "${code}" > 0`,
    );
  }

  create(data: NewClassroom): Promise<ClassroomWithStats> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): create classroom "${data.name}" (orgId ${data.orgId}, ownerId ${data.ownerId}, code ${data.code}), include org select { name } và _count members`,
    );
  }

  rename(id: string, name: string): Promise<ClassroomWithStats> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): update classroom ${id} đặt name "${name}", include org select { name } và _count members (removedAt null)`,
    );
  }

  archive(id: string, at: Date): Promise<ClassroomWithStats> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): update classroom ${id} đặt archivedAt ${at.toISOString()}, include org select { name } và _count members (removedAt null)`,
    );
  }

  setCode(id: string, code: string): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): update classroom ${id} đặt code ${code}; trùng unique (P2002) thì để lỗi nổi lên cho service thử mã khác`,
    );
  }

  listMembers(classId: string): Promise<ClassMemberWithAccount[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): findMany classMember where classId ${classId}, removedAt null; include account select { name, email }; orderBy account.name asc`,
    );
  }

  findMember(classId: string, accountId: string): Promise<ClassMember | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): findUnique classMember where classId_accountId { ${classId}, ${accountId} }`,
    );
  }

  upsertMember(classId: string, accountId: string, at: Date): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): upsert classMember classId_accountId { ${classId}, ${accountId} }: create joinedAt ${at.toISOString()}; update removedAt null, joinedAt ${at.toISOString()} (khoá chính chặn dòng trùng khi gọi lặp)`,
    );
  }

  markMemberRemoved(
    classId: string,
    accountId: string,
    at: Date,
  ): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): update classMember classId_accountId { ${classId}, ${accountId} } đặt removedAt ${at.toISOString()}; không delete (RB-23)`,
    );
  }

  listByMember(accountId: string): Promise<MyClassItem[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): findMany classMember where accountId ${accountId}, removedAt null; include classroom { include owner select { name }, org select { name } }; orderBy joinedAt desc`,
    );
  }
}
