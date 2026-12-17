import { Injectable } from '@nestjs/common';
import type { Id } from '@classail/contracts';
import {
  requireOwner,
  requireTeacherRole,
} from '../../common/access/org-access';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import type { EssayExam } from '../../generated/prisma/client';

/** Quyền với bài tự luận (BR-TEA-15, RB-46, RB-75): Giảng viên trong tổ chức của lớp, chỉ chủ bài thao tác. */
@Injectable()
export class EssayExamsPolicy {
  assertTeacherIn(user: AuthUser, orgId: Id): void {
    requireTeacherRole(user, orgId);
  }

  assertTeacherRole(user: AuthUser): void {
    requireTeacherRole(user);
  }

  assertOwner(user: AuthUser, exam: Pick<EssayExam, 'ownerId'>): void {
    requireOwner(user, exam.ownerId);
  }

  /** Thêm, xoá câu, đổi nội dung câu, điểm tối đa, số dòng, xoá bài: chỉ khi NHÁP (RB-75). */
  assertDraft(exam: Pick<EssayExam, 'status'>): void {
    if (exam.status !== 'DRAFT')
      throw new AppError(
        'ESSAY_EXAM_LOCKED',
        'Bài đã chốt đề và in phiếu, không đổi số câu, nội dung câu, điểm tối đa hay số dòng được nữa.',
      );
  }

  /** Mọi sửa đổi dừng khi đã công bố (RB-82). */
  assertNotPublished(exam: Pick<EssayExam, 'status'>): void {
    if (exam.status === 'PUBLISHED')
      throw new AppError(
        'ESSAY_EXAM_PUBLISHED',
        'Bài đã công bố điểm, không sửa được nữa.',
      );
  }

  /** Nhận ảnh trang, chấm, duyệt: chỉ khi đang nhận bài (RB-75). */
  assertCollecting(exam: Pick<EssayExam, 'status'>): void {
    if (exam.status === 'DRAFT')
      throw new AppError(
        'ESSAY_EXAM_NOT_LOCKED',
        'Chốt đề trước khi nhận bài làm.',
      );
    this.assertNotPublished(exam);
  }
}
