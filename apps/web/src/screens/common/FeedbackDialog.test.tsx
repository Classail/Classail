import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocale } from '@classail/web-core/i18n';
import { Toaster } from '@classail/ui';
import * as feedback from '../../lib/feedback';
import { FeedbackDialog } from './FeedbackDialog';

let phone = false;
jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => phone }));
jest.mock('../../lib/support', () => ({
  SUPPORT_EMAIL: 'hotro@classail.live',
  supportMailto: (s: string, b: string) =>
    `mailto:hotro@classail.live?subject=${encodeURIComponent(s)}&body=${encodeURIComponent(b)}`,
}));
jest.mock('../../lib/feedback', () => ({
  __esModule: true,
  ...jest.requireActual('../../lib/feedback'),
  sendFeedback: jest.fn(),
}));
const send = jest.mocked(feedback.sendFeedback);

const open = (opts?: Parameters<typeof feedback.openFeedback>[0]) => {
  render(
    <>
      <FeedbackDialog />
      <Toaster />
    </>,
  );
  act(() => feedback.openFeedback(opts));
};
const message = () =>
  screen.getByRole('textbox', { name: 'Chuyện gì đã xảy ra' });
const email = () => screen.getByRole('textbox', { name: /^Email/ });

beforeEach(() => {
  phone = false;
  process.env.NEXT_PUBLIC_SENTRY_DSN = 'https://abc@o1.ingest.sentry.io/1';
  window.history.pushState(null, '', '/quizzes/0d00-01?tab=x');
  send.mockReset();
  act(() => useLocale.setState({ locale: 'vi' }));
});
afterEach(() => {
  act(() => feedback.closeFeedback());
  delete process.env.NEXT_PUBLIC_SENTRY_DSN;
});

describe('Hộp Góp ý, báo lỗi', () => {
  it('ghi rõ phần gửi kèm; đường dẫn không có mã', () => {
    open();
    const dialog = screen.getByRole('dialog', { name: 'Góp ý, báo lỗi' });
    expect(dialog).toHaveTextContent('Trang: Soạn quiz (/quizzes/…)');
    expect(dialog).toHaveTextContent(
      'Không kèm tên, email tài khoản hay ảnh màn hình.',
    );
    expect(dialog).not.toHaveTextContent('0d00-01');
  });

  it('thiếu nội dung, email sai dạng: báo ở từng ô, không gửi; sửa ô này con trỏ không nhảy sang ô kia', async () => {
    open();
    await userEvent.type(email(), 'anh.tm@hcmus');
    await userEvent.click(screen.getByRole('button', { name: 'Gửi báo lỗi' }));
    expect(screen.getByText('Viết nội dung trước khi gửi.')).toBeVisible();
    expect(screen.getByText(/Email chưa đúng dạng/)).toBeVisible();
    expect(message()).toHaveFocus();
    await userEvent.keyboard('Trang trắng');
    expect(message()).toHaveValue('Trang trắng');
    expect(send).not.toHaveBeenCalled();
  });

  it('gửi được: đóng hộp, báo đã gửi', async () => {
    send.mockResolvedValue();
    open();
    await userEvent.type(message(), '  Trang trắng ');
    await userEvent.type(email(), 'anh.tm@hcmus.edu.vn');
    await userEvent.click(screen.getByRole('button', { name: 'Gửi báo lỗi' }));
    expect(
      await screen.findByText('Đã gửi báo lỗi. Cảm ơn bạn.'),
    ).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'bug',
        message: 'Trang trắng',
        email: 'anh.tm@hcmus.edu.vn',
        context: expect.objectContaining({ path: '/quizzes/…' }),
      }),
    );
  });

  it('gửi không được: giữ nội dung, có lối gửi qua email, gửi lại được', async () => {
    send.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce();
    open();
    await userEvent.type(message(), 'Trang trắng');
    await userEvent.click(screen.getByRole('button', { name: 'Gửi báo lỗi' }));
    expect(await screen.findByText('Chưa gửi được')).toBeVisible();
    expect(message()).toHaveValue('Trang trắng');
    const mail = screen.getByRole('link', { name: 'gửi qua email' });
    expect(decodeURIComponent(mail.getAttribute('href') ?? '')).toContain(
      'Trang trắng',
    );
    const retry = screen.getByRole('button', { name: 'Gửi lại' });
    expect(retry).toHaveFocus();
    await userEvent.click(retry);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('nội dung dài quá liên kết thư: chép vào bộ nhớ tạm, thư chừa chỗ dán', async () => {
    const user = userEvent.setup();
    send.mockRejectedValue(new Error('x'));
    open();
    const long = 'Trang trắng ở bước nộp. '.repeat(30).trim();
    await user.click(message());
    await user.paste(long);
    await user.click(screen.getByRole('button', { name: 'Gửi báo lỗi' }));
    const mail = await screen.findByRole('link', { name: 'gửi qua email' });
    const href = mail.getAttribute('href') ?? '';
    expect(href.length).toBeLessThanOrEqual(2000);
    expect(decodeURIComponent(href)).toContain('(Dán nội dung vào đây)');
    mail.addEventListener('click', (e) => e.preventDefault());
    await user.click(mail);
    expect(
      await screen.findByText('Đã chép nội dung. Dán vào email rồi gửi.'),
    ).toBeVisible();
    expect(await navigator.clipboard.readText()).toBe(long);
  });

  it('đang gửi thì không đóng được, không gửi hai lần', async () => {
    let finish: () => void = jest.fn();
    send.mockReturnValue(new Promise<void>((r) => (finish = r)));
    open();
    await userEvent.type(message(), 'Trang trắng');
    await userEvent.click(screen.getByRole('button', { name: 'Gửi báo lỗi' }));
    expect(screen.getByRole('button', { name: 'Đang gửi…' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => finish());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('mở từ nhóm bị ẩn: chọn sẵn Góp ý, ghi tên nhóm', () => {
    open({ kind: 'idea', group: 'CSC10001 · Ôn giữa kỳ' });
    expect(screen.getByRole('radio', { name: 'Góp ý' })).toBeChecked();
    expect(screen.getByText('Nhóm: CSC10001 · Ôn giữa kỳ')).toBeVisible();
  });

  it('điện thoại: đóng bằng nút X, không có nút Huỷ', () => {
    phone = true;
    open();
    expect(screen.queryByRole('button', { name: 'Huỷ' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Đóng' })).toBeVisible();
  });
});
