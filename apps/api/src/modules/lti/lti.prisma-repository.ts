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
} from './lti.repository';

const adminInclude = {
  org: { select: { name: true } },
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
} as const;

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

  async createPlatform(
    data: LtiPlatformData & { createdById: string },
  ): Promise<LtiPlatformAdminRow> {
    return toAdminRow(
      await this.db.ltiPlatform.create({ data, include: adminInclude }),
    );
  }

  async updatePlatform(
    id: string,
    data: LtiPlatformData,
  ): Promise<LtiPlatformAdminRow> {
    return toAdminRow(
      await this.db.ltiPlatform.update({
        where: { id },
        data,
        include: adminInclude,
      }),
    );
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

  async orgExists(orgId: string): Promise<boolean> {
    return (
      (await this.db.organization.count({
        where: { id: orgId, kind: 'ENTERPRISE' },
      })) > 0
    );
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
    return link?.account ?? null;
  }

  async findAccountByEmail(email: string): Promise<LtiAccountRow | null> {
    return this.db.account.findUnique({
      where: { email },
      select: accountSelect,
    });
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

  async isOrgMember(orgId: string, email: string): Promise<boolean> {
    const existing = await this.db.orgMember.findUnique({
      where: { orgId_email: { orgId, email } },
      select: { id: true },
    });
    return existing !== null;
  }

  async admitLearnerToOrg(input: {
    orgId: string;
    accountId: string;
    email: string;
    name: string;
    now: Date;
  }): Promise<boolean> {
    const { orgId, accountId, email, name, now } = input;
    return this.db.$transaction(async (tx) => {
      // createMany + skipDuplicates: hai launch cùng lúc chỉ một bên ghi được (unique org_id + email), bên kia count = 0.
      const { count } = await tx.orgMember.createMany({
        data: [
          {
            orgId,
            email,
            name,
            role: 'LEARNER',
            status: 'JOINED',
            accountId,
            invitedAt: now,
            expiresAt: now,
            respondedAt: now,
          },
        ],
        skipDuplicates: true,
      });
      if (count === 0) return false;
      await tx.account.updateMany({
        where: { id: accountId, activeOrgId: null },
        data: { activeOrgId: orgId },
      });
      return true;
    });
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
        classroom: { select: { orgId: true, org: { select: { kind: true } } } },
      },
    });
    if (!row) return null;
    const { classroom, ...rest } = row;
    return {
      ...rest,
      classOrgId: classroom?.org.kind === 'ENTERPRISE' ? classroom.orgId : null,
    };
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
  const { org, _count, ...rest } = row;
  return {
    ...rest,
    orgName: org?.name ?? null,
    linkedUsers: _count.userLinks,
    resourceLinks: _count.resourceLinks,
  };
}
