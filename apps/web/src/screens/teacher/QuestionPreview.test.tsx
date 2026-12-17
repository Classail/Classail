import { fireEvent, render, screen, within } from '@testing-library/react';
import type { AnyQuestionInput } from '@classail/contracts';
import { QuestionPreview } from './QuestionPreview';

const ordering: AnyQuestionInput = {
  type: 'ORDERING',
  text: 'CSC10004: sắp xếp các bước của thuật toán',
  items: ['Khởi tạo', 'Duyệt', 'Kết thúc'],
};

/** Chữ của từng mục theo thứ tự đang hiện. */
const shown = () =>
  screen
    .getAllByRole('listitem')
    .map((li) =>
      ordering.type === 'ORDERING'
        ? ordering.items.find((item) => li.textContent?.includes(item))
        : undefined,
    );

describe('Xem trước câu Sắp xếp', () => {
  it('mỗi mục có đủ nút Lên và Xuống như màn chơi thật', () => {
    render(<QuestionPreview question={ordering} />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);
    for (const item of items) {
      expect(within(item).getByRole('button', { name: /lên/i })).toBeVisible();
      expect(
        within(item).getByRole('button', { name: /xuống/i }),
      ).toBeVisible();
    }
    expect(
      within(items[0]).getByRole('button', { name: /lên/i }),
    ).toBeDisabled();
    expect(
      within(items[2]).getByRole('button', { name: /xuống/i }),
    ).toBeDisabled();
  });

  it('bấm Xuống đổi chỗ mục với mục ngay sau', () => {
    render(<QuestionPreview question={ordering} />);
    const [a, b, c] = shown();
    fireEvent.click(
      within(screen.getAllByRole('listitem')[0]).getByRole('button', {
        name: /xuống/i,
      }),
    );
    expect(shown()).toEqual([b, a, c]);
  });
});
