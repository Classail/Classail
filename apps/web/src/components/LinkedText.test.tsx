import { render, screen } from '@testing-library/react';
import { LinkedText } from './LinkedText';

const linksOf = (text: string) => {
  const { container } = render(<LinkedText text={text} />);
  expect(container.textContent).toBe(text);
  return screen
    .queryAllByRole('link')
    .map((a) => [a.textContent, a.getAttribute('href')]);
};

/** RB-147: chỉ địa chỉ web thành liên kết, chữ còn lại giữ nguyên. */
describe('LinkedText', () => {
  it('đổi địa chỉ web thành liên kết, bỏ dấu câu ở cuối', () => {
    expect(
      linksOf('Bài ở https://courses.fit.hcmus.edu.vn, xem www.hcmus.edu.vn.'),
    ).toEqual([
      ['https://courses.fit.hcmus.edu.vn', 'https://courses.fit.hcmus.edu.vn'],
      ['www.hcmus.edu.vn', 'https://www.hcmus.edu.vn'],
    ]);
  });

  it('giữ ngoặc thuộc địa chỉ, bỏ ngoặc bao ngoài', () => {
    expect(
      linksOf('(https://hcmus.edu.vn/a_(b)) và (https://hcmus.edu.vn/c)'),
    ).toEqual([
      ['https://hcmus.edu.vn/a_(b)', 'https://hcmus.edu.vn/a_(b)'],
      ['https://hcmus.edu.vn/c', 'https://hcmus.edu.vn/c'],
    ]);
  });

  it('không tạo liên kết từ javascript:, HTML hay địa chỉ hỏng', () => {
    expect(
      linksOf('javascript:alert(1) <b>đậm</b> http:// www. hcmus.edu.vn'),
    ).toEqual([]);
  });
});
