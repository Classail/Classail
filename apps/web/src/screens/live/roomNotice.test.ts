import { roomNotice } from './roomNotice';

const base = {
  error: '',
  connected: true,
  kicked: false,
  status: 'WAITING' as const,
};

describe('thông báo kết nối ở màn trạng thái Phòng Live của người chơi (SCRUM-390)', () => {
  it('mất kết nối mà chưa có lỗi thì chỉ báo đang cập nhật dự phòng, vẫn hiện phòng chờ', () => {
    expect(roomNotice({ ...base, connected: false })).toEqual({
      notice: 'fallback',
      showBody: true,
    });
  });

  it('đã có lỗi thì chỉ hiện một câu báo lỗi, không kèm câu cập nhật dự phòng', () => {
    expect(
      roomNotice({
        ...base,
        connected: false,
        error: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.',
      }).notice,
    ).toBe('error');
  });

  it('đang lỗi thì không hiện nội dung phòng chờ hay chờ câu tiếp theo bên dưới', () => {
    expect(
      roomNotice({ ...base, connected: false, error: 'lỗi' }).showBody,
    ).toBe(false);
    expect(
      roomNotice({ ...base, status: 'RUNNING', error: 'lỗi' }).showBody,
    ).toBe(false);
  });

  it('bị mời ra hay phiên đã kết thúc thì vẫn hiện nội dung của màn đó', () => {
    expect(roomNotice({ ...base, kicked: true, error: 'lỗi' }).showBody).toBe(
      true,
    );
    expect(
      roomNotice({ ...base, status: 'ENDED', error: 'lỗi' }).showBody,
    ).toBe(true);
  });

  it('bị mời ra hay phiên đã kết thúc thì không báo cập nhật dự phòng', () => {
    expect(
      roomNotice({ ...base, connected: false, kicked: true }).notice,
    ).toBeNull();
    expect(
      roomNotice({ ...base, connected: false, status: 'ENDED' }).notice,
    ).toBeNull();
  });

  it('kết nối tốt và không lỗi thì không có thông báo', () => {
    expect(roomNotice(base)).toEqual({ notice: null, showBody: true });
  });
});
