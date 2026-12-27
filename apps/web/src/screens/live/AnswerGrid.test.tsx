import { render } from '@testing-library/react';
import { AnswerGrid, questionLength } from './common';

const options = (texts: string[]) =>
  texts.map((text, index) => ({ key: String.fromCharCode(65 + index), text }));

describe('AnswerGrid: đáp án dài', () => {
  it('máy người chơi (không có fitMin): không co chữ, ô cao theo chữ', () => {
    const { container } = render(
      <AnswerGrid
        label="Các lựa chọn"
        options={options(['Hàng đợi', 'Ngăn xếp', 'Cây', 'x'.repeat(200)])}
      />,
    );
    expect(container.querySelectorAll('[data-fit]')).toHaveLength(0);
    expect(container.firstElementChild).not.toHaveAttribute('data-grid-fit');
  });

  it('màn chiếu (có fitMin): mọi ô đáp án được đánh dấu để co chữ chung một cỡ', () => {
    const { container } = render(
      <AnswerGrid
        label="Các lựa chọn"
        fitMin={20}
        options={options(['Hàng đợi', 'Ngăn xếp', 'Cây', 'Đồ thị'])}
      />,
    );
    expect(container.querySelectorAll('[data-fit]')).toHaveLength(4);
    expect(container.firstElementChild).toHaveAttribute(
      'data-grid-fit',
      'normal',
    );
  });

  it('màn chiếu: có đáp án trên 120 ký tự thì lưới cao hơn', () => {
    const { container } = render(
      <AnswerGrid
        label="Các lựa chọn"
        fitMin={20}
        options={options(['Hàng đợi', 'x'.repeat(121), 'Cây', 'Đồ thị'])}
      />,
    );
    expect(container.firstElementChild).toHaveAttribute(
      'data-grid-fit',
      'tall',
    );
  });

  it('màn chiếu: khảo sát năm, sáu lựa chọn (ba hàng) thì lưới cao hơn', () => {
    const { container } = render(
      <AnswerGrid
        label="Các lựa chọn"
        fitMin={20}
        options={options(['A', 'B', 'C', 'D', 'E'])}
      />,
    );
    expect(container.firstElementChild).toHaveAttribute(
      'data-grid-fit',
      'tall',
    );
  });
});

describe('AnswerGrid: thuộc tính cho CSS', () => {
  it('máy người chơi: có đáp án trên 120 ký tự thì đánh dấu để dùng chữ nhỏ hơn', () => {
    const { container, rerender } = render(
      <AnswerGrid
        label="Các lựa chọn"
        options={options(['Hàng đợi', 'x'.repeat(121)])}
      />,
    );
    expect(container.firstElementChild).toHaveAttribute('data-ans-len', 'long');
    rerender(
      <AnswerGrid
        label="Các lựa chọn"
        options={options(['Hàng đợi', 'x'.repeat(120)])}
      />,
    );
    expect(container.firstElementChild).not.toHaveAttribute('data-ans-len');
  });

  it('màn chiếu co chữ nên không dùng bậc chữ theo độ dài', () => {
    const { container } = render(
      <AnswerGrid
        label="Các lựa chọn"
        fitMin={20}
        options={options(['Hàng đợi', 'x'.repeat(121)])}
      />,
    );
    expect(container.firstElementChild).not.toHaveAttribute('data-ans-len');
  });

  it('có số người chọn (câu đã khoá) thì đánh dấu để chừa chỗ cho nhãn', () => {
    const { container, rerender } = render(
      <AnswerGrid label="Các lựa chọn" options={options(['A', 'B'])} />,
    );
    expect(container.firstElementChild).not.toHaveAttribute('data-counts');
    rerender(
      <AnswerGrid
        label="Các lựa chọn"
        options={options(['A', 'B'])}
        counts={[3, 9]}
      />,
    );
    expect(container.firstElementChild).toHaveAttribute('data-counts');
  });
});

describe('questionLength', () => {
  it('chia câu hỏi theo độ dài: thường, dài (trên 160), rất dài (trên 320)', () => {
    expect(questionLength('x'.repeat(160))).toBeUndefined();
    expect(questionLength('x'.repeat(161))).toBe('long');
    expect(questionLength('x'.repeat(320))).toBe('long');
    expect(questionLength('x'.repeat(321))).toBe('xlong');
  });
});
