import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import PlatformAudit from './PlatformAudit';

const auditLogsFn = jest.fn();

jest.mock('./api', () => ({
  platformApi: {
    auditLogs: (...a: unknown[]) => auditLogsFn(...a),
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

beforeEach(() => {
  auditLogsFn.mockReset();
  auditLogsFn.mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 50, total: 0 },
  });
});

describe('PlatformAudit', () => {
  it('khung bộ lọc có khoảng đệm, nhãn và ô nhập không dính mép thẻ (SCRUM-270)', async () => {
    render(<PlatformAudit />);
    const form = await screen.findByRole('form', { name: 'Bộ lọc nhật ký' });
    const card = form.closest('.card') as HTMLElement | null;
    expect(card).not.toBeNull();
    // `.card` không có padding mặc định (ui/Layout.tsx), nên thẻ phải tự đặt như các màn khác.
    expect(card?.style.padding).toBe('16px');
  });
});
