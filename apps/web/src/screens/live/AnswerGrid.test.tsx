import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import type { AnyQuestionForPlayer, QuestionImage } from '@classail/contracts';
import {
  AnswerGrid,
  LiveAnswerEditor,
  QuestionTop,
  questionLength,
} from './common';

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

describe('câu dài có ảnh', () => {
  const image = {
    url: 'http://img.test/cay.png?sig=1',
    urlExpiresAt: '2999-01-01T00:00:00.000Z',
    width: 400,
    height: 220,
    alt: 'Cây AVL',
  } as QuestionImage;
  const question = {
    index: 0,
    type: 'SINGLE_CHOICE',
    text: 'x'.repeat(200),
    options: ['Nút 30', 'Nút 20', 'Nút 10', 'Vẫn cân bằng'],
    image,
  } as AnyQuestionForPlayer;

  it('máy người chơi: khối câu hỏi giữ bậc chữ theo độ dài khi có ảnh', () => {
    const { container } = render(
      <QuestionTop question={question}>
        <h2>Câu hỏi</h2>
      </QuestionTop>,
    );
    expect(container.firstElementChild).toHaveAttribute('data-len', 'long');
    expect(container.querySelector('[data-fit-box]')).toBeNull();
  });

  it('màn chiếu: hộp để co chữ là khối chữ, không phải cả khối kèm ảnh', () => {
    const { container } = render(
      <QuestionTop question={question} fitRef={createRef()}>
        <h2>Câu hỏi</h2>
      </QuestionTop>,
    );
    const box = container.querySelector('[data-fit-box]');
    expect(box).not.toBe(container.firstElementChild);
    expect(box).toContainElement(screen.getByRole('heading'));
    expect(box?.querySelector('button')).toBeNull();
    expect(container.firstElementChild).not.toHaveAttribute('data-len');
  });

  it('màn chiếu: chữ dưới ảnh của lựa chọn không co, chỉ cuộn khi tràn', () => {
    const { container, rerender } = render(
      <AnswerGrid
        label="Các lựa chọn"
        fitMin={20}
        options={[{ key: 'A', text: 'x'.repeat(200), image }]}
      />,
    );
    expect(container.querySelectorAll('[data-fit-scroll]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-fit]')).toHaveLength(0);
    rerender(
      <AnswerGrid
        label="Các lựa chọn"
        options={[{ key: 'A', text: 'x'.repeat(200), image }]}
      />,
    );
    expect(container.querySelectorAll('[data-fit-scroll]')).toHaveLength(0);
  });

  it('màn chiếu: số người chọn hiện ra làm ô hẹp lại thì đo lại chữ dưới ảnh', () => {
    // jsdom không có bố cục: chữ cao 100px trong khung 100px, thêm một dòng 26px khi ô chừa lề cho số người chọn.
    const height = jest
      .spyOn(HTMLElement.prototype, 'clientHeight', 'get')
      .mockReturnValue(100);
    const content = jest
      .spyOn(HTMLElement.prototype, 'scrollHeight', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return this.closest('[data-counts]') ? 126 : 100;
      });
    try {
      const grid = (counts?: number[]) => (
        <AnswerGrid
          label="Các lựa chọn"
          fitMin={20}
          counts={counts}
          options={[{ key: 'A', text: 'Cây sau khi xoay trái', image }]}
        />
      );
      const { container, rerender } = render(grid());
      const caption = container.querySelector('[data-fit-scroll]');
      expect(caption).not.toHaveAttribute('data-fit-overflow');
      rerender(grid([3]));
      expect(caption).toHaveAttribute('data-fit-overflow');
    } finally {
      height.mockRestore();
      content.mockRestore();
    }
  });

  it('hàng số câu và đồng hồ chỉ hiện một lần, đứng ngoài vùng cuộn', () => {
    render(
      <LiveAnswerEditor
        question={question}
        initial={[]}
        locked={false}
        busy={false}
        compact
        onSubmit={jest.fn()}
        before={<span>Câu 1 / 10</span>}
        heading={<h2>Câu hỏi</h2>}
      />,
    );
    expect(screen.getByRole('main')).not.toContainElement(
      screen.getByText('Câu 1 / 10'),
    );
  });
});
