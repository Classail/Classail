import { render, screen } from '@testing-library/react';
import { RoleAvatar, RoleBadge, RoleDot, type Role } from './Badge';

describe('vai trò bằng màu và biểu tượng', () => {
  const cases: [Role, string, string][] = [
    ['learner', 'Vai trò: Người học', 'rk-learner'],
    ['teacher', 'Vai trò: Giảng viên', 'rk-teacher'],
    ['admin', 'Vai trò: Quản trị tổ chức', 'rk-admin'],
    ['guest', 'Vai trò: Khách', 'rk-guest'],
    ['platform', 'Vai trò: Quản trị nền tảng', 'rk-platform'],
  ];

  it.each(cases)(
    'RoleDot %s: ô tròn có biểu tượng, đọc "%s", không có nhãn chữ',
    (role, label, cls) => {
      render(<RoleDot role={role} />);
      const dot = screen.getByRole('img', { name: label });
      expect(dot).toHaveClass('role-dot', cls);
      expect(dot).toHaveAttribute('title', label);
      expect(dot.querySelector('svg')).not.toBeNull();
      expect(dot).toHaveTextContent('');
    },
  );

  it('RoleAvatar: chữ cái đầu và huy hiệu biểu tượng, ẩn khỏi trình đọc màn hình', () => {
    const { container } = render(<RoleAvatar role="teacher" initials="TH" />);
    const avatar = container.querySelector('.role-avatar');
    expect(avatar).toHaveClass('avatar', 'rk-teacher');
    expect(avatar).toHaveAttribute('aria-hidden', 'true');
    expect(avatar).toHaveTextContent('TH');
    expect(avatar?.querySelector('.role-avatar-badge svg')).not.toBeNull();
  });

  it('trang lời mời giữ nhãn chữ "Tổ chức"', () => {
    render(<RoleBadge role="invite" />);
    expect(screen.getByText('Tổ chức')).toBeInTheDocument();
  });
});
