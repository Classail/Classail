import { Injectable } from '@nestjs/common';
import type { AttendanceStatus, SeatingStudent } from '@classail/contracts';
import type { ExamSeating, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  ConfirmedSheet,
  ExamRoomsRepository,
  NewIncident,
  NewSeating,
  SeatAssignment,
  SeatingFull,
  SeatingPatch,
  SeatingRow,
} from './exam-rooms.repository';

const rowInclude = {
  classroom: { select: { name: true } },
  paperExam: {
    select: {
      title: true,
      versions: { select: { code: true }, orderBy: { code: 'asc' } },
    },
  },
  _count: { select: { participants: true } },
  participants: { select: { seatIndex: true } },
} satisfies Prisma.ExamSeatingInclude;

@Injectable()
export class ExamRoomsPrismaRepository implements ExamRoomsRepository {
  constructor(private readonly prisma: PrismaService) {}

  listRooms(ownerId: string) {
    return this.prisma.db.examRoom.findMany({
      where: { ownerId },
      orderBy: { name: 'asc' },
    });
  }

  findRoom(id: string) {
    return this.prisma.db.examRoom.findUnique({ where: { id } });
  }

  createRoom(data: {
    ownerId: string;
    name: string;
    layout: Prisma.InputJsonValue;
  }) {
    return this.prisma.db.examRoom.create({ data });
  }

  updateRoom(
    id: string,
    data: { name: string; layout: Prisma.InputJsonValue },
  ) {
    return this.prisma.db.examRoom.update({ where: { id }, data });
  }

  async deleteRoom(id: string): Promise<void> {
    await this.prisma.db.examRoom.delete({ where: { id } });
  }

  findClass(classId: string) {
    return this.prisma.db.classroom.findUnique({ where: { id: classId } });
  }

  async listRoster(classId: string): Promise<SeatingStudent[]> {
    const classroom = await this.prisma.db.classroom.findUnique({
      where: { id: classId },
      select: { orgId: true },
    });
    if (!classroom) return [];
    const members = await this.prisma.db.classMember.findMany({
      where: {
        classId,
        removedAt: null,
        account: {
          memberships: { some: { orgId: classroom.orgId, removedAt: null } },
        },
      },
      select: {
        accountId: true,
        account: {
          select: {
            name: true,
            memberships: {
              where: { orgId: classroom.orgId, removedAt: null },
              select: { studentId: true },
            },
          },
        },
      },
      orderBy: { account: { name: 'asc' } },
    });
    return members.map((m) => ({
      accountId: m.accountId,
      name: m.account.name,
      studentId: m.account.memberships[0]?.studentId ?? null,
    }));
  }

  findPaperExam(id: string) {
    return this.prisma.db.paperExam.findUnique({
      where: { id },
      select: { id: true, classId: true, ownerId: true },
    });
  }

  listSeatings(ownerId: string, classId?: string): Promise<SeatingRow[]> {
    return this.prisma.db.examSeating.findMany({
      where: { ownerId, ...(classId ? { classId } : {}) },
      include: rowInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  findSeating(id: string): Promise<SeatingFull | null> {
    return this.prisma.db.examSeating.findUnique({
      where: { id },
      include: {
        ...rowInclude,
        participants: { orderBy: { name: 'asc' } },
        incidents: { orderBy: { at: 'asc' } },
      },
    });
  }

  createSeating(data: NewSeating): Promise<ExamSeating> {
    const { participants, ...rest } = data;
    return this.prisma.db.examSeating.create({
      data: {
        ...rest,
        participants: {
          create: participants.map((p) => ({
            accountId: p.accountId,
            name: p.name,
            studentId: p.studentId,
          })),
        },
      },
    });
  }

  async updateSeating(id: string, patch: SeatingPatch): Promise<void> {
    await this.prisma.db.examSeating.update({ where: { id }, data: patch });
  }

  async deleteSeating(id: string): Promise<void> {
    await this.prisma.db.examSeating.delete({ where: { id } });
  }

  async replaceParticipants(
    seatingId: string,
    students: SeatingStudent[],
  ): Promise<void> {
    const keep = students.map((s) => s.accountId);
    await this.prisma.db.$transaction(async (tx) => {
      await tx.examParticipant.deleteMany({
        where: { seatingId, accountId: { notIn: keep } },
      });
      await tx.examParticipant.createMany({
        data: students.map((s) => ({
          seatingId,
          accountId: s.accountId,
          name: s.name,
          studentId: s.studentId,
        })),
        skipDuplicates: true,
      });
    });
  }

  async setSeats(seatingId: string, seats: SeatAssignment[]): Promise<void> {
    await this.prisma.db.$transaction(async (tx) => {
      // Bỏ ghế cũ trước để không vướng unique (seatingId, seatIndex) khi hai người đổi chỗ.
      await tx.examParticipant.updateMany({
        where: { seatingId },
        data: { seatIndex: null },
      });
      for (const s of seats)
        await tx.examParticipant.update({
          where: { seatingId_accountId: { seatingId, accountId: s.accountId } },
          data: { seatIndex: s.seatIndex, versionCode: s.versionCode },
        });
    });
  }

  async setAttendance(
    seatingId: string,
    accountId: string,
    status: AttendanceStatus | null,
    arrivedAt: Date | null,
  ): Promise<void> {
    await this.prisma.db.examParticipant.update({
      where: { seatingId_accountId: { seatingId, accountId } },
      data: { attendance: status, arrivedAt },
    });
  }

  async createIncident(data: NewIncident): Promise<void> {
    await this.prisma.db.examIncident.create({ data });
  }

  async deleteIncident(seatingId: string, incidentId: string) {
    const r = await this.prisma.db.examIncident.deleteMany({
      where: { id: incidentId, seatingId },
    });
    return r.count > 0;
  }

  async listTakenInOtherSeatings(
    paperExamId: string,
    exceptSeatingId: string | null,
  ): Promise<string[]> {
    const rows = await this.prisma.db.examParticipant.findMany({
      where: {
        seating: {
          paperExamId,
          ...(exceptSeatingId ? { id: { not: exceptSeatingId } } : {}),
        },
      },
      select: { accountId: true },
    });
    return rows.map((r) => r.accountId);
  }

  async listConfirmedSheets(paperExamId: string): Promise<ConfirmedSheet[]> {
    const rows = await this.prisma.db.paperSheet.findMany({
      where: { examId: paperExamId, status: 'CONFIRMED' },
      select: {
        id: true,
        studentId: true,
        accountId: true,
        version: { select: { code: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      accountId: r.accountId,
      versionCode: r.version?.code ?? null,
    }));
  }
}
