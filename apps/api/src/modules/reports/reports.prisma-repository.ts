import { Injectable, NotImplementedException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  ActivityListFilter,
  ActivityRecord,
  AssignmentWithResults,
  HistoryFilter,
  HistoryRecord,
  LiveSessionWithResults,
  ReportsRepository,
} from './reports.repository';

// Chỉ đọc: không có lệnh create, update, delete trong tệp này. Không select email ở bất kỳ quan hệ nào (RB-29).

@Injectable()
export class ReportsPrismaRepository implements ReportsRepository {
  // protected (không phải private) chỉ vì mọi thân hàm còn TODO: noUnusedLocals báo lỗi thuộc tính private chưa đọc.
  constructor(protected readonly prisma: PrismaService) {}

  listActivitiesByOwner(
    filter: ActivityListFilter,
  ): Promise<{ items: ActivityRecord[]; total: number }> {
    throw new NotImplementedException(
      `TODO(SCRUM-95): hoạt động của ${filter.ownerId} (type ${filter.type ?? 'tất cả'}, q "${filter.q ?? ''}", skip ${filter.skip}, take ${filter.take}): liveSession.findMany where ownerId (q: quiz.title contains, insensitive) include quiz { title }, classroom { name }, _count participants where kickedAt null, orderBy createdAt desc; assignment.findMany where ownerId (q: title contains) include classroom { name }, _count attempts where status in [SUBMITTED, AUTO_CLOSED], orderBy openedAt desc; mỗi bảng take skip + take, trộn theo thời điểm giảm dần, cắt [skip, skip + take); total = tổng hai count. Có type thì chỉ truy vấn một bảng.`,
    );
  }

  findLiveWithResults(
    sessionId: string,
  ): Promise<LiveSessionWithResults | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-95): liveSession.findUnique where id ${sessionId} include quiz { select title }, classroom { select name }, participants (cả người bị mời ra, orderBy joinedAt asc) include answers (orderBy questionIndex asc)`,
    );
  }

  findAssignmentWithResults(
    assignmentId: string,
  ): Promise<AssignmentWithResults | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-95): assignment.findUnique where id ${assignmentId} include classroom { select name }, recipients, attempts include answers (orderBy questionIndex asc) và account { select name } (không lấy email, RB-29)`,
    );
  }

  listHistoryByAccount(
    filter: HistoryFilter,
  ): Promise<{ items: HistoryRecord[]; total: number }> {
    throw new NotImplementedException(
      `TODO(SCRUM-95): lịch sử của ${filter.accountId} (skip ${filter.skip}, take ${filter.take}): attempt.findMany where accountId include answers, assignment { select id, title, questions, status, closedAt, classroom { name } } orderBy startedAt desc; liveParticipant.findMany where accountId và session.status ENDED include answers, session { select id, questions, status, endedAt, quiz { title }, classroom { name } } orderBy joinedAt desc; mỗi bảng take skip + take, trộn theo startedAt/joinedAt giảm dần, cắt [skip, skip + take); total = tổng hai count`,
    );
  }
}
