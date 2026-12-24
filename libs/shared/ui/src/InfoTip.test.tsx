import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocale } from '@classail/web-core/i18n';
import { InfoTip } from './InfoTip';

const setup = () =>
  render(
    <div data-live-theme="TET" data-testid="room">
      <InfoTip label="Tính điểm">Trả lời nhanh được nhiều điểm hơn.</InfoTip>
      <button type="button">Khác</button>
    </div>,
  );
const button = () =>
  screen.getByRole('button', { name: 'Giải thích: Tính điểm' });

describe('InfoTip', () => {
  beforeEach(() => act(() => useLocale.setState({ locale: 'vi' })));

  it('mở khi focus bằng bàn phím, nối aria-describedby, Esc đóng', async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.queryByRole('tooltip')).toBeNull();
    await user.tab();
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toBe('Trả lời nhanh được nhiều điểm hơn.');
    expect(button().getAttribute('aria-describedby')).toBe(tip.id);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });

  it('bấm để mở, bấm ra ngoài để đóng', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(button());
    expect(await screen.findByRole('tooltip')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Khác' }));
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });

  it('nằm trong khung chủ đề Phòng Live để theo đúng bộ màu', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(button());
    const tip = await screen.findByRole('tooltip');
    expect(screen.getByTestId('room').contains(tip)).toBe(true);
  });
});
