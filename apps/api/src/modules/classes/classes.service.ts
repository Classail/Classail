import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import type {
  ClassDetail,
  ClassMemberView,
  ClassSummary,
  EnrollResponse,
  MyClassView,
  Paginated,
  RotateCodeResponse,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type {
  ClassQueryDto,
  CreateClassDto,
  EnrollDto,
  UpdateClassDto,
} from './classes.dto';
import { ClassesPolicy } from './classes.policy';
import {
  CLASSES_REPOSITORY,
  type ClassesRepository,
  type ClassroomWithStats,
} from './classes.repository';

/** Bảng ký tự mã lớp: bỏ 0, O, 1, I cho khỏi nhầm (RB-21). */
export const CLASS_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CLASS_CODE_LENGTH = 6;

/**
 * Sinh một mã lớp ngẫu nhiên CLASS_CODE_LENGTH ký tự từ CLASS_CODE_ALPHABET (RB-21), giống newClassCode ở
 * apps/web/src/mock/store.ts nhưng dùng randomInt của node:crypto (khó đoán hơn Math.random).
 * Hàm không kiểm tra trùng: service gọi repo.codeExists và thử lại (tối đa 5 lần).
 */
export function newClassCode(): string {
  throw new NotImplementedException(
    `TODO(SCRUM-92): ghép ${CLASS_CODE_LENGTH} ký tự ngẫu nhiên từ "${CLASS_CODE_ALPHABET}" bằng randomInt`,
  );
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
  ) {}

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
    throw new NotImplementedException(
      `TODO(SCRUM-92): liệt kê lớp của ${user.id} trong tổ chức ${user.activeOrgId ?? '(chưa chọn)'} (archived ${query.archived ?? 'bất kỳ'}, q "${query.q ?? ''}")`,
    );
  }

  /**
   * POST /classes — tạo lớp, sinh mã (T-11, BR-09).
   * Quy tắc:
   * - lớp thuộc tổ chức đang làm việc user.activeOrgId; null thì ORG_ROLE_REQUIRED;
   *   policy.assertTeacherIn(user, orgId) (RB-46; tài khoản quản trị không tạo lớp, RB-43);
   * - chủ lớp là người gọi (RB-21); tên đã trim ở DTO;
   * - mã sinh bằng newClassCode(), trùng (repo.codeExists) thì sinh lại, tối đa 5 lần (RB-21).
   */
  async create(user: AuthUser, dto: CreateClassDto): Promise<ClassDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): tạo lớp "${dto.name}" trong tổ chức ${user.activeOrgId ?? '(chưa chọn)'} cho ${user.id}`,
    );
  }

  /**
   * GET /classes/{id} — chi tiết lớp (T-12).
   * Quy tắc: không có lớp thì CLASS_NOT_FOUND; không phải chủ lớp thì NOT_OWNER; chủ lớp không còn vai trò
   * Giảng viên trong tổ chức của lớp thì ORG_ROLE_REQUIRED (findOwned, RB-19, RB-46). Lớp lưu trữ vẫn xem được.
   */
  async get(user: AuthUser, classId: string): Promise<ClassDetail> {
    const classroom = await this.findOwned(user, classId);
    throw new NotImplementedException(
      `TODO(SCRUM-92): trả toClassDetail cho lớp ${classroom.id}`,
    );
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
    throw new NotImplementedException(
      `TODO(SCRUM-92): đổi tên lớp ${classroom.id} thành "${dto.name}"`,
    );
  }

  /**
   * POST /classes/{id}/archive — lưu trữ lớp (T-12, RB-21).
   * Quy tắc:
   * - chủ lớp (findOwned); đã lưu trữ thì CLASS_ARCHIVED (chuyển sai trạng thái trả 409);
   * - ghi archivedAt = clock.now(); MVP không có bỏ lưu trữ;
   * - lớp lưu trữ không nhận người mới, không giao bài mới; roster, lịch sử và bài đang mở giữ nguyên (AC-11, RB-21).
   */
  async archive(user: AuthUser, classId: string): Promise<ClassDetail> {
    const classroom = await this.findOwned(user, classId);
    throw new NotImplementedException(
      `TODO(SCRUM-92): lưu trữ lớp ${classroom.id} lúc ${this.clock.now().toISOString()}`,
    );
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
    throw new NotImplementedException(
      `TODO(SCRUM-92): đổi mã ${classroom.code} của lớp ${classroom.id}`,
    );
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
    const classroom = await this.findOwned(user, classId);
    throw new NotImplementedException(
      `TODO(SCRUM-92): liệt kê người học của lớp ${classroom.id} qua toClassMemberView`,
    );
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
    throw new NotImplementedException(
      `TODO(SCRUM-92): loại ${accountId} khỏi lớp ${classroom.id} lúc ${this.clock.now().toISOString()}`,
    );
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
    throw new NotImplementedException(
      `TODO(SCRUM-92): ${user.id} vào lớp bằng mã ${dto.code} lúc ${this.clock.now().toISOString()}`,
    );
  }

  /**
   * GET /me/classes — lớp của tôi (S-11).
   * Quy tắc:
   * - cần vai trò Người học ở ít nhất một tổ chức: policy.assertLearner(user), sai thì ORG_ROLE_REQUIRED (RB-46);
   * - lớp tài khoản đang là thành viên (removedAt null) ở mọi tổ chức, mới vào trước, gồm cả lớp lưu trữ
   *   (S-11 hiện riêng nhóm lưu trữ). MyClassView chưa có cờ archived: hỏi chủ dự án trước khi thêm vào
   *   @aquora/contracts. Trả mảng, không phân trang.
   */
  async listMine(user: AuthUser): Promise<MyClassView[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-92): liệt kê lớp ${user.id} đang tham gia qua toMyClassView`,
    );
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
}
