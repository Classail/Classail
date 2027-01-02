import { Injectable } from '@nestjs/common';
import type { LiveForm } from '@classail/contracts';
import { Prisma } from '../../generated/prisma/client';
import type {
  Account,
  ClassMember,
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

/** Cùng khoá lớp với giao và mở lại bài trước khi đọc danh sách (RB-146). */
export async function lockClassRoster(
  tx: Prisma.TransactionClient,
  classId: string,
) {
  await tx.$queryRaw`SELECT id FROM classes WHERE id = ${classId}::uuid FOR UPDATE`;
}

/** Thêm hoặc khôi phục thành viên; giữ ngày vào của người đã ở trong lớp. */
export async function enrollClassMember(
  tx: Prisma.TransactionClient,
  classId: string,
  accountId: string,
  at: Date,
) {
  await lockClassRoster(tx, classId);
  await tx.classMember.createMany({
    data: [{ classId, accountId, joinedAt: at }],
    skipDuplicates: true,
  });
  await tx.classMember.updateMany({
    where: { classId, accountId, removedAt: { not: null } },
    data: { removedAt: null, joinedAt: at },
  });
  // Khoá bài còn mở: nếu yêu cầu đóng thắng, PostgreSQL xét lại trạng thái trước khi thêm.
  await tx.$executeRaw`
    INSERT INTO assignment_recipients (assignment_id, account_id, name)
    SELECT a.id, u.id, u.name FROM assignments a
    CROSS JOIN accounts u
    WHERE a.class_id = ${classId}::uuid AND a.status = 'OPEN' AND u.id = ${accountId}::uuid
    ORDER BY a.id FOR SHARE OF a
    ON CONFLICT (assignment_id, account_id) DO NOTHING
  `;
}

@Injectable()
export class ClassesPrismaRepository implements ClassesRepository {
  // `protected` thay cho `private` (khác quizzes): khi mọi hàm còn TODO, tsc (noUnusedLocals) báo lỗi thuộc tính private chưa đọc.
  constructor(protected readonly prisma: PrismaService) {}

  ensurePersonalSpace(owner: { id: string; name: string }): Promise<string> {
    return ensurePersonalSpace(this.prisma.db, owner);
  }

  async listByOwner(
    filter: ClassListFilter,
  ): Promise<{ items: ClassListItem[]; total: number }> {
    const where = {
      ownerId: filter.ownerId,
      ...(filter.archived === undefined
        ? {}
        : { archivedAt: filter.archived ? { not: null } : null }),
      ...(filter.q
        ? { name: { contains: filter.q, mode: 'insensitive' as const } }
        : {}),
      ...(filter.subjectId
        ? { subjectId: filter.subjectId === 'none' ? null : filter.subjectId }
        : {}),
    };
    const include = {
      org: { select: { name: true, kind: true } },
      _count: { select: { members: { where: { removedAt: null } } } },
      subject: { select: { id: true, code: true } },
    } as const;
    // Chạy song song, không bọc giao dịch: BEGIN và COMMIT tốn thêm hai lượt đi về database.
    const [items, total] = await Promise.all([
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
        org: { select: { name: true, kind: true } },
        subject: { select: { id: true, code: true } },
        _count: { select: { members: { where: { removedAt: null } } } },
      },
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
      include: {
        org: { select: { name: true, kind: true } },
        subject: { select: { id: true, code: true } },
        _count: { select: { members: { where: { removedAt: null } } } },
      },
    });
  }

  rename(id: string, name: string): Promise<ClassroomWithStats> {
    return this.prisma.db.classroom.update({
      where: { id },
      data: { name },
      include: {
        org: { select: { name: true, kind: true } },
        subject: { select: { id: true, code: true } },
        _count: { select: { members: { where: { removedAt: null } } } },
      },
    });
  }

  setLiveForm(id: string, form: LiveForm): Promise<ClassroomWithStats> {
    return this.prisma.db.classroom.update({
      where: { id },
      data: { liveForm: form as unknown as Prisma.InputJsonValue },
      include: {
        org: { select: { name: true, kind: true } },
        subject: { select: { id: true, code: true } },
        _count: { select: { members: { where: { removedAt: null } } } },
      },
    });
  }

  archive(id: string, at: Date): Promise<ClassroomWithStats> {
    return this.prisma.db.classroom.update({
      where: { id },
      data: { archivedAt: at },
      include: {
        org: { select: { name: true, kind: true } },
        subject: { select: { id: true, code: true } },
        _count: { select: { members: { where: { removedAt: null } } } },
      },
    });
  }

  unarchive(id: string): Promise<ClassroomWithStats> {
    return this.prisma.db.classroom.update({
      where: { id },
      data: { archivedAt: null },
      include: {
        org: { select: { name: true, kind: true } },
        subject: { select: { id: true, code: true } },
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
      include: {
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
      },
      orderBy: { account: { name: 'asc' } },
    });
  }

  findMember(classId: string, accountId: string): Promise<ClassMember | null> {
    return this.prisma.db.classMember.findUnique({
      where: { classId_accountId: { classId, accountId } },
    });
  }

  upsertMember(classId: string, accountId: string, at: Date): Promise<void> {
    return this.prisma.db.$transaction((tx) =>
      enrollClassMember(tx, classId, accountId, at),
    );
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
      select: {
        id: true,
        kind: true,
        name: true,
        email: true,
        termsAcceptedAt: true,
        memberships: {
          where: { removedAt: null },
          select: { status: true },
        },
      },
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

    await enrollClassMember(tx, params.classId, params.accountId, params.at);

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
