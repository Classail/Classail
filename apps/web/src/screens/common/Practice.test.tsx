import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type {
  PracticeAnswerResponse,
  PublicQuizDetail,
} from '@aquora/contracts';
import { api } from '@aquora/web-core/api';
import { PracticePage } from './Practice';

// SCRUM-283: trang tự chơi với câu khác Một đáp án (Đúng/Sai, thăm dò, sắp xếp).

jest.mock('@aquora/web-core/router', () => ({
  useParams: () => ({ quizId: 'quiz-1' }),
  useNavigate: () => jest.fn(),
}));
jest.mock('@aquora/web-core/session', () => {
  const actual = jest.requireActual('@aquora/web-core/session');
  return {
    ...actual,
    useMe: () => null,
    useSession: (pick: (s: unknown) => unknown) =>
      pick({ mode: 'learner', setMode: jest.fn() }),
  };
});
jest.mock('../../shells', () => ({
  PublicShell: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
jest.mock('./ReportQuiz', () => ({ ReportQuizButton: () => null }));
jest.mock('./QuizRating', () => ({ RateQuiz: () => null }));
jest.mock('@aquora/web-core/api', () => ({
  api: jest.fn(),
  errorMessage: (_e: unknown, fallback: string) => fallback,
  isApiError: () => false,
}));

const quiz: PublicQuizDetail = {
  id: 'quiz-1',
  title: 'Cấu trúc dữ liệu CSC10004',
  description: '',
  authorName: 'Nguyễn Thu Hà',
  questionCount: 3,
  plays: 0,
  updatedAt: '2026-12-05T00:00:00.000Z',
  coverImageUrl: null,
  coverImageUrlExpiresAt: null,
  ratingAverage: null,
  ratingCount: 0,
  myRating: null,
  questions: [
    { index: 0, type: 'TRUE_FALSE', text: 'Cây AVL luôn cân bằng hoàn hảo.' },
    {
      index: 1,
      type: 'POLL',
      text: 'Bạn thấy chương này thế nào?',
      options: ['Dễ', 'Vừa', 'Khó'],
    },
    {
      index: 2,
      type: 'ORDERING',
      text: 'Sắp xếp các bước dịch chương trình C.',
      items: ['Liên kết', 'Tiền xử lý', 'Biên dịch'],
    },
  ],
};

const mockedApi = api as jest.MockedFunction<typeof api>;

const answer = (patch: Partial<PracticeAnswerResponse>) =>
  ({
    correct: false,
    grade: 'WRONG',
    correctIndex: null,
    correctAnswer: null,
    explanation: null,
    ...patch,
  }) satisfies PracticeAnswerResponse;

beforeEach(() => {
  mockedApi.mockReset();
  mockedApi.mockImplementation(async (path: string) => {
    if (path === '/public-quizzes/quiz-1') return quiz;
    throw new Error(`Không mong gọi ${path}`);
  });
});

it('câu Đúng/Sai hiện hai lựa chọn và gửi choice; câu thăm dò ghi nhận không chấm; câu sắp xếp không lộ thành lựa chọn', async () => {
  render(<PracticePage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Bắt đầu' }));

  // Câu 1: Đúng/Sai.
  mockedApi.mockResolvedValueOnce(
    answer({
      correct: true,
      grade: 'CORRECT',
      correctIndex: 1,
      correctAnswer: { choice: 1 },
    }),
  );
  fireEvent.click(screen.getByRole('button', { name: /Sai/ }));
  expect(await screen.findByText('Chính xác!')).toBeInTheDocument();
  expect(mockedApi).toHaveBeenLastCalledWith(
    '/public-quizzes/quiz-1/practice-answers',
    { method: 'POST', body: { questionIndex: 0, choice: 1 } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp' }));

  // Câu 2: thăm dò, máy chủ trả UNGRADED, vẫn qua câu được.
  mockedApi.mockResolvedValueOnce(answer({ grade: 'UNGRADED' }));
  fireEvent.click(await screen.findByRole('button', { name: /Khó/ }));
  expect(
    await screen.findByText('Đã ghi nhận. Câu thăm dò không có đáp án đúng.'),
  ).toBeInTheDocument();
  const next = screen.getByRole('button', { name: 'Câu tiếp' });
  await waitFor(() => expect(next).toBeEnabled());
  fireEvent.click(next);

  // Câu 3: sắp xếp chưa có ô trả lời: không vẽ các mục thành lựa chọn, cho bỏ qua.
  expect(
    await screen.findByText(/Dạng câu này chưa chơi được/),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: /Liên kết/ }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Xem kết quả' })).toBeEnabled();
});
