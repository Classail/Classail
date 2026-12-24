import { randomInt } from 'node:crypto';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ROOM_LIMITS,
  arrangeSeats,
  assignVersions,
  validateRoom,
  type ExamRoomView,
  type ExamSeatingDetail,
  type ExamSeatingSummary,
  type RoomLayout,
  type SeatingReconcileReport,
  type SeatingStudent,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS, type AuditActionEvent } from '../../common/events';
import type { Prisma } from '../../generated/prisma/client';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { PlansService } from '../platform-system/plans.service';
import type {
  ArrangeSeatsDto,
  AttendanceDto,
  CreateExamSeatingDto,
  CreateIncidentDto,
  ExamRoomDto,
  MoveSeatDto,
  SeatingPdfQueryDto,
  SeatingQueryDto,
  UpdateExamSeatingDto,
} from './exam-rooms.dto';
import {
  layoutOf,
  toExamRoomView,
  toSeatingDetail,
  toSeatingSummary,
} from './exam-rooms.mapper';
import {
  EXAM_SEATING_PDF,
  type ExamSeatingPdfRenderer,
} from './exam-rooms.pdf';
import { ExamRoomsPolicy } from './exam-rooms.policy';
import {
  EXAM_ROOMS_REPOSITORY,
  type ExamRoomsRepository,
  type SeatingFull,
} from './exam-rooms.repository';

/** Nguồn ngẫu nhiên của máy chủ cho xếp chỗ ngẫu nhiên (RB-89). */
const serverRng = () => randomInt(0, 2 ** 32) / 2 ** 32;
const REOPEN_MS = ROOM_LIMITS.reopenHours * 60 * 60 * 1000;

/**
 * Use case sơ đồ phòng thi và buổi thi (F45 đến F47; BRD v1.0 BR-19, BR-TEA-19 đến BR-TEA-21, RB-87 đến RB-92).
 * Quy tắc chung:
 * - Mọi tài khoản thường (RB-43, RB-46); chỉ chủ sơ đồ, chủ buổi thao tác (NOT_OWNER).
 * - Tạo sơ đồ, tạo buổi thi cần tính năng EXAM_ROOMS của gói (PLAN_FEATURE_REQUIRED, RB-134); sơ đồ, buổi thi đã có
 *   vẫn dùng được khi gói hết hạn.
 * - Buổi thi chụp bản sao sơ đồ và danh sách lớp lúc tạo (RB-88, RISK-13); xếp chỗ ở máy chủ (RB-89).
 * - Buổi đã kết thúc thì không sửa (SEATING_FINISHED); mở lại được trong 24 giờ, kết thúc và mở lại ghi nhật ký (RB-91).
 */
@Injectable()
export class ExamRoomsService {
  constructor(
    @Inject(EXAM_ROOMS_REPOSITORY) private readonly repo: ExamRoomsRepository,
    private readonly policy: ExamRoomsPolicy,
    private readonly clock: ClockService,
    @Inject(EXAM_SEATING_PDF)
    private readonly pdfRenderer: ExamSeatingPdfRenderer,
    private readonly plans: PlansService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  // ---------- Sơ đồ phòng (RB-87) ----------

  async listRooms(user: AuthUser): Promise<ExamRoomView[]> {
    this.policy.assertTeacher(user);
    return (await this.repo.listRooms(user.id)).map(toExamRoomView);
  }

  /** POST /exam-rooms — sơ đồ phải hợp lệ theo validateRoom (VALIDATION_FAILED kèm từng ô). */
  async createRoom(user: AuthUser, dto: ExamRoomDto): Promise<ExamRoomView> {
    this.policy.assertTeacher(user);
    await this.plans.requireAccountFeature(user.id, 'EXAM_ROOMS');
    const layout = this.checkRoom(dto.name, dto.layout);
    return toExamRoomView(
      await this.repo.createRoom({
        ownerId: user.id,
        name: dto.name,
        layout: layout as unknown as Prisma.InputJsonValue,
      }),
    );
  }

  async getRoom(user: AuthUser, roomId: string): Promise<ExamRoomView> {
    return toExamRoomView(await this.findRoom(user, roomId));
  }

  /** PATCH /exam-rooms/{id} — buổi thi đã tạo giữ bản sao cũ (RB-87). */
  async updateRoom(
    user: AuthUser,
    roomId: string,
    dto: ExamRoomDto,
  ): Promise<ExamRoomView> {
    const room = await this.findRoom(user, roomId);
    const layout = this.checkRoom(dto.name, dto.layout);
    return toExamRoomView(
      await this.repo.updateRoom(room.id, {
        name: dto.name,
        layout: layout as unknown as Prisma.InputJsonValue,
      }),
    );
  }

  async deleteRoom(user: AuthUser, roomId: string): Promise<void> {
    const room = await this.findRoom(user, roomId);
    await this.repo.deleteRoom(room.id);
  }

  // ---------- Buổi thi (RB-88) ----------

  async listSeatings(
    user: AuthUser,
    query: SeatingQueryDto,
  ): Promise<ExamSeatingSummary[]> {
    this.policy.assertTeacher(user);
    return (await this.repo.listSeatings(user.id, query.classId)).map(
      toSeatingSummary,
    );
  }

  /**
   * POST /exam-seatings — buổi thi cho một lớp của mình (chưa lưu trữ) trên một sơ đồ của mình; bài giấy gắn kèm phải
   * thuộc cùng lớp. Danh sách dự thi = danh sách lớp lúc tạo, trừ người đã ở buổi khác cùng bài giấy (RB-88).
   */
  async createSeating(
    user: AuthUser,
    dto: CreateExamSeatingDto,
  ): Promise<ExamSeatingDetail> {
    const cls = await this.repo.findClass(dto.classId);
    if (!cls) throw new AppError('CLASS_NOT_FOUND', 'Không tìm thấy lớp.');
    this.policy.assertTeacher(user, cls.orgId);
    this.policy.assertOwner(user, cls);
    if (cls.archivedAt)
      throw new AppError(
        'CLASS_ARCHIVED',
        'Lớp đã lưu trữ, không tạo buổi thi được.',
      );
    await this.plans.requireFeature(cls.orgId, 'EXAM_ROOMS');
    const room = await this.findRoom(user, dto.roomId);
    let taken = new Set<string>();
    if (dto.paperExamId) {
      const exam = await this.repo.findPaperExam(dto.paperExamId);
      if (!exam || exam.classId !== cls.id)
        throw new AppError(
          'PAPER_EXAM_NOT_FOUND',
          'Không tìm thấy bài kiểm tra giấy của lớp này.',
        );
      this.policy.assertOwner(user, exam);
      taken = new Set(await this.repo.listTakenInOtherSeatings(exam.id, null));
    }
    const roster = await this.repo.listRoster(cls.id);
    const seating = await this.repo.createSeating({
      ownerId: user.id,
      classId: cls.id,
      paperExamId: dto.paperExamId ?? null,
      title: dto.title,
      roomName: room.name,
      layout: room.layout as Prisma.InputJsonValue,
      startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
      durationMin: dto.durationMin ?? null,
      participants: roster.filter((s) => !taken.has(s.accountId)),
    });
    return this.getSeating(user, seating.id);
  }

  async getSeating(
    user: AuthUser,
    seatingId: string,
  ): Promise<ExamSeatingDetail> {
    const s = await this.findSeating(user, seatingId);
    return toSeatingDetail(s, await this.repo.listRoster(s.classId));
  }

  /**
   * PATCH /exam-seatings/{id} — tên, giờ, thời lượng, ghi chú; `participantIds` thay danh sách dự thi: chỉ sinh viên
   * đang trong lớp, không ai đang ở buổi khác cùng bài giấy (SEATING_STUDENT_TAKEN). Danh sách đổi thì gán lại mã đề.
   */
  async updateSeating(
    user: AuthUser,
    seatingId: string,
    dto: UpdateExamSeatingDto,
  ): Promise<ExamSeatingDetail> {
    const s = await this.findSeating(user, seatingId);
    this.policy.assertOpen(s);
    await this.repo.updateSeating(s.id, {
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.startsAt !== undefined
        ? { startsAt: dto.startsAt ? new Date(dto.startsAt) : null }
        : {}),
      ...(dto.durationMin !== undefined
        ? { durationMin: dto.durationMin }
        : {}),
      ...(dto.note !== undefined ? { note: dto.note } : {}),
    });
    if (dto.participantIds) {
      const roster = await this.repo.listRoster(s.classId);
      const byId = new Map(roster.map((r) => [r.accountId, r]));
      const unknown = dto.participantIds.filter((id) => !byId.has(id));
      if (unknown.length)
        throw new AppError(
          'VALIDATION_FAILED',
          'Có người không còn trong danh sách lớp.',
          unknown.map((id) => ({ field: 'participantIds', message: id })),
        );
      if (s.paperExamId) {
        const taken = new Set(
          await this.repo.listTakenInOtherSeatings(s.paperExamId, s.id),
        );
        const clash = dto.participantIds.filter((id) => taken.has(id));
        if (clash.length)
          throw new AppError(
            'SEATING_STUDENT_TAKEN',
            `${clash.map((id) => byId.get(id)?.name).join(', ')} đã được xếp ở buổi thi khác của cùng bài.`,
          );
      }
      await this.repo.replaceParticipants(
        s.id,
        dto.participantIds.map((id) => byId.get(id) as SeatingStudent),
      );
      await this.reassignVersions(await this.findSeating(user, s.id));
    }
    return this.getSeating(user, s.id);
  }

  async deleteSeating(user: AuthUser, seatingId: string): Promise<void> {
    const s = await this.findSeating(user, seatingId);
    await this.repo.deleteSeating(s.id);
  }

  // ---------- Xếp chỗ, mã đề (RB-89, RB-90) ----------

  /**
   * POST /exam-seatings/{id}/arrange — xếp lại toàn bộ theo cách xếp và giãn cách; thiếu ghế thì
   * SEATING_NOT_ENOUGH_SEATS và không đổi gì. Xếp xong gán mã đề theo ghế (RB-90).
   */
  async arrange(
    user: AuthUser,
    seatingId: string,
    dto: ArrangeSeatsDto,
  ): Promise<ExamSeatingDetail> {
    const s = await this.findSeating(user, seatingId);
    this.policy.assertOpen(s);
    const result = arrangeSeats(
      s.participants.map((p) => ({
        accountId: p.accountId,
        name: p.name,
        studentId: p.studentId,
      })),
      layoutOf(s),
      dto.order,
      dto.spacing,
      serverRng,
    );
    if ('shortage' in result)
      throw new AppError(
        'SEATING_NOT_ENOUGH_SEATS',
        `Thiếu ${result.shortage} ghế cho cách giãn cách này. Chọn giãn cách khác, bớt người hoặc sửa sơ đồ.`,
      );
    const conflicts = await this.writeSeats(s, result.seats);
    await this.repo.updateSeating(s.id, {
      seatOrder: dto.order,
      seatSpacing: dto.spacing,
      versionConflicts: conflicts,
    });
    return this.getSeating(user, s.id);
  }

  /**
   * POST /exam-seatings/{id}/move — chuyển một người sang ghế khác (ghế dùng được của sơ đồ); ghế có người thì hai
   * người đổi chỗ. Gán lại mã đề.
   */
  async move(
    user: AuthUser,
    seatingId: string,
    dto: MoveSeatDto,
  ): Promise<ExamSeatingDetail> {
    const s = await this.findSeating(user, seatingId);
    this.policy.assertOpen(s);
    const layout = layoutOf(s);
    if (layout.cells[dto.seatIndex] !== 'SEAT')
      throw new AppError(
        'VALIDATION_FAILED',
        'Ô này không phải ghế dùng được.',
        [{ field: 'seatIndex', message: 'Chọn một ghế trên sơ đồ.' }],
      );
    const mover = s.participants.find((p) => p.accountId === dto.accountId);
    if (!mover)
      throw new AppError(
        'VALIDATION_FAILED',
        'Người này không ở trong buổi thi.',
        [{ field: 'accountId', message: 'Không có trong danh sách dự thi.' }],
      );
    const seats = new Map(
      s.participants
        .filter((p) => p.seatIndex !== null)
        .map((p) => [p.accountId, p.seatIndex as number]),
    );
    const other = s.participants.find((p) => p.seatIndex === dto.seatIndex);
    if (other && other.accountId !== mover.accountId) {
      if (mover.seatIndex !== null) seats.set(other.accountId, mover.seatIndex);
      else seats.delete(other.accountId);
    }
    seats.set(mover.accountId, dto.seatIndex);
    const conflicts = await this.writeSeats(s, seats);
    await this.repo.updateSeating(s.id, { versionConflicts: conflicts });
    return this.getSeating(user, s.id);
  }

  // ---------- Coi thi (RB-91) ----------

  /** PUT /exam-seatings/{id}/attendance — có mặt, vắng, đến muộn (ghi giờ đến), hoặc bỏ đánh dấu. */
  async setAttendance(
    user: AuthUser,
    seatingId: string,
    dto: AttendanceDto,
  ): Promise<ExamSeatingDetail> {
    const s = await this.findSeating(user, seatingId);
    this.policy.assertOpen(s);
    if (!s.participants.some((p) => p.accountId === dto.accountId))
      throw new AppError(
        'VALIDATION_FAILED',
        'Người này không ở trong buổi thi.',
        [{ field: 'accountId', message: 'Không có trong danh sách dự thi.' }],
      );
    await this.repo.setAttendance(
      s.id,
      dto.accountId,
      dto.status,
      dto.status === 'LATE' ? this.clock.now() : null,
    );
    return this.getSeating(user, s.id);
  }

  async createIncident(
    user: AuthUser,
    seatingId: string,
    dto: CreateIncidentDto,
  ): Promise<ExamSeatingDetail> {
    const s = await this.findSeating(user, seatingId);
    this.policy.assertOpen(s);
    if (
      dto.accountId &&
      !s.participants.some((p) => p.accountId === dto.accountId)
    )
      throw new AppError(
        'VALIDATION_FAILED',
        'Người này không ở trong buổi thi.',
        [{ field: 'accountId', message: 'Không có trong danh sách dự thi.' }],
      );
    if (s.incidents.length >= ROOM_LIMITS.maxIncidents)
      throw new AppError(
        'VALIDATION_FAILED',
        `Mỗi buổi thi ghi tối đa ${ROOM_LIMITS.maxIncidents} vi phạm.`,
      );
    await this.repo.createIncident({
      seatingId: s.id,
      accountId: dto.accountId ?? null,
      behavior: dto.behavior,
      action: dto.action,
      note: dto.note ?? '',
      createdBy: user.id,
      at: this.clock.now(),
    });
    return this.getSeating(user, s.id);
  }

  async deleteIncident(
    user: AuthUser,
    seatingId: string,
    incidentId: string,
  ): Promise<ExamSeatingDetail> {
    const s = await this.findSeating(user, seatingId);
    this.policy.assertOpen(s);
    if (!(await this.repo.deleteIncident(s.id, incidentId)))
      throw new AppError(
        'NOT_FOUND',
        'Không tìm thấy vi phạm này trong buổi thi.',
      );
    return this.getSeating(user, s.id);
  }

  /** POST /exam-seatings/{id}/finish — chốt điểm danh và vi phạm; ghi nhật ký thao tác. */
  async finish(user: AuthUser, seatingId: string): Promise<ExamSeatingDetail> {
    const s = await this.findSeating(user, seatingId);
    if (s.status === 'FINISHED') return this.getSeating(user, s.id);
    await this.repo.updateSeating(s.id, {
      status: 'FINISHED',
      finishedAt: this.clock.now(),
    });
    this.audit(user, 'exam_seating.finish', s.id);
    return this.getSeating(user, s.id);
  }

  /** POST /exam-seatings/{id}/reopen — trong 24 giờ sau khi kết thúc; quá hạn thì SEATING_REOPEN_EXPIRED. */
  async reopen(user: AuthUser, seatingId: string): Promise<ExamSeatingDetail> {
    const s = await this.findSeating(user, seatingId);
    if (s.status === 'OPEN') return this.getSeating(user, s.id);
    if (
      !s.finishedAt ||
      this.clock.now().getTime() - s.finishedAt.getTime() > REOPEN_MS
    )
      throw new AppError(
        'SEATING_REOPEN_EXPIRED',
        `Chỉ mở lại được trong ${ROOM_LIMITS.reopenHours} giờ sau khi kết thúc.`,
      );
    await this.repo.updateSeating(s.id, { status: 'OPEN', finishedAt: null });
    this.audit(user, 'exam_seating.reopen', s.id);
    return this.getSeating(user, s.id);
  }

  /** GET /exam-seatings/{id}/pdf — danh sách theo chỗ, danh sách ký tên, biên bản phòng thi (RB-90, RB-91). */
  async pdf(
    user: AuthUser,
    seatingId: string,
    query: SeatingPdfQueryDto,
  ): Promise<{ data: Buffer; filename: string }> {
    const detail = await this.getSeating(user, seatingId);
    const data = await this.pdfRenderer.render(
      query.kind,
      detail,
      this.clock.now(),
    );
    return { data, filename: `${query.kind}-${detail.roomName}.pdf` };
  }

  /**
   * GET /exam-seatings/{id}/reconcile — so điểm danh với phiếu đã xác nhận của bài giấy theo MSSV hay tài khoản
   * (RB-92). Buổi không gắn bài giấy thì VALIDATION_FAILED. Chỉ báo, không sửa phiếu hay điểm.
   */
  async reconcile(
    user: AuthUser,
    seatingId: string,
  ): Promise<SeatingReconcileReport> {
    const s = await this.findSeating(user, seatingId);
    if (!s.paperExamId)
      throw new AppError(
        'VALIDATION_FAILED',
        'Buổi thi chưa gắn bài kiểm tra giấy nên không có phiếu để đối chiếu.',
      );
    const [sheets, others] = await Promise.all([
      this.repo.listConfirmedSheets(s.paperExamId),
      this.repo.listTakenInOtherSeatings(s.paperExamId, s.id),
    ]);
    const sheetOf = (p: { accountId: string; studentId: string | null }) =>
      sheets.find(
        (sh) =>
          sh.accountId === p.accountId ||
          (p.studentId !== null && sh.studentId === p.studentId),
      );
    const brief = (p: SeatingFull['participants'][number]) => ({
      accountId: p.accountId,
      name: p.name,
      studentId: p.studentId,
    });
    const here = new Set(s.participants.map((p) => p.accountId));
    const otherSet = new Set(others);
    const hereIds = new Set(
      s.participants.flatMap((p) => (p.studentId ? [p.studentId] : [])),
    );
    return {
      presentWithoutSheet: s.participants
        .filter(
          (p) =>
            (p.attendance === 'PRESENT' || p.attendance === 'LATE') &&
            !sheetOf(p),
        )
        .map(brief),
      absentWithSheet: s.participants
        .filter((p) => p.attendance === 'ABSENT' && sheetOf(p))
        .map(brief),
      sheetsOutsideSeatings: sheets
        .filter(
          (sh) =>
            !(
              sh.accountId &&
              (here.has(sh.accountId) || otherSet.has(sh.accountId))
            ) && !(sh.studentId && hereIds.has(sh.studentId)),
        )
        .map((sh) => ({ sheetId: sh.id, studentId: sh.studentId })),
      wrongVersion: s.participants.flatMap((p) => {
        const sh = sheetOf(p);
        if (!sh || !p.versionCode || sh.versionCode === p.versionCode)
          return [];
        return [
          {
            accountId: p.accountId,
            name: p.name,
            expected: p.versionCode,
            actual: sh.versionCode,
          },
        ];
      }),
    };
  }

  // ---------- Phụ trợ ----------

  /** Ghi ghế mới và gán mã đề theo ghế; trả số cặp kề trùng mã. */
  private async writeSeats(
    s: SeatingFull,
    seats: Map<string, number>,
  ): Promise<number> {
    const codes = s.paperExam?.versions.map((v) => v.code) ?? [];
    const { versionBySeat, conflicts } = assignVersions(
      layoutOf(s),
      [...seats.values()],
      codes.length,
    );
    await this.repo.setSeats(
      s.id,
      s.participants.map((p) => {
        const seat = seats.get(p.accountId) ?? null;
        const v = seat !== null ? versionBySeat.get(seat) : undefined;
        return {
          accountId: p.accountId,
          seatIndex: seat,
          versionCode: v !== undefined ? codes[v] : null,
        };
      }),
    );
    return codes.length >= 2 ? conflicts : 0;
  }

  private async reassignVersions(s: SeatingFull): Promise<void> {
    const seats = new Map(
      s.participants
        .filter((p) => p.seatIndex !== null)
        .map((p) => [p.accountId, p.seatIndex as number]),
    );
    const conflicts = await this.writeSeats(s, seats);
    await this.repo.updateSeating(s.id, { versionConflicts: conflicts });
  }

  private checkRoom(name: string, layout: RoomLayout): RoomLayout {
    const issues = validateRoom(name, layout);
    if (issues.length)
      throw new AppError(
        'VALIDATION_FAILED',
        'Sơ đồ phòng chưa hợp lệ.',
        issues.map((i) => ({ field: i.path, message: i.message })),
      );
    return {
      rows: layout.rows,
      cols: layout.cols,
      cells: layout.cells,
      labels: layout.labels.map((l) => (l?.trim() ? l.trim() : null)),
      board: layout.board === 'BOTTOM' ? 'BOTTOM' : 'TOP',
    };
  }

  private async findRoom(user: AuthUser, roomId: string) {
    this.policy.assertTeacher(user);
    const room = await this.repo.findRoom(roomId);
    if (!room)
      throw new AppError('EXAM_ROOM_NOT_FOUND', 'Không tìm thấy sơ đồ phòng.');
    this.policy.assertOwner(user, room);
    return room;
  }

  /** Không có thì EXAM_SEATING_NOT_FOUND; lớp đang bị khoá thì ORG_SUSPENDED (RB-116); không phải chủ thì NOT_OWNER. */
  private async findSeating(user: AuthUser, seatingId: string) {
    const s = await this.repo.findSeating(seatingId);
    if (!s)
      throw new AppError('EXAM_SEATING_NOT_FOUND', 'Không tìm thấy buổi thi.');
    this.policy.assertTeacher(user, s.classroom.orgId);
    this.policy.assertOwner(user, s);
    return s;
  }

  private audit(
    user: AuthUser,
    action: AuditActionEvent['action'],
    targetId: string,
  ) {
    const event: AuditActionEvent = {
      actorId: user.id,
      action,
      targetId,
      orgId: user.activeOrgId,
    };
    this.events?.emit(EVENTS.auditAction, event);
  }
}
