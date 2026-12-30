import { ApiError } from '@classail/web-core/api';
import {
  dueListText,
  duePastText,
  dueWithLeft,
  isDueUnsupported,
  NO_DUE,
  parseDue,
  spanText,
  toDueDraft,
} from './dueDate';

// Thứ năm 24/12/2026, 10:00 giờ máy.
const now = new Date(2026, 11, 24, 10, 0).getTime();
const at = (day: number, h: number, m: number) =>
  new Date(2026, 11, day, h, m).getTime();
const iso = (ts: number) => new Date(ts).toISOString();

describe('parseDue (RB-153)', () => {
  it('để trống là không đặt hạn', () => {
    expect(parseDue(NO_DUE, null, now)).toEqual({ dueAt: null });
  });

  it('chỉ chọn ngày thì hạn là 23:59 ngày đó, theo giờ máy', () => {
    expect(parseDue({ date: '2026-12-27', time: '' }, null, now)).toEqual({
      dueAt: iso(at(27, 23, 59)),
    });
  });

  it('phải sau bây giờ ít nhất 5 phút', () => {
    expect(parseDue({ date: '2026-12-24', time: '10:04' }, null, now)).toEqual({
      error: 'tooSoon',
    });
    expect(parseDue({ date: '2026-12-24', time: '10:05' }, null, now)).toEqual({
      dueAt: iso(at(24, 10, 5)),
    });
  });

  it('thiếu ngày hay ngày gõ dở thì báo, không tự coi là không đặt hạn', () => {
    expect(parseDue({ date: '', time: '08:00' }, null, now)).toEqual({
      error: 'incomplete',
    });
    expect(
      parseDue({ date: '', time: '', incomplete: true }, null, now),
    ).toEqual({ error: 'incomplete' });
  });

  it('giữ nguyên hạn đang có thì trả đúng giá trị cũ, kể cả khi còn dưới 5 phút', () => {
    const current = new Date(2026, 11, 24, 10, 2, 30).toISOString();
    expect(parseDue(toDueDraft(current), current, now)).toEqual({
      dueAt: current,
    });
  });
});

describe('chữ của hạn nộp', () => {
  it('ghi giờ, thứ, ngày và thời gian còn lại, làm tròn xuống', () => {
    expect(dueWithLeft(at(27, 23, 59), now)).toBe(
      '23:59 Chủ nhật 27/12, còn 3 ngày',
    );
    expect(dueWithLeft(at(24, 23, 59), now)).toBe('23:59 hôm nay, còn 13 giờ');
    expect(dueWithLeft(now, now)).toBe('10:00 hôm nay, đã tới hạn');
    expect(spanText(20_000)).toBe('1 phút');
  });

  it('trong danh sách chỉ thêm thời gian còn lại khi dưới 24 giờ', () => {
    expect(dueListText(at(27, 23, 59), now)).toBe('23:59 Chủ nhật 27/12');
    expect(dueListText(at(25, 9, 0), now)).toBe(
      '09:00 Thứ sáu 25/12, còn 23 giờ',
    );
    expect(duePastText(at(20, 23, 59), now)).toBe('23:59, 20/12');
  });
});

it('nhận ra máy chủ chưa có hạn nộp qua lỗi của đúng trường dueAt', () => {
  const error = (field: string) =>
    new ApiError(400, 'VALIDATION_FAILED', 'Sai dữ liệu.', [
      { field, message: 'Trường này không được phép gửi lên.' },
    ]);
  expect(isDueUnsupported(error('dueAt'))).toBe(true);
  expect(isDueUnsupported(error('title'))).toBe(false);
  expect(
    isDueUnsupported(new ApiError(422, 'ASSIGNMENT_DUE_TOO_SOON', 'Quá gần.')),
  ).toBe(false);
});
