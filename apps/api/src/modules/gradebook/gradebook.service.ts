import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import type { ClassGradebook, MyGradesView } from '@aquora/contracts';
import { requireOwner } from '../../common/access/org-access';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { toClassGradebook } from './gradebook.mapper';
import {
  GRADEBOOK_REPOSITORY,
  type GradebookRepository,
} from './gradebook.repository';

/**
 * Use case của bảng điểm lớp và điểm của sinh viên (F16, SCRUM-151; BRD v0.7 BR-TEA-13, BR-LRN-09, RB-60).
 * Bảng điểm tính từ hoạt động đã công bố, không lưu riêng. Mẫu viết hàm: getClassGradebook().
 */
@Injectable()
export class GradebookService {
  constructor(
    @Inject(GRADEBOOK_REPOSITORY)
    private readonly repo: GradebookRepository,
  ) {}

  /**
   * GET /classes/{id}/gradebook — bảng điểm lớp (mẫu đã làm, dựa trên repository còn TODO).
   * Quy tắc: lớp không có thì CLASS_NOT_FOUND; chỉ chủ lớp (NOT_OWNER, RB-19); dựng bằng toClassGradebook.
   */
  async getClassGradebook(
    user: AuthUser,
    classId: string,
  ): Promise<ClassGradebook> {
    const classroom = await this.repo.findClass(classId);
    if (!classroom)
      throw new AppError('CLASS_NOT_FOUND', 'Không tìm thấy lớp.');
    requireOwner(user, classroom.ownerId);
    const [students, activities] = await Promise.all([
      this.repo.listStudents(classId),
      this.repo.listPublishedActivities(classId),
    ]);
    return toClassGradebook(classroom, students, activities);
  }

  /**
   * GET /classes/{id}/gradebook.xlsx — xuất Excel bảng điểm (F16).
   * Quy tắc: cùng quyền và dữ liệu với getClassGradebook; cột MSSV kiểu chữ để giữ số 0 đầu; ô trống để trống.
   */
  async exportClassGradebook(user: AuthUser, classId: string): Promise<Buffer> {
    const gradebook = await this.getClassGradebook(user, classId);
    throw new NotImplementedException(
      `TODO(SCRUM-151): xuất Excel ${gradebook.rows.length} dòng, ${gradebook.columns.length} cột`,
    );
  }

  /**
   * GET /me/grades — điểm đã công bố của tôi ở mọi lớp (BR-LRN-09).
   * Quy tắc: chỉ dòng của user.id ở từng lớp (repo.listMyClasses rồi dựng như getClassGradebook nhưng lọc một sinh
   * viên); không bao giờ trả dòng của người khác (RB-19, RB-60).
   */
  async getMyGrades(user: AuthUser): Promise<MyGradesView> {
    throw new NotImplementedException(
      `TODO(SCRUM-151): điểm của ${user.id} ở mọi lớp`,
    );
  }
}
