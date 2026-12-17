import type { ReactNode } from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { SystemNoticeView } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import SystemNotices, { toLocalInput } from './SystemNotices';

// F72 (RB-120): màn thông báo hệ thống ở trang quản trị.

const noticesFn = jest.fn();
const createFn = jest.fn();
const updateFn = jest.fn();
const removeFn = jest.fn();

jest.mock('./api', () => ({
  systemApi: {
    notices: (...a: unknown[]) => noticesFn(...a),
    createNotice: (...a: unknown[]) => createFn(...a),
    updateNotice: (...a: unknown[]) => updateFn(...a),
    removeNotice: (...a: unknown[]) => removeFn(...a),
  },
}));

// Khung trang cần phiên đăng nhập và thanh bên; test chỉ cần nội dung bên trong.
jest.mock('../../components/AdminShell', () => ({
  AdminShell: ({
    children,
    actions,
  }: {
    children: ReactNode;
    actions?: ReactNode;
  }) => (
    <main>
      {actions}
      {children}
    </main>
  ),
}));

const ORG_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const notice = (patch: Partial<SystemNoticeView> = {}): SystemNoticeView => ({
  id: 'n-1',
  level: 'WARNING',
  textVi: 'Classail bảo trì từ 22:00 đến 23:00 tối nay.',
  textEn: 'Classail will be under maintenance from 22:00 to 23:00 tonight.',
  startsAt: '2026-12-10T15:00:00.000Z',
  endsAt: '2026-12-10T16:00:00.000Z',
  orgId: null,
  orgName: null,
  state: 'ACTIVE',
  createdByName: 'Vận hành HCMUS',
  createdAt: '2026-12-09T08:00:00.000Z',
  ...patch,
});

beforeEach(() => {
  for (const fn of [noticesFn, createFn, updateFn, removeFn]) fn.mockReset();
  noticesFn.mockResolvedValue([
    notice(),
    notice({
      id: 'n-2',
      level: 'INFO',
      textVi: 'Khoa CNTT HCMUS cập nhật lịch thi CSC10004.',
      textEn: 'HCMUS IT faculty updated the CSC10004 exam schedule.',
      orgId: ORG_ID,
      orgName: 'Trường ĐH Khoa học Tự nhiên',
      state: 'SCHEDULED',
    }),
    notice({ id: 'n-3', state: 'ENDED', textVi: 'Sự cố đã khắc phục.' }),
    notice({ id: 'n-4', state: 'REMOVED', textVi: 'Thông báo đã gỡ.' }),
  ]);
});

const rowOf = (text: string) =>
  screen.getByText(text).closest('tr') as HTMLElement;

describe('SystemNotices (F72)', () => {
  it('liệt kê thông báo với mức, phạm vi, trạng thái; chỉ sửa được khi chưa kết thúc, gỡ được khi chưa gỡ', async () => {
    render(<SystemNotices />);
    await screen.findByText('Classail bảo trì từ 22:00 đến 23:00 tối nay.');
    expect(screen.getByText('4 thông báo')).toBeInTheDocument();

    const active = rowOf('Classail bảo trì từ 22:00 đến 23:00 tối nay.');
    expect(within(active).getByText('Cảnh báo')).toBeInTheDocument();
    expect(within(active).getByText('Đang hiện')).toBeInTheDocument();
    expect(within(active).getByText('Mọi người dùng')).toBeInTheDocument();
    expect(within(active).getByText('Vận hành HCMUS')).toBeInTheDocument();

    const scheduled = rowOf('Khoa CNTT HCMUS cập nhật lịch thi CSC10004.');
    expect(within(scheduled).getByText('Thông tin')).toBeInTheDocument();
    expect(within(scheduled).getByText('Chưa tới giờ')).toBeInTheDocument();
    expect(
      within(scheduled).getByText('Trường ĐH Khoa học Tự nhiên'),
    ).toBeInTheDocument();

    const ended = rowOf('Sự cố đã khắc phục.');
    expect(within(ended).getByText('Đã kết thúc')).toBeInTheDocument();
    expect(within(ended).queryByRole('button', { name: /Sửa/ })).toBeNull();
    expect(
      within(ended).getByRole('button', { name: /Gỡ/ }),
    ).toBeInTheDocument();

    const removed = rowOf('Thông báo đã gỡ.');
    expect(within(removed).getByText('Đã gỡ')).toBeInTheDocument();
    expect(within(removed).queryAllByRole('button')).toHaveLength(0);
  });

  it('danh sách rỗng hiện trạng thái trống', async () => {
    noticesFn.mockResolvedValue([]);
    render(<SystemNotices />);
    expect(
      await screen.findByText('Chưa có thông báo nào'),
    ).toBeInTheDocument();
  });

  it('tạo thông báo: đếm ký tự, kiểm giờ, xem trước rồi gửi đúng request', async () => {
    noticesFn.mockResolvedValue([]);
    createFn.mockImplementation(async (body) =>
      notice({ ...body, id: 'n-new', state: 'SCHEDULED' }),
    );
    render(<SystemNotices />);
    await screen.findByText('Chưa có thông báo nào');
    fireEvent.click(screen.getByRole('button', { name: 'Tạo thông báo' }));

    const dialog = screen.getByRole('dialog', {
      name: 'Tạo thông báo hệ thống',
    });
    const d = within(dialog);
    expect(
      d.getByText('Nhập nội dung để xem trước dải thông báo.'),
    ).toBeInTheDocument();

    fireEvent.click(d.getByLabelText(/Cảnh báo/));
    fireEvent.change(d.getByLabelText('Nội dung tiếng Việt'), {
      target: { value: 'Classail bảo trì tối nay.' },
    });
    expect(d.getByText('25/300 ký tự')).toBeInTheDocument();
    fireEvent.change(d.getByLabelText('Nội dung tiếng Anh'), {
      target: { value: 'Classail maintenance tonight.' },
    });

    const previews = d.getAllByTestId('notice-preview');
    expect(previews).toHaveLength(2);
    expect(previews[0]).toHaveTextContent('Classail bảo trì tối nay.');
    expect(previews[1]).toHaveTextContent('Classail maintenance tonight.');
    // Bản xem trước không phải vùng thông báo trực tiếp.
    expect(d.queryByRole('alert')).toBeNull();

    // Giờ kết thúc trước giờ bắt đầu: báo lỗi, không gọi API.
    fireEvent.change(d.getByLabelText('Bắt đầu'), {
      target: { value: '2026-12-10T22:00' },
    });
    fireEvent.change(d.getByLabelText('Kết thúc'), {
      target: { value: '2026-12-10T21:00' },
    });
    fireEvent.click(d.getByRole('button', { name: 'Lưu thông báo' }));
    expect(
      await d.findByText('Giờ kết thúc phải sau giờ bắt đầu.'),
    ).toBeInTheDocument();
    expect(createFn).not.toHaveBeenCalled();

    fireEvent.change(d.getByLabelText('Kết thúc'), {
      target: { value: '2026-12-10T23:00' },
    });
    fireEvent.click(d.getByRole('button', { name: 'Lưu thông báo' }));
    await waitFor(() => expect(createFn).toHaveBeenCalledTimes(1));
    expect(createFn).toHaveBeenCalledWith({
      level: 'WARNING',
      textVi: 'Classail bảo trì tối nay.',
      textEn: 'Classail maintenance tonight.',
      startsAt: new Date('2026-12-10T22:00').toISOString(),
      endsAt: new Date('2026-12-10T23:00').toISOString(),
      orgId: null,
    });
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('Classail bảo trì tối nay.')).toBeInTheDocument();
  });

  it('id tổ chức sai định dạng hay không tồn tại thì báo ở ô', async () => {
    render(<SystemNotices />);
    await screen.findByText('Classail bảo trì từ 22:00 đến 23:00 tối nay.');
    fireEvent.click(screen.getByRole('button', { name: 'Tạo thông báo' }));
    const d = within(screen.getByRole('dialog'));
    fireEvent.change(d.getByLabelText('Nội dung tiếng Việt'), {
      target: { value: 'Bảo trì' },
    });
    fireEvent.change(d.getByLabelText('Nội dung tiếng Anh'), {
      target: { value: 'Maintenance' },
    });
    const org = d.getByLabelText('Id tổ chức (không bắt buộc)');
    fireEvent.change(org, { target: { value: 'khong-phai-id' } });
    fireEvent.click(d.getByRole('button', { name: 'Lưu thông báo' }));
    expect(
      await d.findByText('Id tổ chức không đúng định dạng.'),
    ).toBeInTheDocument();
    expect(createFn).not.toHaveBeenCalled();

    createFn.mockRejectedValue(
      new ApiError(404, 'ORGANIZATION_NOT_FOUND', 'Không tìm thấy tổ chức.'),
    );
    fireEvent.change(org, { target: { value: ORG_ID } });
    fireEvent.click(d.getByRole('button', { name: 'Lưu thông báo' }));
    expect(
      await d.findByText('Không tìm thấy tổ chức với id này.'),
    ).toBeInTheDocument();
    expect(createFn).toHaveBeenCalledWith(
      expect.objectContaining({ orgId: ORG_ID }),
    );
  });

  it('sửa thông báo điền sẵn dữ liệu cũ và gọi PATCH', async () => {
    updateFn.mockImplementation(async (id, body) =>
      notice({ ...body, id, state: 'ACTIVE' }),
    );
    render(<SystemNotices />);
    await screen.findByText('Classail bảo trì từ 22:00 đến 23:00 tối nay.');
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Sửa thông báo: Classail bảo trì từ 22:00 đến 23:00 tối nay.',
      }),
    );
    const d = within(
      screen.getByRole('dialog', { name: 'Sửa thông báo hệ thống' }),
    );
    expect(d.getByLabelText('Nội dung tiếng Việt')).toHaveValue(
      'Classail bảo trì từ 22:00 đến 23:00 tối nay.',
    );
    expect(d.getByLabelText('Bắt đầu')).toHaveValue(
      toLocalInput(new Date('2026-12-10T15:00:00.000Z')),
    );
    fireEvent.change(d.getByLabelText('Nội dung tiếng Việt'), {
      target: { value: 'Classail bảo trì từ 22:30.' },
    });
    fireEvent.click(d.getByRole('button', { name: 'Lưu thông báo' }));
    await waitFor(() =>
      expect(updateFn).toHaveBeenCalledWith(
        'n-1',
        expect.objectContaining({
          textVi: 'Classail bảo trì từ 22:30.',
          startsAt: '2026-12-10T15:00:00.000Z',
          endsAt: '2026-12-10T16:00:00.000Z',
        }),
      ),
    );
    expect(
      await screen.findByText('Classail bảo trì từ 22:30.'),
    ).toBeInTheDocument();
  });

  it('gỡ thông báo phải xác nhận; sau khi gỡ, trạng thái đổi thành Đã gỡ', async () => {
    removeFn.mockResolvedValue(notice({ state: 'REMOVED' }));
    render(<SystemNotices />);
    await screen.findByText('Classail bảo trì từ 22:00 đến 23:00 tối nay.');
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Gỡ thông báo: Classail bảo trì từ 22:00 đến 23:00 tối nay.',
      }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Gỡ thông báo này?' });
    expect(removeFn).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Gỡ thông báo' }),
    );
    await waitFor(() => expect(removeFn).toHaveBeenCalledWith('n-1'));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    const row = rowOf('Classail bảo trì từ 22:00 đến 23:00 tối nay.');
    expect(within(row).getByText('Đã gỡ')).toBeInTheDocument();
  });
});
