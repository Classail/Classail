import { Inject, Injectable } from '@nestjs/common';
import type { ClassGradebook, MyGradesView } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import {
  requireClassAccess,
  requireClassAction,
} from '../../common/access/org-access';
import { Workbook } from 'exceljs';
import { AvatarImageStore } from '../accounts/avatar.image-store';
import { PlansService } from '../platform-system/plans.service';
import {
  average10,
  toActivityCell,
  toClassGradebook,
  toGradebookActivities,
  toGradebookColumn,
} from './gradebook.mapper';
import {
  GRADEBOOK_REPOSITORY,
  type GradebookRepository,
  type GradebookStudent,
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
    private readonly plans: PlansService,
    private readonly avatars: AvatarImageStore,
  ) {}

  /**
   * GET /classes/{id}/gradebook — bảng điểm lớp (mẫu đã làm, dựa trên repository còn TODO).
   * Quy tắc: lớp không có thì CLASS_NOT_FOUND; chỉ chủ lớp (NOT_OWNER), không xét vai trò tổ chức (RB-46); chỗ chứa của lớp bị khoá thì ORG_SUSPENDED; dựng bằng toClassGradebook.
   * Cần tính năng GRADEBOOK của gói (PLAN_FEATURE_REQUIRED, RB-134); gói Pro hết ân hạn vẫn xem và xuất được (RB-126).
   */
  async getClassGradebook(
    user: AuthUser,
    classId: string,
  ): Promise<ClassGradebook> {
    const { gradebook, students } = await this.loadGradebook(user, classId);
    const avatars = await this.avatars.views(students.map((s) => s.avatar));
    const byAccount = new Map(
      students.map((s, i) => [s.accountId, avatars[i]]),
    );
    return {
      ...gradebook,
      rows: gradebook.rows.map((row) => ({
        ...row,
        avatar: byAccount.get(row.accountId) ?? null,
      })),
    };
  }

  /** Kiểm quyền và dựng bảng điểm, chưa kèm ảnh đại diện (tệp Excel không cần ảnh). */
  private async loadGradebook(
    user: AuthUser,
    classId: string,
  ): Promise<{ gradebook: ClassGradebook; students: GradebookStudent[] }> {
    const classroom = await this.repo.findClass(classId);
    if (!classroom)
      throw new AppError('CLASS_NOT_FOUND', 'Không tìm thấy lớp.');
    requireClassAccess(user, classroom.orgId);
    requireClassAction(user, classroom, 'viewResults');
    await this.plans.requireFeature(classroom.orgId, 'GRADEBOOK', 'read');
    const [students, activities] = await Promise.all([
      this.repo.listStudents(classId),
      this.repo.listPublishedActivities(classId),
    ]);
    return {
      gradebook: toClassGradebook(classroom, students, activities),
      students,
    };
  }

  /**
   * GET /classes/{id}/gradebook.xlsx — xuất Excel bảng điểm (F16).
   * Quy tắc: cùng quyền và dữ liệu với getClassGradebook; cột MSSV kiểu chữ để giữ số 0 đầu; ô trống để trống.
   */
  async exportClassGradebook(user: AuthUser, classId: string): Promise<Buffer> {
    const { gradebook } = await this.loadGradebook(user, classId);
    const workbook = new Workbook();
    const sheet = workbook.addWorksheet('Bảng điểm', {
      views: [{ state: 'frozen', ySplit: 1, xSplit: 3 }],
    });
    const labels = {
      ASSIGNMENT: 'Bài về nhà',
      LIVE: 'Phiên trực tiếp',
      PAPER_EXAM: 'Kiểm tra giấy',
      ESSAY_EXAM: 'Bài tự luận',
    };
    sheet.addRow([
      'STT',
      'MSSV',
      'Họ và tên',
      'Trạng thái',
      ...gradebook.columns.map((c) => `${c.title} (${labels[c.type]})`),
      'Trung bình (thang 10)',
    ]);
    sheet.getRow(1).font = { bold: true };
    sheet.getColumn(2).numFmt = '@';
    for (const [i, row] of gradebook.rows.entries()) {
      sheet.addRow([
        i + 1,
        row.studentId ?? '',
        row.name,
        row.left
          ? 'Đã rời lớp'
          : row.activated
            ? 'Đã kích hoạt'
            : 'Chưa kích hoạt',
        ...row.cells.map((c) => c?.grade10 ?? null),
        row.average10,
      ]);
    }
    sheet.columns.forEach((c, i) => {
      c.width = i === 0 ? 8 : i === 2 ? 28 : 22;
      if (i >= 4) c.numFmt = '0.##';
    });
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  /**
   * GET /me/grades — điểm đã công bố của tôi ở mọi lớp (BR-LRN-09).
   * Quy tắc: chỉ dòng của user.id ở từng lớp (repo.listMyClasses rồi dựng như getClassGradebook nhưng lọc một sinh
   * viên); không bao giờ trả dòng của người khác (RB-19, RB-60). Kết quả lấy bằng repo.listMyPublishedActivities: một
   * lượt cho mọi lớp, chỉ bài làm của người gọi. Hoạt động không có câu chấm điểm không thành cột.
   */
  async getMyGrades(user: AuthUser): Promise<MyGradesView> {
    const classes = await this.repo.listMyClasses(user.id);
    // Một lượt cho mọi lớp, chỉ kết quả của người gọi; không tải bài làm của cả lớp rồi lọc ở đây.
    const all = await this.repo.listMyPublishedActivities(
      user.id,
      classes.map((c) => c.classId),
    );
    return {
      classes: classes.map((classroom) => {
        const activities = toGradebookActivities(
          all.filter((a) => a.classId === classroom.classId),
        );
        const cells = activities.map((a) => {
          const own = a.results.find((r) => r.accountId === user.id);
          return own ? toActivityCell(a, own) : null;
        });
        return {
          ...classroom,
          columns: activities.map(toGradebookColumn),
          cells,
          average10: average10(cells),
        };
      }),
    };
  }
}
