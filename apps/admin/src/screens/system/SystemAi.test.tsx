import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { AiUsageReport } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import SystemAi from './SystemAi';

const aiUsageFn = jest.fn();

jest.mock('./api', () => ({
  systemApi: {
    aiUsage: (...a: unknown[]) => aiUsageFn(...a),
  },
}));

// Khung trang cần phiên đăng nhập và thanh bên; test chỉ cần nội dung bên trong.
jest.mock('../../components/AdminShell', () => ({
  AdminShell: ({ children }: { children: ReactNode }) => (
    <main>{children}</main>
  ),
}));

const zero = {
  calls: 0,
  errors: 0,
  inputTokens: 0,
  outputTokens: 0,
  costUsd: 0,
  avgLatencyMs: null,
};

const report = (patch: Partial<AiUsageReport> = {}): AiUsageReport => ({
  from: '2026-11-30T17:00:00.000Z',
  to: '2026-12-07T17:00:00.000Z',
  totals: {
    calls: 40,
    errors: 2,
    inputTokens: 120_000,
    outputTokens: 30_000,
    costUsd: 1.25,
    avgLatencyMs: 1500,
  },
  byDay: [
    { date: '2026-12-01', ...zero },
    {
      date: '2026-12-02',
      calls: 40,
      errors: 2,
      inputTokens: 120_000,
      outputTokens: 30_000,
      costUsd: 1.25,
      avgLatencyMs: 1500,
    },
    { date: '2026-12-03', ...zero },
  ],
  byModel: [
    {
      key: 'gemini-4-hydrogen',
      calls: 40,
      errors: 2,
      inputTokens: 120_000,
      outputTokens: 30_000,
      costUsd: 1.25,
      avgLatencyMs: 1500,
    },
  ],
  byFeature: [
    {
      key: 'ESSAY_GRADING',
      calls: 40,
      errors: 2,
      inputTokens: 120_000,
      outputTokens: 30_000,
      costUsd: 1.25,
      avgLatencyMs: 1500,
    },
    { key: 'QUIZ_MODERATION', ...zero },
  ],
  topOrgs: [
    {
      orgId: '0a000000-0000-4000-8000-000000000001',
      orgName: 'Trường Đại học Khoa học Tự nhiên',
      calls: 40,
      costUsd: 1.25,
    },
  ],
  topAccounts: [
    {
      accountId: 'd816527a-68dc-48b1-8858-eb6eb931c8f1',
      name: 'Lê Quang Vinh',
      email: 'vinh.lq@hcmus.edu.vn',
      calls: 40,
      costUsd: 1.25,
    },
  ],
  budget: { monthCostUsd: 85, budgetUsd: 100, ratio: 0.85, warn: true },
  ...patch,
});

beforeEach(() => {
  // 16:00 ngày 7/12/2026 giờ Việt Nam.
  jest
    .spyOn(Date, 'now')
    .mockReturnValue(new Date('2026-12-07T09:00:00.000Z').getTime());
  aiUsageFn.mockReset();
  aiUsageFn.mockResolvedValue(report());
});

afterEach(() => jest.restoreAllMocks());

describe('SystemAi (F71, RB-119)', () => {
  it('mặc định xem tháng này theo giờ Việt Nam, hiện tổng, bảng và tên tính năng', async () => {
    render(<SystemAi />);
    expect(aiUsageFn).toHaveBeenCalledWith({
      from: '2026-12-01T00:00:00.000+07:00',
      to: '2026-12-08T00:00:00.000+07:00',
    });
    expect(await screen.findByText('Chấm tự luận')).toBeInTheDocument();
    expect(screen.getByText('Kiểm duyệt quiz')).toBeInTheDocument();
    expect(screen.getByText('gemini-4-hydrogen')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Trường Đại học Khoa học Tự nhiên' }),
    ).toHaveAttribute(
      'href',
      '/system/organizations/0a000000-0000-4000-8000-000000000001',
    );
    expect(screen.getByText('vinh.lq@hcmus.edu.vn')).toBeInTheDocument();
    // Tỉ lệ lỗi 2/40 và thời gian phản hồi trung bình.
    expect(screen.getAllByText('5%').length).toBeGreaterThan(0);
    expect(screen.getAllByText('1,5 giây').length).toBeGreaterThan(0);
    // Biểu đồ đủ mọi ngày.
    expect(screen.getAllByTestId('ai-day')).toHaveLength(3);
  });

  it('ngân sách từ 80% hiện cảnh báo kèm thanh đo; chưa đặt thì ghi chưa đặt', async () => {
    const { unmount } = render(<SystemAi />);
    expect(
      await screen.findByText('Sắp chạm ngân sách tháng'),
    ).toBeInTheDocument();
    const meter = screen.getByRole('meter', {
      name: 'Mức dùng ngân sách AI tháng này',
    });
    expect(meter).toHaveAttribute('aria-valuenow', '85');
    unmount();

    aiUsageFn.mockResolvedValue(
      report({
        budget: { monthCostUsd: 3, budgetUsd: null, ratio: null, warn: false },
      }),
    );
    render(<SystemAi />);
    expect(
      await screen.findByText(/Chưa đặt ngân sách tháng/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('meter')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Sắp chạm ngân sách tháng'),
    ).not.toBeInTheDocument();
  });

  it('chọn 7 ngày thì tải lại; khoảng ngược hay quá 92 ngày thì báo lỗi, không gọi API', async () => {
    render(<SystemAi />);
    await screen.findByText('Chấm tự luận');
    fireEvent.click(screen.getByRole('button', { name: '7 ngày' }));
    expect(aiUsageFn).toHaveBeenLastCalledWith({
      from: '2026-12-01T00:00:00.000+07:00',
      to: '2026-12-08T00:00:00.000+07:00',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tháng trước' }));
    expect(aiUsageFn).toHaveBeenLastCalledWith({
      from: '2026-11-01T00:00:00.000+07:00',
      to: '2026-12-01T00:00:00.000+07:00',
    });
    const calls = aiUsageFn.mock.calls.length;

    fireEvent.change(screen.getByLabelText('Từ ngày'), {
      target: { value: '2026-12-05' },
    });
    fireEvent.change(screen.getByLabelText('Đến ngày'), {
      target: { value: '2026-12-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xem' }));
    expect(
      await screen.findByText('Ngày kết thúc phải từ ngày bắt đầu trở đi.'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Từ ngày'), {
      target: { value: '2026-08-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xem' }));
    expect(
      await screen.findByText('Chỉ xem được tối đa 92 ngày mỗi lần.'),
    ).toBeInTheDocument();
    expect(aiUsageFn).toHaveBeenCalledTimes(calls);
  });

  it('biểu đồ: phím mũi tên hiện số liệu từng ngày; có bản bảng', async () => {
    render(<SystemAi />);
    await screen.findByText('Chấm tự luận');
    const chart = screen.getByRole('img', { name: /Biểu đồ Lượt gọi/ });
    fireEvent.focus(chart);
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    const tip = screen
      .getAllByRole('status')
      .find((el) => within(el).queryByText('40'));
    expect(tip).toHaveTextContent('2/12');

    fireEvent.click(screen.getByRole('button', { name: 'Chi phí' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xem dạng bảng' }));
    expect(
      screen.getByRole('columnheader', { name: 'Ngày' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('row').length).toBeGreaterThan(3);
  });

  it('người không phải quản trị nền tảng thấy màn chặn', async () => {
    aiUsageFn.mockRejectedValue(
      new ApiError(403, 'PLATFORM_ADMIN_ONLY', 'Chỉ quản trị nền tảng.'),
    );
    render(<SystemAi />);
    expect(
      await screen.findByText('Chỉ quản trị nền tảng mới vào được trang này'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('form', { name: 'Khoảng thời gian' }),
    ).not.toBeInTheDocument();
  });
});
