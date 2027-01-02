import { Inject, Injectable } from '@nestjs/common';
import type {
  ClassSummary,
  Paginated,
  SubjectDetail,
  SubjectSummary,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { requireClassAction } from '../../common/access/org-access';
import { AppError } from '../../common/errors/app-error';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { newClassCode } from '../classes/classes.service';
import { PlansService } from '../platform-system/plans.service';
import type {
  AddSubjectQuizzesDto,
  AssignClassToSubjectDto,
  CreateSubjectClassDto,
  CreateSubjectDto,
  SubjectQueryDto,
  UpdateSubjectDto,
} from './subjects.dto';
import { toClassSummary } from '../classes/classes.mapper';
import { toSubjectDetail, toSubjectSummary } from './subjects.mapper';
import { SubjectsPolicy } from './subjects.policy';
import {
  SUBJECTS_REPOSITORY,
  type SubjectsRepository,
  type SubjectWithContent,
} from './subjects.repository';

/**
 * Use case của môn học và kho quiz theo môn (F10, SCRUM-145; BRD v0.7 BR-TEA-11, RB-54, RB-55).
 * Môn thuộc người tạo và nằm trong không gian cá nhân của họ (RB-122), không cần tổ chức hay vai trò (RB-46). Mẫu viết
 * hàm: list().
 * Môn học và học kỳ là tính năng SUBJECTS của gói (RB-134): thiếu thì mọi thao tác ghi trả PLAN_FEATURE_REQUIRED; xem
 * danh sách và chi tiết vẫn được để dữ liệu cũ không mất khi gói hết hạn (RB-126).
 * Lớp "Chưa phân loại" là lớp có subjectId null: GET /classes?subjectId=none (classes cũng thuộc F10).
 */
@Injectable()
export class SubjectsService {
  constructor(
    @Inject(SUBJECTS_REPOSITORY)
    private readonly repo: SubjectsRepository,
    private readonly policy: SubjectsPolicy,
    private readonly clock: ClockService,
    private readonly plans: PlansService,
  ) {}

  /**
   * GET /subjects — mọi môn học của tôi, kể cả môn cũ nằm trong một tổ chức (RB-135; mẫu đã làm).
   * Quy tắc: tài khoản thường (REGULAR_ACCOUNT_ONLY, RB-43); archived mặc định false;
   * `q` tìm theo mã hoặc tên; sort code, name, createdAt (mặc định "code").
   */
  async list(
    user: AuthUser,
    query: SubjectQueryDto,
  ): Promise<Paginated<SubjectSummary>> {
    this.policy.assertRegular(user);
    const { items, total } = await this.repo.list({
      ownerId: user.id,
      archived: query.archived ?? false,
      q: query.q,
      ...toSkipTake(query),
      orderBy: toOrderBy(query.sort, ['code', 'name', 'createdAt'], {
        code: 'asc',
      }),
    });
    return paginate(items.map(toSubjectSummary), total, query);
  }

  /**
   * POST /subjects — tạo môn (RB-54).
   * Quy tắc: tài khoản thường; môn nằm trong không gian cá nhân của người gọi, tự tạo khi chưa có (RB-122); mã môn đã có ở môn khác của người gọi (kể cả môn lưu trữ) thì SUBJECT_CODE_TAKEN.
   */
  async create(user: AuthUser, dto: CreateSubjectDto): Promise<SubjectDetail> {
    this.policy.assertRegular(user);
    await this.plans.requireAccountFeature(user.id, 'SUBJECTS', true);
    const orgId = await this.personalSpace(user);
    if (await this.repo.findByCode(user.id, dto.code))
      throw new AppError('SUBJECT_CODE_TAKEN', 'Mã môn đã được sử dụng.');
    try {
      return toSubjectDetail(
        await this.repo.create({
          orgId,
          ownerId: user.id,
          code: dto.code,
          name: dto.name,
        }),
      );
    } catch (error) {
      if (this.isUniqueViolation(error))
        throw new AppError('SUBJECT_CODE_TAKEN', 'Mã môn đã được sử dụng.');
      throw error;
    }
  }

  /** GET /subjects/{id} — môn kèm lớp theo học kỳ và kho quiz (toSubjectDetail). */
  async get(user: AuthUser, subjectId: string): Promise<SubjectDetail> {
    const subject = await this.findOwned(user, subjectId);
    return toSubjectDetail(subject);
  }

  /**
   * PATCH /subjects/{id} — đổi mã, tên, lưu trữ hoặc bỏ lưu trữ (RB-54).
   * Quy tắc: đổi mã trùng môn khác thì SUBJECT_CODE_TAKEN; archived = true đặt archivedAt = clock.now(), không đụng
   * lớp hay quiz; archived = false đặt null.
   */
  async update(
    user: AuthUser,
    subjectId: string,
    dto: UpdateSubjectDto,
  ): Promise<SubjectDetail> {
    const subject = await this.findEditable(user, subjectId);
    if (dto.code && dto.code !== subject.code) {
      const duplicate = await this.repo.findByCode(user.id, dto.code);
      if (duplicate && duplicate.id !== subject.id)
        throw new AppError('SUBJECT_CODE_TAKEN', 'Mã môn đã được sử dụng.');
    }
    const { archived, ...fields } = dto;
    const patch = {
      ...fields,
      ...(archived === undefined
        ? {}
        : { archivedAt: archived ? this.clock.now() : null }),
    };
    try {
      return toSubjectDetail(await this.repo.update(subject.id, patch));
    } catch (error) {
      if (this.isUniqueViolation(error))
        throw new AppError('SUBJECT_CODE_TAKEN', 'Mã môn đã được sử dụng.');
      throw error;
    }
  }

  /**
   * POST /subjects/{id}/quizzes — thêm quiz vào kho (RB-55).
   * Quy tắc: môn lưu trữ thì SUBJECT_ARCHIVED; chỉ quiz của người gọi (repo.findOwnedQuizIds), quiz khác bị bỏ qua
   * và báo NOT_OWNER nếu không còn quiz nào; quiz đã có trong kho thì bỏ qua. Trả SubjectDetail.
   */
  async addQuizzes(
    user: AuthUser,
    subjectId: string,
    dto: AddSubjectQuizzesDto,
  ): Promise<SubjectDetail> {
    const subject = await this.findEditable(user, subjectId);
    this.assertNotArchived(subject.archivedAt !== null);
    const quizIds = [...new Set(dto.quizIds)];
    const ownedQuizIds = await this.repo.findOwnedQuizIds(user.id, quizIds);
    if (ownedQuizIds.length === 0)
      throw new AppError('NOT_OWNER', 'Bạn không sở hữu quiz đã chọn.');
    await this.repo.addQuizzes(subject.id, ownedQuizIds);
    return this.get(user, subject.id);
  }

  /** DELETE /subjects/{id}/quizzes/{quizId} — bỏ quiz khỏi kho, không xoá quiz. Trả 204. */
  async removeQuiz(
    user: AuthUser,
    subjectId: string,
    quizId: string,
  ): Promise<void> {
    const subject = await this.findEditable(user, subjectId);
    this.assertNotArchived(subject.archivedAt !== null);
    await this.repo.removeQuiz(subjectId, quizId);
  }

  /**
   * POST /subjects/{id}/classes — tạo lớp mới của môn (F10).
   * Quy tắc: môn lưu trữ thì SUBJECT_ARCHIVED; mã lớp sinh như ClassesService (generateClassCode, thử lại khi trùng);
   * đủ số lớp chưa lưu trữ theo gói cá nhân thì PLAN_LIMIT_REACHED (RB-125);
   * copyLiveFormFromClassId phải là lớp của người gọi cùng môn (NOT_OWNER, CLASS_NOT_FOUND), chép liveForm.
   */
  async createClass(
    user: AuthUser,
    subjectId: string,
    dto: CreateSubjectClassDto,
  ): Promise<ClassSummary> {
    const subject = await this.findEditable(user, subjectId);
    this.assertNotArchived(subject.archivedAt !== null);
    let liveForm: unknown = null;
    if (dto.copyLiveFormFromClassId) {
      const source = await this.repo.findClassById(dto.copyLiveFormFromClassId);
      if (!source) throw new AppError('CLASS_NOT_FOUND', 'Không tìm thấy lớp.');
      if (source.ownerId !== user.id || source.subjectId !== subject.id)
        throw new AppError('NOT_OWNER', 'Lớp mẫu không thuộc môn này.');
      liveForm = source.liveForm;
    }
    // Lớp mới luôn nằm trong không gian cá nhân, kể cả khi môn là môn cũ trong một tổ chức (RB-122, RB-135).
    const orgId = await this.personalSpace(user);
    await this.plans.assertCanCreate(orgId, 'class');
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const classroom = await this.repo.createClass({
          orgId,
          ownerId: user.id,
          subjectId: subject.id,
          name: dto.name,
          code: newClassCode(),
          semester: dto.semester,
          academicYear: dto.academicYear,
          liveForm,
        });
        return toClassSummary({
          ...classroom,
          org: { name: '', kind: 'PERSONAL' },
          subject: { id: subject.id, code: subject.code },
          _count: { members: 0 },
        });
      } catch (error) {
        if (!this.isUniqueViolation(error)) throw error;
      }
    }
    throw new AppError(
      'INTERNAL_ERROR',
      'Không thể sinh mã lớp duy nhất, vui lòng thử lại.',
    );
  }

  /**
   * PUT /subjects/{id}/classes/{classId} — xếp lớp có sẵn vào môn (lớp "Chưa phân loại" hoặc đổi môn).
   * Quy tắc: chỉ Chủ nhóm, Admin cũng không được (NOT_OWNER, RB-143), không cần cùng chỗ chứa với môn (RB-135); lớp đã lưu trữ vẫn xếp được. Response là
   * ClassSummary với memberCount thật (số người đang học) do repository đếm cùng lúc ghi.
   */
  async assignClass(
    user: AuthUser,
    subjectId: string,
    classId: string,
    dto: AssignClassToSubjectDto,
  ): Promise<ClassSummary> {
    const subject = await this.findEditable(user, subjectId);
    this.assertNotArchived(subject.archivedAt !== null);
    const classroom = await this.repo.findClassById(classId);
    if (!classroom)
      throw new AppError('CLASS_NOT_FOUND', 'Không tìm thấy lớp.');
    requireClassAction(
      user,
      { ownerId: classroom.ownerId, members: [] },
      'assignSubject',
    );
    const updated = await this.repo.assignClass(
      classId,
      subject.id,
      dto.semester,
      dto.academicYear,
    );
    return toClassSummary({
      ...updated,
      subject: updated.subject ?? { id: subject.id, code: subject.code },
    });
  }

  /** Chỗ chứa cho môn, lớp mới: không gian cá nhân của người gọi, tự tạo khi chưa có (RB-122); đang bị khoá thì ORG_SUSPENDED. */
  private async personalSpace(user: AuthUser): Promise<string> {
    this.policy.assertRegular(user);
    const orgId = await this.repo.ensurePersonalSpace(user);
    this.policy.assertRegular(user, orgId);
    return orgId;
  }

  /** Khung dựng sẵn: không có thì SUBJECT_NOT_FOUND; không phải chủ môn thì NOT_OWNER. */
  private async findOwned(
    user: AuthUser,
    subjectId: string,
  ): Promise<SubjectWithContent> {
    const subject = await this.repo.findById(subjectId);
    if (!subject)
      throw new AppError('SUBJECT_NOT_FOUND', 'Không tìm thấy môn học.');
    this.policy.assertOwner(user, subject);
    this.policy.assertRegular(user, subject.orgId);
    return subject;
  }

  /** findOwned cho thao tác ghi: gói của chỗ chứa môn phải có SUBJECTS (RB-134, RB-135). */
  private async findEditable(
    user: AuthUser,
    subjectId: string,
  ): Promise<SubjectWithContent> {
    const subject = await this.findOwned(user, subjectId);
    await this.plans.requireFeature(subject.orgId, 'SUBJECTS');
    return subject;
  }

  private assertNotArchived(archived: boolean): void {
    if (archived)
      throw new AppError('SUBJECT_ARCHIVED', 'Môn học đã được lưu trữ.');
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    );
  }
}
