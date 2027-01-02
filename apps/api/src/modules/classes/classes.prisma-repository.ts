import { Injectable } from '@nestjs/common';
import type { LiveForm } from '@classail/contracts';
import { Prisma } from '../../generated/prisma/client';
import type {
  Account,
  ClassMember,
  ClassMemberRemoval,
  MemberStatus,
} from '../../generated/prisma/client';
import {
  emailIs,
  PrismaService,
} from '../../infrastructure/prisma/prisma.service';
import { AppError } from '../../common/errors/app-error';
import { avatarSelect } from '../accounts/avatar.image-store';
import type {
  ClassesRepository,
  ClassListFilter,
  ClassListItem,
  ClassMemberWithAccount,
  ClassroomForJoin,
  ClassroomWithStats,
  ImportAccountInfo,
  MemberRoleChange,
  MyClassItem,
  NewClassroom,
  OrgMemberStudentInfo,
} from './classes.repository';

/**
 * Không gian cá nhân của chủ lớp (RB-122, DR-36): tổ chức loại PERSONAL, chỉ là chỗ chứa lớp, môn và danh bạ sinh viên.
 * Mô-đun classes và subjects dùng chung. Tên là tên chủ, chỉ để tra cứu trong database. Hai request cùng lúc: bên sau
 * vướng unique owner_id thì đọc lại dòng vừa tạo. Không đặt activeOrgId, không ghi org_members cho chủ (RB-123).
 */
export async function ensurePersonalSpace(
  db: PrismaService['db'],
  owner: { id: string; name: string },
): Promise<string> {
  const where = { ownerId: owner.id };
  const existing = await db.organization.findUnique({
    where,
    select: { id: true },
  });
  if (existing) return existing.id;
  try {
    const created = await db.organization.create({
      data: { name: owner.name, kind: 'PERSONAL', ownerId: owner.id },
      select: { id: true },
    });
    return created.id;
  } catch (error) {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) ||
      error.code !== 'P2002'
    )
      throw error;
    const winner = await db.organization.findUniqueOrThrow({
      where,
      select: { id: true },
    });
    return winner.id;
  }
}

const ACTIVE_ADMIN = { role: 'ADMIN', removedAt: null } as const;

/** Phần kèm theo của mọi lớp trả cho Chủ nhóm và Admin. */
const listInclude = {
  org: { select: { name: true, kind: true } },
  subject: { select: { id: true, code: true } },
  members: {
    where: ACTIVE_ADMIN,
    select: { accountId: true, role: true, removedAt: true },
  },
  _count: {
    select: {
      members: { where: { removedAt: null } },
      assignments: { where: { status: 'OPEN' } },
    },
  },
} satisfies Prisma.ClassroomInclude;

const detailInclude = {
  ...listInclude,
  owner: { select: { name: true, email: true, ...avatarSelect } },
} satisfies Prisma.ClassroomInclude;

/** Tài khoản của một thành viên kèm MSSV, trạng thái trong danh bạ của chỗ chứa lớp. */
const memberAccountInclude = (classId: string) =>
  ({
    account: {
      select: {
        name: true,
        email: true,
        ...avatarSelect,
        memberships: {
          where: {
            removedAt: null,
            org: { classes: { some: { id: classId } } },
          },
          select: { studentId: true, status: true },
        },
      },
    },
  }) satisfies Prisma.ClassMemberInclude;

const accountInfoSelect = {
  id: true,
  kind: true,
  name: true,
  email: true,
  termsAcceptedAt: true,
  memberships: {
    where: { removedAt: null },
    select: { status: true },
  },
} satisfies Prisma.AccountSelect;

@Injectable()
export class ClassesPrismaRepository implements ClassesRepository {
  // `protected` thay cho `private` (khác quizzes): khi mọi hàm còn TODO, tsc (noUnusedLocals) báo lỗi thuộc tính private chưa đọc.
  constructor(protected readonly prisma: PrismaService) {}

  ensurePersonalSpace(owner: { id: string; name: string }): Promise<string> {
    return ensurePersonalSpace(this.prisma.db, owner);
  }

  async listManaged(
    filter: ClassListFilter,
  ): Promise<{ items: ClassListItem[]; total: number }> {
    const where: Prisma.ClassroomWhereInput = {
      OR: [
        { ownerId: filter.accountId },
        { members: { some: { accountId: filter.accountId, ...ACTIVE_ADMIN } } },
      ],
      ...(filter.archived === undefined
        ? {}
        : { archivedAt: filter.archived ? { not: null } : null }),
      ...(filter.q
        ? { name: { contains: filter.q, mode: 'insensitive' } }
        : {}),
      ...(filter.subjectId
        ? { subjectId: filter.subjectId === 'none' ? null : filter.subjectId }
        : {}),
    };
    // Chạy song song, không bọc giao dịch: BEGIN và COMMIT tốn thêm hai lượt đi về database.
    const [items, total] = await Promise.all([
      this.prisma.db.classroom.findMany({
        where,
        orderBy: filter.orderBy,
        skip: filter.skip,
        take: filter.take,
        include: listInclude,
      }),
      this.prisma.db.classroom.count({ where }),
    ]);
    return { items, total };
  }

  findById(id: string): Promise<ClassroomWithStats | null> {
    return this.prisma.db.classroom.findUnique({
      where: { id },
      include: detailInclude,
    });
  }

  findByCode(code: string): Promise<ClassroomForJoin | null> {
    return this.prisma.db.classroom.findUnique({
      where: { code },
      include: { org: { select: { suspendedAt: true } } },
    });
  }

  async codeExists(code: string): Promise<boolean> {
    const count = await this.prisma.db.classroom.count({ where: { code } });
    return count > 0;
  }

  create(data: NewClassroom): Promise<ClassroomWithStats> {
    return this.prisma.db.classroom.create({
      data,
      include: detailInclude,
    });
  }

  rename(id: string, name: string): Promise<ClassroomWithStats> {
    return this.prisma.db.classroom.update({
      where: { id },
      data: { name },
      include: detailInclude,
    });
  }

  setLiveForm(id: string, form: LiveForm): Promise<ClassroomWithStats> {
    return this.prisma.db.classroom.update({
      where: { id },
      data: { liveForm: form as unknown as Prisma.InputJsonValue },
      include: detailInclude,
    });
  }

  archive(id: string, at: Date): Promise<ClassroomWithStats> {
    return this.prisma.db.classroom.update({
      where: { id },
      data: { archivedAt: at },
      include: detailInclude,
    });
  }

  unarchive(id: string): Promise<ClassroomWithStats> {
    return this.prisma.db.classroom.update({
      where: { id },
      data: { archivedAt: null },
      include: detailInclude,
    });
  }

  async setCode(id: string, code: string): Promise<void> {
    await this.prisma.db.classroom.update({ where: { id }, data: { code } });
  }

  listMembers(classId: string): Promise<ClassMemberWithAccount[]> {
    return this.prisma.db.classMember.findMany({
      where: { classId, removedAt: null },
      include: memberAccountInclude(classId),
      orderBy: { account: { name: 'asc' } },
    });
  }

  findMember(classId: string, accountId: string): Promise<ClassMember | null> {
    return this.prisma.db.classMember.findUnique({
      where: { classId_accountId: { classId, accountId } },
    });
  }

  findMemberWithAccount(
    classId: string,
    accountId: string,
  ): Promise<ClassMemberWithAccount | null> {
    return this.prisma.db.classMember.findUnique({
      where: { classId_accountId: { classId, accountId } },
      include: memberAccountInclude(classId),
    });
  }

  findAccountInfo(accountId: string): Promise<ImportAccountInfo | null> {
    return this.prisma.db.account.findUnique({
      where: { id: accountId },
      select: accountInfoSelect,
    });
  }

  setMemberRole({
    classId,
    accountId,
    role,
    at,
    adminLimit,
  }: MemberRoleChange): Promise<'OK' | 'NOT_MEMBER' | 'ADMIN_LIMIT'> {
    return this.prisma.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM classes WHERE id = ${classId}::uuid FOR UPDATE`;
      const where = { classId_accountId: { classId, accountId } };
      const member = await tx.classMember.findUnique({ where });
      if (!member || member.removedAt) return 'NOT_MEMBER';
      if (role === 'ADMIN') {
        const admins = await tx.classMember.count({
          where: { classId, accountId: { not: accountId }, ...ACTIVE_ADMIN },
        });
        if (admins >= adminLimit) return 'ADMIN_LIMIT';
      }
      await tx.classMember.update({ where, data: { role, roleSetAt: at } });
      if (role === 'ADMIN')
        await tx.attempt.updateMany({
          where: {
            accountId,
            status: 'IN_PROGRESS',
            assignment: { classId },
          },
          data: {
            status: 'AUTO_CLOSED',
            closeReason: 'ASSIGNMENT_CLOSED',
            closedAt: at,
            version: { increment: 1 },
          },
        });
      return 'OK';
    });
  }

  upsertMember(classId: string, accountId: string, at: Date): Promise<void> {
    return this.prisma.db.classMember
      .upsert({
        where: { classId_accountId: { classId, accountId } },
        create: { classId, accountId, joinedAt: at },
        update: {
          removedAt: null,
          removal: null,
          role: 'MEMBER',
          joinedAt: at,
        },
      })
      .then(() => undefined);
  }

  async markMemberRemoved(
    classId: string,
    accountId: string,
    at: Date,
    removal: ClassMemberRemoval,
  ): Promise<void> {
    await this.prisma.db.$transaction([
      this.prisma.db.classMember.updateMany({
        where: { classId, accountId, role: 'ADMIN' },
        data: { role: 'MEMBER', roleSetAt: at },
      }),
      this.prisma.db.classMember.update({
        where: { classId_accountId: { classId, accountId } },
        data: { removedAt: at, removal },
      }),
    ]);
  }

  listByMember(accountId: string): Promise<MyClassItem[]> {
    return this.prisma.db.classMember.findMany({
      where: { accountId, removedAt: null, role: 'MEMBER' },
      include: {
        classroom: {
          include: {
            owner: { select: { name: true, ...avatarSelect } },
            members: {
              where: ACTIVE_ADMIN,
              select: { account: { select: { name: true, ...avatarSelect } } },
              orderBy: { account: { name: 'asc' } },
            },
            org: { select: { name: true, kind: true } },
            _count: { select: { members: { where: { removedAt: null } } } },
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });
  }

  findOrgMemberByStudentId(
    orgId: string,
    studentId: string,
  ): Promise<OrgMemberStudentInfo | null> {
    return this.prisma.db.orgMember.findFirst({
      where: { orgId, studentId, removedAt: null },
      select: {
        id: true,
        orgId: true,
        accountId: true,
        studentId: true,
        email: true,
        name: true,
        role: true,
        status: true,
        expiresAt: true,
        activationTokenHash: true,
      },
    });
  }

  findOrgMemberByEmail(
    orgId: string,
    email: string,
  ): Promise<OrgMemberStudentInfo | null> {
    return this.prisma.db.orgMember.findFirst({
      where: {
        orgId,
        removedAt: null,
        email: emailIs(email),
      },
      select: {
        id: true,
        orgId: true,
        accountId: true,
        studentId: true,
        email: true,
        name: true,
        role: true,
        status: true,
        expiresAt: true,
        activationTokenHash: true,
      },
    });
  }

  findAccountByEmail(
    email: string,
  ): Promise<Pick<Account, 'id' | 'name' | 'email'> | null> {
    return this.prisma.db.account.findFirst({
      where: { email: emailIs(email) },
      select: { id: true, name: true, email: true },
    });
  }

  findOrgMembersByStudentIds(
    orgId: string,
    studentIds: string[],
  ): Promise<OrgMemberStudentInfo[]> {
    if (studentIds.length === 0) return Promise.resolve([]);
    return this.prisma.db.orgMember.findMany({
      where: { orgId, studentId: { in: studentIds }, removedAt: null },
      select: {
        id: true,
        orgId: true,
        accountId: true,
        studentId: true,
        email: true,
        name: true,
        role: true,
        status: true,
        expiresAt: true,
        activationTokenHash: true,
      },
    });
  }

  findOrgMembersByEmails(
    orgId: string,
    emails: string[],
  ): Promise<OrgMemberStudentInfo[]> {
    if (emails.length === 0) return Promise.resolve([]);
    return this.prisma.db.orgMember.findMany({
      where: {
        orgId,
        email: { in: emails, mode: 'insensitive' },
        removedAt: null,
      },
      select: {
        id: true,
        orgId: true,
        accountId: true,
        studentId: true,
        email: true,
        name: true,
        role: true,
        status: true,
        expiresAt: true,
        activationTokenHash: true,
      },
    });
  }

  findAccountsByEmails(emails: string[]): Promise<ImportAccountInfo[]> {
    if (emails.length === 0) return Promise.resolve([]);
    return this.prisma.db.account.findMany({
      where: { email: { in: emails, mode: 'insensitive' } },
      select: accountInfoSelect,
    });
  }

  private async importOneStudent(
    tx: Parameters<Parameters<typeof this.prisma.db.$transaction>[0]>[0],
    params: {
      orgId: string;
      classId: string;
      accountId: string;
      studentId: string;
      name: string;
      email: string;
      status: MemberStatus;
      invitedById: string;
      at: Date;
      expiresAt: Date;
      activationTokenHash: string | null;
    },
  ): Promise<{ isNewMember: boolean; orgMemberId: string }> {
    const existingOrgMember = await tx.orgMember.findFirst({
      where: {
        orgId: params.orgId,
        email: emailIs(params.email),
      },
    });

    // Chốt chặn cuối: không ghi trạng thái hay token kích hoạt vào dòng đang thuộc tài khoản khác (SCRUM-403).
    if (
      existingOrgMember?.accountId &&
      !existingOrgMember.removedAt &&
      existingOrgMember.accountId !== params.accountId
    )
      throw new AppError(
        'STUDENT_ID_CONFLICT',
        'Email này đang gắn với một tài khoản khác trong tổ chức.',
      );

    let isNewMember = false;
    let orgMemberId: string;
    if (!existingOrgMember) {
      isNewMember = true;
      const created = await tx.orgMember.create({
        data: {
          orgId: params.orgId,
          accountId: params.accountId,
          studentId: params.studentId,
          name: params.name,
          email: params.email.toLowerCase(),
          role: 'LEARNER',
          status: params.status,
          invitedById: params.invitedById,
          invitedAt: params.at,
          expiresAt: params.expiresAt,
          activationTokenHash: params.activationTokenHash,
        },
      });
      orgMemberId = created.id;
    } else {
      orgMemberId = existingOrgMember.id;
      if (existingOrgMember.removedAt) {
        // Người đã bị loại khỏi tổ chức được mời lại: khôi phục dòng cũ (giữ id, MSSV) với trạng thái mới.
        await tx.orgMember.update({
          where: { id: existingOrgMember.id },
          data: {
            accountId: params.accountId,
            studentId: params.studentId,
            name: params.name,
            email: params.email.toLowerCase(),
            role: 'LEARNER',
            status: params.status,
            invitedById: params.invitedById,
            invitedAt: params.at,
            expiresAt: params.expiresAt,
            respondedAt: null,
            activationTokenHash: params.activationTokenHash,
            removedAt: null,
          },
        });
      } else {
        const data: Prisma.OrgMemberUncheckedUpdateInput = {};
        if (!existingOrgMember.studentId && params.studentId)
          data.studentId = params.studentId;
        if (params.status === 'JOINED') {
          // Tài khoản đã kích hoạt: dòng INACTIVE, PENDING, DECLINED cũ thành JOINED (RB-56), giữ vai trò của dòng.
          if (existingOrgMember.status !== 'JOINED') {
            data.status = 'JOINED';
            data.respondedAt = params.at;
            data.activationTokenHash = null;
          }
        } else if (existingOrgMember.status === 'JOINED') {
          // Đã tham gia (kể cả vừa kích hoạt xong trong lúc nhập): không đưa về INACTIVE, PENDING, không ghi token.
        } else if (
          params.status === 'INACTIVE' &&
          existingOrgMember.status === 'INACTIVE'
        ) {
          // Tài khoản chưa kích hoạt được gửi lại email: lưu token mới để liên kết trong email dùng được.
          if (params.activationTokenHash) {
            data.activationTokenHash = params.activationTokenHash;
            data.expiresAt = params.expiresAt;
          }
        } else if (
          params.status !== 'PENDING' ||
          existingOrgMember.status !== 'PENDING' ||
          existingOrgMember.expiresAt <= params.at
        ) {
          // Mời lại (DECLINED, lời mời quá hạn) hoặc gửi liên kết kích hoạt cho dòng ở trạng thái khác: như
          // upsertInvitation ở organizations (RB-32). Lời mời PENDING còn hạn thì giữ nguyên.
          data.status = params.status;
          data.invitedById = params.invitedById;
          data.invitedAt = params.at;
          data.expiresAt = params.expiresAt;
          data.respondedAt = null;
          data.activationTokenHash = params.activationTokenHash;
        }
        if (Object.keys(data).length > 0) {
          await tx.orgMember.update({
            where: { id: existingOrgMember.id },
            data,
          });
        }
      }
    }

    // Người đang ở trong lớp (vào bằng mã, nay bổ sung MSSV) giữ ngày vào lớp; người đã bị loại thì vào lại.
    await tx.classMember.createMany({
      data: [
        {
          classId: params.classId,
          accountId: params.accountId,
          joinedAt: params.at,
        },
      ],
      skipDuplicates: true,
    });
    await tx.classMember.updateMany({
      where: {
        classId: params.classId,
        accountId: params.accountId,
        removedAt: { not: null },
      },
      data: {
        removedAt: null,
        removal: null,
        role: 'MEMBER',
        joinedAt: params.at,
      },
    });

    return { isNewMember, orgMemberId };
  }

  async importStudentToClass(params: {
    orgId: string;
    classId: string;
    accountId: string;
    studentId: string;
    name: string;
    email: string;
    status: MemberStatus;
    invitedById: string;
    at: Date;
    expiresAt: Date;
    activationTokenHash: string | null;
  }): Promise<{ isNewMember: boolean; orgMemberId: string }> {
    return this.prisma.db.$transaction((tx) =>
      this.importOneStudent(tx, params),
    );
  }

  async importStudentsToClassBatch(
    paramsList: {
      orgId: string;
      classId: string;
      accountId: string;
      studentId: string;
      name: string;
      email: string;
      status: MemberStatus;
      invitedById: string;
      at: Date;
      expiresAt: Date;
      activationTokenHash: string | null;
    }[],
  ): Promise<{ isNewMember: boolean; orgMemberId: string }[]> {
    return this.prisma.db.$transaction(async (tx) => {
      const results: { isNewMember: boolean; orgMemberId: string }[] = [];
      for (const params of paramsList) {
        results.push(await this.importOneStudent(tx, params));
      }
      return results;
    });
  }

  async findUnactivatedMembers(
    classId: string,
    orgId: string,
    accountId?: string,
  ): Promise<
    {
      accountId: string;
      email: string;
      name: string;
      orgMemberId: string;
      activationSentAt: Date | null;
      activationSendCount: number;
    }[]
  > {
    const where: { classId: string; removedAt: null; accountId?: string } = {
      classId,
      removedAt: null,
    };
    if (accountId) where.accountId = accountId;

    const classMembers = await this.prisma.db.classMember.findMany({
      where,
      include: {
        account: {
          select: {
            id: true,
            name: true,
            email: true,
            memberships: {
              where: { orgId, status: 'INACTIVE', removedAt: null },
              select: {
                id: true,
                activationSentAt: true,
                activationSendCount: true,
              },
            },
          },
        },
      },
    });

    return classMembers
      .filter((cm) => (cm.account.memberships?.length ?? 0) > 0)
      .map((cm) => ({
        accountId: cm.account.id,
        name: cm.account.name,
        email: cm.account.email,
        orgMemberId: cm.account.memberships![0].id,
        activationSentAt: cm.account.memberships![0].activationSentAt,
        activationSendCount: cm.account.memberships![0].activationSendCount,
      }));
  }

  async updateActivationToken(
    orgMemberId: string,
    tokenHash: string,
    expiresAt: Date,
    sent?: { at: Date; count: number },
  ): Promise<void> {
    await this.prisma.db.orgMember.update({
      where: { id: orgMemberId },
      data: {
        activationTokenHash: tokenHash,
        expiresAt,
        ...(sent
          ? { activationSentAt: sent.at, activationSendCount: sent.count }
          : {}),
      },
    });
  }
}
