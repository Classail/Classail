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
import type { AuthUser } from '../../common/auth/auth-user';
import {
  hashToken,
  newToken,
} from '../../common/auth/participant-token.decorator';
import { AppError } from '../../common/errors/app-error';
import {
  EVENTS,
  type AuditActionEvent,
  type ClassMemberAddedEvent,
  type InvitationCreatedEvent,
} from '../../common/events';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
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
  UpdateClassDto,
} from './classes.dto';
import { ClassesPolicy } from './classes.policy';
import {
  toClassDetail,
  toClassCodeLookup,
  toClassMemberView,
  toClassSummary,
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
 * Use case của lớp học, roster, mã vào lớp và lớp của tôi (E4, SCRUM-92). Lớp chỉ có trong tổ chức (RB-46).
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
   * GET /classes — lớp tôi dạy (T-11, RB-46).
   * Quy tắc:
   * - tổ chức là tổ chức đang làm việc user.activeOrgId (RB-31); null thì ORG_ROLE_REQUIRED;
   *   policy.assertTeacherIn(user, orgId) (tài khoản ngoài tổ chức, Người học, quản trị đều bị chặn);
   * - chỉ lớp có ownerId là người gọi trong tổ chức đó; `archived` bỏ trống thì mọi lớp; `q` tìm theo tên;
   * - sort mặc định "-createdAt", cho phép createdAt, name (toOrderBy); memberCount chỉ đếm người chưa bị loại.
   */
  async list(
    user: AuthUser,
    query: ClassQueryDto,
  ): Promise<Paginated<ClassSummary>> {
    const orgId = this.requireActiveOrganization(user);
    this.policy.assertTeacherIn(user, orgId);
    const { items, total } = await this.repo.listByOwner({
      ownerId: user.id,
      orgId,
      archived: query.archived,
      q: query.q,
      subjectId: query.subjectId,
      ...toSkipTake(query),
      orderBy: toOrderBy(query.sort, ['createdAt', 'name'], {
        createdAt: 'desc',
      }),
    });
    return paginate(items.map(toClassSummary), total, query);
  }

  /**
   * POST /classes — tạo lớp, sinh mã (T-11, BR-09).
   * Quy tắc:
   * - lớp thuộc tổ chức đang làm việc user.activeOrgId; null thì ORG_ROLE_REQUIRED;
   *   policy.assertTeacherIn(user, orgId) (RB-46; tài khoản quản trị không tạo lớp, RB-43);
   * - chủ lớp là người gọi (RB-21); tên đã trim ở DTO;
   * - mã sinh bằng newClassCode(), trùng (repo.codeExists) thì sinh lại, tối đa 5 lần (RB-21).
   * - gói của tổ chức: READ_ONLY thì PLAN_READ_ONLY, đủ số lớp chưa lưu trữ thì PLAN_LIMIT_REACHED (RB-117).
   */
  async create(user: AuthUser, dto: CreateClassDto): Promise<ClassDetail> {
    const orgId = this.requireActiveOrganization(user);
    this.policy.assertTeacherIn(user, orgId);
    await this.plans.assertCanCreate(orgId, 'class');
    const { result } = await this.withAvailableCode((code) =>
      this.repo.create({
        orgId,
        ownerId: user.id,
        name: dto.name,
        code,
      }),
    );
    this.audit(user.id, 'class.create', result.id, orgId);
    return toClassDetail(result);
  }

  /**
   * GET /classes/{id} — chi tiết lớp (T-12).
   * Quy tắc: không có lớp thì CLASS_NOT_FOUND; không phải chủ lớp thì NOT_OWNER; chủ lớp không còn vai trò
   * Giảng viên trong tổ chức của lớp thì ORG_ROLE_REQUIRED (findOwned, RB-19, RB-46). Lớp lưu trữ vẫn xem được.
   */
  async get(user: AuthUser, classId: string): Promise<ClassDetail> {
    const classroom = await this.findOwned(user, classId);
    return toClassDetail(classroom);
  }

  async setLiveForm(
    user: AuthUser,
    classId: string,
    form: LiveForm,
  ): Promise<ClassDetail> {
    const classroom = await this.findOwned(user, classId);
    this.assertNotArchived(classroom.archivedAt !== null);
    const issues = validateLiveForm(form);
    if (issues.length)
      throw new AppError('VALIDATION_FAILED', 'Biểu mẫu chưa hợp lệ.', issues);
    return toClassDetail(await this.repo.setLiveForm(classId, form));
  }

  /**
   * PATCH /classes/{id} — đổi tên lớp (T-12).
   * Quy tắc: chủ lớp (findOwned); lớp lưu trữ chỉ xem, sửa thì CLASS_ARCHIVED (T-12 ẩn nút sửa).
   */
  async rename(
    user: AuthUser,
    classId: string,
    dto: UpdateClassDto,
  ): Promise<ClassDetail> {
    const classroom = await this.findOwned(user, classId);
    this.assertNotArchived(classroom.archivedAt !== null);
    return toClassDetail(await this.repo.rename(classId, dto.name));
  }

  /**
   * POST /classes/{id}/archive — lưu trữ lớp (T-12, RB-21).
   * Quy tắc:
   * - chủ lớp (findOwned); đã lưu trữ thì CLASS_ARCHIVED (chuyển sai trạng thái trả 409);
   * - ghi archivedAt = clock.now(); mở lại bằng unarchive();
   * - lớp lưu trữ không nhận người mới, không giao bài mới; roster, lịch sử và bài đang mở giữ nguyên (AC-11, RB-21).
   */
  async archive(user: AuthUser, classId: string): Promise<ClassDetail> {
    const classroom = await this.findOwned(user, classId);
    this.assertNotArchived(classroom.archivedAt !== null);
    const archived = await this.repo.archive(classId, this.clock.now());
    this.audit(user.id, 'class.archive', classId, classroom.orgId);
    return toClassDetail(archived);
  }

  /**
   * POST /classes/{id}/unarchive — mở lại lớp đã lưu trữ (T-12, BR-CLS-01, RB-24).
   * Quy tắc:
   * - chủ lớp (findOwned: NOT_OWNER, ORG_ROLE_REQUIRED như các thao tác khác);
   * - lớp chưa lưu trữ thì CLASS_NOT_ARCHIVED (409), không ghi gì;
   * - xoá archivedAt: lớp nhận thành viên bằng mã hiện tại và hoạt động mới như trước; roster, lịch sử giữ nguyên;
   * - ghi nhật ký class.unarchive (RB-69).
   */
  async unarchive(user: AuthUser, classId: string): Promise<ClassDetail> {
    const classroom = await this.findOwned(user, classId);
    if (classroom.archivedAt === null)
      throw new AppError('CLASS_NOT_ARCHIVED', 'Lớp chưa được lưu trữ.');
    const reopened = await this.repo.unarchive(classId);
    this.audit(user.id, 'class.unarchive', classId, classroom.orgId);
    return toClassDetail(reopened);
  }

  /**
   * POST /classes/{id}/rotate-code — đổi mã lớp (T-12, RB-21).
   * Quy tắc:
   * - chủ lớp (findOwned); lớp lưu trữ thì CLASS_ARCHIVED;
   * - sinh mã mới không trùng như create() rồi repo.setCode; mã cũ hết hiệu lực ngay (nhập mã cũ nhận
   *   CLASS_CODE_INVALID), người đã ở trong lớp giữ nguyên; mã QR ở T-12 đổi theo.
   */
  async rotateCode(
    user: AuthUser,
    classId: string,
  ): Promise<RotateCodeResponse> {
    const classroom = await this.findOwned(user, classId);
    this.assertNotArchived(classroom.archivedAt !== null);
    const { code } = await this.withAvailableCode(async (candidate) => {
      await this.repo.setCode(classroom.id, candidate);
    });
    this.audit(user.id, 'class.code_reset', classId, classroom.orgId);
    return { code };
  }

  /**
   * GET /classes/{id}/members — danh sách lớp (T-12, AC-11).
   * Quy tắc: chủ lớp (findOwned): giáo viên khác hay người ngoài không đọc roster (AC-11, RB-19); chỉ người chưa
   * bị loại (removedAt null), sắp theo tên; lớp lưu trữ vẫn xem được. Trả mảng, không phân trang.
   */
  async listMembers(
    user: AuthUser,
    classId: string,
  ): Promise<ClassMemberView[]> {
    await this.findOwned(user, classId);
    return (await this.repo.listMembers(classId)).map(toClassMemberView);
  }

  /**
   * DELETE /classes/{id}/members/{accountId} — loại người học khỏi lớp (T-12, RB-23). Trả 204.
   * Quy tắc:
   * - chủ lớp (findOwned); lớp lưu trữ thì CLASS_ARCHIVED;
   * - tài khoản chưa từng ở lớp thì MEMBER_NOT_FOUND; đã bị loại rồi thì không đổi gì (gọi lặp vẫn 204);
   * - ghi removedAt = clock.now(), không xoá dòng (RB-23); danh sách được giao của bài đã mở giữ nguyên,
   *   chỉ hoạt động mới dùng roster mới (RB-23).
   */
  async removeMember(
    user: AuthUser,
    classId: string,
    accountId: string,
  ): Promise<void> {
    const classroom = await this.findOwned(user, classId);
    this.assertNotArchived(classroom.archivedAt !== null);
    const member = await this.repo.findMember(classId, accountId);
    if (!member)
      throw new AppError(
        'MEMBER_NOT_FOUND',
        'Không tìm thấy người học trong lớp.',
      );
    if (member.removedAt !== null) return;
    await this.repo.markMemberRemoved(classId, accountId, this.clock.now());
    this.audit(user.id, 'class.learner_remove', classId, classroom.orgId);
  }

  /**
   * POST /class-enrollments — người học vào lớp bằng mã (S-02, RB-21, RB-46, AC-11). Luôn trả 200.
   * Quy tắc:
   * - cần vai trò Người học ở ít nhất một tổ chức: policy.assertLearner(user), sai thì ORG_ROLE_REQUIRED
   *   (tài khoản ngoài tổ chức và tài khoản quản trị, RB-43, RB-46);
   * - mã (DTO đã chữ hoa) không khớp lớp nào thì CLASS_CODE_INVALID; mã cũ sau khi đổi cũng vậy (RB-21);
   * - phải là Người học trong tổ chức của lớp: policy.assertLearner(user, classroom.orgId), sai thì
   *   ORG_ROLE_REQUIRED (AC-11: tài khoản ngoài tổ chức nhập mã nhận trang không có quyền);
   * - lớp lưu trữ thì CLASS_ARCHIVED (RB-21), kiểm tra trước bước dưới như joinClassByCode;
   * - đang là thành viên (removedAt null) thì alreadyMember true, không tạo trùng (RB-21);
   * - chưa có, hoặc đã bị loại, thì repo.upsertMember(…, clock.now()), alreadyMember false (giống mock:
   *   người bị loại nhập lại mã thì vào lại; muốn chặn thì giáo viên đổi mã). Trả toEnrollResponse.
   */
  async enroll(user: AuthUser, dto: EnrollDto): Promise<EnrollResponse> {
    this.policy.assertLearner(user);
    const classroom = await this.repo.findByCode(dto.code);
    if (!classroom)
      throw new AppError('CLASS_CODE_INVALID', 'Mã lớp không hợp lệ.');
    this.policy.assertLearner(user, classroom.orgId);
    if (classroom.archivedAt !== null)
      throw new AppError('CLASS_ARCHIVED', 'Lớp đã được lưu trữ.');

    const member = await this.repo.findMember(classroom.id, user.id);
    if (member?.removedAt === null) return toEnrollResponse(classroom, true);

    await this.repo.upsertMember(classroom.id, user.id, this.clock.now());
    return toEnrollResponse(classroom, false);
  }

  /**
   * GET /me/classes — lớp của tôi (S-11).
   * Quy tắc:
   * - cần vai trò Người học ở ít nhất một tổ chức: policy.assertLearner(user), sai thì ORG_ROLE_REQUIRED (RB-46);
   * - lớp tài khoản đang là thành viên (removedAt null) ở mọi tổ chức, mới vào trước, gồm cả lớp lưu trữ
   *   (S-11 hiện riêng nhóm lưu trữ theo cờ `archived` của MyClassView). Trả mảng, không phân trang.
   */
  async listMine(user: AuthUser): Promise<MyClassView[]> {
    this.policy.assertLearner(user);
    return (await this.repo.listByMember(user.id)).map(toMyClassView);
  }

  /**
   * Khung dựng sẵn: tìm lớp, không có thì CLASS_NOT_FOUND; không phải chủ lớp thì NOT_OWNER; chủ lớp không còn
   * vai trò Giảng viên trong tổ chức của lớp thì ORG_ROLE_REQUIRED (RB-19, RB-46).
   */
  private async findOwned(
    user: AuthUser,
    classId: string,
  ): Promise<ClassroomWithStats> {
    const classroom = await this.repo.findById(classId);
    if (!classroom)
      throw new AppError('CLASS_NOT_FOUND', 'Không tìm thấy lớp.');
    this.policy.assertOwner(user, classroom);
    this.policy.assertTeacherIn(user, classroom.orgId);
    return classroom;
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
    orgId: string,
    classId: string,
    students: ImportStudentRow[],
  ) {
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

    const activeMemberAccountIds = new Set<string>();
    for (const cm of classMembers) {
      if (cm.removedAt === null) activeMemberAccountIds.add(cm.accountId);
    }

    return {
      byStudentId,
      byEmail,
      accountByEmail,
      activeMemberAccountIds,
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
          message: 'MSSV đã được sử dụng bởi email khác trong tổ chức',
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
          message: 'Email đã được liên kết với MSSV khác trong tổ chức',
        });
        errorCount++;
        continue;
      }

      // Giảng viên, quản trị viên của tổ chức không làm người học của lớp (RB-43, RB-46; enroll chặn bằng assertLearner).
      if (existingByEmail && existingByEmail.role !== 'LEARNER') {
        items.push({
          row,
          studentId,
          name,
          email,
          outcome: 'INVALID_EMAIL',
          message:
            'Email thuộc giảng viên hoặc quản trị viên của tổ chức, không thêm làm người học được',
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
          message:
            'Đã có tài khoản Classail (sẽ mời lại vào tổ chức và thêm vào lớp)',
        });
      } else {
        items.push({
          row,
          studentId,
          name,
          email,
          outcome: 'EXISTING_ACCOUNT',
          message: 'Đã có tài khoản Classail (sẽ thêm vào lớp)',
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
    const classroom = await this.findOwned(user, classId);
    this.assertNotArchived(classroom.archivedAt !== null);

    const ctx = await this.loadImportContext(
      classroom.orgId,
      classId,
      dto.students,
    );
    return this.validateStudents(dto.students, ctx);
  }

  /** Người này sẽ thành thành viên mới của tổ chức (chưa có dòng org_members hoặc dòng đã từ chối), tính hạn mức gói (RB-117). */
  private isNewOrgMember(item: ImportPreviewItem, ctx: ImportContext): boolean {
    const member = ctx.byEmail.get(item.email.toLowerCase());
    return !member || member.status === 'DECLINED';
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
      orgName: classroom.org.name,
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
      orgName: classroom.org.name,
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
   * (TH1, RB-32). Email của giảng viên, quản trị viên trong tổ chức bị từ chối (INVALID_EMAIL, RB-43, RB-46).
   * Gói của tổ chức (RB-117): READ_ONLY thì PLAN_READ_ONLY; số người sẽ thành thành viên mới của tổ chức (chưa có dòng
   * org_members hoặc dòng đã từ chối) vượt hạn mức thì ORG_MEMBER_LIMIT, không nhập dòng nào.
   */
  async importStudents(
    user: AuthUser,
    classId: string,
    dto: ImportStudentsDto,
  ): Promise<ImportStudentsResponse> {
    const classroom = await this.findOwned(user, classId);
    this.assertNotArchived(classroom.archivedAt !== null);
    const orgId = classroom.orgId;

    const ctx = await this.loadImportContext(orgId, classId, dto.students);
    const preview = this.validateStudents(dto.students, ctx);
    const newMembers = preview.items.filter(
      (item) =>
        (item.outcome === 'VALID' || item.outcome === 'EXISTING_ACCOUNT') &&
        this.isNewOrgMember(item, ctx),
    ).length;
    await this.plans.assertCanCreate(orgId, 'member', newMembers);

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
      else addedAccountIds.push(write.accountId);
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
   * - findOwned (CLASS_NOT_FOUND, ORG_ROLE_REQUIRED, NOT_OWNER như importStudents); lớp lưu trữ thì CLASS_ARCHIVED.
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
    const classroom = await this.findOwned(user, classId);
    this.assertNotArchived(classroom.archivedAt !== null);
    const orgId = classroom.orgId;

    const row: ImportStudentRow = {
      studentId: dto.studentId.trim(),
      name: dto.name.trim(),
      email: dto.email.trim().toLowerCase(),
    };
    const ctx = await this.loadImportContext(orgId, classId, [row]);
    const [item] = this.validateStudents([row], ctx).items;

    if (item.outcome === 'DUPLICATE_STUDENT_ID_DIFF_EMAIL')
      throw new AppError(
        'STUDENT_ID_CONFLICT',
        item.message ?? 'MSSV xung đột với thông tin đã có trong tổ chức.',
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

    await this.plans.assertCanCreate(
      orgId,
      'member',
      this.isNewOrgMember(item, ctx) ? 1 : 0,
    );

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
    else this.notifyClassMembersAdded(user, classroom, [write.accountId]);

    const member: ClassMemberView = {
      accountId: write.accountId,
      name: item.name,
      email: item.email,
      studentId: item.studentId,
      status: write.status,
      joinedAt: now.toISOString(),
    };
    return { member, accountCreated: write.accountCreated };
  }

  /** Gửi lại email kích hoạt cho 1 sinh viên (SCRUM-146). */
  async resendActivation(
    user: AuthUser,
    classId: string,
    accountId: string,
  ): Promise<{ resent: true }> {
    const classroom = await this.findOwned(user, classId);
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
        orgName: classroom.org.name,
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
    const classroom = await this.findOwned(user, classId);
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
          orgName: classroom.org.name,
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

  private requireActiveOrganization(user: AuthUser): string {
    if (!user.activeOrgId)
      throw new AppError(
        'ORG_ROLE_REQUIRED',
        'Cần chọn tổ chức đang làm việc để dùng lớp.',
      );
    return user.activeOrgId;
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
