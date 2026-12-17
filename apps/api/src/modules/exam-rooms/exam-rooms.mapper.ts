import {
  ROOM_LIMITS,
  seatLabels,
  usableSeatCount,
  type ExamIncidentView,
  type ExamParticipantView,
  type ExamRoomView,
  type ExamSeatingDetail,
  type ExamSeatingSummary,
  type RoomLayout,
  type SeatingOrder,
  type SeatingSpacing,
  type SeatingStudent,
} from '@classail/contracts';
import type { ExamRoom } from '../../generated/prisma/client';
import type { SeatingFull, SeatingRow } from './exam-rooms.repository';

export const layoutOf = (row: { layout: unknown }) =>
  row.layout as unknown as RoomLayout;

export function toExamRoomView(r: ExamRoom): ExamRoomView {
  const layout = layoutOf(r);
  return {
    id: r.id,
    name: r.name,
    layout,
    seatCount: usableSeatCount(layout),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export function toSeatingSummary(s: SeatingRow): ExamSeatingSummary {
  return {
    id: s.id,
    classId: s.classId,
    className: s.classroom.name,
    title: s.title,
    roomName: s.roomName,
    paperExamId: s.paperExamId,
    paperExamTitle: s.paperExam?.title ?? null,
    startsAt: s.startsAt?.toISOString() ?? null,
    durationMin: s.durationMin,
    status: s.status,
    participantCount: s._count.participants,
    seatedCount: s.participants.filter((p) => p.seatIndex !== null).length,
    createdAt: s.createdAt.toISOString(),
  };
}

const REOPEN_MS = ROOM_LIMITS.reopenHours * 60 * 60 * 1000;

export function toSeatingDetail(
  s: SeatingFull,
  roster: SeatingStudent[],
): ExamSeatingDetail {
  const layout = layoutOf(s);
  const labels = seatLabels(layout);
  const names = new Map(s.participants.map((p) => [p.accountId, p.name]));
  const inSeating = new Set(s.participants.map((p) => p.accountId));
  const participants: ExamParticipantView[] = s.participants.map((p) => ({
    accountId: p.accountId,
    name: p.name,
    studentId: p.studentId,
    seatIndex: p.seatIndex,
    seatLabel: p.seatIndex !== null ? (labels[p.seatIndex] ?? null) : null,
    versionCode: p.versionCode,
    attendance: p.attendance,
    arrivedAt: p.arrivedAt?.toISOString() ?? null,
  }));
  const incidents: ExamIncidentView[] = s.incidents.map((i) => ({
    id: i.id,
    accountId: i.accountId,
    studentName: i.accountId ? (names.get(i.accountId) ?? null) : null,
    at: i.at.toISOString(),
    behavior: i.behavior,
    action: i.action,
    note: i.note,
  }));
  return {
    ...toSeatingSummary(s),
    layout,
    order: s.seatOrder as SeatingOrder | null,
    spacing: s.seatSpacing as SeatingSpacing | null,
    versionCodes: s.paperExam?.versions.map((v) => v.code) ?? [],
    versionConflicts: s.versionConflicts,
    note: s.note,
    finishedAt: s.finishedAt?.toISOString() ?? null,
    reopenUntil: s.finishedAt
      ? new Date(s.finishedAt.getTime() + REOPEN_MS).toISOString()
      : null,
    participants,
    incidents,
    notParticipating: roster.filter((r) => !inSeating.has(r.accountId)),
  };
}
