import { act, fireEvent, render, screen } from '@testing-library/react';
import type { QuestionImage } from '@classail/contracts';
import { QuestionImageSurroundings, QuestionPicture } from './QuestionImage';

const image = (over: Partial<QuestionImage> = {}): QuestionImage => ({
  url: 'https://kho.test/cay.webp?sig=1',
  urlExpiresAt: '2099-01-01T00:00:00.000Z',
  width: 400,
  height: 220,
  alt: 'Cây gốc 30, con trái 20',
  ...over,
});
const img = () => document.querySelector('img') as HTMLImageElement;
const open = () =>
  fireEvent.click(screen.getByRole('button', { name: /^Phóng to ảnh/ }));

describe('Khung ảnh câu hỏi (BR-52, RB-156, RB-157)', () => {
  it('giữ chỗ khi đang tải, tải hỏng thì hiện mô tả ảnh và nút tải lại', () => {
    render(<QuestionPicture image={image()} title="Ảnh câu 3" />);
    expect(
      screen.getByRole('status', { name: 'Đang tải ảnh' }),
    ).toBeInTheDocument();
    fireEvent.load(img());
    expect(screen.queryByRole('status')).toBeNull();

    fireEvent.error(img());
    expect(screen.getByRole('status')).toHaveTextContent(
      'Không tải được ảnhCây gốc 30, con trái 20Tải lại ảnh',
    );
  });

  it('URL ký hết hạn: tự xin URL mới một lần, vẫn hỏng thì chờ bấm tải lại', async () => {
    const expired = image({ urlExpiresAt: '2020-01-01T00:00:00.000Z' });
    const reload = jest.fn(async () => undefined);
    const view = (current: QuestionImage) => (
      <QuestionImageSurroundings value={{ reload }}>
        <QuestionPicture image={current} title="Ảnh câu 3" />
      </QuestionImageSurroundings>
    );
    const { rerender } = render(view(expired));
    await act(async () => void fireEvent.error(img()));
    expect(reload).toHaveBeenCalledTimes(1);

    rerender(view({ ...expired, url: 'https://kho.test/cay.webp?sig=2' }));
    expect(img().src).toBe('https://kho.test/cay.webp?sig=2');
    await act(async () => void fireEvent.error(img()));
    expect(reload).toHaveBeenCalledTimes(1);
    await act(
      async () =>
        void fireEvent.click(
          screen.getByRole('button', { name: 'Tải lại ảnh' }),
        ),
    );
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('màn hình nhận URL ký mới của cùng ảnh đang hiện thì không tải lại', () => {
    const { rerender } = render(
      <QuestionPicture image={image()} title="Ảnh câu 3" />,
    );
    fireEvent.load(img());
    rerender(
      <QuestionPicture
        image={image({ url: 'https://kho.test/cay.webp?sig=2' })}
        title="Ảnh câu 3"
      />,
    );
    expect(img().src).toBe('https://kho.test/cay.webp?sig=1');
    rerender(
      <QuestionPicture
        image={image({ url: 'https://kho.test/khac.webp?sig=1' })}
        title="Ảnh câu 3"
      />,
    );
    expect(img().src).toBe('https://kho.test/khac.webp?sig=1');
  });

  it('phóng to: Esc chỉ đóng ảnh, không tới hộp thoại bên dưới, rồi trả focus về ảnh', () => {
    const under = jest.fn();
    window.addEventListener('keydown', under);
    render(<QuestionPicture image={image()} title="Ảnh câu 3" />);
    const trigger = screen.getByRole('button', { name: /^Phóng to ảnh/ });
    trigger.focus();
    open();
    const dialog = screen.getByRole('dialog', { name: 'Ảnh câu 3' });
    expect(screen.getByRole('button', { name: 'Đóng ảnh' })).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(under).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();
    window.removeEventListener('keydown', under);
  });

  it('bài chống gian lận: chữ mờ hiện cả trên ảnh phóng to, che bài thì đóng ảnh', () => {
    const view = (concealed: boolean) => (
      <QuestionImageSurroundings
        value={{ overlay: 'trang.lt@hcmus.edu.vn', concealed }}
      >
        <QuestionPicture image={image()} title="Ảnh câu 3" />
      </QuestionImageSurroundings>
    );
    const { rerender } = render(view(false));
    open();
    expect(screen.getByRole('dialog')).toHaveTextContent(
      'trang.lt@hcmus.edu.vn',
    );
    rerender(view(true));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lượt làm bị khoá hay có xung đột: đóng ảnh để thấy thông báo, mở lại vẫn được, không giành focus', () => {
    const view = (session: string) => (
      <QuestionImageSurroundings value={{ session }}>
        <QuestionPicture image={image()} title="Ảnh câu 3" />
        {session === 'conflict' && (
          <button ref={(element) => element?.focus()}>Tải lại bài</button>
        )}
      </QuestionImageSurroundings>
    );
    const { rerender } = render(view('open'));
    open();
    rerender(view('conflict'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Tải lại bài' })).toHaveFocus();
    open();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
