import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { LIVE_THEMES, LIVE_THEMES_RELEASED } from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { bLiveTheme } from '@/lib/i18n/messages/b-live-theme';
import { StageFrame } from '@/screens/live/common';
import { LiveBackdrop, ThemePicker, supportedLiveTheme } from '.';
import { LIVE_THEME_GROUPS, LIVE_THEME_ICONS } from './themes';

const tokens = readFileSync(
  join(process.cwd(), '../../libs/shared/ui/src/styles/tokens.css'),
  'utf8',
);

describe('chủ đề đã phát hành có đủ giao diện (BR-45)', () => {
  it.each(LIVE_THEMES_RELEASED)('%s có icon, màu, tên và nhóm', (theme) => {
    expect(LIVE_THEME_ICONS[theme]).toHaveLength(6);
    if (theme !== 'DEEP_SEA')
      expect(tokens).toContain(`.theme-stage[data-live-theme='${theme}'] {`);
    expect(tr(bLiveTheme, `name.${theme}`)).not.toContain('name.');
  });

  it('mỗi mã nằm trong đúng một nhóm của hộp chọn', () => {
    expect(LIVE_THEME_GROUPS.flatMap((group) => group.themes).sort()).toEqual(
      [...LIVE_THEMES].sort(),
    );
  });

  it('mã web chưa có giao diện thì dùng Biển đêm', () => {
    expect(supportedLiveTheme('TET')).toBe('TET');
    expect(supportedLiveTheme('CHU_DE_MOI' as never)).toBe('DEEP_SEA');
    expect(supportedLiveTheme(undefined as never)).toBe('DEEP_SEA');
  });
});

describe('LiveBackdrop', () => {
  it('ẩn với trình đọc màn hình, đủ 12 icon mỗi ô', () => {
    const { container } = render(<LiveBackdrop theme="TET" />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelectorAll('pattern > g')).toHaveLength(12);
    const id = container.querySelector('pattern')?.id;
    expect(container.querySelector('rect[fill^="url"]')).toHaveAttribute(
      'fill',
      `url(#${id})`,
    );
  });
});

describe('StageFrame', () => {
  it('có chủ đề thì mang mã chủ đề và lớp icon; Tự chơi thì giữ Sân khấu trơn', () => {
    const { container, rerender } = render(
      <StageFrame compact liveTheme="TET">
        câu hỏi
      </StageFrame>,
    );
    expect(container.firstElementChild).toHaveAttribute(
      'data-live-theme',
      'TET',
    );
    expect(container.querySelector('pattern')).not.toBeNull();
    rerender(<StageFrame compact>câu hỏi</StageFrame>);
    expect(container.firstElementChild).not.toHaveAttribute('data-live-theme');
    expect(container.querySelector('pattern')).toBeNull();
  });
});

describe('ThemePicker (RB-132, RB-139)', () => {
  const draw = (patch: Partial<Parameters<typeof ThemePicker>[0]> = {}) => {
    const onChoose = jest.fn();
    render(
      <ThemePicker
        choice="AUTO"
        theme="WINTER"
        disabled={false}
        onChoose={onChoose}
        {...patch}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Chủ đề: / }));
    return { onChoose, dialog: screen.getByRole('dialog', { name: 'Chủ đề' }) };
  };

  it('mặc định chọn Tự động theo ngày và nói hôm nay là chủ đề nào', () => {
    const { dialog } = draw();
    const auto = within(dialog).getByRole('radio', {
      name: /Tự động theo ngày/,
    });
    expect(auto).toBeChecked();
    expect(within(dialog).getByText(/Hôm nay là Đông/)).toBeInTheDocument();
  });

  it('chỉ liệt kê chủ đề đã phát hành; bấm là báo mã được chọn', () => {
    const { onChoose, dialog } = draw();
    expect(within(dialog).getAllByRole('radio')).toHaveLength(
      LIVE_THEMES_RELEASED.length + 1,
    );
    fireEvent.click(
      within(dialog).getByRole('radio', { name: 'Tết Nguyên đán' }),
    );
    expect(onChoose).toHaveBeenCalledWith('TET');
  });

  it('đang chọn chủ đề cụ thể thì đổi về Tự động được', () => {
    const { onChoose, dialog } = draw({ choice: 'TET', theme: 'TET' });
    expect(
      within(dialog).getByRole('radio', { name: 'Tết Nguyên đán' }),
    ).toBeChecked();
    fireEvent.click(
      within(dialog).getByRole('radio', { name: /Tự động theo ngày/ }),
    );
    expect(onChoose).toHaveBeenCalledWith('AUTO');
  });

  it('đang lưu hoặc mất kết nối thì khoá các ô chọn', () => {
    const { dialog } = draw({ disabled: true });
    for (const radio of within(dialog).getAllByRole('radio'))
      expect(radio).toBeDisabled();
  });
});
