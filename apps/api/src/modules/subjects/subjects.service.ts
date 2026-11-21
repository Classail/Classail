import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import type {
  ClassSummary,
  Paginated,
  SubjectDetail,
  SubjectSummary,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type {
  AddSubjectQuizzesDto,
  AssignClassToSubjectDto,
  CreateSubjectClassDto,
  CreateSubjectDto,
  SubjectQueryDto,
  UpdateSubjectDto,
} from './subjects.dto';
import { toSubjectSummary } from './subjects.mapper';
import { SubjectsPolicy } from './subjects.policy';
import {
  SUBJECTS_REPOSITORY,
  type SubjectsRepository,
  type SubjectWithContent,
} from './subjects.repository';

/**
 * Use case của môn học và kho quiz theo môn (F10, SCRUM-145; BRD v0.7 BR-TEA-11, RB-54, RB-55).
 * Môn thuộc tổ chức đang làm việc của người gọi (user.activeOrgId). Mẫu viết hàm: list().
 * Lớp "Chưa phân loại" là lớp có subjectId null: GET /classes?subjectId=none (classes cũng thuộc F10).
 */
@Injectable()
export class SubjectsService {
  constructor(
    @Inject(SUBJECTS_REPOSITORY)
    private readonly repo: SubjectsRepository,
    private readonly policy: SubjectsPolicy,
    private readonly clock: ClockService,
  ) {}

  /**
   * GET /subjects — môn học của tôi trong tổ chức đang làm việc (mẫu đã làm).
   * Quy tắc: cần activeOrgId và vai trò Giảng viên ở đó (ORG_ROLE_REQUIRED); archived mặc định false;
   * `q` tìm theo mã hoặc tên; sort code, name, createdAt (mặc định "code").
   */
  async list(
    user: AuthUser,
    query: SubjectQueryDto,
  ): Promise<Paginated<SubjectSummary>> {
    const orgId = this.activeOrg(user);
    const { items, total } = await this.repo.list({
      ownerId: user.id,
      orgId,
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
   * Quy tắc: activeOrg; mã môn đã có ở môn khác của người gọi (kể cả môn lưu trữ) thì SUBJECT_CODE_TAKEN.
   */
  async create(user: AuthUser, dto: CreateSubjectDto): Promise<SubjectDetail> {
    const orgId = this.activeOrg(user);
    throw new NotImplementedException(
      `TODO(SCRUM-145): tạo môn ${dto.code} "${dto.name}" trong tổ chức ${orgId}`,
    );
  }

  /** GET /subjects/{id} — môn kèm lớp theo học kỳ và kho quiz (toSubjectDetail). */
  async get(user: AuthUser, subjectId: string): Promise<SubjectDetail> {
    const subject = await this.findOwned(user, subjectId);
    throw new NotImplementedException(
      `TODO(SCRUM-145): trả toSubjectDetail của môn ${subject.id}`,
    );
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
    const subject = await this.findOwned(user, subjectId);
    throw new NotImplementedException(
      `TODO(SCRUM-145): cập nhật môn ${subject.id} ${JSON.stringify(dto)} lúc ${this.clock.now().toISOString()}`,
    );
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
    const subject = await this.findOwned(user, subjectId);
    throw new NotImplementedException(
      `TODO(SCRUM-145): thêm ${dto.quizIds.length} quiz vào kho môn ${subject.id}`,
    );
  }

  /** DELETE /subjects/{id}/quizzes/{quizId} — bỏ quiz khỏi kho, không xoá quiz. Trả 204. */
  async removeQuiz(
    user: AuthUser,
    subjectId: string,
    quizId: string,
  ): Promise<void> {
    const subject = await this.findOwned(user, subjectId);
    throw new NotImplementedException(
      `TODO(SCRUM-145): bỏ quiz ${quizId} khỏi kho môn ${subject.id}`,
    );
  }

  /**
   * POST /subjects/{id}/classes — tạo lớp mới của môn (F10).
   * Quy tắc: môn lưu trữ thì SUBJECT_ARCHIVED; mã lớp sinh như ClassesService (generateClassCode, thử lại khi trùng);
   * copyLiveFormFromClassId phải là lớp của người gọi cùng môn (NOT_OWNER, CLASS_NOT_FOUND), chép liveForm.
   */
  async createClass(
    user: AuthUser,
    subjectId: string,
    dto: CreateSubjectClassDto,
  ): Promise<ClassSummary> {
    const subject = await this.findOwned(user, subjectId);
    throw new NotImplementedException(
      `TODO(SCRUM-145): tạo lớp "${dto.name}" ${dto.semester} ${dto.academicYear} cho môn ${subject.id}`,
    );
  }

  /**
   * PUT /subjects/{id}/classes/{classId} — xếp lớp có sẵn vào môn (lớp "Chưa phân loại" hoặc đổi môn).
   * Quy tắc: lớp của người gọi (NOT_OWNER) và cùng tổ chức với môn; lớp đã lưu trữ vẫn xếp được.
   */
  async assignClass(
    user: AuthUser,
    subjectId: string,
    classId: string,
    dto: AssignClassToSubjectDto,
  ): Promise<ClassSummary> {
    const subject = await this.findOwned(user, subjectId);
    throw new NotImplementedException(
      `TODO(SCRUM-145): xếp lớp ${classId} vào môn ${subject.id}, ${dto.semester} ${dto.academicYear}`,
    );
  }

  /** Tổ chức đang làm việc; không có hoặc không phải Giảng viên ở đó thì ORG_ROLE_REQUIRED (RB-46). */
  private activeOrg(user: AuthUser): string {
    if (!user.activeOrgId)
      throw new AppError(
        'ORG_ROLE_REQUIRED',
        'Chọn tổ chức đang làm việc trước khi quản lý môn học.',
      );
    this.policy.assertTeacherIn(user, user.activeOrgId);
    return user.activeOrgId;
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
    return subject;
  }
}
