import { render, screen } from '@testing-library/react';
import { ApiError } from '@classail/web-core/api';
import { tr } from '@classail/web-core/i18n';
import { dTeacherShared } from '../../lib/i18n/messages/d-teacher-shared';
import { P } from '../../routes';
import { Gate } from './Gate';

const redirects: string[] = [];

jest.mock('@classail/web-core/router', () => ({
  Navigate: ({ to }: { to: string }) => {
    redirects.push(to);
    return null;
  },
}));

jest.mock('@classail/web-core/session', () => ({ useMe: () => null }));

const networkText = () => tr(dTeacherShared, 'gate.errorText');

function renderGate(apiError: ApiError) {
  return render(
    <Gate
      state="error"
      apiError={apiError}
      retry={jest.fn()}
      loading={<p>đang tải</p>}
      error={{ title: 'Không tải được danh sách môn học' }}
    >
      <p>dữ liệu</p>
    </Gate>,
  );
}

beforeEach(() => {
  redirects.length = 0;
});

describe('Gate: lỗi tải dữ liệu', () => {
  it('Người học nhận 403 ORG_ROLE_REQUIRED thì sang trang Không có quyền, không báo máy chủ không phản hồi', () => {
    renderGate(
      new ApiError(
        403,
        'ORG_ROLE_REQUIRED',
        'Cần vai trò Giảng viên để dùng lớp và giao bài.',
      ),
    );
    expect(redirects).toEqual([P.forbiddenNeed('teacher')]);
    expect(screen.queryByText(networkText())).not.toBeInTheDocument();
  });

  it('403 khác (không phải chủ sở hữu) cũng sang trang Không có quyền', () => {
    renderGate(new ApiError(403, 'NOT_OWNER', 'Không phải của bạn.'));
    expect(redirects).toEqual([P.forbiddenGeneric]);
  });

  it('403 ORG_SUSPENDED hiện câu báo khoá của máy chủ tại chỗ, không sang trang Không có quyền (RB-116)', () => {
    const detail = 'Tổ chức đang bị tạm khoá. Liên hệ đội vận hành Classail.';
    renderGate(new ApiError(403, 'ORG_SUSPENDED', detail));
    expect(redirects).toEqual([]);
    expect(screen.getByText(detail)).toBeInTheDocument();
  });

  it('403 PLAN_FEATURE_REQUIRED (gói vừa hết hạn) hiện câu của máy chủ tại chỗ (RB-134)', () => {
    const detail = 'Bảng điểm có trong gói Cá nhân Pro.';
    renderGate(new ApiError(403, 'PLAN_FEATURE_REQUIRED', detail));
    expect(redirects).toEqual([]);
    expect(screen.getByText(detail)).toBeInTheDocument();
  });

  it('lỗi nghiệp vụ khác hiện thông báo của máy chủ, không gọi là lỗi mạng', () => {
    renderGate(new ApiError(404, 'SUBJECT_NOT_FOUND', 'Không có môn này.'));
    expect(redirects).toEqual([]);
    expect(screen.queryByText(networkText())).not.toBeInTheDocument();
  });

  it('lỗi mạng hay máy chủ không phản hồi thì giữ thông báo kiểm tra mạng', () => {
    renderGate(new ApiError(0, 'NETWORK', 'mất kết nối'));
    expect(redirects).toEqual([]);
    expect(screen.getByText(networkText())).toBeInTheDocument();
  });
});
