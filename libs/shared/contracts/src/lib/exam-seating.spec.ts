import {
  arrangeSeats,
  assignVersions,
  blankRoomLayout,
  neighborCells,
  orderStudents,
  resizeRoomLayout,
  seatFillOrder,
  seatLabels,
  usableSeatCount,
  validateRoom,
  type RoomLayout,
  type SeatingStudent,
} from './exam-seating';

function seeded(seed = 7) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Phòng I.42: 8 hàng × 10 cột, lối đi ở cột 5 (chỉ số 4), 2 ghế không dùng. */
function roomI42(): RoomLayout {
  const l = blankRoomLayout(8, 10);
  for (let r = 0; r < 8; r++) l.cells[r * 10 + 4] = 'AISLE';
  l.cells[0] = 'DISABLED';
  l.cells[9] = 'DISABLED';
  return l;
}

const students = (n: number): SeatingStudent[] =>
  Array.from({ length: n }, (_, i) => ({
    accountId: `sv-${i + 1}`,
    name: `Sinh Viên ${String.fromCharCode(65 + (i % 26))}${i}`,
    studentId: `2312${String(i + 1).padStart(4, '0')}`,
  }));

describe('sơ đồ phòng (RB-87)', () => {
  it('nhãn ghế theo hàng từ phía bảng, đếm ghế từ trái qua phải, bỏ qua lối đi', () => {
    const l = roomI42();
    const labels = seatLabels(l);
    expect(labels[0]).toBe('A1'); // ghế không dùng vẫn có nhãn
    expect(labels[3]).toBe('A4');
    expect(labels[4]).toBeNull(); // lối đi
    expect(labels[5]).toBe('A5');
    expect(labels[70]).toBe('H1');
    l.board = 'BOTTOM';
    expect(seatLabels(l)[70]).toBe('A1');
    expect(usableSeatCount(roomI42())).toBe(70);
  });

  it('nhãn tự đặt trùng hay sơ đồ không có ghế thì báo lỗi', () => {
    const l = roomI42();
    l.labels[1] = 'A3';
    expect(validateRoom('I.42', l)).toEqual([
      { path: 'labels.2', message: 'Nhãn "A3" trùng với ghế khác.' },
    ]);
    const empty = blankRoomLayout(1, 2);
    empty.cells = ['AISLE', 'EMPTY'];
    expect(validateRoom('', empty).map((i) => i.path)).toEqual([
      'name',
      'cells',
    ]);
  });

  it('đổi kích thước giữ ô cũ', () => {
    const l = resizeRoomLayout(roomI42(), 9, 11);
    expect(l.cells.length).toBe(99);
    expect(l.cells[4]).toBe('AISLE');
    expect(l.cells[10]).toBe('SEAT'); // cột mới của hàng 1
  });
});

describe('xếp chỗ (RB-89)', () => {
  it('giãn cách: mọi ghế, so le, cách một hàng', () => {
    const l = roomI42();
    expect(seatFillOrder(l, 'EVERY').length).toBe(70);
    expect(seatFillOrder(l, 'ALTERNATE').length).toBe(35);
    expect(seatFillOrder(l, 'SKIP_ROW').length).toBe(34);
    // Cách một ghế: không hai ghế được chọn kề nhau.
    const alt = new Set(seatFillOrder(l, 'ALTERNATE'));
    for (const i of alt)
      for (const n of neighborCells(l, i)) expect(alt.has(n)).toBe(false);
  });

  it('40 sinh viên cách một ghế thì thiếu 5 ghế; mọi ghế thì mỗi người một ghế', () => {
    const l = roomI42();
    expect(arrangeSeats(students(40), l, 'RANDOM', 'ALTERNATE')).toEqual({
      shortage: 5,
    });
    const r = arrangeSeats(students(40), l, 'RANDOM', 'EVERY', seeded());
    if (!('seats' in r)) throw new Error('phải xếp được');
    const seats = [...r.seats.values()];
    expect(new Set(seats).size).toBe(40);
    for (const i of seats) expect(l.cells[i]).toBe('SEAT');
  });

  it('theo MSSV: người MSSV nhỏ ngồi ghế đầu; MSSV trống xếp cuối', () => {
    const list = [
      { accountId: 'b', name: 'Lê Văn Bình', studentId: '23120002' },
      { accountId: 'x', name: 'Trần An', studentId: null },
      { accountId: 'a', name: 'Nguyễn Thị Hoa', studentId: '23120001' },
    ];
    expect(orderStudents(list, 'STUDENT_ID').map((s) => s.accountId)).toEqual([
      'a',
      'b',
      'x',
    ]);
    expect(orderStudents(list, 'NAME').map((s) => s.accountId)).toEqual([
      'x',
      'b',
      'a',
    ]);
  });
});

describe('mã đề theo chỗ (RB-90)', () => {
  it('hai mã đề: không cặp ghế kề nào trùng mã', () => {
    const l = roomI42();
    const occupied = seatFillOrder(l, 'EVERY');
    const { versionBySeat, conflicts } = assignVersions(l, occupied, 2);
    expect(conflicts).toBe(0);
    expect(new Set(versionBySeat.values())).toEqual(new Set([0, 1]));
  });

  it('hai mã đề với giãn cách cách một ghế: vẫn dùng đều cả hai mã', () => {
    const l = roomI42();
    const occupied = seatFillOrder(l, 'ALTERNATE');
    const { versionBySeat, conflicts } = assignVersions(l, occupied, 2);
    expect(conflicts).toBe(0);
    const counts = [0, 0];
    for (const v of versionBySeat.values()) counts[v]++;
    expect(Math.abs(counts[0] - counts[1])).toBeLessThanOrEqual(1);
  });

  it('ba mã đề trên lưới đầy: không trùng, các mã dùng gần đều', () => {
    const l = blankRoomLayout(6, 6);
    const occupied = seatFillOrder(l, 'EVERY');
    const { versionBySeat, conflicts } = assignVersions(l, occupied, 3);
    expect(conflicts).toBe(0);
    const counts = [0, 0, 0];
    for (const v of versionBySeat.values()) counts[v]++;
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(4);
  });

  it('lối đi ngăn hai ghế: không tính là kề; một mã đề thì đếm các cặp kề', () => {
    const l = blankRoomLayout(1, 3);
    l.cells = ['SEAT', 'AISLE', 'SEAT'];
    expect(assignVersions(l, [0, 2], 1).conflicts).toBe(0);
    const full = blankRoomLayout(1, 3);
    expect(assignVersions(full, [0, 1, 2], 1).conflicts).toBe(2);
  });
});
