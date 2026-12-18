import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type {
  PracticeAnswerResponse,
  PublicQuizDetail,
} from '@classail/contracts';
import { api } from '@classail/web-core/api';
import { PracticePage } from './Practice';

// Trang tự chơi quiz công khai (BR-GST-06, RB-02a..h, RB-17a, RB-45, AC-18): đủ cả 8 dạng câu hỏi.

jest.mock('@classail/web-core/router', () => ({
  useParams: () => ({ quizId: 'quiz-1' }),
  useNavigate: () => jest.fn(),
  Link: ({
    to,
    children,
    ...props
  }: {
    to: string;
    children: ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
jest.mock('@classail/web-core/session', () => {
  const actual = jest.requireActual('@classail/web-core/session');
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
let mobile = false;
jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => mobile }));
jest.mock('./ReportQuiz', () => ({ ReportQuizButton: () => null }));
jest.mock('./QuizRating', () => ({ RateQuiz: () => null }));
jest.mock('@classail/web-core/api', () => ({
  api: jest.fn(),
  errorMessage: (_e: unknown, fallback: string) => fallback,
  isApiError: () => false,
}));

const baseQuiz = (
  questions: PublicQuizDetail['questions'],
): PublicQuizDetail => ({
  id: 'quiz-1',
  title: 'CSC10004 ôn tập dạng câu',
  description: '',
  authorName: 'Nguyễn Thu Hà',
  questionCount: questions.length,
  plays: 0,
  updatedAt: '2026-12-05T00:00:00.000Z',
  coverImageUrl: null,
  coverImageUrlExpiresAt: null,
  ratingAverage: null,
  ratingCount: 0,
  myRating: null,
  questions,
});

const allTypesQuiz = baseQuiz([
  {
    index: 0,
    text: 'Hệ số cân bằng của nút trong cây AVL là gì?',
    options: [
      'Chiều cao cây con trái trừ phải',
      'Số lá của cây',
      'Độ sâu của nút',
      'Số nút của cây',
    ],
  },
  {
    index: 1,
    type: 'MULTIPLE_CHOICE',
    text: 'Cấu trúc nào có độ phức tạp tìm kiếm O(log n) trung bình?',
    options: ['Cây AVL', 'Danh sách liên kết', 'Mảng chưa sắp', 'Cây đỏ-đen'],
  },
  {
    index: 2,
    type: 'TRUE_FALSE',
    text: 'Cây AVL luôn cân bằng hoàn hảo.',
  },
  {
    index: 3,
    type: 'FILL_IN',
    text: 'Hệ số tải tối đa 50% viết dạng thập phân là bao nhiêu?',
    numeric: true,
  },
  {
    index: 4,
    type: 'ORDERING',
    text: 'Sắp xếp các bước dịch chương trình C.',
    items: ['Liên kết', 'Tiền xử lý', 'Biên dịch'],
  },
  {
    index: 5,
    type: 'MATCHING',
    text: 'Ghép giao thức với tầng OSI tương ứng.',
    left: ['TCP', 'IP', 'MAC'],
    right: ['Tầng mạng', 'Tầng liên kết', 'Tầng giao vận'],
  },
  {
    index: 6,
    type: 'POLL',
    text: 'Bạn thấy chương này thế nào?',
    options: ['Dễ', 'Vừa', 'Khó'],
  },
  {
    index: 7,
    type: 'OPEN_ENDED',
    text: 'Nêu một ưu điểm của cây AVL.',
    maxLength: 500,
  },
]);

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

function mockQuiz(quiz: PublicQuizDetail) {
  mockedApi.mockReset();
  mockedApi.mockImplementation(async (path: string) => {
    if (path === '/public-quizzes/quiz-1') return quiz;
    if (path === '/public-quizzes/quiz-1/plays') return undefined;
    throw new Error(`Không mong gọi ${path}`);
  });
}

it('chơi trọn vẹn quiz đủ 8 dạng câu, gửi response theo AnswerValue và tính điểm trên 6 câu chấm điểm (RB-02a..h, RB-17a, AC-18)', async () => {
  mockQuiz(allTypesQuiz);
  render(<PracticePage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Bắt đầu' }));

  // 1. SINGLE_CHOICE (sai + có giải thích)
  mockedApi.mockResolvedValueOnce(
    answer({
      correct: false,
      grade: 'WRONG',
      correctIndex: 0,
      correctAnswer: { choice: 0 },
      explanation: 'Hệ số cân bằng = h(trái) - h(phải).',
    }),
  );
  fireEvent.click(screen.getByRole('button', { name: /Số lá của cây/ }));
  expect(
    await screen.findByText(
      'Chưa đúng. Đáp án đúng: A. Chiều cao cây con trái trừ phải',
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText('Hệ số cân bằng = h(trái) - h(phải).'),
  ).toBeInTheDocument();
  expect(mockedApi).toHaveBeenLastCalledWith(
    '/public-quizzes/quiz-1/practice-answers',
    { method: 'POST', body: { questionIndex: 0, response: { choice: 1 } } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp' }));

  // 2. MULTIPLE_CHOICE (chọn A & C, đáp án đúng là A & D)
  const submitMulti = await screen.findByRole('button', {
    name: 'Kiểm tra đáp án',
  });
  expect(submitMulti).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /Cây AVL/ }));
  fireEvent.click(screen.getByRole('button', { name: /Mảng chưa sắp/ }));
  expect(submitMulti).toBeEnabled();

  mockedApi.mockResolvedValueOnce(
    answer({
      correct: false,
      grade: 'WRONG',
      correctAnswer: { choices: [0, 3] },
    }),
  );
  fireEvent.click(submitMulti);
  expect(
    await screen.findByText(
      'Chưa đúng. Đáp án đúng: A. Cây AVL; D. Cây đỏ-đen',
    ),
  ).toBeInTheDocument();
  expect(mockedApi).toHaveBeenLastCalledWith(
    '/public-quizzes/quiz-1/practice-answers',
    {
      method: 'POST',
      body: { questionIndex: 1, response: { choices: [0, 2] } },
    },
  );
  expect(screen.getByRole('button', { name: /Cây AVL/ })).toHaveClass(
    'choice-correct',
  );
  expect(screen.getByRole('button', { name: /Cây đỏ-đen/ })).toHaveClass(
    'choice-correct',
  );
  expect(screen.getByRole('button', { name: /Mảng chưa sắp/ })).toHaveClass(
    'choice-wrong',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp' }));

  // 3. TRUE_FALSE (đúng)
  mockedApi.mockResolvedValueOnce(
    answer({
      correct: true,
      grade: 'CORRECT',
      correctIndex: 1,
      correctAnswer: { choice: 1 },
    }),
  );
  fireEvent.click(await screen.findByRole('button', { name: /Sai/ }));
  expect(await screen.findByText('Chính xác!')).toBeInTheDocument();
  expect(mockedApi).toHaveBeenLastCalledWith(
    '/public-quizzes/quiz-1/practice-answers',
    { method: 'POST', body: { questionIndex: 2, response: { choice: 1 } } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp' }));

  // 4. FILL_IN (numeric -> inputMode="decimal", chặn chuỗi chỉ có khoảng trắng)
  const fillInput = await screen.findByLabelText('Câu trả lời của bạn');
  expect(fillInput).toHaveAttribute('inputmode', 'decimal');
  const submitFill = screen.getByRole('button', { name: 'Kiểm tra đáp án' });
  expect(submitFill).toBeDisabled();
  fireEvent.change(fillInput, { target: { value: '   ' } });
  expect(submitFill).toBeDisabled();
  fireEvent.change(fillInput, { target: { value: '0,5' } });
  expect(submitFill).toBeEnabled();

  mockedApi.mockResolvedValueOnce(
    answer({
      correct: true,
      grade: 'CORRECT',
      correctAnswer: { acceptedAnswers: ['0.5'] },
    }),
  );
  fireEvent.click(submitFill);
  expect(await screen.findByText('Chính xác!')).toBeInTheDocument();
  expect(mockedApi).toHaveBeenLastCalledWith(
    '/public-quizzes/quiz-1/practice-answers',
    { method: 'POST', body: { questionIndex: 3, response: { text: '0,5' } } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp' }));

  // 5. ORDERING (đổi thứ tự bằng OrderingList -> [1, 2, 0])
  fireEvent.click(
    await screen.findByRole('button', { name: 'Đưa Tiền xử lý lên' }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Đưa Biên dịch lên' }));
  mockedApi.mockResolvedValueOnce(
    answer({
      correct: true,
      grade: 'CORRECT',
      correctAnswer: { order: [1, 2, 0] },
    }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra đáp án' }));
  expect(await screen.findByText('Chính xác!')).toBeInTheDocument();
  expect(mockedApi).toHaveBeenLastCalledWith(
    '/public-quizzes/quiz-1/practice-answers',
    {
      method: 'POST',
      body: { questionIndex: 4, response: { order: [1, 2, 0] } },
    },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp' }));

  // 6. MATCHING (phải ghép đủ 3 cặp; chọn vế phải dòng 1 thì dòng 2 bị khoá lựa chọn đó)
  const submitMatch = await screen.findByRole('button', {
    name: 'Kiểm tra đáp án',
  });
  expect(submitMatch).toBeDisabled();
  const tcpSelect = screen.getByLabelText('TCP');
  const ipSelect = screen.getByLabelText('IP');
  const macSelect = screen.getByLabelText('MAC');
  fireEvent.change(tcpSelect, { target: { value: '2' } });
  expect(ipSelect.querySelector('option[value="2"]')).toBeDisabled();
  expect(submitMatch).toBeDisabled();
  fireEvent.change(ipSelect, { target: { value: '0' } });
  fireEvent.change(macSelect, { target: { value: '1' } });
  expect(submitMatch).toBeEnabled();

  mockedApi.mockResolvedValueOnce(
    answer({
      correct: true,
      grade: 'CORRECT',
      correctAnswer: { matches: [2, 0, 1] },
    }),
  );
  fireEvent.click(submitMatch);
  expect(await screen.findByText('Chính xác!')).toBeInTheDocument();
  expect(mockedApi).toHaveBeenLastCalledWith(
    '/public-quizzes/quiz-1/practice-answers',
    {
      method: 'POST',
      body: { questionIndex: 5, response: { matches: [2, 0, 1] } },
    },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp' }));

  // 7. POLL (không chấm)
  mockedApi.mockResolvedValueOnce(answer({ grade: 'UNGRADED' }));
  fireEvent.click(await screen.findByRole('button', { name: /Khó/ }));
  expect(
    await screen.findByText('Đã ghi nhận. Câu thăm dò không có đáp án đúng.'),
  ).toBeInTheDocument();
  expect(mockedApi).toHaveBeenLastCalledWith(
    '/public-quizzes/quiz-1/practice-answers',
    { method: 'POST', body: { questionIndex: 6, response: { choice: 2 } } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp' }));

  // 8. OPEN_ENDED (không chấm, có đếm ký tự và giải thích mẫu nếu có)
  const openInput = await screen.findByLabelText('Câu trả lời của bạn');
  expect(screen.getByText('0/500 ký tự')).toBeInTheDocument();
  const submitOpen = screen.getByRole('button', { name: 'Gửi câu trả lời' });
  expect(submitOpen).toBeDisabled();
  fireEvent.change(openInput, {
    target: { value: 'Tìm kiếm luôn đạt O(log n).' },
  });
  expect(screen.getByText('27/500 ký tự')).toBeInTheDocument();
  expect(submitOpen).toBeEnabled();

  mockedApi.mockResolvedValueOnce(
    answer({
      grade: 'UNGRADED',
      explanation: 'Gợi ý: chiều cao cây luôn cân bằng.',
    }),
  );
  fireEvent.click(submitOpen);
  expect(
    await screen.findByText(
      'Đã ghi nhận. Câu trả lời mở không có đáp án đúng.',
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText('Gợi ý: chiều cao cây luôn cân bằng.'),
  ).toBeInTheDocument();
  expect(mockedApi).toHaveBeenLastCalledWith(
    '/public-quizzes/quiz-1/practice-answers',
    {
      method: 'POST',
      body: {
        questionIndex: 7,
        response: { text: 'Tìm kiếm luôn đạt O(log n).' },
      },
    },
  );

  // Màn kết quả: 4/6 câu chấm điểm đúng (SINGLE_CHOICE, MULTIPLE_CHOICE sai; TRUE_FALSE, FILL_IN, ORDERING, MATCHING đúng; POLL & OPEN_ENDED không tính)
  fireEvent.click(screen.getByRole('button', { name: 'Xem kết quả' }));
  expect(await screen.findByText('Xong rồi!')).toBeInTheDocument();
  expect(screen.getByText('4/6')).toBeInTheDocument();
  expect(screen.getByText('400')).toBeInTheDocument();
  expect(screen.getByText('66.67%')).toBeInTheDocument();
  await waitFor(() =>
    expect(mockedApi).toHaveBeenCalledWith('/public-quizzes/quiz-1/plays', {
      method: 'POST',
    }),
  );

  // Chơi lại đặt sạch trạng thái về câu 1
  fireEvent.click(screen.getByRole('button', { name: 'Chơi lại' }));
  expect(
    await screen.findByText(/Câu 1\/8 · CSC10004 ôn tập dạng câu/),
  ).toBeInTheDocument();
});

it('hiện đúng đáp án dạng chữ cho FILL_IN, ORDERING, MATCHING, TRUE_FALSE khi sai và không rò rỉ nháp giữa 2 câu cùng dạng', async () => {
  mockQuiz(
    baseQuiz([
      { index: 0, type: 'FILL_IN', text: 'Thủ đô Việt Nam?', numeric: false },
      {
        index: 1,
        type: 'FILL_IN',
        text: 'Ngôn ngữ lập trình môn CSC10002?',
        numeric: false,
      },
      {
        index: 2,
        type: 'ORDERING',
        text: 'Xếp thứ tự dịch C.',
        items: ['Liên kết', 'Tiền xử lý', 'Biên dịch'],
      },
      {
        index: 3,
        type: 'MATCHING',
        text: 'Ghép cặp.',
        left: ['TCP', 'IP'],
        right: ['Tầng mạng', 'Tầng giao vận'],
      },
      { index: 4, type: 'TRUE_FALSE', text: 'HTTP thuộc tầng mạng.' },
    ]),
  );
  render(<PracticePage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Bắt đầu' }));

  // Câu 1 FILL_IN sai -> hiện acceptedAnswers
  const fill1 = await screen.findByLabelText('Câu trả lời của bạn');
  fireEvent.change(fill1, { target: { value: 'Đà Nẵng' } });
  mockedApi.mockResolvedValueOnce(
    answer({
      correct: false,
      grade: 'WRONG',
      correctAnswer: { acceptedAnswers: ['Hà Nội', 'Ha Noi'] },
    }),
  );
  fireEvent.submit(fill1.closest('form')!);
  expect(
    await screen.findByText('Chưa đúng. Đáp án đúng: Hà Nội / Ha Noi'),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp' }));

  // Câu 2 FILL_IN liền sau: ô nhập phải trống, không dính "Đà Nẵng"
  const fill2 = await screen.findByLabelText('Câu trả lời của bạn');
  expect(fill2).toHaveValue('');
  fireEvent.change(fill2, { target: { value: 'C++' } });
  mockedApi.mockResolvedValueOnce(
    answer({
      correct: true,
      grade: 'CORRECT',
      correctAnswer: { acceptedAnswers: ['C++'] },
    }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra đáp án' }));
  expect(await screen.findByText('Chính xác!')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp' }));

  // Câu 3 ORDERING sai -> hiện thứ tự nối bằng →
  mockedApi.mockResolvedValueOnce(
    answer({
      correct: false,
      grade: 'WRONG',
      correctAnswer: { order: [1, 2, 0] },
    }),
  );
  fireEvent.click(
    await screen.findByRole('button', { name: 'Kiểm tra đáp án' }),
  );
  expect(
    await screen.findByText(
      'Chưa đúng. Đáp án đúng: Tiền xử lý → Biên dịch → Liên kết',
    ),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp' }));

  // Câu 4 MATCHING sai -> hiện cặp trái – phải
  fireEvent.change(await screen.findByLabelText('TCP'), {
    target: { value: '0' },
  });
  fireEvent.change(screen.getByLabelText('IP'), { target: { value: '1' } });
  mockedApi.mockResolvedValueOnce(
    answer({
      correct: false,
      grade: 'WRONG',
      correctAnswer: { matches: [1, 0] },
    }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra đáp án' }));
  expect(
    await screen.findByText(
      'Chưa đúng. Đáp án đúng: TCP – Tầng giao vận; IP – Tầng mạng',
    ),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp' }));

  // Câu 5 TRUE_FALSE sai -> hiện "Sai", không phải chữ "B"
  mockedApi.mockResolvedValueOnce(
    answer({
      correct: false,
      grade: 'WRONG',
      correctIndex: 1,
      correctAnswer: { choice: 1 },
    }),
  );
  fireEvent.click(await screen.findByRole('button', { name: /Đúng/ }));
  expect(
    await screen.findByText('Chưa đúng. Đáp án đúng: Sai'),
  ).toBeInTheDocument();
});

it('khi gửi câu trả lời nhiều bước bị lỗi mạng thì giữ nguyên nội dung đã nhập để thử lại', async () => {
  mockQuiz(
    baseQuiz([
      {
        index: 0,
        type: 'OPEN_ENDED',
        text: 'Trình bày cách cân bằng cây AVL.',
        maxLength: 500,
      },
    ]),
  );
  render(<PracticePage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Bắt đầu' }));

  const area = await screen.findByLabelText('Câu trả lời của bạn');
  fireEvent.change(area, {
    target: { value: 'Dùng phép xoay đơn và xoay kép.' },
  });
  const submit = screen.getByRole('button', { name: 'Gửi câu trả lời' });

  mockedApi.mockRejectedValueOnce(new Error('Network error'));
  fireEvent.click(submit);

  await waitFor(() => expect(submit).toBeEnabled());
  expect(area).toHaveValue('Dùng phép xoay đơn và xoay kép.');

  mockedApi.mockResolvedValueOnce(answer({ grade: 'UNGRADED' }));
  fireEvent.click(submit);
  expect(
    await screen.findByText(
      'Đã ghi nhận. Câu trả lời mở không có đáp án đúng.',
    ),
  ).toBeInTheDocument();
});

it('điện thoại: nút Bắt đầu nằm ngoài thẻ, câu hỏi không bọc thẻ, kết quả có câu chữ và nút Câu tiếp ở thanh đáy (P-02 · 360)', async () => {
  mobile = true;
  try {
    mockQuiz(allTypesQuiz);
    render(<PracticePage />);
    const startButton = await screen.findByRole('button', { name: 'Bắt đầu' });
    expect(startButton.closest('.card')).toBeNull();
    fireEvent.click(startButton);

    const heading = await screen.findByRole('heading', {
      name: 'Hệ số cân bằng của nút trong cây AVL là gì?',
    });
    expect(heading.closest('.card')).toBeNull();

    mockedApi.mockResolvedValueOnce(
      answer({
        correct: false,
        grade: 'WRONG',
        correctIndex: 0,
        correctAnswer: { choice: 0 },
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: /Số lá của cây/ }));
    expect(
      await screen.findByText(
        'Chưa đúng. Đáp án đúng: A. Chiều cao cây con trái trừ phải',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Câu tiếp' })).toBeEnabled();
  } finally {
    mobile = false;
  }
});
