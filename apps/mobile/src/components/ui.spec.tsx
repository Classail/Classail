import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button, StateView } from './ui';

describe('Button', () => {
  it('bấm gọi onPress', () => {
    const onPress = jest.fn();
    render(<Button label="Đăng nhập" onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('đang tải thì không bấm được', () => {
    const onPress = jest.fn();
    render(<Button label="Đăng nhập" onPress={onPress} loading />);
    fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('StateView', () => {
  it('hiện tiêu đề, lời nhắc và nút làm tiếp', () => {
    const onAction = jest.fn();
    render(
      <StateView
        kind="error"
        title="Không tải được"
        text="Mất mạng."
        actionLabel="Thử lại"
        onAction={onAction}
      />,
    );
    expect(screen.getByText('Không tải được')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onAction).toHaveBeenCalled();
  });
});
