import { Injectable } from '@nestjs/common';
import type { Id } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  requireClassAccess,
  requireOwner,
} from '../../common/access/org-access';
import { AppError } from '../../common/errors/app-error';
import type { PaperExam } from '../../generated/prisma/client';

/**
 * Quyền với bài kiểm tra giấy (BR-TEA-10, RB-46, RB-48). Chủ lớp tạo bài, chỉ chủ bài thao tác; không xét vai trò tổ chức.
 * Service gọi policy trước khi đọc hay ghi; policy ném AppError khi không được phép.
 */
@Injectable()
export class PaperExamsPolicy {
  /** Tài khoản thường và chỗ chứa của lớp không bị khoá (RB-43, RB-46, RB-116); chủ lớp, chủ bài xét bằng assertOwner. */
  assertRegular(user: AuthUser, orgId?: Id): void {
    requireClassAccess(user, orgId);
  }

  /** Chỉ chủ bài xem, sửa, quét phiếu, xem kết quả (RB-19). Giảng viên khác nhận NOT_OWNER. */
  assertOwner(user: AuthUser, exam: Pick<PaperExam, 'ownerId'>): void {
    requireOwner(user, exam.ownerId);
  }

  /** Đổi bố cục, mã đề, xoá bài: chỉ khi DRAFT (RB-48). */
  assertDraft(exam: Pick<PaperExam, 'status'>): void {
    if (exam.status !== 'DRAFT')
      throw new AppError(
        'PAPER_EXAM_LOCKED',
        'Bài đã chốt đề, không đổi được bố cục hay mã đề.',
      );
  }

  /** Nhận phiếu, sửa phiếu, sửa đáp án: chỉ khi đã chốt đề và chưa công bố (RB-48, RB-52). */
  assertScanning(exam: Pick<PaperExam, 'status'>): void {
    if (exam.status === 'DRAFT')
      throw new AppError(
        'PAPER_EXAM_NOT_LOCKED',
        'Chốt đề trước khi quét phiếu.',
      );
    if (exam.status === 'PUBLISHED')
      throw new AppError(
        'PAPER_EXAM_PUBLISHED',
        'Bài đã công bố điểm, không sửa phiếu được nữa.',
      );
  }
}
