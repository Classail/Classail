import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  FeatureFlagRow,
  LtiAccountRow,
  LtiAssignmentRow,
  LtiGradedAttempts,
  LtiPlatformAdminRow,
  LtiPlatformData,
  LtiPlatformRow,
  LtiRepository,
  LtiScoreTarget,
  LtiSessionKind,
  LtiSessionRow,
  LtiToolKeyRow,
} from './lti.repository';

const adminInclude = {
  owner: { select: { name: true } },
  _count: { select: { userLinks: true, resourceLinks: true } },
} as const;

type PlatformWithCounts = Prisma.LtiPlatformGetPayload<{
  include: typeof adminInclude;
}>;

const accountSelect = {
  id: true,
  email: true,
  name: true,
  deletedAt: true,
  kind: true,
  isPlatformAdmin: true,
} as const;

const toAccountRow = ({
  kind,
  isPlatformAdmin,
  ...row
}: Prisma.AccountGetPayload<{
  select: typeof accountSelect;
}>): LtiAccountRow => ({
  ...row,
  admin: kind === 'ORG_ADMIN' || isPlatformAdmin,
});

/** Cài đặt LtiRepository bằng Prisma (F95). */
@Injectable()
export class LtiPrismaRepository implements LtiRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.db;
  }

  async getFlag(key: string): Promise<FeatureFlagRow | null> {
    return this.db.featureFlag.findUnique({
      where: { key },
      select: { enabled: true, updatedAt: true },
    });
  }

  async setFlag(
    key: string,
    enabled: boolean,
    updatedById: string,
  ): Promise<FeatureFlagRow> {
    return this.db.featureFlag.upsert({
      where: { key },
      create: { key, enabled, updatedById },
      update: { enabled, updatedById },
      select: { enabled: true, updatedAt: true },
    });
  }

  async listPlatforms(): Promise<LtiPlatformAdminRow[]> {
    const rows = await this.db.ltiPlatform.findMany({
      orderBy: { createdAt: 'desc' },
      include: adminInclude,
    });
    return rows.map(toAdminRow);
  }

  async findPlatform(id: string): Promise<LtiPlatformAdminRow | null> {
    const row = await this.db.ltiPlatform.findUnique({
      where: { id },
      include: adminInclude,
    });
    return row ? toAdminRow(row) : null;
  }

  async findPlatformsByIssuer(issuer: string): Promise<LtiPlatformRow[]> {
    return this.db.ltiPlatform.findMany({
      where: { issuer },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findPlatformByIssuerClient(
    issuer: string,
    clientId: string,
  ): Promise<LtiPlatformRow | null> {
    return this.db.ltiPlatform.findUnique({
      where: { issuer_clientId: { issuer, clientId } },
    });
  }

  async listOwnedPlatforms(ownerId: string): Promise<LtiPlatformAdminRow[]> {
    const rows = await this.db.ltiPlatform.findMany({
      where: { ownerId },
      orderBy: { createdAt: 'desc' },
      include: adminInclude,
    });
    return rows.map(toAdminRow);
  }

  async createOwnedPlatform(
    data: LtiPlatformData & { ownerId: string; createdById: string },
    max: number,
  ): Promise<LtiPlatformAdminRow | null> {
    return this.db.$transaction(async (tx) => {
      // Khoá dòng tài khoản để hai lần thêm cùng lúc đếm lần lượt.
      await tx.$queryRaw`SELECT 1 FROM "accounts" WHERE "id" = ${data.ownerId}::uuid FOR UPDATE`;
      const count = await tx.ltiPlatform.count({
        where: { ownerId: data.ownerId },
      });
      if (count >= max) return null;
      return toAdminRow(
        await tx.ltiPlatform.create({ data, include: adminInclude }),
      );
    });
  }

  async createPlatform(
    data: LtiPlatformData & { createdById: string },
  ): Promise<LtiPlatformAdminRow> {
    return toAdminRow(
      await this.db.ltiPlatform.create({ data, include: adminInclude }),
    );
  }

  async updatePlatform(
    id: string,
    data: Partial<LtiPlatformData>,
    forget?: 'users' | 'all',
  ): Promise<LtiPlatformAdminRow> {
    return this.db.$transaction(async (tx) => {
      if (forget) {
        await tx.ltiUserLink.deleteMany({ where: { platformId: id } });
        // Lần mở đang chờ xác nhận sẽ ghép lại theo cấu hình cũ nên bỏ luôn.
        await tx.ltiSession.deleteMany({ where: { platformId: id } });
      }
      if (forget === 'all')
        await tx.ltiResourceLink.deleteMany({ where: { platformId: id } });
      return toAdminRow(
        await tx.ltiPlatform.update({
          where: { id },
          data,
          include: adminInclude,
        }),
      );
    });
  }

  async deletePlatform(id: string): Promise<void> {
    await this.db.ltiPlatform.deleteMany({ where: { id } });
  }

  async touchPlatform(id: string, at: Date): Promise<void> {
    await this.db.ltiPlatform.updateMany({
      where: { id },
      data: { lastLaunchAt: at },
    });
  }

  async findToolKey(ownerId: string): Promise<LtiToolKeyRow | null> {
    const row = await this.db.ltiToolKey.findUnique({
      where: { ownerId },
      select: { id: true, kid: true, publicJwk: true, sealedPrivateKey: true },
    });
    return (
      row && { ...row, publicJwk: row.publicJwk as Record<string, unknown> }
    );
  }

  async findPublicJwk(id: string): Promise<Record<string, unknown> | null> {
    const row = await this.db.ltiToolKey.findUnique({
      where: { id },
      select: { publicJwk: true },
    });
    return (row?.publicJwk as Record<string, unknown> | undefined) ?? null;
  }

  async createToolKey(ownerId: string, key: LtiToolKeyRow): Promise<void> {
    await this.db.ltiToolKey.createMany({
      data: [
        {
          ...key,
          ownerId,
          publicJwk: key.publicJwk as Prisma.InputJsonValue,
        },
      ],
      skipDuplicates: true,
    });
  }

  async replaceToolKey(
    ownerId: string,
    oldKid: string,
    key: LtiToolKeyRow,
  ): Promise<void> {
    await this.db.ltiToolKey.updateMany({
      where: { ownerId, kid: oldKid },
      data: {
        kid: key.kid,
        publicJwk: key.publicJwk as Prisma.InputJsonValue,
        sealedPrivateKey: key.sealedPrivateKey,
      },
    });
  }

  async createSession(input: {
    id: string;
    kind: LtiSessionKind;
    platformId: string;
    data: unknown;
    expiresAt: Date;
  }): Promise<void> {
    await this.db.ltiSession.create({
      data: { ...input, data: input.data as Prisma.InputJsonValue },
    });
  }

  /** deleteMany rồi trả dòng đã đọc: hai request cùng vé chỉ một bên xoá được (count = 1). */
  async takeSession(
    kind: LtiSessionKind,
    id: string,
  ): Promise<LtiSessionRow | null> {
    const row = await this.peekSession(kind, id);
    if (!row) return null;
    const { count } = await this.db.ltiSession.deleteMany({
      where: { id, kind },
    });
    return count === 1 ? row : null;
  }

  async peekSession(
    kind: LtiSessionKind,
    id: string,
  ): Promise<LtiSessionRow | null> {
    const row = await this.db.ltiSession.findUnique({
      where: { id },
      select: { kind: true, platformId: true, data: true, expiresAt: true },
    });
    if (!row || row.kind !== kind) return null;
    return {
      platformId: row.platformId,
      data: row.data,
      expiresAt: row.expiresAt,
    };
  }

  async deleteExpiredSessions(now: Date): Promise<void> {
    await this.db.ltiSession.deleteMany({ where: { expiresAt: { lt: now } } });
  }

  async findLinkedAccount(
    platformId: string,
    sub: string,
  ): Promise<LtiAccountRow | null> {
    const link = await this.db.ltiUserLink.findUnique({
      where: { platformId_sub: { platformId, sub } },
      select: { account: { select: accountSelect } },
    });
    return link ? toAccountRow(link.account) : null;
  }

  async findAccountByEmail(email: string): Promise<LtiAccountRow | null> {
    const account = await this.db.account.findUnique({
      where: { email },
      select: accountSelect,
    });
    return account ? toAccountRow(account) : null;
  }

  async linkUser(
    platformId: string,
    sub: string,
    accountId: string,
  ): Promise<void> {
    await this.db.ltiUserLink.upsert({
      where: { platformId_sub: { platformId, sub } },
      create: { platformId, sub, accountId },
      update: { accountId },
    });
  }

  async findLinkedSub(
    platformId: string,
    accountId: string,
  ): Promise<string | null> {
    const link = await this.db.ltiUserLink.findFirst({
      where: { platformId, accountId },
      orderBy: { createdAt: 'asc' },
      select: { sub: true },
    });
    return link?.sub ?? null;
  }

  async linkUserOnce(
    platformId: string,
    sub: string,
    accountId: string,
  ): Promise<boolean> {
    await this.db.ltiUserLink.createMany({
      data: [{ platformId, sub, accountId }],
      skipDuplicates: true,
    });
    const link = await this.db.ltiUserLink.findUnique({
      where: { platformId_sub: { platformId, sub } },
      select: { accountId: true },
    });
    return link?.accountId === accountId;
  }

  async findAssignment(id: string): Promise<LtiAssignmentRow | null> {
    const row = await this.db.assignment.findUnique({
      where: { id },
      select: {
        id: true,
        ownerId: true,
        title: true,
        status: true,
        classId: true,
        classroom: {
          select: {
            orgId: true,
            archivedAt: true,
            org: { select: { suspendedAt: true } },
            ownerId: true,
            members: {
              where: { role: 'ADMIN', removedAt: null },
              select: { accountId: true },
            },
          },
        },
      },
    });
    if (!row) return null;
    const { classroom, ...rest } = row;
    return {
      ...rest,
      classroom: classroom && {
        orgId: classroom.orgId,
        orgSuspended: classroom.org.suspendedAt !== null,
        archived: classroom.archivedAt !== null,
        managerIds: [
          classroom.ownerId,
          ...classroom.members.map((member) => member.accountId),
        ],
      },
    };
  }

  async isClassMember(classId: string, accountId: string): Promise<boolean> {
    return (
      (await this.db.classMember.count({
        where: { classId, accountId, removedAt: null },
      })) > 0
    );
  }

  async addClassMember(
    classId: string,
    accountId: string,
    at: Date,
  ): Promise<void> {
    await this.db.classMember.upsert({
      where: { classId_accountId: { classId, accountId } },
      create: { classId, accountId, joinedAt: at },
      // roleSetAt giữ nguyên: Admin cũ vào lại không làm được bài giao từ trước (RB-142).
      update: {
        joinedAt: at,
        removedAt: null,
        removal: null,
        role: 'MEMBER',
      },
    });
  }

  async findLinkedAssignmentId(
    platformId: string,
    resourceLinkId: string,
  ): Promise<string | null> {
    const link = await this.db.ltiResourceLink.findUnique({
      where: { platformId_resourceLinkId: { platformId, resourceLinkId } },
      select: { assignmentId: true },
    });
    return link?.assignmentId ?? null;
  }

  async addRecipient(
    assignmentId: string,
    accountId: string,
    name: string,
  ): Promise<void> {
    await this.db.assignmentRecipient.createMany({
      data: [{ assignmentId, accountId, name }],
      skipDuplicates: true,
    });
  }

  async upsertResourceLink(input: {
    platformId: string;
    resourceLinkId: string;
    assignmentId: string;
    contextId: string | null;
    contextTitle: string | null;
    lineitemUrl: string | null;
  }): Promise<{ id: string }> {
    const { platformId, resourceLinkId, ...rest } = input;
    return this.db.ltiResourceLink.upsert({
      where: { platformId_resourceLinkId: { platformId, resourceLinkId } },
      create: input,
      // Không xoá lineitem đã biết khi một lần launch thiếu claim AGS.
      update: {
        ...rest,
        lineitemUrl: rest.lineitemUrl ?? undefined,
      },
      select: { id: true },
    });
  }

  async addLinkMember(
    linkId: string,
    accountId: string,
    sub: string,
  ): Promise<void> {
    await this.db.ltiResourceLinkMember.upsert({
      where: { linkId_accountId: { linkId, accountId } },
      create: { linkId, accountId, sub },
      update: { sub },
    });
  }

  async findScoreTargets(assignmentId: string): Promise<LtiScoreTarget[]> {
    const links = await this.db.ltiResourceLink.findMany({
      where: { assignmentId, lineitemUrl: { not: null } },
      select: {
        id: true,
        lineitemUrl: true,
        platform: true,
        members: { select: { accountId: true, sub: true } },
      },
    });
    return links.map((l) => ({
      linkId: l.id,
      lineitemUrl: l.lineitemUrl as string,
      platform: l.platform,
      members: l.members,
    }));
  }

  async findGradedAttempts(
    assignmentId: string,
    accountIds: string[],
  ): Promise<LtiGradedAttempts | null> {
    return this.db.assignment.findUnique({
      where: { id: assignmentId },
      select: {
        questions: true,
        attempts: {
          where: {
            status: { in: ['SUBMITTED', 'AUTO_CLOSED'] },
            accountId: { in: accountIds },
          },
          select: {
            accountId: true,
            answers: {
              select: { questionIndex: true, response: true, choice: true },
            },
          },
        },
      },
    });
  }

  async recordScore(
    linkId: string,
    accountId: string,
    status: number | null,
    at: Date,
  ): Promise<void> {
    await this.db.ltiResourceLinkMember.updateMany({
      where: { linkId, accountId },
      data: { scoreStatus: status, scoreSentAt: at },
    });
  }
}

function toAdminRow(row: PlatformWithCounts): LtiPlatformAdminRow {
  const { owner, _count, ...rest } = row;
  return {
    ...rest,
    ownerName: owner?.name ?? null,
    linkedUsers: _count.userLinks,
    resourceLinks: _count.resourceLinks,
  };
}
