import { Test } from '@nestjs/testing';
import { PDFFont } from 'pdf-lib';
import {
  blankRoomLayout,
  ROOM_LIMITS,
  type RoomLayout,
} from '@classail/contracts';
import { AppError } from '../../common/errors/app-error';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { PlansService } from '../platform-system/plans.service';
import { EXAM_SEATING_PDF, PdfLibExamSeatingRenderer } from './exam-rooms.pdf';
import { ExamRoomsPolicy } from './exam-rooms.policy';
import {
  EXAM_ROOMS_REPOSITORY,
  type ExamRoomsRepository,
  type SeatingFull,
} from './exam-rooms.repository';
import { ExamRoomsService } from './exam-rooms.service';

// Sơ đồ phòng thi, buổi thi (F45 đến F47; BRD v1.0 RB-87 đến RB-92). Repository là đối tượng giả; PDF dùng bản thật.

const NOW = new Date('2026-12-28T01:30:00.000Z');
const ORG_ID = '99999999-9999-4999-8999-999999999999';
const CLASS_ID = '0d000000-0000-4000-8000-000000000001';
const ROOM_ID = '0a000000-0000-4000-8000-000000000001';
const SEATING_ID = '0b000000-0000-4000-8000-0000000000aa';
const EXAM_ID = '0c000000-0000-4000-8000-000000000001';
const HA: AuthUser = {
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: ORG_ID,
  memberships: [{ orgId: ORG_ID, role: 'TEACHER' }],
};
const HUY: AuthUser = { ...HA, id: '44444444-4444-4444-8444-444444444444' };

const sv = (i: number) => ({
  accountId: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
  name: `Sinh Viên ${i}`,
  studentId: `2312${String(i).padStart(4, '0')}`,
});

/** Phòng 2 hàng × 3 cột, lối đi ở giữa: 4 ghế. */
function smallRoom(): RoomLayout {
  const l = blankRoomLayout(2, 3);
  l.cells[1] = 'AISLE';
  l.cells[4] = 'AISLE';
  return l;
}

const participant = (i: number, patch: Record<string, unknown> = {}) => ({
  id: `p${i}`,
  seatingId: SEATING_ID,
  ...sv(i),
  seatIndex: null as number | null,
  versionCode: null as string | null,
  attendance: null as string | null,
  arrivedAt: null as Date | null,
  ...patch,
});

const seating = (patch: Partial<SeatingFull> = {}): SeatingFull =>
  ({
    id: SEATING_ID,
    ownerId: HA.id,
    classId: CLASS_ID,
    paperExamId: EXAM_ID,
    title: 'Giữa kỳ CSC10004',
    roomName: 'I.42',
    layout: smallRoom(),
    startsAt: NOW,
    durationMin: 60,
    seatOrder: null,
    seatSpacing: null,
    versionConflicts: 0,
    note: '',
    status: 'OPEN',
    finishedAt: null,
    createdAt: NOW,
    classroom: { name: 'CSC10004 · Nhóm 2', orgId: 'org-1' },
    paperExam: {
      title: 'Kiểm tra giữa kỳ',
      versions: [{ code: '101' }, { code: '102' }],
    },
    _count: { participants: 3 },
    participants: [participant(1), participant(2), participant(3)],
    incidents: [],
    ...patch,
  }) as unknown as SeatingFull;

async function setup(current: () => SeatingFull = () => seating()) {
  const repo = {
    listRooms: jest.fn(),
    findRoom: jest.fn(),
    createRoom: jest.fn(),
    updateRoom: jest.fn(),
    deleteRoom: jest.fn(),
    findClass: jest.fn(),
    listRoster: jest.fn().mockResolvedValue([sv(1), sv(2), sv(3), sv(4)]),
    findPaperExam: jest.fn(),
    listSeatings: jest.fn(),
    findSeating: jest.fn().mockImplementation(async () => current()),
    createSeating: jest.fn(),
    updateSeating: jest.fn(),
    deleteSeating: jest.fn(),
    replaceParticipants: jest.fn(),
    setSeats: jest.fn(),
    setAttendance: jest.fn(),
    createIncident: jest.fn(),
    deleteIncident: jest.fn(),
    listTakenInOtherSeatings: jest.fn().mockResolvedValue([]),
    listConfirmedSheets: jest.fn().mockResolvedValue([]),
  } satisfies Record<keyof ExamRoomsRepository, jest.Mock>;
  const events = { emit: jest.fn() };
  // Gói của chỗ chứa (RB-134): mặc định có đủ tính năng; test chặn đặt mockRejectedValue.
  const plans = {
    requireFeature: jest.fn().mockResolvedValue(undefined),
    requireAccountFeature: jest.fn().mockResolvedValue(undefined),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      ExamRoomsService,
      ExamRoomsPolicy,
      { provide: EXAM_ROOMS_REPOSITORY, useValue: repo },
      { provide: EXAM_SEATING_PDF, useClass: PdfLibExamSeatingRenderer },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: 'EventEmitter2', useValue: events },
      { provide: PlansService, useValue: plans },
    ],
  }).compile();
  const service = moduleRef.get(ExamRoomsService);
  (service as unknown as { events: typeof events }).events = events;
  return { service, repo, events, plans };
}

describe('sơ đồ phòng (RB-87)', () => {
  it('gói không có Phòng thi thì không tạo được sơ đồ, buổi thi (RB-134)', async () => {
    const { service, repo, plans } = await setup();
    const refused = new AppError(
      'PLAN_FEATURE_REQUIRED',
      'Cần gói Cá nhân Pro.',
    );
    plans.requireAccountFeature.mockRejectedValue(refused);
    plans.requireFeature.mockRejectedValue(refused);
    await expect(
      service.createRoom(HA, { name: 'I.42', layout: smallRoom() }),
    ).rejects.toMatchObject({ code: 'PLAN_FEATURE_REQUIRED' });
    expect(repo.createRoom).not.toHaveBeenCalled();
    repo.findClass.mockResolvedValue({
      id: CLASS_ID,
      orgId: ORG_ID,
      ownerId: HA.id,
      archivedAt: null,
    });
    await expect(
      service.createSeating(HA, {
        classId: CLASS_ID,
        roomId: ROOM_ID,
        title: 'Giữa kỳ',
      }),
    ).rejects.toMatchObject({ code: 'PLAN_FEATURE_REQUIRED' });
    expect(plans.requireFeature).toHaveBeenCalledWith(ORG_ID, 'EXAM_ROOMS');
    expect(repo.createSeating).not.toHaveBeenCalled();
  });

  it('chỉ tài khoản thường (RB-43, RB-46); sơ đồ không có ghế bị từ chối kèm lỗi từng trường', async () => {
    const { service, repo } = await setup();
    await expect(
      service.listRooms({ ...HA, kind: 'ORG_ADMIN' }),
    ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });
    const bad = blankRoomLayout(1, 2);
    bad.cells = ['AISLE', 'AISLE'];
    await expect(
      service.createRoom(HA, { name: 'I.42', layout: bad }),
    ).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
      fieldErrors: [{ field: 'cells', message: 'Sơ đồ cần ít nhất một ghế.' }],
    });
    repo.createRoom.mockImplementation(async (d) => ({
      id: ROOM_ID,
      ...d,
      createdAt: NOW,
      updatedAt: NOW,
    }));
    await expect(
      service.createRoom(HA, { name: 'I.42', layout: smallRoom() }),
    ).resolves.toMatchObject({ name: 'I.42', seatCount: 4 });
  });
});

describe('buổi thi (RB-88)', () => {
  it('lớp đang bị khoá thì không xem, sửa, xoá, xếp chỗ được; chủ lớp đã rời tổ chức vẫn dùng (RB-116, RB-135)', async () => {
    const { service, repo } = await setup();
    const suspended: AuthUser = { ...HA, suspendedOrgIds: ['org-1'] };
    for (const run of [
      () => service.getSeating(suspended, SEATING_ID),
      () => service.updateSeating(suspended, SEATING_ID, { title: 'Đổi' }),
      () =>
        service.arrange(suspended, SEATING_ID, {
          order: 'NAME',
          spacing: 'EVERY',
        }),
      () => service.deleteSeating(suspended, SEATING_ID),
    ])
      await expect(run()).rejects.toMatchObject({ code: 'ORG_SUSPENDED' });
    expect(repo.listRoster).not.toHaveBeenCalled();
    expect(repo.updateSeating).not.toHaveBeenCalled();
    expect(repo.deleteSeating).not.toHaveBeenCalled();

    await expect(
      service.getSeating({ ...HA, memberships: [] }, SEATING_ID),
    ).resolves.toMatchObject({ id: SEATING_ID });
  });

  it('lớp của người khác thì NOT_OWNER; tạo buổi bỏ người đã ở buổi khác cùng bài giấy', async () => {
    const { service, repo } = await setup();
    repo.findClass.mockResolvedValue({
      id: CLASS_ID,
      orgId: ORG_ID,
      ownerId: HA.id,
      archivedAt: null,
    });
    await expect(
      service.createSeating(HUY, {
        classId: CLASS_ID,
        roomId: ROOM_ID,
        title: 'x',
      }),
    ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    repo.findRoom.mockResolvedValue({
      id: ROOM_ID,
      ownerId: HA.id,
      name: 'I.42',
      layout: smallRoom(),
    });
    repo.findPaperExam.mockResolvedValue({
      id: EXAM_ID,
      classId: CLASS_ID,
      ownerId: HA.id,
    });
    repo.listTakenInOtherSeatings.mockResolvedValue([sv(4).accountId]);
    repo.createSeating.mockResolvedValue({ id: SEATING_ID });
    await service.createSeating(HA, {
      classId: CLASS_ID,
      roomId: ROOM_ID,
      title: 'Giữa kỳ',
      paperExamId: EXAM_ID,
    });
    expect(repo.createSeating).toHaveBeenCalledWith(
      expect.objectContaining({
        roomName: 'I.42',
        participants: [sv(1), sv(2), sv(3)],
      }),
    );
  });

  it('bài giấy của giảng viên khác thì NOT_OWNER (qua policy); bài của lớp khác thì PAPER_EXAM_NOT_FOUND', async () => {
    const { service, repo } = await setup();
    repo.findClass.mockResolvedValue({
      id: CLASS_ID,
      orgId: ORG_ID,
      ownerId: HA.id,
      archivedAt: null,
    });
    repo.findRoom.mockResolvedValue({
      id: ROOM_ID,
      ownerId: HA.id,
      name: 'I.42',
      layout: smallRoom(),
    });
    repo.findPaperExam.mockResolvedValue({
      id: EXAM_ID,
      classId: CLASS_ID,
      ownerId: HUY.id,
    });
    await expect(
      service.createSeating(HA, {
        classId: CLASS_ID,
        roomId: ROOM_ID,
        title: 'x',
        paperExamId: EXAM_ID,
      }),
    ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    repo.findPaperExam.mockResolvedValue({
      id: EXAM_ID,
      classId: 'lop-khac',
      ownerId: HA.id,
    });
    await expect(
      service.createSeating(HA, {
        classId: CLASS_ID,
        roomId: ROOM_ID,
        title: 'x',
        paperExamId: EXAM_ID,
      }),
    ).rejects.toMatchObject({ code: 'PAPER_EXAM_NOT_FOUND' });
    expect(repo.createSeating).not.toHaveBeenCalled();
  });

  it('thêm người đang ở buổi khác cùng bài thì SEATING_STUDENT_TAKEN', async () => {
    const { service, repo } = await setup();
    repo.listTakenInOtherSeatings.mockResolvedValue([sv(4).accountId]);
    await expect(
      service.updateSeating(HA, SEATING_ID, {
        participantIds: [sv(1).accountId, sv(4).accountId],
      }),
    ).rejects.toMatchObject({ code: 'SEATING_STUDENT_TAKEN' });
  });
});

describe('xếp chỗ và mã đề (RB-89, RB-90)', () => {
  it('thiếu ghế thì báo và không ghi gì', async () => {
    const full = seating({
      participants: [1, 2, 3, 4, 5].map((i) => participant(i)) as never,
    });
    const { service, repo } = await setup(() => full);
    await expect(
      service.arrange(HA, SEATING_ID, { order: 'RANDOM', spacing: 'EVERY' }),
    ).rejects.toMatchObject({
      code: 'SEATING_NOT_ENOUGH_SEATS',
      detail: expect.stringContaining('Thiếu 1 ghế'),
    });
    expect(repo.setSeats).not.toHaveBeenCalled();
  });

  it('xếp theo MSSV: mỗi người một ghế dùng được, hai ghế kề không cùng mã đề', async () => {
    const { service, repo } = await setup();
    await service.arrange(HA, SEATING_ID, {
      order: 'STUDENT_ID',
      spacing: 'EVERY',
    });
    const seats = repo.setSeats.mock.calls[0][1] as {
      accountId: string;
      seatIndex: number;
      versionCode: string;
    }[];
    // Thứ tự điền: hàng A (ô 0, 2), rồi hàng B (ô 3).
    expect(seats.map((s) => s.seatIndex)).toEqual([0, 2, 3]);
    // Ô 0 và ô 3 kề nhau (cùng cột) nên khác mã; ô 0 và ô 2 cách lối đi.
    expect(seats[0].versionCode).not.toBe(seats[2].versionCode);
    expect(repo.updateSeating).toHaveBeenCalledWith(SEATING_ID, {
      seatOrder: 'STUDENT_ID',
      seatSpacing: 'EVERY',
      versionConflicts: 0,
    });
  });

  it('chuyển sang ghế có người thì hai người đổi chỗ; ô lối đi bị từ chối', async () => {
    const placed = seating({
      participants: [
        participant(1, { seatIndex: 0 }),
        participant(2, { seatIndex: 2 }),
        participant(3),
      ] as never,
    });
    const { service, repo } = await setup(() => placed);
    await service.move(HA, SEATING_ID, {
      accountId: sv(1).accountId,
      seatIndex: 2,
    });
    const seats = repo.setSeats.mock.calls[0][1] as {
      accountId: string;
      seatIndex: number | null;
    }[];
    expect(seats.find((s) => s.accountId === sv(1).accountId)?.seatIndex).toBe(
      2,
    );
    expect(seats.find((s) => s.accountId === sv(2).accountId)?.seatIndex).toBe(
      0,
    );
    await expect(
      service.move(HA, SEATING_ID, {
        accountId: sv(3).accountId,
        seatIndex: 1,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });
});

describe('coi thi (RB-91)', () => {
  it('đến muộn ghi giờ đến; buổi đã kết thúc thì không điểm danh được', async () => {
    const { service, repo } = await setup();
    await service.setAttendance(HA, SEATING_ID, {
      accountId: sv(1).accountId,
      status: 'LATE',
    });
    expect(repo.setAttendance).toHaveBeenCalledWith(
      SEATING_ID,
      sv(1).accountId,
      'LATE',
      NOW,
    );
    const done = await setup(() =>
      seating({ status: 'FINISHED', finishedAt: NOW }),
    );
    await expect(
      done.service.setAttendance(HA, SEATING_ID, {
        accountId: sv(1).accountId,
        status: 'ABSENT',
      }),
    ).rejects.toMatchObject({ code: 'SEATING_FINISHED' });
  });

  it('xoá vi phạm không có trong buổi thì NOT_FOUND, có thì trả buổi thi', async () => {
    const { service, repo } = await setup();
    repo.deleteIncident.mockResolvedValue(false);
    await expect(
      service.deleteIncident(HA, SEATING_ID, 'i-khong-co'),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    repo.deleteIncident.mockResolvedValue(true);
    await expect(
      service.deleteIncident(HA, SEATING_ID, 'i1'),
    ).resolves.toMatchObject({ id: SEATING_ID });
    expect(repo.deleteIncident).toHaveBeenCalledWith(SEATING_ID, 'i1');
  });

  it('kết thúc và mở lại ghi nhật ký; quá 24 giờ thì không mở lại được', async () => {
    const { service, repo, events } = await setup();
    await service.finish(HA, SEATING_ID);
    expect(repo.updateSeating).toHaveBeenCalledWith(SEATING_ID, {
      status: 'FINISHED',
      finishedAt: NOW,
    });
    expect(events.emit).toHaveBeenCalledWith(
      'audit.action',
      expect.objectContaining({ action: 'exam_seating.finish' }),
    );
    const recent = await setup(() =>
      seating({
        status: 'FINISHED',
        finishedAt: new Date(NOW.getTime() - 23 * 3600_000),
      }),
    );
    await recent.service.reopen(HA, SEATING_ID);
    expect(recent.events.emit).toHaveBeenCalledWith(
      'audit.action',
      expect.objectContaining({ action: 'exam_seating.reopen' }),
    );
    const old = await setup(() =>
      seating({
        status: 'FINISHED',
        finishedAt: new Date(NOW.getTime() - 25 * 3600_000),
      }),
    );
    await expect(old.service.reopen(HA, SEATING_ID)).rejects.toMatchObject({
      code: 'SEATING_REOPEN_EXPIRED',
    });
  });

  it('xuất PDF danh sách ký tên và biên bản có chữ tiếng Việt', async () => {
    const { service } = await setup(() =>
      seating({
        participants: [
          participant(1, {
            seatIndex: 0,
            versionCode: '101',
            attendance: 'PRESENT',
          }),
          participant(2, {
            seatIndex: 2,
            versionCode: '102',
            attendance: 'ABSENT',
          }),
        ] as never,
        incidents: [
          {
            id: 'i1',
            seatingId: SEATING_ID,
            accountId: sv(1).accountId,
            behavior: 'Sử dụng tài liệu',
            action: 'RECORD',
            note: '',
            createdBy: HA.id,
            at: NOW,
          },
        ] as never,
      }),
    );
    for (const kind of ['seat-list', 'sign-sheet', 'minutes'] as const) {
      const file = await service.pdf(HA, SEATING_ID, { kind });
      expect(file.data.subarray(0, 5).toString()).toBe('%PDF-');
      expect(file.filename).toBe(`${kind}-I.42.pdf`);
    }
  });
});

describe('biên bản có nội dung dài (SCRUM-400)', () => {
  const incidents = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      id: `i${i}`,
      seatingId: SEATING_ID,
      accountId: sv(1).accountId,
      behavior: 'Sử dụng tài liệu '.repeat(28),
      action: 'RECORD',
      note: 'Đã nhắc nhở '.repeat(40),
      createdBy: HA.id,
      at: NOW,
    })) as never;

  it('cắt chữ cho vừa cột bằng ít lần đo, không đo lại sau từng ký tự', async () => {
    const { service } = await setup(() =>
      seating({ incidents: incidents(5), note: 'a'.repeat(2000) }),
    );
    const measure = jest.spyOn(PDFFont.prototype, 'widthOfTextAtSize');
    try {
      const file = await service.pdf(HA, SEATING_ID, { kind: 'minutes' });
      expect(file.data.subarray(0, 5).toString()).toBe('%PDF-');
      expect(measure.mock.calls.length).toBeLessThan(200);
    } finally {
      measure.mockRestore();
    }
  });

  it('một buổi thi ghi tối đa số vi phạm cho phép', async () => {
    const dto = {
      accountId: sv(1).accountId,
      behavior: 'Trao đổi bài',
      action: 'RECORD' as const,
    };
    const full = await setup(() =>
      seating({ incidents: incidents(ROOM_LIMITS.maxIncidents) }),
    );
    await expect(
      full.service.createIncident(HA, SEATING_ID, dto),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(full.repo.createIncident).not.toHaveBeenCalled();

    const almost = await setup(() =>
      seating({ incidents: incidents(ROOM_LIMITS.maxIncidents - 1) }),
    );
    await almost.service.createIncident(HA, SEATING_ID, dto);
    expect(almost.repo.createIncident).toHaveBeenCalledTimes(1);
  });
});

describe('đối chiếu bài nộp (RB-92)', () => {
  it('báo có mặt chưa có phiếu, vắng mà có phiếu, phiếu ngoài buổi, sai mã đề', async () => {
    const { service, repo } = await setup(() =>
      seating({
        participants: [
          participant(1, { attendance: 'PRESENT', versionCode: '101' }),
          participant(2, { attendance: 'ABSENT', versionCode: '102' }),
          participant(3, { attendance: 'LATE', versionCode: '101' }),
        ] as never,
      }),
    );
    repo.listConfirmedSheets.mockResolvedValue([
      {
        id: 's2',
        studentId: sv(2).studentId,
        accountId: null,
        versionCode: '102',
      },
      {
        id: 's3',
        studentId: sv(3).studentId,
        accountId: sv(3).accountId,
        versionCode: '102',
      },
      { id: 's9', studentId: '23129999', accountId: null, versionCode: '101' },
    ]);
    const r = await service.reconcile(HA, SEATING_ID);
    expect(r.presentWithoutSheet.map((p) => p.accountId)).toEqual([
      sv(1).accountId,
    ]);
    expect(r.absentWithSheet.map((p) => p.accountId)).toEqual([
      sv(2).accountId,
    ]);
    expect(r.sheetsOutsideSeatings).toEqual([
      { sheetId: 's9', studentId: '23129999' },
    ]);
    expect(r.wrongVersion).toEqual([
      {
        accountId: sv(3).accountId,
        name: 'Sinh Viên 3',
        expected: '101',
        actual: '102',
      },
    ]);
  });

  it('buổi không gắn bài giấy thì không đối chiếu được', async () => {
    const { service } = await setup(() => seating({ paperExamId: null }));
    await expect(service.reconcile(HA, SEATING_ID)).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
  });
});
