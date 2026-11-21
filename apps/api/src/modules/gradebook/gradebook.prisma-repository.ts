import { Injectable, NotImplementedException } from '@nestjs/common';
import type { Classroom } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  GradebookActivity,
  GradebookRepository,
  GradebookStudent,
} from './gradebook.repository';

/** Cài đặt Prisma (F16). Đọc từ bảng có sẵn, không có bảng riêng cho bảng điểm. */
@Injectable()
export class GradebookPrismaRepository implements GradebookRepository {
  constructor(private readonly prisma: PrismaService) {}

  findClass(classId: string): Promise<Classroom | null> {
    return this.prisma.db.classroom.findUnique({ where: { id: classId } });
  }

  listStudents(classId: string): Promise<GradebookStudent[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-151): classMember.findMany lớp ${classId}, removedAt null, kèm account.name và memberships (orgId của lớp) để lấy studentId, status (JOINED là đã kích hoạt)`,
    );
  }

  listPublishedActivities(classId: string): Promise<GradebookActivity[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-151): gom bài giao CLOSED, live CLASS ENDED (theo linkedAccountId), kiểm tra giấy PUBLISHED (phiếu CONFIRMED) của lớp ${classId}; chấm bằng gradeAnswer hoặc kết quả đã lưu`,
    );
  }

  listMyClasses(
    accountId: string,
  ): Promise<
    { classId: string; className: string; subjectCode: string | null }[]
  > {
    throw new NotImplementedException(
      `TODO(SCRUM-151): classMember.findMany accountId ${accountId}, removedAt null, kèm classroom.name và subject.code`,
    );
  }
}
