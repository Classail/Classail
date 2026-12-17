import type { MeResponse } from '@classail/contracts';
import { ApiError, NETWORK_ERROR } from './api';
import { isOfflineError, profileWhenOffline } from './offline';

const teacher = {
  id: 'gv-1',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  modes: ['teacher'],
  canTeachClasses: true,
} as unknown as MeResponse;

describe('offline (SCRUM-183)', () => {
  it('lỗi mạng và lỗi máy chủ là ngoại tuyến; 401, 403 thì không', () => {
    expect(
      isOfflineError(new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR)),
    ).toBe(true);
    expect(isOfflineError(new ApiError(503, 'INTERNAL_ERROR', 'x'))).toBe(true);
    expect(isOfflineError(new ApiError(401, 'UNAUTHENTICATED', 'x'))).toBe(
      false,
    );
    expect(isOfflineError(new Error('x'))).toBe(false);
  });

  it('mất mạng: dùng hồ sơ đã lưu nếu còn là giảng viên', () => {
    const net = new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR);
    expect(profileWhenOffline(net, teacher)).toBe(teacher);
    expect(profileWhenOffline(net, null)).toBeNull();
    expect(
      profileWhenOffline(net, { ...teacher, canTeachClasses: false }),
    ).toBeNull();
    expect(
      profileWhenOffline(new ApiError(401, 'UNAUTHENTICATED', 'x'), teacher),
    ).toBeNull();
  });
});
