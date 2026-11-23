import { Injectable, NotImplementedException } from '@nestjs/common';
import type {
  AccountDeletionBlocker,
  Locale,
  ThemePreference,
} from '@aquora/contracts';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  AccountExportRecord,
  AccountProfile,
  AccountsRepository,
  InvitationRecord,
} from './accounts.repository';

@Injectable()
export class AccountsPrismaRepository implements AccountsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findProfile(accountId: string): Promise<AccountProfile | null> {
    return this.prisma.db.account.findUnique({
      where: { id: accountId },
      include: {
        memberships: {
          where: { status: 'JOINED' },
          include: { org: { select: { name: true } } },
          orderBy: { invitedAt: 'asc' },
        },
      },
    });
  }

  updateName(accountId: string, name: string): Promise<AccountProfile> {
    return this.prisma.db.account.update({
      where: { id: accountId },
      data: { name },
      include: {
        memberships: {
          where: { status: 'JOINED' },
          include: { org: { select: { name: true } } },
          orderBy: { invitedAt: 'asc' },
        },
      },
    });
  }

  updatePreferences(
    accountId: string,
    prefs: { theme?: ThemePreference; locale?: Locale },
  ): Promise<AccountProfile> {
    return this.prisma.db.account.update({
      where: { id: accountId },
      data: { theme: prefs.theme, locale: prefs.locale },
      include: {
        memberships: {
          where: { status: 'JOINED' },
          include: { org: { select: { name: true } } },
          orderBy: { invitedAt: 'asc' },
        },
      },
    });
  }

  setActiveOrg(
    accountId: string,
    orgId: string | null,
  ): Promise<AccountProfile> {
    return this.prisma.db.account.update({
      where: { id: accountId },
      data: { activeOrgId: orgId },
      include: {
        memberships: {
          where: { status: 'JOINED' },
          include: { org: { select: { name: true } } },
          orderBy: { invitedAt: 'asc' },
        },
      },
    });
  }

  listInvitations(
    accountId: string,
    email: string,
  ): Promise<InvitationRecord[]> {
    return this.prisma.db.orgMember.findMany({
      where: {
        status: { in: ['PENDING', 'INACTIVE'] },
        OR: [{ accountId }, { email: { equals: email, mode: 'insensitive' } }],
      },
      include: {
        org: { select: { name: true } },
        invitedBy: { select: { name: true } },
      },
      orderBy: { invitedAt: 'desc' },
    });
  }

  acceptTerms(
    accountId: string,
    termsVersion: string,
    at: Date,
  ): Promise<AccountProfile> {
    throw new NotImplementedException(
      `TODO(SCRUM-174): account.update ${accountId} data termsVersion ${termsVersion}, termsAcceptedAt ${at.toISOString()}; include memberships như findProfile`,
    );
  }

  findDeletionBlockers(accountId: string): Promise<AccountDeletionBlocker[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-174): đếm song song (Promise.all) tổ chức ${accountId} là ADMIN còn thành viên khác, liveSession LOBBY/RUNNING, assignment OPEN, paperExam chưa PUBLISHED có phiếu`,
    );
  }

  anonymize(accountId: string, at: Date): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-174): $transaction: account.update ${accountId} (tên, email ẩn danh, activeOrgId null, deletedAt ${at.toISOString()}), quiz.updateMany visibility PRIVATE, notification.deleteMany (database ${this.prisma.isConfigured ? 'đã nối' : 'chưa nối'})`,
    );
  }

  findExportData(accountId: string): Promise<AccountExportRecord> {
    throw new NotImplementedException(
      `TODO(SCRUM-174): đọc song song account, org_members JOINED, class_members, attempts (điểm chỉ khi đã công bố), live_participants theo accountId hoặc linkedAccountId, paper_sheets đã công bố, quizzes của ${accountId}`,
    );
  }
}
