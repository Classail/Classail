import { Injectable } from '@nestjs/common';
import type {
  AccountDeletionBlocker,
  Locale,
  ThemePreference,
} from '@classail/contracts';
import { DELETED_ACCOUNT_NAME } from '@classail/contracts';
import type { Prisma } from '../../generated/prisma/client';
import {
  emailIs,
  PrismaService,
} from '../../infrastructure/prisma/prisma.service';
import type {
  AccountExportRecord,
  AccountProfile,
  AccountsRepository,
  AnonymizeResult,
  AvatarChange,
  InvitationRecord,
} from './accounts.repository';
import { scoreAnswers, toAnswerArray } from '../assignments/assignments.mapper';

/** Không gian cá nhân của chủ lớp là danh bạ sinh viên, không phải tổ chức để hiện cho người dùng (RB-122). */
const enterpriseOrg = { kind: 'ENTERPRISE' } as const;

const profileInclude = {
  memberships: {
    where: { status: 'JOINED', removedAt: null, org: enterpriseOrg },
    include: { org: { select: { name: true } } },
    orderBy: { invitedAt: 'asc' },
  },
} as const satisfies Prisma.AccountInclude;

@Injectable()
export class AccountsPrismaRepository implements AccountsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findProfile(accountId: string): Promise<AccountProfile | null> {
    return this.prisma.db.account.findUnique({
      where: { id: accountId },
      include: profileInclude,
    });
  }

  updateName(accountId: string, name: string): Promise<AccountProfile> {
    return this.prisma.db.$transaction(async (tx) => {
      // Tên không gian cá nhân theo tên chủ (RB-122); chưa có không gian thì không đổi dòng nào.
      await tx.organization.updateMany({
        where: { ownerId: accountId },
        data: { name },
      });
      return tx.account.update({
        where: { id: accountId },
        data: { name },
        include: profileInclude,
      });
    });
  }

  updatePreferences(
    accountId: string,
    prefs: { theme?: ThemePreference; locale?: Locale },
  ): Promise<AccountProfile> {
    return this.prisma.db.account.update({
      where: { id: accountId },
      data: { theme: prefs.theme, locale: prefs.locale },
      include: profileInclude,
    });
  }

  setActiveOrg(
    accountId: string,
    orgId: string | null,
  ): Promise<AccountProfile> {
    return this.prisma.db.account.update({
      where: { id: accountId },
      data: { activeOrgId: orgId },
      include: profileInclude,
    });
  }

  listInvitations(
    accountId: string,
    email: string,
  ): Promise<InvitationRecord[]> {
    return this.prisma.db.orgMember.findMany({
      where: {
        status: { in: ['PENDING', 'INACTIVE'] },
        removedAt: null,
        org: enterpriseOrg,
        OR: [{ accountId }, { email: emailIs(email) }],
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
    return this.prisma.db.account.update({
      where: { id: accountId },
      data: { termsVersion, termsAcceptedAt: at },
      include: profileInclude,
    });
  }

  findDeletionBlockers(accountId: string): Promise<AccountDeletionBlocker[]> {
    return deletionBlockers(this.prisma.db, accountId);
  }

  saveAvatar(
    accountId: string,
    change: AvatarChange,
  ): Promise<{ profile: AccountProfile; replacedPaths: string[] } | null> {
    return this.prisma.db.$transaction(async (tx) => {
      const current = await lockAvatarPaths(tx, accountId);
      if (!current) return null;
      const profile = await tx.account.update({
        where: { id: accountId },
        data: change,
        include: profileInclude,
      });
      const kept = [profile.avatarImagePath, profile.providerAvatarPath];
      return {
        profile,
        replacedPaths: current.filter((path) => !kept.includes(path)),
      };
    });
  }

  async claimProviderAvatar(
    accountId: string,
    at: Date,
    retryBefore: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.db.account.updateMany({
      where: {
        id: accountId,
        deletedAt: null,
        providerAvatarPath: null,
        OR: [
          { providerAvatarCheckedAt: null },
          { providerAvatarCheckedAt: { lt: retryBefore } },
        ],
      },
      data: { providerAvatarCheckedAt: at },
    });
    return count === 1;
  }

  async anonymize(accountId: string, at: Date): Promise<AnonymizeResult> {
    return this.prisma.db.$transaction(async (tx) => {
      // Kiểm lại trong chính giao dịch ẩn danh (SCRUM-368): giữa lần kiểm của service và lúc này có một lần gọi mạng
      // xoá Supabase Auth, đủ để tab khác mở live hay bài giao. Còn lý do chặn thì không ẩn danh, trả lý do cho service.
      const blockers = await deletionBlockers(tx, accountId);
      if (blockers.length) return { blockers, avatarPaths: [] };
      const avatarPaths = (await lockAvatarPaths(tx, accountId)) ?? [];
      await tx.account.update({
        where: { id: accountId },
        data: {
          name: DELETED_ACCOUNT_NAME,
          email: `deleted-${accountId}@deleted.invalid`,
          activeOrgId: null,
          deletedAt: at,
          avatarChoice: 'NONE',
          avatarPreset: null,
          avatarImagePath: null,
          providerAvatarPath: null,
        },
      });
      await tx.orgMember.updateMany({
        where: { accountId },
        data: {
          name: DELETED_ACCOUNT_NAME,
          email: `deleted-${accountId}@deleted.invalid`,
        },
      });
      // Tài khoản đã xoá không còn quản trị tổ chức: dòng ADMIN JOINED chuyển DECLINED để không được đếm là quản trị
      // viên (RB-44, RB-65). Thao tác của hệ thống nên không đi qua MEMBER_TRANSITIONS.
      await tx.orgMember.updateMany({
        where: { accountId, role: 'ADMIN', status: 'JOINED' },
        data: { status: 'DECLINED', respondedAt: at },
      });
      // Lớp của chủ đã xoá chuyển lưu trữ, không xoá (RB-124): sinh viên vẫn xem được kết quả cũ. Tên không gian cá nhân
      // là tên chủ nên ẩn danh cùng lúc.
      await tx.classroom.updateMany({
        where: { ownerId: accountId, archivedAt: null },
        data: { archivedAt: at },
      });
      await tx.organization.updateMany({
        where: { ownerId: accountId },
        data: { name: DELETED_ACCOUNT_NAME },
      });
      // Admin đã xoá tài khoản thì rời nhóm; bài họ giao ở lại cho Chủ nhóm (RB-143).
      await tx.classMember.updateMany({
        where: { accountId, role: 'ADMIN', removedAt: null },
        data: {
          role: 'MEMBER',
          roleSetAt: at,
          removedAt: at,
          removal: 'LEFT',
        },
      });
      await tx.assignmentRecipient.updateMany({
        where: { accountId },
        data: { name: DELETED_ACCOUNT_NAME },
      });
      await tx.liveParticipant.updateMany({
        where: { OR: [{ accountId }, { linkedAccountId: accountId }] },
        data: { name: DELETED_ACCOUNT_NAME },
      });
      await tx.quiz.updateMany({
        where: { ownerId: accountId },
        data: { visibility: 'PRIVATE' },
      });
      await tx.notification.deleteMany({ where: { accountId } });
      // Lượt tự chơi và đánh giá sao gắn với tài khoản (RB-102, docs/operations/data-policy.md mục 6).
      await tx.quizPlay.deleteMany({ where: { accountId } });
      await tx.quizRating.deleteMany({ where: { accountId } });
      // Ghép với người dùng LMS (sub) và danh sách người đã mở hoạt động LMS (ADR-0013): không gửi điểm, không ghép lại.
      await tx.ltiUserLink.deleteMany({ where: { accountId } });
      await tx.ltiResourceLinkMember.deleteMany({ where: { accountId } });
      // LMS người này tự khai báo (RB-136): không còn ai quản lý nên xoá, kèm ghép và liên kết hoạt động.
      await tx.ltiPlatform.deleteMany({ where: { ownerId: accountId } });
      await tx.ltiToolKey.deleteMany({ where: { ownerId: accountId } });
      return { blockers: [], avatarPaths };
    });
  }

  async findExportData(accountId: string): Promise<AccountExportRecord> {
    const [account, memberships, classes, attempts, live, sheets, quizzes] =
      await Promise.all([
        this.prisma.db.account.findUniqueOrThrow({ where: { id: accountId } }),
        this.prisma.db.orgMember.findMany({
          where: {
            accountId,
            status: 'JOINED',
            removedAt: null,
            org: enterpriseOrg,
          },
          include: { org: { select: { name: true } } },
          orderBy: { respondedAt: 'asc' },
        }),
        this.prisma.db.classMember.findMany({
          where: { accountId },
          include: {
            classroom: { include: { subject: { select: { code: true } } } },
          },
          orderBy: { joinedAt: 'asc' },
        }),
        this.prisma.db.attempt.findMany({
          where: { accountId },
          include: {
            answers: true,
            assignment: {
              select: {
                title: true,
                status: true,
                questions: true,
                classroom: { select: { name: true } },
              },
            },
          },
          orderBy: { startedAt: 'desc' },
        }),
        this.prisma.db.liveParticipant.findMany({
          where: { OR: [{ accountId }, { linkedAccountId: accountId }] },
          include: {
            session: { select: { title: true, endedAt: true } },
            answers: { select: { points: true } },
          },
          orderBy: { joinedAt: 'desc' },
        }),
        this.prisma.db.paperSheet.findMany({
          where: {
            accountId,
            exam: { status: 'PUBLISHED', publishedAt: { not: null } },
          },
          include: {
            exam: { include: { classroom: { select: { name: true } } } },
          },
          orderBy: { scannedAt: 'desc' },
        }),
        this.prisma.db.quiz.findMany({
          where: { ownerId: accountId },
          select: {
            id: true,
            title: true,
            status: true,
            visibility: true,
            updatedAt: true,
          },
          orderBy: { updatedAt: 'desc' },
        }),
      ]);
    return {
      account,
      memberships: memberships.map((m) => ({
        orgName: m.org.name,
        role: m.role,
        studentId: m.studentId,
        respondedAt: m.respondedAt,
      })),
      classes: classes.map((m) => ({
        className: m.classroom.name,
        subjectCode: m.classroom.subject?.code ?? null,
        joinedAt: m.joinedAt,
      })),
      attempts: attempts.map((a) => {
        const published = a.assignment.status === 'CLOSED';
        const snapshot = a.assignment.questions as never[];
        const result = published
          ? scoreAnswers(snapshot, toAnswerArray(snapshot.length, a.answers))
          : null;
        return {
          assignmentTitle: a.assignment.title,
          className: a.assignment.classroom?.name ?? null,
          submittedAt: a.submittedAt,
          score: result?.score ?? null,
          correct: result?.correctCount ?? null,
          total: (a.assignment.questions as unknown[]).length,
        };
      }),
      liveParticipations: live.map((p) => ({
        quizTitle: p.session.title,
        displayName: p.name,
        endedAt: p.session.endedAt,
        score: p.answers.reduce((n, a) => n + a.points, 0),
      })),
      paperExams: sheets.flatMap((s) =>
        s.exam.publishedAt
          ? [
              {
                title: s.exam.title,
                className: s.exam.classroom.name,
                score10:
                  (s.result as { grade10?: number } | null)?.grade10 ?? null,
                publishedAt: s.exam.publishedAt,
              },
            ]
          : [],
      ),
      quizzes,
    };
  }
}

/** Khoá dòng tài khoản và trả các đường dẫn ảnh đại diện đang lưu; không có tài khoản hay đã xoá thì null. */
async function lockAvatarPaths(
  tx: Pick<Prisma.TransactionClient, '$queryRaw'>,
  accountId: string,
): Promise<string[] | null> {
  const [row] = await tx.$queryRaw<
    { image: string | null; provider: string | null }[]
  >`SELECT avatar_image_path AS image, provider_avatar_path AS provider FROM accounts
    WHERE id = ${accountId}::uuid AND deleted_at IS NULL FOR UPDATE`;
  return row ? [row.image, row.provider].filter((path) => path !== null) : null;
}

/** Truy vấn dùng chung cho findDeletionBlockers và lần kiểm lại trong giao dịch ẩn danh (RB-65, SCRUM-368). */
type BlockerDb = Pick<
  Prisma.TransactionClient,
  'orgMember' | 'liveSession' | 'assignment' | 'paperExam'
>;

/** Lý do chặn xoá tài khoản (RB-65), xem AccountsRepository.findDeletionBlockers. */
async function deletionBlockers(
  db: BlockerDb,
  accountId: string,
): Promise<AccountDeletionBlocker[]> {
  const [admins, live, assignments, exams] = await Promise.all([
    db.orgMember.findMany({
      where: {
        accountId,
        role: 'ADMIN',
        status: 'JOINED',
        removedAt: null,
        // Tổ chức còn thành viên khác: đã vào (JOINED), chờ kích hoạt (INACTIVE) hay lời mời chưa trả lời (PENDING).
        // Lời mời đã từ chối (DECLINED) và dòng của tài khoản đã xoá không còn là thành viên nên bỏ qua (RB-65).
        org: {
          members: {
            some: {
              accountId: { not: accountId },
              status: { not: 'DECLINED' },
              removedAt: null,
              account: { is: { deletedAt: null } },
            },
          },
        },
      },
      select: { id: true },
    }),
    db.liveSession.count({
      where: { ownerId: accountId, status: { in: ['WAITING', 'RUNNING'] } },
    }),
    db.assignment.count({
      where: { ownerId: accountId, status: 'OPEN' },
    }),
    db.paperExam.count({
      where: {
        ownerId: accountId,
        status: { not: 'PUBLISHED' },
        sheets: { some: {} },
      },
    }),
  ]);
  return [
    ...(admins.length ? ['ORG_ADMIN_WITH_MEMBERS' as const] : []),
    ...(live ? ['LIVE_RUNNING' as const] : []),
    ...(assignments ? ['ASSIGNMENT_OPEN' as const] : []),
    ...(exams ? ['PAPER_EXAM_OPEN' as const] : []),
  ];
}
