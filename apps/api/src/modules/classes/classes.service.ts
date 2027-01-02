import { randomInt } from 'node:crypto';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  AddClassMemberResponse,
  AuditAction,
  ClassCodeLookup,
  ClassDetail,
  ClassMemberView,
  ClassSummary,
  EnrollResponse,
  ImportPreviewItem,
  ImportStudentRow,
  ImportStudentsPreviewResponse,
  ImportStudentsResponse,
  MyClassView,
  Paginated,
  RotateCodeResponse,
} from '@classail/contracts';
import {
  STUDENT_ID_PATTERN,
  validateLiveForm,
  type LiveForm,
} from '@classail/contracts';
import {
  classRoleOf,
  orgSuspended,
  type ClassAction,
} from '../../common/access/org-access';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  hashToken,
  newToken,
} from '../../common/auth/participant-token.decorator';
import { AppError } from '../../common/errors/app-error';
import {
  EVENTS,
  type AuditActionEvent,
  type ClassAdminSetEvent,
  type ClassMemberAddedEvent,
  type InvitationCreatedEvent,
} from '../../common/events';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import { AvatarImageStore } from '../accounts/avatar.image-store';
import {
  ACTIVATION_RESEND_LIMIT,
  INVITATION_TTL_MS,
  activationResendsInWindow,
} from '../organizations/organizations.service';
import { PlansService } from '../platform-system/plans.service';
import type {
  AddClassMemberDto,
  ClassQueryDto,
  CreateClassDto,
  EnrollDto,
  ImportStudentsDto,
  SetClassMemberRoleDto,
  UpdateClassDto,
} from './classes.dto';
import { ClassesPolicy } from './classes.policy';
import {
  toClassDetail,
  toClassCodeLookup,
  toClassMemberView,
  toClassSummary,
  orgNameOf,
  toEnrollResponse,
  toMyClassView,
} from './classes.mapper';
import {
  CLASSES_REPOSITORY,
  type ClassesRepository,
  type ClassroomWithStats,
  type ImportAccountInfo,
  type OrgMemberStudentInfo,
} from './classes.repository';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Dữ liệu batch-load cho một lần kiểm tra danh sách sinh viên (loadImportContext). */
type ImportContext = Awaited<ReturnType<ClassesService['loadImportContext']>>;

/** Một sinh viên hợp lệ đã có tài khoản, sẵn sàng ghi vào tổ chức và lớp (prepareStudentWrite). */
interface StudentWrite {
  item: ImportPreviewItem;
  accountId: string;
  /** Token kích hoạt thô khi dòng ghi INACTIVE (tài khoản mới hoặc có sẵn mà chưa kích hoạt); null khi JOINED, PENDING. */
  token: string | null;
  tokenHash: string | null;
  /** Dòng org_members sẽ ghi: INACTIVE kèm token; PENDING khi mời lại hay giữ lời mời còn hạn; JOINED khi đã kích hoạt. */
  status: 'INACTIVE' | 'PENDING' | 'JOINED';
  /** Mời lại vào tổ chức (REINVITE, TH1): phát invitationCreated có accountId thay vì classMemberAdded (RB-32). */
  reinvite: boolean;
  /** Vừa tạo người dùng Supabase cho email này. */
  accountCreated: boolean;
}

/** Kết quả prepareStudentWrite: không tạo được tài khoản thì nơi gọi tự quyết bỏ qua hay báo lỗi. */
type PrepareStudentWriteResult =
  | { ok: true; write: StudentWrite }
  | { ok: false; reason: 'NOT_CONFIGURED' | 'CREATE_FAILED' };

/** Nơi được mời ghi trong email kích hoạt: tên tổ chức, hoặc tên lớp khi lớp nằm trong không gian cá nhân (RB-122). */
function inviteName(classroom: ClassroomWithStats): string {
  return orgNameOf(classroom.org) ?? classroom.name;
}

/** Bảng ký tự mã lớp: bỏ 0, O, 1, I cho khỏi nhầm (RB-21). */
export const CLASS_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CLASS_CODE_LENGTH = 6;

/**
 * Sinh một mã lớp ngẫu nhiên CLASS_CODE_LENGTH ký tự từ CLASS_CODE_ALPHABET (RB-21), giống newClassCode ở
 * apps/web/src/mock/store.ts nhưng dùng randomInt của node:crypto (khó đoán hơn Math.random).
 * Hàm không kiểm tra trùng: service gọi repo.codeExists và thử lại (tối đa 5 lần).
 */
export function newClassCode(): string {
  let code = '';
  for (let index = 0; index < CLASS_CODE_LENGTH; index += 1)
    code += CLASS_CODE_ALPHABET[randomInt(CLASS_CODE_ALPHABET.length)];
  return code;
}

/**
 * Use case của lớp học, roster, mã vào lớp và lớp của tôi (E4, SCRUM-92). Mọi tài khoản thường tạo lớp và vào lớp; quyền
 * xét theo vai trò trong nhóm (CLASS_ACTIONS ở common/access/org-access.ts, RB-142, ADR-0017), không theo vai trò trong
 * tổ chức (RB-46, RB-122, RB-123, ADR-0015). Gói luôn xét ở Chủ nhóm, kể cả khi Admin thao tác (RB-134).
 * Đặc tả sống: hành động createClass, rotateCode, archiveClass, removeClassMember, joinClassByCode và hàm
 * newClassCode ở apps/web/src/mock/store.ts. Mẫu viết hàm: list() và get() ở mô-đun quizzes.
 */
@Injectable()
export class ClassesService {
  constructor(
    @Inject(CLASSES_REPOSITORY) private readonly repo: ClassesRepository,
    private readonly policy: ClassesPolicy,
    private readonly clock: ClockService,
    private readonly plans: PlansService,
    private readonly avatars: AvatarImageStore,
    @Optional() private readonly events?: EventEmitter2,
    @Optional() private readonly supabase?: SupabaseAdminService,
  ) {}

  /**
   * GET /class-enrollments/{code} — tra cứu lớp cho link hoặc QR (S-02, BR-CLS-02, RB-21).
   * Route mở, chỉ trả id và tên lớp; không đọc hay trả roster, email, giáo viên hoặc tổ chức.
   * Mã sai trả CLASS_CODE_INVALID; lớp đã lưu trữ trả CLASS_ARCHIVED để màn vào lớp báo đúng.
   */
  async lookupByCode(code: string): Promise<ClassCodeLookup> {
    const classroom = await this.repo.findByCode(code);
    if (!classroom)
      throw new AppError('CLASS_CODE_INVALID', 'Mã lớp không hợp lệ.');
    if (classroom.archivedAt !== null)
      throw new AppError('CLASS_ARCHIVED', 'Lớp đã được lưu trữ.');
    return toClassCodeLookup(classroom);
  }

  /**
   * GET /classes — nhóm tôi là Chủ nhóm hoặc Admin, phân biệt bằng myRole (T-11, RB-46, RB-142).
   * Quy tắc:
   * - mọi tài khoản thường; tài khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY (RB-43);
   * - gồm cả lớp cũ nằm trong một tổ chức (RB-135); tính năng theo gói của chỗ chứa từng lớp (RB-134); `archived` bỏ trống thì mọi lớp; `q` tìm theo tên;
   * - sort mặc định "-createdAt", cho phép createdAt, name (toOrderBy); memberCount chỉ đếm người chưa bị loại.
   */
  async list(
    user: AuthUser,
    query: ClassQueryDto,
  ): Promise<Paginated<ClassSummary>> {
    this.policy.assertRegular(user);
    const { items, total } = await this.repo.listManaged({
      accountId: user.id,
      archived: query.archived,
      q: query.q,
      subjectId: query.subjectId,
      ...toSkipTake(query),
      orderBy: toOrderBy(query.sort, ['createdAt', 'name'], {
        createdAt: 'desc',
      }),
    });
    const orgIds = [...new Set(items.map((item) => item.orgId))];
    const plans = new Map(
      await Promise.all(
        orgIds.map(
          async (id) => [id, await this.plans.classPlanOf(id)] as const,
        ),
      ),
    );
    return paginate(
      items.map((item) =>
        toClassSummary(
          item,
          classRoleOf(user, item) === 'OWNER' ? 'OWNER' : 'ADMIN',
          plans.get(item.orgId),
        ),
      ),
      total,
      query,
    );
  }

  /**
   * POST /classes — tạo lớp, sinh mã (T-11, BR-09).
   * Quy tắc:
   * - mọi tài khoản thường, không cần tổ chức hay vai trò (RB-46; tài khoản quản trị không tạo lớp, RB-43);
   * - lớp luôn nằm trong không gian cá nhân của người gọi, tự tạo khi chưa có (RB-122); đang bị khoá thì ORG_SUSPENDED;
   * - người tạo chọn loại nhóm `kind`, DTO chỉ nhận loại đang mở; tạo xong không đổi được (RB-127);
   * - chủ lớp là người gọi (RB-21); tên đã trim ở DTO;
   * - mã sinh bằng newClassCode(), trùng (repo.codeExists) thì sinh lại, tối đa 5 lần (RB-21).
   * - đủ số lớp chưa lưu trữ theo gói thì PLAN_LIMIT_REACHED (RB-125).
   */
  async create(user: AuthUser, dto: CreateClassDto): Promise<ClassDetail> {
    this.policy.assertRegular(user);
    const orgId = await this.repo.ensurePersonalSpace(user);
    this.policy.assertRegular(user, orgId);
    await this.plans.assertCanCreate(orgId, 'class');
    const { result } = await this.withAvailableCode((code) =>
      this.repo.create({
        orgId,
        ownerId: user.id,
        name: dto.name,
        kind: dto.kind,
        code,
      }),
    );
    this.audit(user.id, 'class.create', result.id, orgId);
    return this.detailOf(user, result);
  }

  /**
   * GET /classes/{id} — chi tiết lớp (T-12).
   * Quy tắc: không có lớp thì CLASS_NOT_FOUND; không phải Chủ nhóm hay Admin thì NOT_OWNER; chỗ chứa của lớp đang bị
   * khoá thì ORG_SUSPENDED (findFor, RB-19, RB-116). Lớp lưu trữ vẫn xem được.
   */
  async get(user: AuthUser, classId: string): Promise<ClassDetail> {
    return this.detailOf(user, await this.findFor(user, classId, 'viewClass'));
  }

  async setLiveForm(
    user: AuthUser,
    classId: string,
    form: LiveForm,
  ): Promise<ClassDetail> {
    const classroom = await this.findFor(user, classId, 'manageClass');
    this.assertNotArchived(classroom.archivedAt !== null);
    const issues = validateLiveForm(form);
    if (issues.length)
      throw new AppError('VALIDATION_FAILED', 'Biểu mẫu chưa hợp lệ.', issues);
    return this.detailOf(user, await this.repo.setLiveForm(classId, form));
  }

  /**
   * PATCH /classes/{id} — đổi tên lớp (T-12).
   * Quy tắc: chủ lớp (findFor); loại nhóm không đổi được (RB-127); lớp lưu trữ chỉ xem, sửa thì CLASS_ARCHIVED (T-12 ẩn nút sửa).
   */
  async rename(
    user: AuthUser,
    classId: string,
    dto: UpdateClassDto,
  ): Promise<ClassDetail> {
    const classroom = await this.findFor(user, classId, 'manageClass');
    this.assertNotArchived(classroom.archivedAt !== null);
    return this.detailOf(user, await this.repo.rename(classId, dto.name));
  }

  /**
   * POST /classes/{id}/archive — lưu trữ lớp (T-12, RB-21).
   * Quy tắc:
   * - chủ lớp (findFor); đã lưu trữ thì CLASS_ARCHIVED (chuyển sai trạng thái trả 409);
   * - ghi archivedAt = clock.now(); mở lại bằng unarchive();
   * - lớp lưu trữ không nhận người mới, không giao bài mới; roster, lịch sử và bài đang mở giữ nguyên (AC-11, RB-21).
   */
  async archive(user: AuthUser, classId: string): Promise<ClassDetail> {
    const classroom = await this.findFor(user, classId, 'manageClass');
    this.assertNotArchived(classroom.archivedAt !== null);
    const archived = await this.repo.archive(classId, this.clock.now());
    this.audit(user.id, 'class.archive', classId, classroom.orgId);
    return this.detailOf(user, archived);
  }

  /**
   * POST /classes/{id}/unarchive — mở lại lớp đã lưu trữ (T-12, BR-CLS-01, RB-24).
   * Quy tắc:
   * - chủ lớp (findFor: NOT_OWNER, ORG_SUSPENDED như các thao tác khác);
   * - lớp chưa lưu trữ thì CLASS_NOT_ARCHIVED (409), không ghi gì;
   * - lớp mở lại tính vào hạn mức lớp chưa lưu trữ của gói như tạo lớp: PLAN_LIMIT_REACHED, PLAN_READ_ONLY (RB-117, RB-125);
   * - xoá archivedAt: lớp nhận thành viên bằng mã hiện tại và hoạt động mới như trước; roster, lịch sử giữ nguyên;
   * - ghi nhật ký class.unarchive (RB-69).
   */
  async unarchive(user: AuthUser, classId: string): Promise<ClassDetail> {
    const classroom = await this.findFor(user, classId, 'manageClass');
    if (classroom.archivedAt === null)
      throw new AppError('CLASS_NOT_ARCHIVED', 'Lớp chưa được lưu trữ.');
    await this.plans.assertCanCreate(classroom.orgId, 'class');
    const reopened = await this.repo.unarchive(classId);
    this.audit(user.id, 'class.unarchive', classId, classroom.orgId);
    return this.detailOf(user, reopened);
  }

  /**
   * POST /classes/{id}/rotate-code — đổi mã lớp (T-12, RB-21).
   * Quy tắc:
   * - Chủ nhóm, Admin (findFor); lớp lưu trữ thì CLASS_ARCHIVED;
   * - sinh mã mới không trùng như create() rồi repo.setCode; mã cũ hết hiệu lực ngay (nhập mã cũ nhận
   *   CLASS_CODE_INVALID), người đã ở trong lớp giữ nguyên; mã QR ở T-12 đổi theo.
   */
  async rotateCode(
    user: AuthUser,
    classId: string,
  ): Promise<RotateCodeResponse> {
    const classroom = await this.findFor(user, classId, 'manageMembers');
    this.assertNotArchived(classroom.archivedAt !== null);
    const { code } = await this.withAvailableCode(async (candidate) => {
      await this.repo.setCode(classroom.id, candidate);
    });
    this.audit(user.id, 'class.code_reset', classId, classroom.orgId);
    return { code };
  }

  /**
   * GET /classes/{id}/members — danh sách lớp (T-12, AC-11).
   * Quy tắc: Chủ nhóm, Admin (findFor): giáo viên khác hay người ngoài không đọc roster (AC-11, RB-19); chỉ người chưa
   * bị loại (removedAt null), sắp theo tên, kèm ảnh đại diện (RB-150); lớp lưu trữ vẫn xem được. Trả mảng, không phân trang.
   */
  async listMembers(
    user: AuthUser,
    classId: string,
  ): Promise<ClassMemberView[]> {
    await this.findFor(user, classId, 'viewClass');
    const members = await this.repo.listMembers(classId);
    const avatars = await this.avatars.views(members.map((m) => m.account));
    return members.map((m, i) => toClassMemberView(m, avatars[i]));
  }

  /**
   * DELETE /classes/{id}/members/{accountId} — loại người học khỏi lớp (T-12, RB-23). Trả 204.
   * Quy tắc:
   * - Chủ nhóm, Admin (findFor); lớp lưu trữ thì CLASS_ARCHIVED; loại một Admin thì chỉ Chủ nhóm (RB-142);
   * - tài khoản chưa từng ở lớp thì MEMBER_NOT_FOUND; đã bị loại rồi thì không đổi gì (gọi lặp vẫn 204);
   * - ghi removedAt = clock.now() và dấu bị loại (RB-159), không xoá dòng (RB-23); danh sách được giao của bài đã mở giữ nguyên,
   *   chỉ hoạt động mới dùng roster mới (RB-23).
   */
  async removeMember(
    user: AuthUser,
    classId: string,
    accountId: string,
  ): Promise<void> {
    const classroom = await this.findFor(user, classId, 'manageMembers');
    this.assertNotArchived(classroom.archivedAt !== null);
    const member = await this.repo.findMember(classId, accountId);
    if (!member) throw this.memberNotFound();
    if (member.removedAt !== null) return;
    if (member.role === 'ADMIN')
      this.policy.assertCan(user, classroom, 'manageAdmins');
    await this.repo.markMemberRemoved(
      classId,
      accountId,
      this.clock.now(),
      'REMOVED',
    );
    this.audit(user.id, 'class.learner_remove', classId, classroom.orgId);
  }

  /**
   * PUT /classes/{id}/members/{accountId}/role — đặt hoặc thôi Admin (RB-142).
   * Quy tắc:
   * - chỉ Chủ nhóm (NOT_OWNER); lớp lưu trữ thì CLASS_ARCHIVED; không còn trong lớp thì MEMBER_NOT_FOUND;
   * - đúng vai trò đang có thì trả lại, không ghi gì;
   * - đặt Admin: tài khoản phải đã kích hoạt (CLASS_MEMBER_NOT_ACTIVATED), còn chỗ theo gói của Chủ nhóm
   *   (PLAN_LIMIT_REACHED, RB-125); lượt đang làm dở trong lớp được chốt cùng giao dịch; báo người được đặt;
   * - thôi Admin: về Thành viên, chỉ làm được bài giao từ lúc này; không xét gói (RB-126).
   * - ghi nhật ký class.admin_set, class.admin_unset (RB-69).
   */
  async setMemberRole(
    user: AuthUser,
    classId: string,
    accountId: string,
    dto: SetClassMemberRoleDto,
  ): Promise<ClassMemberView> {
    const classroom = await this.findFor(user, classId, 'manageAdmins');
    this.assertNotArchived(classroom.archivedAt !== null);
    const member = await this.repo.findMemberWithAccount(classId, accountId);
    if (!member || member.removedAt !== null) throw this.memberNotFound();
    const [avatar] = await this.avatars.views([member.account]);
    if (member.role === dto.role) return toClassMemberView(member, avatar);

    const promote = dto.role === 'ADMIN';
    if (promote) {
      const account = await this.repo.findAccountInfo(accountId);
      if (!account || !(await this.isActivatedAccount(account)))
        throw new AppError(
          'CLASS_MEMBER_NOT_ACTIVATED',
          'Người này chưa kích hoạt tài khoản nên chưa làm Admin được.',
        );
    }
    const plan = await this.plans.classPlanOf(classroom.orgId);
    const outcome = await this.repo.setMemberRole({
      classId,
      accountId,
      role: dto.role,
      at: this.clock.now(),
      adminLimit: plan.adminLimit,
    });
    if (outcome === 'NOT_MEMBER') throw this.memberNotFound();
    if (outcome === 'ADMIN_LIMIT')
      throw new AppError(
        'PLAN_LIMIT_REACHED',
        `Gói ${plan.name} cho tối đa ${plan.adminLimit} Admin mỗi nhóm. Thôi Admin một người hoặc nâng gói.`,
      );

    this.audit(
      user.id,
      promote ? 'class.admin_set' : 'class.admin_unset',
      classId,
      classroom.orgId,
    );
    if (promote) {
      const event: ClassAdminSetEvent = {
        accountId,
        classId,
        className: classroom.name,
        ownerName: user.name,
      };
      this.events?.emit(EVENTS.classAdminSet, event);
    }
    return toClassMemberView({ ...member, role: dto.role }, avatar);
  }

  /**
   * DELETE /me/classes/{id} — tự rời nhóm (RB-142, RB-143, RB-159). Trả 204.
   * Quy tắc: Admin và Thành viên, cả khi lớp đã lưu trữ; Chủ nhóm thì VALIDATION_FAILED; chưa từng ở lớp thì
   * MEMBER_NOT_FOUND; đã rời rồi thì không đổi gì. Ghi dấu tự rời; bài đã giao và kết quả ở lại nhóm.
   */
  async leave(user: AuthUser, classId: string): Promise<void> {
    this.policy.assertRegular(user);
    const classroom = await this.repo.findById(classId);
    if (!classroom)
      throw new AppError('CLASS_NOT_FOUND', 'Không tìm thấy lớp.');
    if (classroom.ownerId === user.id)
      throw new AppError(
        'VALIDATION_FAILED',
        'Chủ nhóm không rời nhóm của mình được. Không dùng nữa thì lưu trữ nhóm.',
      );
    const member = await this.repo.findMember(classId, user.id);
    if (!member) throw this.memberNotFound();
    this.policy.assertRegular(user, classroom.orgId);
    if (member.removedAt !== null) return;
    this.policy.assertCan(
      user,
      { ownerId: classroom.ownerId, members: [member] },
      'leave',
    );
    await this.repo.markMemberRemoved(
      classId,
      user.id,
      this.clock.now(),
      'LEFT',
    );
  }

  /**
   * POST /class-enrollments — người học vào lớp bằng mã (S-02, RB-21, RB-46, AC-11). Luôn trả 200.
   * Quy tắc:
   * - mọi tài khoản thường, không cần tổ chức hay vai trò (RB-46); tài khoản quản trị thì REGULAR_ACCOUNT_ONLY (RB-43);
   * - mã (DTO đã chữ hoa) không khớp lớp nào thì CLASS_CODE_INVALID; mã cũ sau khi đổi cũng vậy (RB-21);
   * - chỗ chứa của lớp đang bị khoá thì ORG_SUSPENDED (RB-116); chủ lớp nhập mã lớp mình thì VALIDATION_FAILED (chủ
   *   không làm người học trong lớp của mình, RB-123);
   * - lớp lưu trữ thì CLASS_ARCHIVED (RB-21), kiểm tra trước bước dưới như joinClassByCode;
   * - đang là thành viên (removedAt null) thì alreadyMember true, không tạo trùng (RB-21);
   * - chưa có, hoặc đã bị loại, thì repo.upsertMember(…, clock.now()), alreadyMember false (giống mock:
   *   người bị loại nhập lại mã thì vào lại; muốn chặn thì giáo viên đổi mã). Trả toEnrollResponse.
   * - chủ lớp đã đủ người học theo gói thì CLASS_FULL, câu báo nhắc báo cho chủ lớp (RB-125); người đang học lớp khác
   *   của cùng chủ vẫn vào được.
   */
  async enroll(user: AuthUser, dto: EnrollDto): Promise<EnrollResponse> {
    this.policy.assertRegular(user);
    const classroom = await this.repo.findByCode(dto.code);
    if (!classroom)
      throw new AppError('CLASS_CODE_INVALID', 'Mã lớp không hợp lệ.');
    if (classroom.org.suspendedAt) throw orgSuspended();
    if (classroom.ownerId === user.id)
      throw new AppError(
        'VALIDATION_FAILED',
        'Bạn là chủ lớp này nên không vào lớp làm người học.',
      );
    if (classroom.archivedAt !== null)
      throw new AppError('CLASS_ARCHIVED', 'Lớp đã được lưu trữ.');

    const member = await this.repo.findMember(classroom.id, user.id);
    if (member?.removedAt === null) return toEnrollResponse(classroom, true);

    await this.plans.assertCanAddLearners(
      classroom.orgId,
      { accountIds: [user.id] },
      'learner',
    );
    await this.repo.upsertMember(classroom.id, user.id, this.clock.now());
    return toEnrollResponse(classroom, false);
  }

  /**
   * GET /me/classes — lớp của tôi (S-11).
   * Quy tắc:
   * - mọi tài khoản thường (REGULAR_ACCOUNT_ONLY với tài khoản quản trị, RB-43, RB-46);
   * - mọi lớp tài khoản đang là Thành viên (lớp làm Admin nằm ở GET /classes), mới vào trước, gồm cả lớp lưu trữ
   *   (S-11 hiện riêng nhóm lưu trữ theo cờ `archived` của MyClassView). Trả mảng, không phân trang.
   */
  async listMine(user: AuthUser): Promise<MyClassView[]> {
    this.policy.assertRegular(user);
    const items = await this.repo.listByMember(user.id);
    const staff = items.map(({ classroom }) => [
      classroom.owner,
      ...classroom.members.map((m) => m.account),
    ]);
    const avatars = await this.avatars.views(staff.flat());
    let next = 0;
    return items.map((item, i) =>
      toMyClassView(item, avatars.slice(next, (next += staff[i].length))),
    );
  }

  /**
   * Tìm lớp để làm `action`: không có thì CLASS_NOT_FOUND; vai trò trong nhóm không được làm thì NOT_OWNER; chỗ chứa
   * của lớp đang bị khoá thì ORG_SUSPENDED (RB-19, RB-116, RB-142). Không xét vai trò trong tổ chức (RB-46).
   */
  private async findFor(
    user: AuthUser,
    classId: string,
    action: ClassAction,
  ): Promise<ClassroomWithStats> {
    const classroom = await this.repo.findById(classId);
    if (!classroom)
      throw new AppError('CLASS_NOT_FOUND', 'Không tìm thấy lớp.');
    this.policy.assertCan(user, classroom, action);
    this.policy.assertRegular(user, classroom.orgId);
    return classroom;
  }

  private memberNotFound(): AppError {
    return new AppError(
      'MEMBER_NOT_FOUND',
      'Không tìm thấy người này trong lớp.',
    );
  }

  /** ClassDetail theo vai trò người gọi và gói của Chủ nhóm. */
  private async detailOf(
    user: AuthUser,
    classroom: ClassroomWithStats,
  ): Promise<ClassDetail> {
    const [plan, [ownerAvatar]] = await Promise.all([
      this.plans.classPlanOf(classroom.orgId),
      this.avatars.views([classroom.owner]),
    ]);
    const role = classRoleOf(user, classroom) === 'OWNER' ? 'OWNER' : 'ADMIN';
    return toClassDetail(classroom, role, plan, ownerAvatar);
  }

  /** Tải file mẫu CSV danh sách sinh viên (SCRUM-146). */
  getImportTemplate(): string {
    return 'MSSV,Họ và tên,Email\n20120001,Nguyễn Văn A,a.nguyen@hcmus.edu.vn\n20120002,Trần Thị B,b.tran@hcmus.edu.vn\n';
  }

  /**
   * Batch-load dữ liệu tổ chức và tài khoản cho danh sách sinh viên, tránh N+1.
   * Trả về maps để lookup in-memory trong vòng lặp validate.
   */
  private async loadImportContext(
    classroom: Pick<ClassroomWithStats, 'id' | 'orgId' | 'owner'>,
    students: ImportStudentRow[],
  ) {
    const { id: classId, orgId } = classroom;
    const studentIds = students
      .map((s) => s.studentId?.trim())
      .filter((id): id is string => Boolean(id));
    const emails = students
      .map((s) => s.email?.trim().toLowerCase())
      .filter((e): e is string => Boolean(e));

    const [orgMembersByStudentId, orgMembersByEmail, accounts, classMembers] =
      await Promise.all([
        this.repo.findOrgMembersByStudentIds(orgId, studentIds),
        this.repo.findOrgMembersByEmails(orgId, emails),
        this.repo.findAccountsByEmails(emails),
        this.repo.listMembers(classId),
      ]);

    const byStudentId = new Map<string, OrgMemberStudentInfo>();
    for (const m of orgMembersByStudentId) {
      if (m.studentId) byStudentId.set(m.studentId, m);
    }

    const byEmail = new Map<string, OrgMemberStudentInfo>();
    for (const m of orgMembersByEmail) {
      byEmail.set(m.email.toLowerCase(), m);
    }

    const activated = await Promise.all(
      accounts.map((a) => this.isActivatedAccount(a)),
    );
    const accountByEmail = new Map<
      string,
      { id: string; activated: boolean }
    >();
    accounts.forEach((a, i) => {
      accountByEmail.set(a.email.toLowerCase(), {
        id: a.id,
        activated: activated[i],
      });
    });

    const adminEmails = new Set(
      accounts
        .filter((a) => a.kind === 'ORG_ADMIN')
        .map((a) => a.email.toLowerCase()),
    );

    const activeMemberAccountIds = new Set<string>();
    for (const cm of classMembers) {
      if (cm.removedAt === null) activeMemberAccountIds.add(cm.accountId);
    }

    return {
      byStudentId,
      byEmail,
      accountByEmail,
      activeMemberAccountIds,
      adminEmails,
      ownerEmail: classroom.owner.email.toLowerCase(),
      now: this.clock.now(),
    };
  }

  /**
   * Cách ghi một dòng hợp lệ (VALID hoặc EXISTING_ACCOUNT) khi nhập:
   * - CREATE: chưa có tài khoản, tạo tài khoản Auth rồi INACTIVE kèm token (TH2);
   * - ACTIVATE: đã có tài khoản nhưng chưa kích hoạt ở đâu, INACTIVE kèm token mới, không tạo tài khoản Auth lần nữa;
   * - REINVITE: tài khoản đã kích hoạt nhưng dòng trong tổ chức DECLINED hoặc PENDING quá hạn, mời lại PENDING (TH1);
   * - ADD: tài khoản đã kích hoạt, thêm thẳng vào lớp (JOINED, hoặc giữ PENDING còn hạn).
   */
  private importKind(
    email: string,
    ctx: ImportContext,
  ): 'CREATE' | 'ACTIVATE' | 'REINVITE' | 'ADD' {
    const account = ctx.accountByEmail.get(email);
    if (!account) return 'CREATE';
    if (!account.activated) return 'ACTIVATE';
    const existing = ctx.byEmail.get(email);
    if (
      existing &&
      (existing.status === 'DECLINED' ||
        (existing.status === 'PENDING' && existing.expiresAt <= ctx.now))
    )
      return 'REINVITE';
    return 'ADD';
  }

  /**
   * Tài khoản đã kích hoạt thật chưa (RB-56, RB-57). Dòng accounts có ngay khi tạo người dùng Supabase (trigger), nên
   * tài khoản tạo ở lần nhập trước mà giao dịch DB lỗi vẫn có dòng accounts dù chưa đặt mật khẩu; coi như đã kích hoạt
   * thì sinh viên bị ghi JOINED không có liên kết kích hoạt và không đăng nhập được.
   * - Đã đồng ý điều khoản: đã đăng nhập, là đã kích hoạt.
   * - Có dòng org_members: đã kích hoạt khi có dòng khác INACTIVE (kích hoạt chuyển dòng sang PENDING hoặc JOINED).
   * - Chưa có dòng nào: hỏi Supabase email đã xác minh chưa (kích hoạt đặt mật khẩu kèm xác minh email). Chưa cấu
   *   hình Supabase (máy dev) hay Supabase lỗi thì coi là đã kích hoạt như trước, để không gửi liên kết đặt lại mật
   *   khẩu cho người đang dùng tài khoản.
   */
  private async isActivatedAccount(
    account: ImportAccountInfo,
  ): Promise<boolean> {
    if (account.termsAcceptedAt) return true;
    if (account.memberships.length > 0)
      return account.memberships.some((m) => m.status !== 'INACTIVE');
    if (!this.supabase?.isConfigured) return true;
    try {
      return await this.supabase.isEmailConfirmed(account.id);
    } catch {
      return true;
    }
  }

  /**
   * Validate danh sách sinh viên với dữ liệu đã batch-load.
   * Dùng chung cho cả preview và import.
   */
  private validateStudents(
    students: ImportStudentRow[],
    ctx: ImportContext,
  ): ImportStudentsPreviewResponse {
    const items: ImportPreviewItem[] = [];
    const seenStudentIds = new Set<string>();
    const seenEmails = new Set<string>();
    let validCount = 0;
    let errorCount = 0;

    for (let i = 0; i < students.length; i++) {
      const row = i + 2; // header là dòng 1
      const s = students[i];
      const studentId = s.studentId?.trim();
      const name = s.name?.trim();
      const email = s.email?.trim().toLowerCase();

      if (!studentId) {
        items.push({
          row,
          studentId: '',
          name: name || '',
          email: email || '',
          outcome: 'MISSING_STUDENT_ID',
          message: 'Thiếu MSSV',
        });
        errorCount++;
        continue;
      }

      if (!STUDENT_ID_PATTERN.test(studentId)) {
        items.push({
          row,
          studentId,
          name: name || '',
          email: email || '',
          outcome: 'INVALID_STUDENT_ID',
          message: 'MSSV gồm đúng 8 chữ số.',
        });
        errorCount++;
        continue;
      }

      if (!name) {
        items.push({
          row,
          studentId,
          name: '',
          email: email || '',
          outcome: 'MISSING_NAME',
          message: 'Thiếu họ tên',
        });
        errorCount++;
        continue;
      }

      if (!email || !EMAIL_RE.test(email)) {
        items.push({
          row,
          studentId,
          name,
          email: email || '',
          outcome: 'INVALID_EMAIL',
          message: 'Email không đúng định dạng',
        });
        errorCount++;
        continue;
      }

      if (seenStudentIds.has(studentId)) {
        items.push({
          row,
          studentId,
          name,
          email,
          outcome: 'DUPLICATE_IN_FILE',
          message: 'MSSV bị trùng trong file',
        });
        errorCount++;
        continue;
      }

      if (seenEmails.has(email)) {
        items.push({
          row,
          studentId,
          name,
          email,
          outcome: 'DUPLICATE_IN_FILE',
          message: 'Email bị trùng trong file',
        });
        errorCount++;
        continue;
      }

      seenStudentIds.add(studentId);
      seenEmails.add(email);

      // Kiểm tra MSSV trong tổ chức
      const existingByStudentId = ctx.byStudentId.get(studentId);
      if (
        existingByStudentId &&
        existingByStudentId.email.toLowerCase() !== email
      ) {
        items.push({
          row,
          studentId,
          name,
          email,
          outcome: 'DUPLICATE_STUDENT_ID_DIFF_EMAIL',
          message: 'MSSV đã gắn với email khác trong danh bạ sinh viên',
        });
        errorCount++;
        continue;
      }

      const existingByEmail = ctx.byEmail.get(email);
      if (
        existingByEmail &&
        existingByEmail.studentId &&
        existingByEmail.studentId !== studentId
      ) {
        items.push({
          row,
          studentId,
          name,
          email,
          outcome: 'DUPLICATE_STUDENT_ID_DIFF_EMAIL',
          message: 'Email đã gắn với MSSV khác trong danh bạ sinh viên',
        });
        errorCount++;
        continue;
      }

      // Chủ lớp không làm người học trong lớp của mình (RB-123); tài khoản quản trị tổ chức không học (RB-43). Vai trò
      // khác trong tổ chức không chặn: giảng viên học lớp của người khác được (RB-46).
      const isOwner = email === ctx.ownerEmail;
      if (isOwner || ctx.adminEmails.has(email)) {
        items.push({
          row,
          studentId,
          name,
          email,
          outcome: 'INVALID_EMAIL',
          message: isOwner
            ? 'Đây là email của chủ lớp, chủ lớp không làm người học trong lớp của mình'
            : 'Email thuộc tài khoản quản trị tổ chức, không thêm làm người học được',
        });
        errorCount++;
        continue;
      }

      // Kiểm tra đã có trong lớp chưa
      if (existingByEmail?.accountId) {
        if (ctx.activeMemberAccountIds.has(existingByEmail.accountId)) {
          items.push({
            row,
            studentId,
            name,
            email,
            outcome: 'ALREADY_IN_CLASS',
            message: 'Sinh viên đã ở trong lớp này',
          });
          errorCount++;
          continue;
        }
      }

      const kind = this.importKind(email, ctx);
      if (kind === 'CREATE') {
        items.push({
          row,
          studentId,
          name,
          email,
          outcome: 'VALID',
          message: 'Hợp lệ (tài khoản mới, sẽ gửi email kích hoạt)',
        });
      } else if (kind === 'ACTIVATE') {
        items.push({
          row,
          studentId,
          name,
          email,
          outcome: 'VALID',
          message:
            'Hợp lệ (tài khoản chưa kích hoạt, sẽ gửi lại email kích hoạt)',
        });
      } else if (kind === 'REINVITE') {
        items.push({
          row,
          studentId,
          name,
          email,
          outcome: 'EXISTING_ACCOUNT',
          message: 'Đã có tài khoản Classail (sẽ mời lại và thêm vào lớp)',
        });
      } else {
        items.push({
          row,
          studentId,
          name,
          email,
          outcome: 'EXISTING_ACCOUNT',
          message: this.isInClass(email, ctx)
            ? 'Đã vào lớp bằng mã (sẽ bổ sung MSSV)'
            : 'Đã có tài khoản Classail (sẽ thêm vào lớp)',
        });
      }
      validCount++;
    }

    return { total: students.length, validCount, errorCount, items };
  }

  /** Xem trước kết quả nhập sinh viên vào lớp (F11, SCRUM-146). */
  async previewImportStudents(
    user: AuthUser,
    classId: string,
    dto: ImportStudentsDto,
  ): Promise<ImportStudentsPreviewResponse> {
    const classroom = await this.findFor(user, classId, 'manageMembers');
    this.assertNotArchived(classroom.archivedAt !== null);
    await this.plans.requireFeature(classroom.orgId, 'ROSTER_IMPORT');

    const ctx = await this.loadImportContext(classroom, dto.students);
    return this.validateStudents(dto.students, ctx);
  }

  /** Đang ở trong lớp mà chưa có dòng danh bạ (vào bằng mã, RB-46): nhập để bổ sung MSSV, không báo "được thêm vào lớp". */
  private isInClass(email: string, ctx: ImportContext): boolean {
    const account = ctx.accountByEmail.get(email.toLowerCase());
    return !!account && ctx.activeMemberAccountIds.has(account.id);
  }

  /** Người này sẽ thành thành viên mới của tổ chức (chưa có dòng org_members hoặc dòng đã từ chối), tính hạn mức gói (RB-117). */
  private isNewOrgMember(item: ImportPreviewItem, ctx: ImportContext): boolean {
    const member = ctx.byEmail.get(item.email.toLowerCase());
    return !member || member.status === 'DECLINED';
  }

  /** Hạn mức gói cho các sinh viên sắp thêm: thành viên của tổ chức (RB-117) hoặc người học của gói cá nhân (RB-125). */
  private async assertRoomFor(
    orgId: string,
    items: ImportPreviewItem[],
    ctx: ImportContext,
  ): Promise<void> {
    await this.plans.assertCanCreate(
      orgId,
      'member',
      items.filter((item) => this.isNewOrgMember(item, ctx)).length,
    );
    const accountIds = items
      .map((item) => ctx.accountByEmail.get(item.email.toLowerCase())?.id)
      .filter((id): id is string => id !== undefined);
    await this.plans.assertCanAddLearners(orgId, {
      accountIds,
      newPeople: items.length - accountIds.length,
    });
  }

  /**
   * Chuẩn bị ghi một sinh viên hợp lệ (VALID hoặc EXISTING_ACCOUNT), dùng chung cho nhập tệp và thêm một người, theo
   * importKind:
   * - ADD: tài khoản có sẵn đã kích hoạt: JOINED, không token; dòng PENDING còn hạn thì giữ PENDING.
   * - REINVITE: tài khoản đã kích hoạt nhưng dòng tổ chức DECLINED hoặc PENDING quá hạn: mời lại PENDING, không token,
   *   phát invitationCreated có accountId (TH1, RB-32).
   * - ACTIVATE: tài khoản có sẵn chưa kích hoạt (kể cả tài khoản Supabase tạo ở lần nhập trước mà giao dịch DB lỗi):
   *   dùng lại, không tạo người dùng Supabase lần nữa, INACTIVE kèm token kích hoạt mới; accountCreated false.
   * - CREATE: chưa có tài khoản: tạo người dùng Supabase chưa xác minh để Supabase gửi được email kích hoạt (RB-95);
   *   phải nằm ngoài giao dịch DB. Chưa cấu hình Supabase hay tạo lỗi thì trả ok false, nơi gọi quyết định bỏ qua dòng
   *   (nhập tệp) hay báo lỗi (thêm một người); không tạo dòng mồ côi.
   */
  private async prepareStudentWrite(
    item: ImportPreviewItem,
    ctx: ImportContext,
  ): Promise<PrepareStudentWriteResult> {
    const email = item.email.toLowerCase();
    const kind = this.importKind(email, ctx);
    const account = ctx.accountByEmail.get(email);
    if (account && kind === 'ACTIVATE') {
      const token = newToken();
      return {
        ok: true,
        write: {
          item,
          accountId: account.id,
          token,
          tokenHash: hashToken(token),
          status: 'INACTIVE',
          reinvite: false,
          accountCreated: false,
        },
      };
    }
    if (account) {
      const existing = ctx.byEmail.get(email);
      return {
        ok: true,
        write: {
          item,
          accountId: account.id,
          token: null,
          tokenHash: null,
          status:
            kind === 'REINVITE' || existing?.status === 'PENDING'
              ? 'PENDING'
              : 'JOINED',
          reinvite: kind === 'REINVITE',
          accountCreated: false,
        },
      };
    }
    if (!this.supabase?.isConfigured)
      return { ok: false, reason: 'NOT_CONFIGURED' };
    let accountId: string;
    try {
      accountId = await this.supabase.createUser({
        email: item.email,
        name: item.name,
        emailConfirmed: false,
      });
    } catch {
      return { ok: false, reason: 'CREATE_FAILED' };
    }
    const token = newToken();
    return {
      ok: true,
      write: {
        item,
        accountId,
        token,
        tokenHash: hashToken(token),
        status: 'INACTIVE',
        reinvite: false,
        accountCreated: true,
      },
    };
  }

  /** Tham số một dòng cho repo.importStudentsToClassBatch: INACTIVE kèm token khi cần kích hoạt, PENDING khi mời lại, JOINED khi không. */
  private toStudentBatchParam(
    write: StudentWrite,
    base: {
      orgId: string;
      classId: string;
      invitedById: string;
      at: Date;
      expiresAt: Date;
    },
  ): Parameters<ClassesRepository['importStudentsToClassBatch']>[0][number] {
    return {
      ...base,
      accountId: write.accountId,
      studentId: write.item.studentId,
      name: write.item.name,
      email: write.item.email,
      status: write.status,
      activationTokenHash: write.tokenHash,
    };
  }

  /**
   * Sau khi giao dịch thành công, với dòng INACTIVE (có token) hay mời lại (reinvite): ghi nhật ký org.invite và phát
   * invitationCreated. Có token (TH2): email kích hoạt qua Supabase, accountId null (organizations nghe sự kiện này,
   * RB-95). Mời lại (TH1): accountId của người được mời để thông báo lời mời trong ứng dụng, activationToken null.
   */
  private notifyInvited(
    user: AuthUser,
    classroom: ClassroomWithStats,
    write: StudentWrite,
    orgMemberId: string,
  ): void {
    this.audit(user.id, 'org.invite', orgMemberId, classroom.orgId);
    if (!this.events) return;
    const event: InvitationCreatedEvent = {
      memberId: orgMemberId,
      orgId: classroom.orgId,
      orgName: inviteName(classroom),
      email: write.item.email,
      role: 'LEARNER',
      accountId: write.token ? null : write.accountId,
      invitedByName: user.name,
      activationToken: write.token,
    };
    this.events.emit(EVENTS.invitationCreated, event);
  }

  /** Thông báo trong ứng dụng cho các tài khoản đã kích hoạt vừa được thêm vào lớp (RB-56, RB-95). */
  private notifyClassMembersAdded(
    user: AuthUser,
    classroom: ClassroomWithStats,
    recipientIds: string[],
  ): void {
    if (recipientIds.length === 0 || !this.events) return;
    const event: ClassMemberAddedEvent = {
      recipientIds,
      classId: classroom.id,
      className: classroom.name,
      orgName: orgNameOf(classroom.org),
      teacherName: user.name,
    };
    this.events.emit(EVENTS.classMemberAdded, event);
  }

  /**
   * Nhập danh sách sinh viên vào lớp (F11, SCRUM-146).
   * Quy tắc: chỉ tài khoản đã kích hoạt thật (isActivatedAccount) mới là EXISTING_ACCOUNT, ghi JOINED và nhận thông
   * báo trong ứng dụng. Tài khoản có sẵn mà chưa kích hoạt (kể cả tài khoản Supabase tạo ở lần nhập trước mà giao dịch
   * DB lỗi) xử lý như tài khoản mới: không tạo người dùng Supabase lần nữa, ghi INACTIVE kèm token mới và phát
   * invitationCreated để gửi email kích hoạt; không tính vào newAccountsCreated (prepareStudentWrite). Dòng tổ chức
   * DECLINED hay PENDING quá hạn của tài khoản đã kích hoạt thì mời lại PENDING và phát invitationCreated có accountId
   * (TH1, RB-32). Email của chủ lớp và của tài khoản quản trị tổ chức bị từ chối (INVALID_EMAIL, RB-43, RB-123).
   * Gói của tổ chức (RB-117): READ_ONLY thì PLAN_READ_ONLY; số người sẽ thành thành viên mới của tổ chức (chưa có dòng
   * org_members hoặc dòng đã từ chối) vượt hạn mức thì ORG_MEMBER_LIMIT, không nhập dòng nào.
   * Gói cá nhân: cần tính năng ROSTER_IMPORT (PLAN_FEATURE_REQUIRED, RB-134); vượt hạn mức người học thì
   * PLAN_LIMIT_REACHED, không nhập dòng nào (RB-125). Xem trước (previewImportStudents) cũng cần tính năng này.
   */
  async importStudents(
    user: AuthUser,
    classId: string,
    dto: ImportStudentsDto,
  ): Promise<ImportStudentsResponse> {
    const classroom = await this.findFor(user, classId, 'manageMembers');
    this.assertNotArchived(classroom.archivedAt !== null);
    await this.plans.requireFeature(classroom.orgId, 'ROSTER_IMPORT');
    const orgId = classroom.orgId;

    const ctx = await this.loadImportContext(classroom, dto.students);
    const preview = this.validateStudents(dto.students, ctx);
    await this.assertRoomFor(
      orgId,
      preview.items.filter(
        (item) =>
          item.outcome === 'VALID' || item.outcome === 'EXISTING_ACCOUNT',
      ),
      ctx,
    );

    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

    let newAccountsCreated = 0;
    let alreadyInClass = 0;

    // Phase 1: tạo tài khoản Supabase cho sinh viên mới (phải nằm ngoài transaction DB)
    const writes: StudentWrite[] = [];
    for (const item of preview.items) {
      if (item.outcome === 'ALREADY_IN_CLASS') {
        alreadyInClass++;
        continue;
      }
      if (item.outcome !== 'VALID' && item.outcome !== 'EXISTING_ACCOUNT')
        continue;
      const prepared = await this.prepareStudentWrite(item, ctx);
      // Không tạo được tài khoản thật: bỏ qua dòng này, các dòng khác vẫn nhập.
      if (!prepared.ok) continue;
      if (prepared.write.accountCreated) newAccountsCreated++;
      writes.push(prepared.write);
    }

    // Phase 2: ghi DB trong một transaction duy nhất
    const base = { orgId, classId, invitedById: user.id, at: now, expiresAt };
    const results =
      writes.length > 0
        ? await this.repo.importStudentsToClassBatch(
            writes.map((write) => this.toStudentBatchParam(write, base)),
          )
        : [];

    const totalAdded = results.length;
    if (results.length > 0)
      this.audit(user.id, 'class.roster_import', classId, orgId);

    // Phase 3: phát event SAU KHI transaction thành công. Tài khoản mới: email kích hoạt qua Supabase
    // (organizations nghe invitationCreated); tài khoản đã có: chỉ thông báo trong ứng dụng (RB-95).
    const addedAccountIds: string[] = [];
    writes.forEach((write, i) => {
      if (write.token || write.reinvite)
        this.notifyInvited(user, classroom, write, results[i].orgMemberId);
      else if (!ctx.activeMemberAccountIds.has(write.accountId))
        addedAccountIds.push(write.accountId);
    });
    this.notifyClassMembersAdded(user, classroom, addedAccountIds);

    return {
      totalAdded,
      newAccountsCreated,
      alreadyInClass,
      items: preview.items,
    };
  }

  /**
   * POST /classes/{id}/members — thêm một sinh viên không cần tệp (BR-27, RB-106). Trả AddClassMemberResponse (201).
   * Quy tắc (giống một dòng của importStudents, RB-56; dùng lại loadImportContext, validateStudents và phần ghi của
   * importStudents: prepareStudentWrite, toStudentBatchParam, notifyInvited, notifyClassMembersAdded):
   * - findFor (CLASS_NOT_FOUND, NOT_OWNER, ORG_SUSPENDED như importStudents); lớp lưu trữ thì CLASS_ARCHIVED.
   * - Gói cá nhân: cần ROSTER_IMPORT và còn chỗ trong hạn mức người học, như importStudents (RB-125, RB-134).
   * - DTO đã kiểm tra MSSV 8 chữ số (STUDENT_ID_PATTERN), họ tên, email; email so không phân biệt hoa thường.
   * - outcome DUPLICATE_STUDENT_ID_DIFF_EMAIL (MSSV đã thuộc email khác trong tổ chức, hoặc email đã gắn MSSV khác):
   *   STUDENT_ID_CONFLICT với message của validateStudents.
   * - outcome ALREADY_IN_CLASS (đang trong lớp, removedAt null): CLASS_MEMBER_EXISTS "Sinh viên đã ở trong lớp này.".
   *   Người đã bị loại khỏi lớp (removedAt khác null) thì thêm lại được như importStudentsToClassBatch đang làm.
   * - VALID (email chưa có tài khoản): tạo tài khoản Supabase chưa xác minh, OrgMember INACTIVE vai trò LEARNER, thêm
   *   vào lớp, phát EVENTS.invitationCreated kèm token kích hoạt (email kích hoạt qua Supabase, RB-95); accountCreated
   *   true. Supabase chưa cấu hình hoặc lỗi thì AUTH_NOT_CONFIGURED (importStudents bỏ qua dòng, ở đây phải báo lỗi).
   * - EXISTING_ACCOUNT: thêm vào tổ chức (nếu chưa) và lớp, phát EVENTS.classMemberAdded (thông báo trong ứng dụng,
   *   RB-56); accountCreated false.
   * - Ghi nhật ký 'class.learner_add' (và 'org.invite' khi tạo tài khoản mới như importStudents), không ghi email, tên.
   * - member: dòng ClassMemberView của sinh viên vừa thêm (toClassMemberView), status INACTIVE hoặc JOINED.
   * - Chỉ thêm vào lớp này; hoạt động đã giao trước đó không đổi danh sách được giao (RB-23).
   */
  async addMember(
    user: AuthUser,
    classId: string,
    dto: AddClassMemberDto,
  ): Promise<AddClassMemberResponse> {
    const classroom = await this.findFor(user, classId, 'manageMembers');
    this.assertNotArchived(classroom.archivedAt !== null);
    await this.plans.requireFeature(classroom.orgId, 'ROSTER_IMPORT');
    const orgId = classroom.orgId;

    const row: ImportStudentRow = {
      studentId: dto.studentId.trim(),
      name: dto.name.trim(),
      email: dto.email.trim().toLowerCase(),
    };
    const ctx = await this.loadImportContext(classroom, [row]);
    const [item] = this.validateStudents([row], ctx).items;

    if (item.outcome === 'DUPLICATE_STUDENT_ID_DIFF_EMAIL')
      throw new AppError(
        'STUDENT_ID_CONFLICT',
        item.message ?? 'MSSV xung đột với thông tin đã có.',
      );
    if (item.outcome === 'ALREADY_IN_CLASS')
      throw new AppError(
        'CLASS_MEMBER_EXISTS',
        'Sinh viên đã ở trong lớp này.',
      );
    if (item.outcome !== 'VALID' && item.outcome !== 'EXISTING_ACCOUNT')
      throw new AppError(
        'VALIDATION_FAILED',
        item.message ?? 'Thông tin sinh viên chưa hợp lệ.',
      );

    await this.assertRoomFor(orgId, [item], ctx);

    const prepared = await this.prepareStudentWrite(item, ctx);
    if (!prepared.ok)
      throw new AppError(
        'AUTH_NOT_CONFIGURED',
        prepared.reason === 'NOT_CONFIGURED'
          ? 'Chưa cấu hình hệ thống xác thực để tạo tài khoản.'
          : 'Không thể tạo tài khoản kích hoạt lúc này.',
      );
    const { write } = prepared;

    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);
    const [{ orgMemberId }] = await this.repo.importStudentsToClassBatch([
      this.toStudentBatchParam(write, {
        orgId,
        classId,
        invitedById: user.id,
        at: now,
        expiresAt,
      }),
    ]);

    this.audit(user.id, 'class.learner_add', classId, orgId);
    if (write.token || write.reinvite)
      this.notifyInvited(user, classroom, write, orgMemberId);
    else if (!ctx.activeMemberAccountIds.has(write.accountId))
      this.notifyClassMembersAdded(user, classroom, [write.accountId]);

    const member: ClassMemberView = {
      accountId: write.accountId,
      name: item.name,
      email: item.email,
      studentId: item.studentId,
      status: write.status,
      joinedAt: now.toISOString(),
      role: 'MEMBER',
    };
    return { member, accountCreated: write.accountCreated };
  }

  /** Gửi lại email kích hoạt cho 1 sinh viên (SCRUM-146). */
  async resendActivation(
    user: AuthUser,
    classId: string,
    accountId: string,
  ): Promise<{ resent: true }> {
    const classroom = await this.findFor(user, classId, 'manageMembers');
    this.assertNotArchived(classroom.archivedAt !== null);
    const orgId = classroom.orgId;

    const members = await this.repo.findUnactivatedMembers(
      classId,
      orgId,
      accountId,
    );
    if (members.length === 0) {
      throw new AppError(
        'MEMBER_NOT_FOUND',
        'Không tìm thấy sinh viên chưa kích hoạt trong lớp này.',
      );
    }

    const target = members[0];
    const now = this.clock.now();
    const sentInWindow = activationResendsInWindow(target, now);
    if (sentInWindow >= ACTIVATION_RESEND_LIMIT)
      throw new AppError(
        'ACTIVATION_RESEND_LIMIT',
        'Sinh viên này đã nhận đủ 5 email kích hoạt trong một giờ.',
      );

    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);
    const token = newToken();
    const tokenHash = hashToken(token);

    await this.repo.updateActivationToken(
      target.orgMemberId,
      tokenHash,
      expiresAt,
      { at: now, count: sentInWindow + 1 },
    );

    this.audit(user.id, 'org.invite_resend', target.orgMemberId, orgId);
    if (this.events) {
      const event: InvitationCreatedEvent = {
        memberId: target.orgMemberId,
        orgId,
        orgName: inviteName(classroom),
        email: target.email,
        role: 'LEARNER',
        accountId: null,
        invitedByName: user.name,
        activationToken: token,
      };
      this.events.emit(EVENTS.invitationCreated, event);
    }

    return { resent: true };
  }

  /** Gửi lại email kích hoạt cho tất cả sinh viên chưa kích hoạt trong lớp (SCRUM-146). */
  async resendAllActivations(
    user: AuthUser,
    classId: string,
  ): Promise<{ resentCount: number }> {
    const classroom = await this.findFor(user, classId, 'manageMembers');
    this.assertNotArchived(classroom.archivedAt !== null);
    const orgId = classroom.orgId;

    const members = await this.repo.findUnactivatedMembers(classId, orgId);
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

    let resentCount = 0;
    for (const m of members) {
      const sentInWindow = activationResendsInWindow(m, now);
      if (sentInWindow >= ACTIVATION_RESEND_LIMIT) continue;

      const token = newToken();
      const tokenHash = hashToken(token);
      await this.repo.updateActivationToken(
        m.orgMemberId,
        tokenHash,
        expiresAt,
        { at: now, count: sentInWindow + 1 },
      );
      resentCount++;

      this.audit(user.id, 'org.invite_resend', m.orgMemberId, orgId);
      if (this.events) {
        const event: InvitationCreatedEvent = {
          memberId: m.orgMemberId,
          orgId,
          orgName: inviteName(classroom),
          email: m.email,
          role: 'LEARNER',
          accountId: null,
          invitedByName: user.name,
          activationToken: token,
        };
        this.events.emit(EVENTS.invitationCreated, event);
      }
    }

    return { resentCount };
  }

  private assertNotArchived(archived: boolean): void {
    if (archived) throw new AppError('CLASS_ARCHIVED', 'Lớp đã được lưu trữ.');
  }

  private async withAvailableCode<T>(
    save: (code: string) => Promise<T>,
  ): Promise<{ code: string; result: T }> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = newClassCode();
      if (await this.repo.codeExists(code)) continue;
      try {
        return { code, result: await save(code) };
      } catch (error) {
        if (!this.isUniqueViolation(error)) throw error;
      }
    }
    throw new AppError(
      'INTERNAL_ERROR',
      'Không thể sinh mã lớp duy nhất, vui lòng thử lại.',
    );
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    );
  }

  /** Phát sau khi ghi thành công; không đưa thông tin cá nhân hoặc nội dung bài vào audit. */
  private audit(
    actorId: string | null,
    action: AuditAction,
    targetId: string,
    orgId: string | null,
  ): void {
    const event: AuditActionEvent = { actorId, action, targetId, orgId };
    this.events?.emit(EVENTS.auditAction, event);
  }
}
