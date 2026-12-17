import { isResultNotice } from './NotificationsPage';

jest.mock('@classail/web-core/router', () => ({
  useNavigate: () => jest.fn(),
}));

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
