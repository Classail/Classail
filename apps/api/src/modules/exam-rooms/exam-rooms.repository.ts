import type {
  AttendanceStatus,
  IncidentAction,
  SeatingStudent,
} from '@classail/contracts';
import type {
  Classroom,
  ExamIncident,
  ExamParticipant,
  ExamRoom,
  ExamSeating,
  Prisma,
} from '../../generated/prisma/client';

/** Buổi thi kèm tên lớp, bài giấy (tên, mã đề theo thứ tự) và số người. */
export type SeatingRow = ExamSeating & {
  /** `orgId`: chỗ chứa của lớp, để chặn lớp đang bị khoá (RB-116). */
  classroom: Pick<Classroom, 'name' | 'orgId'>;
  paperExam: { title: string; versions: { code: string }[] } | null;
  _count: { participants: number };
  participants: Pick<ExamParticipant, 'seatIndex'>[];
};

/** Buổi thi đầy đủ: người dự thi theo ghế, vi phạm. */
export type SeatingFull = Omit<SeatingRow, 'participants'> & {
  participants: ExamParticipant[];
  incidents: ExamIncident[];
};

export interface NewSeating {
  ownerId: string;
  classId: string;
  paperExamId: string | null;
  title: string;
  roomName: string;
  layout: Prisma.InputJsonValue;
  startsAt: Date | null;
  durationMin: number | null;
  participants: SeatingStudent[];
}

export interface SeatingPatch {
  title?: string;
  startsAt?: Date | null;
  durationMin?: number | null;
  note?: string;
  seatOrder?: string | null;
  seatSpacing?: string | null;
  versionConflicts?: number;
  status?: 'OPEN' | 'FINISHED';
  finishedAt?: Date | null;
}

export interface SeatAssignment {
  accountId: string;
  seatIndex: number | null;
  versionCode: string | null;
}

export interface NewIncident {
  seatingId: string;
  accountId: string | null;
  behavior: string;
  action: IncidentAction;
  note: string;
  createdBy: string;
  at: Date;
}

/** Phiếu kiểm tra giấy đã xác nhận để đối chiếu (RB-92). */
export interface ConfirmedSheet {
  id: string;
  studentId: string | null;
  accountId: string | null;
  versionCode: string | null;
}

export const EXAM_ROOMS_REPOSITORY = Symbol('EXAM_ROOMS_REPOSITORY');

/** Truy cập dữ liệu sơ đồ phòng và buổi thi. Repository không quyết định nghiệp vụ; việc đó ở service và policy. */
export interface ExamRoomsRepository {
  listRooms(ownerId: string): Promise<ExamRoom[]>;
  findRoom(id: string): Promise<ExamRoom | null>;
  createRoom(data: {
    ownerId: string;
    name: string;
    layout: Prisma.InputJsonValue;
  }): Promise<ExamRoom>;
  updateRoom(
    id: string,
    data: { name: string; layout: Prisma.InputJsonValue },
  ): Promise<ExamRoom>;
  deleteRoom(id: string): Promise<void>;

  findClass(classId: string): Promise<Classroom | null>;
  /** Sinh viên chưa bị loại khỏi lớp, theo tên; MSSV lấy từ org_members (RB-56). */
  listRoster(classId: string): Promise<SeatingStudent[]>;
  findPaperExam(
    id: string,
  ): Promise<{ id: string; classId: string; ownerId: string } | null>;

  listSeatings(ownerId: string, classId?: string): Promise<SeatingRow[]>;
  findSeating(id: string): Promise<SeatingFull | null>;
  createSeating(data: NewSeating): Promise<ExamSeating>;
  updateSeating(id: string, patch: SeatingPatch): Promise<void>;
  deleteSeating(id: string): Promise<void>;
  /** Thay danh sách dự thi: giữ ghế của người còn lại, xoá người bị bỏ, thêm người mới chưa có ghế. */
  replaceParticipants(
    seatingId: string,
    students: SeatingStudent[],
  ): Promise<void>;
  /** Ghi ghế và mã đề của mọi người trong một giao dịch (ghế null là chưa xếp). */
  setSeats(seatingId: string, seats: SeatAssignment[]): Promise<void>;
  setAttendance(
    seatingId: string,
    accountId: string,
    status: AttendanceStatus | null,
    arrivedAt: Date | null,
  ): Promise<void>;
  createIncident(data: NewIncident): Promise<void>;
  deleteIncident(seatingId: string, incidentId: string): Promise<boolean>;
  /** accountId đã ở buổi thi khác cùng bài kiểm tra giấy (RB-88). */
  listTakenInOtherSeatings(
    paperExamId: string,
    exceptSeatingId: string | null,
  ): Promise<string[]>;
  listConfirmedSheets(paperExamId: string): Promise<ConfirmedSheet[]>;
}
