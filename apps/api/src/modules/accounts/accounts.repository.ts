import type {
  Account,
  OrgMember,
  Organization,
} from '../../generated/prisma/client';

/** Một tổ chức đã tham gia, kèm tên tổ chức để hiện ở C-07. */
export type MembershipWithOrg = OrgMember & {
  org: Pick<Organization, 'name'>;
};

/** Tài khoản kèm các dòng org_members trạng thái JOINED (RB-31). */
export type AccountProfile = Account & { memberships: MembershipWithOrg[] };

/** Một lời mời gửi tới tôi: kèm tên tổ chức và tên người mời (null khi người mời đã bị xoá). */
export type InvitationRecord = OrgMember & {
  org: Pick<Organization, 'name'>;
  invitedBy: Pick<Account, 'name'> | null;
};

/** Token để Nest tiêm cài đặt (AccountsPrismaRepository) vào service. */
export const ACCOUNTS_REPOSITORY = Symbol('ACCOUNTS_REPOSITORY');

/**
 * Truy cập dữ liệu tài khoản của người đang đăng nhập. Service chỉ biết interface này; test thay bằng đối tượng giả.
 * Repository không quyết định nghiệp vụ (đã tham gia tổ chức chưa, lời mời hết hạn chưa) — việc đó ở service và policy.
 */
export interface AccountsRepository {
  /** Hồ sơ kèm membership JOINED và tên tổ chức; null khi không có tài khoản. */
  findProfile(accountId: string): Promise<AccountProfile | null>;

  /** Ghi tên hiển thị (đã trim), trả hồ sơ mới như findProfile. */
  updateName(accountId: string, name: string): Promise<AccountProfile>;

  /** Ghi tổ chức đang làm việc (accounts.active_org_id), trả hồ sơ mới như findProfile. */
  setActiveOrg(
    accountId: string,
    orgId: string | null,
  ): Promise<AccountProfile>;

  /** Lời mời PENDING hoặc INACTIVE gửi tới tài khoản (theo accountId hoặc email), mới nhất trước. */
  listInvitations(
    accountId: string,
    email: string,
  ): Promise<InvitationRecord[]>;
}
