import type { NotificationView } from '@classail/contracts';
import { useLocale } from '@classail/web-core/i18n';
import { isResultNotice, noticeAction, noticeTime } from './notifications';

beforeEach(() => useLocale.setState({ locale: 'vi' }));

describe('isResultNotice: thông báo bài đã đóng có nút Xem kết quả', () => {
  it('nhận tiêu đề tiếng Việt và tiếng Anh do máy chủ viết theo ngôn ngữ người nhận', () => {
    expect(isResultNotice({ title: 'Bài đã đóng: Ôn tập CSC10004' })).toBe(
      true,
    );
    expect(
      isResultNotice({ title: 'Assignment closed: Ôn tập CSC10004' }),
    ).toBe(true);
  });

  it('thông báo khác không có nút', () => {
    expect(isResultNotice({ title: 'Quiz not made public' })).toBe(false);
    expect(isResultNotice({ title: 'Lời mời vào HCMUS' })).toBe(false);
  });
});

describe('noticeAction: nơi mở khi bấm một thông báo', () => {
  const notice = (over: Partial<NotificationView>): NotificationView => ({
    id: 'n-1',
    kind: 'SYSTEM',
    title: '',
    text: '',
    memberId: null,
    read: false,
    createdAt: '2026-12-28T02:00:00.000Z',
    ...over,
  });

  it.each([
    [{ kind: 'INVITE', memberId: 'm-1' }, '/invitations/m-1'],
    [{ title: 'Bài đã đóng: Ôn tập CSC10004' }, '/activities?tab=joined'],
    [
      { title: 'Điểm đã được cập nhật: Ôn tập CSC10004' },
      '/activities?tab=joined',
    ],
    [{ title: 'Score updated: Ôn tập CSC10004' }, '/activities?tab=joined'],
    [{ title: 'Bạn được thêm vào lớp CSC10004' }, '/groups'],
    [{ title: 'You were added to class CSC10004' }, '/groups'],
  ] as const)('%o mở %s', (over, to) => {
    expect(noticeAction(notice(over))?.to).toBe(to);
  });

  it('thông báo không có nơi liên quan thì không có nút', () => {
    expect(
      noticeAction(notice({ title: 'AI dừng gợi ý: Giữa kỳ' })),
    ).toBeNull();
  });
});

describe('noticeTime', () => {
  const now = new Date(2026, 11, 28, 10, 0);
  const at = (day: number, h: number, m: number) =>
    new Date(2026, 11, day, h, m).toISOString();

  it('hôm nay và hôm qua kèm giờ, xa hơn thì ghi ngày', () => {
    expect(noticeTime(at(28, 9, 5), now)).toBe('Hôm nay 09:05');
    expect(noticeTime(at(27, 23, 59), now)).toBe('Hôm qua 23:59');
    expect(noticeTime(at(26, 8, 0), now)).toBe('26/12/2026');
  });
});
