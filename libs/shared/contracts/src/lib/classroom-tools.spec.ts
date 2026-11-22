import {
  groupCount,
  pickNext,
  shuffle,
  splitIntoGroups,
  vietnameseNameKey,
} from './classroom-tools';

/** Nguồn ngẫu nhiên lặp lại được (LCG) để test ổn định. */
function seeded(seed = 42) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const people = Array.from({ length: 30 }, (_, i) => `sv${i + 1}`);

describe('pickNext (RB-94)', () => {
  it('chọn 30 lần trong lớp 30 người không lặp ai, lần thứ 31 báo hết lượt', () => {
    const rng = seeded();
    const picked: string[] = [];
    for (let i = 0; i < 30; i++) {
      const p = pickNext(people, picked, rng);
      expect(p).not.toBeNull();
      picked.push(p as string);
    }
    expect(new Set(picked).size).toBe(30);
    expect(pickNext(people, picked, rng)).toBeNull();
  });

  it('không chọn người vắng (không có trong danh sách được chọn)', () => {
    const eligible = people.filter((p) => p !== 'sv1' && p !== 'sv2');
    const rng = seeded(7);
    for (let i = 0; i < 50; i++)
      expect(['sv1', 'sv2']).not.toContain(pickNext(eligible, [], rng));
  });
});

describe('splitIntoGroups (RB-94)', () => {
  it('chia 30 người thành 4 nhóm 8, 8, 7, 7, mỗi người một nhóm', () => {
    const groups = splitIntoGroups(
      people,
      { by: 'count', groups: 4 },
      seeded(),
    );
    expect(groups.map((g) => g.length)).toEqual([8, 8, 7, 7]);
    expect(groups.flat().sort()).toEqual([...people].sort());
  });

  it('chia theo số người mỗi nhóm: 30 người, 8 người mỗi nhóm thành 4 nhóm', () => {
    const groups = splitIntoGroups(people, { by: 'size', size: 8 }, seeded());
    expect(groups.map((g) => g.length)).toEqual([8, 8, 7, 7]);
  });

  it('báo lỗi khi ngoài giới hạn hoặc không đủ người', () => {
    expect(groupCount(30, { by: 'count', groups: 1 })).toEqual({
      error: 'Số nhóm phải từ 2 đến 20.',
    });
    expect(groupCount(30, { by: 'size', size: 21 })).toEqual({
      error: 'Số người mỗi nhóm phải từ 2 đến 20.',
    });
    expect(groupCount(3, { by: 'count', groups: 5 })).toEqual({
      error: 'Chỉ có 3 người, không chia được 5 nhóm.',
    });
    expect(groupCount(5, { by: 'size', size: 10 })).toEqual({
      error: 'Số người mỗi nhóm lớn quá, chỉ ra được một nhóm.',
    });
    expect(() => splitIntoGroups(['a'], { by: 'count', groups: 2 })).toThrow(
      'Cần ít nhất 2 người để chia nhóm.',
    );
  });
});

describe('shuffle và vietnameseNameKey', () => {
  it('trộn không đổi mảng gốc và giữ đủ phần tử', () => {
    const src = [1, 2, 3, 4, 5];
    const out = shuffle(src, seeded());
    expect(src).toEqual([1, 2, 3, 4, 5]);
    expect([...out].sort()).toEqual(src);
  });

  it('khoá tên xếp theo tên rồi họ đệm', () => {
    expect(vietnameseNameKey(' Trần  Minh Khoa ')).toBe('Khoa Trần Minh');
    const names = ['Nguyễn Văn Bình', 'Lê Thị An', 'Trần An'];
    expect(
      [...names].sort((a, b) =>
        vietnameseNameKey(a).localeCompare(vietnameseNameKey(b), 'vi'),
      ),
    ).toEqual(['Lê Thị An', 'Trần An', 'Nguyễn Văn Bình']);
  });
});
