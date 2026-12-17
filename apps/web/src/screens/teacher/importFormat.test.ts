import { QUESTION_IMPORT_COLUMNS, QUESTION_TYPES } from '@classail/contracts';
import {
  importCsv,
  importJson,
  importRows,
  importTsv,
  jsonFields,
} from './importFormat';

describe('ví dụ trên trang mẫu định dạng tệp nhập câu hỏi', () => {
  it('dòng tiêu đề đúng cột của contracts, mỗi dạng câu một dòng đủ cột', () => {
    const [header, ...rows] = importRows();
    expect(header).toEqual([...QUESTION_IMPORT_COLUMNS]);
    expect(rows.map((row) => row[0])).toEqual([...QUESTION_TYPES]);
    for (const row of rows)
      expect(row).toHaveLength(QUESTION_IMPORT_COLUMNS.length);
  });

  it('ghi answer đúng cách API đọc', () => {
    const answer = Object.fromEntries(
      importRows()
        .slice(1)
        .map((row) => [row[0], row.at(-1)]),
    );
    expect(answer).toEqual({
      SINGLE_CHOICE: 'B',
      MULTIPLE_CHOICE: 'A,C',
      TRUE_FALSE: 'Đúng',
      FILL_IN: 'CSC10004|CSC 10004',
      ORDERING: '',
      MATCHING: '',
      POLL: '',
      OPEN_ENDED: '',
    });
  });

  it('ghép cặp ghi "vế trái | vế phải" ở các cột option', () => {
    const matching = importRows().find((row) => row[0] === 'MATCHING');
    expect(matching?.slice(2, 5)).toEqual([
      'Hàng đợi | FIFO',
      'Ngăn xếp | LIFO',
      'Mảng | Truy cập theo chỉ số',
    ]);
  });

  it('CSV bọc nháy kép ô có dấu phẩy, TSV tách bằng tab', () => {
    const csv = importCsv().split('\n');
    expect(csv[0]).toBe(QUESTION_IMPORT_COLUMNS.join(','));
    expect(csv[2]).toMatch(/,"A,C"$/);
    expect(importTsv().split('\n')[0]).toBe(QUESTION_IMPORT_COLUMNS.join('\t'));
  });

  it('JSON là mảng đủ 8 dạng câu, trường riêng theo dạng', () => {
    const parsed = JSON.parse(importJson()) as { type: string }[];
    expect(parsed.map((q) => q.type)).toEqual([...QUESTION_TYPES]);
    expect(jsonFields('SINGLE_CHOICE')).toEqual(['options', 'correctIndex']);
    expect(jsonFields('MATCHING')).toEqual(['pairs']);
  });
});
