import { render, screen } from '@testing-library/react';
import { useLocale } from '@classail/web-core/i18n';
import { QuizRatingBadge, RateQuiz } from './QuizRating';

jest.mock('@classail/web-core/api', () => ({
  api: jest.fn(),
  errorMessage: (_e: unknown, fallback: string) => fallback,
}));

describe('chấm sao bằng tiếng Anh: số ít và số nhiều', () => {
  beforeEach(() => useLocale.setState({ locale: 'en' }));
  afterEach(() => useLocale.setState({ locale: 'vi' }));

  it('nút sao đọc "1 star", "2 stars"; dòng đã chấm và tổng lượt đúng số', () => {
    render(
      <RateQuiz
        quizId="quiz-1"
        initial={{ myRating: 1, ratingAverage: 4, ratingCount: 1 }}
        played={Promise.resolve()}
      />,
    );
    expect(screen.getByRole('radio', { name: '1 star' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '2 stars' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '5 stars' })).toBeInTheDocument();
    expect(
      screen.getByText(
        /You rated it 1 star\.\s+Average 4\.0 out of 5 · 1 rating$/,
      ),
    ).toBeInTheDocument();
  });

  it('huy hiệu sao trên thẻ quiz: "1 rating" và "3 ratings"', () => {
    const { rerender } = render(<QuizRatingBadge average={4.5} count={1} />);
    expect(
      screen.getByRole('img', { name: 'Rated 4.5 out of 5, 1 rating' }),
    ).toBeInTheDocument();
    rerender(<QuizRatingBadge average={4.5} count={3} />);
    expect(
      screen.getByRole('img', { name: 'Rated 4.5 out of 5, 3 ratings' }),
    ).toBeInTheDocument();
  });
});
