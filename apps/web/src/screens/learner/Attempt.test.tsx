import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { AttemptView } from '@classail/contracts';
import { ApiError, type ApiOptions } from '@classail/web-core/api';
import { tr } from '@classail/web-core/i18n';
import { common } from '@classail/web-core/i18n/messages/common';
import { cAttempt } from '../../lib/i18n/messages/c-attempt';
import { Attempt } from './Attempt';

const apiFn = jest.fn();
let mobile = false;
let mockTimeLimit: number | null = null;

// jsdom không có matchMedia: test tự chọn khung điện thoại hay máy tính.
jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => mobile }));

jest.mock('@classail/web-core/router', () => ({
  Navigate: () => null,
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
  useNavigate: () => jest.fn(),
  useParams: () => ({ aid: 'asg-csc10004' }),
  useSearchParams: () => [new URLSearchParams()],
}));

jest.mock('@classail/web-core/session', () => ({
  useMe: () => ({ id: 'acc-an', email: 'an.nv@hcmus.edu.vn' }),
}));

// Giữ ApiError, isApiError, isTransientError thật; chỉ thay lời gọi mạng.
jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (path: string, opts?: ApiOptions) => apiFn(path, opts),
}));

jest.mock('./data', () => ({
  findMyAssignment: async () => ({
    id: 'asg-csc10004',
    attemptId: 'att-1',
    timeLimitMinutes: mockTimeLimit,
  }),
  hm: () => '08:00',
}));

// Khung trang cần phiên đăng nhập; test chỉ cần băng cảnh báo, chân trang và nội dung.
jest.mock('../../shells', () => ({
  LearnerShell: ({
    children,
    banner,
    footer,
  }: {
    children: ReactNode;
    banner?: ReactNode;
    footer?: ReactNode;
  }) => (
    <main>
      {banner}
      {children}
      {footer}
    </main>
  ),
}));

const attempt: AttemptView = {
  id: 'att-1',
  assignmentId: 'asg-csc10004',
  title: 'CSC10004: Ôn tập cấu trúc dữ liệu',
  status: 'IN_PROGRESS',
  assignmentStatus: 'OPEN',
  questions: [
    {
      index: 0,
      text: 'Cấu trúc nào theo nguyên tắc LIFO?',
      options: ['Hàng đợi', 'Ngăn xếp', 'Cây', 'Đồ thị'],
    },
  ] as AttemptView['questions'],
  answers: [null],
  currentIndex: 0,
  version: 3,
  startedAt: '2026-12-05T08:00:00.000Z',
  submittedAt: null,
};

beforeEach(() => {
  apiFn.mockReset();
  mobile = false;
  mockTimeLimit = null;
});

describe('Attempt: chân trang điều hướng câu', () => {
  const twoQuestions: AttemptView = {
    ...attempt,
    questions: [
      ...attempt.questions,
      {
        index: 1,
        text: 'Cấu trúc nào theo nguyên tắc FIFO?',
        options: ['Hàng đợi', 'Ngăn xếp', 'Cây', 'Đồ thị'],
      },
    ] as AttemptView['questions'],
    answers: [null, null],
  };
  const prev = tr(cAttempt, 'attempt.prev');

  it('điện thoại: "Câu trước" là nút chỉ có mũi tên, vẫn đọc được tên; ba nút cùng một hàng', async () => {
    mobile = true;
    apiFn.mockImplementation(async (path: string) =>
      path === '/attempts/att-1' ? twoQuestions : undefined,
    );
    render(<Attempt />);

    const back = await screen.findByRole('button', { name: prev });
    expect(back).toHaveAttribute('title', prev);
    expect(back.textContent).toBe('');
    expect(back).toBeDisabled();
    const next = screen.getByRole('button', {
      name: tr(cAttempt, 'attempt.next'),
    });
    const submit = screen.getByRole('button', {
      name: tr(cAttempt, 'attempt.submit'),
    });
    expect(next.parentElement).toBe(back.parentElement);
    expect(submit.parentElement).toBe(back.parentElement);

    fireEvent.click(next);
    expect(
      await screen.findByText('Cấu trúc nào theo nguyên tắc FIFO?'),
    ).toBeInTheDocument();
    expect(back).toBeEnabled();
  });

  it('máy tính: giữ "Câu trước" có chữ, "Nộp bài" ở hàng riêng', async () => {
    apiFn.mockImplementation(async (path: string) =>
      path === '/attempts/att-1' ? twoQuestions : undefined,
    );
    render(<Attempt />);

    const back = await screen.findByRole('button', { name: prev });
    expect(back).toHaveTextContent(prev);
    const submit = screen.getByRole('button', {
      name: tr(cAttempt, 'attempt.submit'),
    });
    expect(submit.parentElement).not.toBe(back.parentElement);
  });
});

describe('Attempt: lỗi tạm thời khi lưu đáp án (SCRUM-289)', () => {
  it.each([502, 503, 504])(
    'máy chủ trả %i thì giữ lựa chọn đang chờ, hiện băng cảnh báo và Thử lại gửi lại đúng lựa chọn',
    async (status) => {
      const puts: unknown[] = [];
      let failNext = true;
      apiFn.mockImplementation(async (path: string, opts?: ApiOptions) => {
        if (opts?.method === 'PUT') {
          puts.push(opts.body);
          if (failNext) {
            failNext = false;
            throw new ApiError(status, 'HTTP_ERROR', 'Bad Gateway');
          }
          return { version: 4, savedAt: '2026-12-05T08:01:00.000Z' };
        }
        if (path === '/attempts/att-1') return attempt;
        return undefined;
      });
      render(<Attempt />);

      fireEvent.click(await screen.findByText('Ngăn xếp'));

      expect(
        await screen.findByText(tr(cAttempt, 'attempt.offline', { list: '1' })),
      ).toBeInTheDocument();
      expect(puts).toEqual([{ choice: 1, response: null, version: 3 }]);

      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: tr(common, 'action.retry') }),
        );
      });

      expect(puts).toEqual([
        { choice: 1, response: null, version: 3 },
        { choice: 1, response: null, version: 3 },
      ]);
      expect(
        screen.queryByText(tr(cAttempt, 'attempt.offline', { list: '1' })),
      ).not.toBeInTheDocument();
    },
  );
});

describe('Attempt: câu có hơn bốn lựa chọn', () => {
  // Khảo sát cho tới 6 lựa chọn (QUESTION_LIMITS.pollOptions); bảng chữ cái màu của giao diện chỉ có A–D.
  const poll: AttemptView = {
    ...attempt,
    questions: [
      {
        index: 0,
        type: 'POLL',
        text: 'Tuần tới lớp CSC10004 muốn ôn phần nào?',
        options: [
          'Danh sách liên kết',
          'Ngăn xếp và hàng đợi',
          'Cây nhị phân tìm kiếm',
          'Bảng băm',
          'Đồ thị',
          'Sắp xếp',
        ],
      },
    ] as AttemptView['questions'],
    answers: [null],
  };

  it('khảo sát sáu lựa chọn: màn không sập, lựa chọn thứ năm và sáu mang chữ E, F và chọn được', async () => {
    const puts: unknown[] = [];
    apiFn.mockImplementation(async (path: string, opts?: ApiOptions) => {
      if (opts?.method === 'PUT') {
        puts.push(opts.body);
        return { version: 4, savedAt: '2026-12-05T08:01:00.000Z' };
      }
      return path === '/attempts/att-1' ? poll : undefined;
    });
    render(<Attempt />);

    const choices = (await screen.findByText('Đồ thị')).closest(
      '[role="group"]',
    );
    const buttons = Array.from(choices?.querySelectorAll('button') ?? []);
    expect(buttons.map((b) => b.querySelector('.key')?.textContent)).toEqual([
      'A',
      'B',
      'C',
      'D',
      'E',
      'F',
    ]);

    await act(async () => {
      fireEvent.click(screen.getByText('Sắp xếp'));
    });

    expect(puts).toEqual([{ choice: 5, response: null, version: 3 }]);
    expect(buttons[5]).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('Attempt: câu có ảnh (BR-52)', () => {
  const picture = (n: number, sig = 1) => ({
    url: `https://kho.test/${n}.webp?sig=${sig}`,
    urlExpiresAt: '2020-01-01T00:00:00.000Z',
    width: 220,
    height: 140,
    alt: `Cây ${n}`,
  });
  const withPictures = (sig = 1): AttemptView => ({
    ...attempt,
    questions: [
      {
        index: 0,
        text: 'Hình nào là cây nhị phân tìm kiếm?',
        options: ['', '', '', ''],
        optionImages: [1, 2, 3, 4].map((n) => picture(n, sig)),
      },
    ] as AttemptView['questions'],
  });

  it('chạm thẻ là chọn đáp án, nút phóng to không chọn', async () => {
    apiFn.mockImplementation(async (path: string) =>
      path === '/attempts/att-1' ? withPictures() : new Promise(() => null),
    );
    render(<Attempt />);
    const b = await screen.findByRole('button', { name: 'B. Cây 2' });
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to hình B' }));
    expect(
      screen.getByRole('dialog', { name: 'Hình B, câu 1' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng ảnh' }));
    expect(b).toHaveAttribute('aria-pressed', 'false');
    await act(async () => void fireEvent.click(b));
    expect(b).toHaveAttribute('aria-pressed', 'true');
  });

  it('URL ảnh hết hạn: lấy ảnh mới, giữ đáp án vừa chọn', async () => {
    let sig = 1;
    apiFn.mockImplementation(async (path: string) =>
      path === '/attempts/att-1' ? withPictures(sig) : new Promise(() => null),
    );
    render(<Attempt />);
    const b = await screen.findByRole('button', { name: 'B. Cây 2' });
    fireEvent.click(b);
    sig = 2;
    const img = document.querySelectorAll('img')[0];
    await act(async () => void fireEvent.error(img));
    expect(document.querySelectorAll('img')[0].src).toContain('sig=2');
    expect(b).toHaveAttribute('aria-pressed', 'true');
  });

  it('bài bị đóng ở máy chủ khi đang phóng to: ảnh tự đóng để thấy thông báo', async () => {
    let refuse: (e: unknown) => void = () => undefined;
    let closed = false;
    apiFn.mockImplementation(async (path: string, opts?: ApiOptions) => {
      if (opts?.method === 'PUT')
        return new Promise((_, reject) => {
          refuse = reject;
        });
      return path === '/attempts/att-1'
        ? {
            ...withPictures(),
            ...(closed && { assignmentStatus: 'CLOSED' as const }),
          }
        : undefined;
    });
    render(<Attempt />);
    fireEvent.click(await screen.findByRole('button', { name: 'B. Cây 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to hình B' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    closed = true;
    await act(async () =>
      refuse(new ApiError(409, 'ASSIGNMENT_CLOSED', 'Bài đã đóng')),
    );
    expect(screen.queryByRole('dialog', { name: 'Hình B, câu 1' })).toBeNull();
  });

  it.each([
    ['máy tính: nói rõ tới hạn nộp', false, /^Còn (4:00|3:59), tới hạn nộp/],
    [
      'điện thoại: chỉ ghi thời gian còn lại',
      true,
      /^(?!.*hạn nộp).*(4:00|3:59)/,
    ],
  ])('đồng hồ trong màn phóng to, %s (RB-154)', async (_, phone, text) => {
    mobile = phone;
    const dueAt = new Date(Date.now() + 4 * 60_000).toISOString();
    apiFn.mockImplementation(async (path: string) =>
      path === '/attempts/att-1'
        ? { ...withPictures(), dueAt, deadlineAt: dueAt }
        : new Promise(() => null),
    );
    render(<Attempt />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Phóng to hình B' }),
    );
    const zoom = screen.getByRole('dialog', { name: 'Hình B, câu 1' });
    expect(within(zoom).getByRole('timer')).toHaveTextContent(text);
  });
});

describe('Attempt: hạn nộp (RB-154)', () => {
  const inMinutes = (n: number) =>
    new Date(Date.now() + n * 60_000).toISOString();
  const serve = (over: Partial<AttemptView>) =>
    apiFn.mockImplementation(async () => ({ ...attempt, ...over }));

  it('hạn còn xa: ghi giờ của hạn, chưa đếm ngược', async () => {
    const dueAt = inMinutes(200);
    serve({ dueAt, deadlineAt: dueAt });
    render(<Attempt />);
    expect(await screen.findByText(/^Hạn nộp \d\d:\d\d /)).toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  });

  it('dưới 60 phút thì đếm ngược tới hạn nộp', async () => {
    const dueAt = inMinutes(4);
    serve({ dueAt, deadlineAt: dueAt });
    render(<Attempt />);
    expect(await screen.findByRole('timer')).toHaveTextContent(
      /^Còn (4:00|3:59), tới hạn nộp/,
    );
  });

  it('bài có giới hạn thời gian luôn đếm ngược, dù hạn nộp là mốc tới trước (RB-109)', async () => {
    mockTimeLimit = 300;
    const dueAt = inMinutes(200);
    serve({ dueAt, deadlineAt: dueAt });
    render(<Attempt />);
    expect(await screen.findByRole('timer')).toHaveTextContent('tới hạn nộp');
  });

  it('giới hạn thời gian tới trước thì đồng hồ không nhắc hạn nộp', async () => {
    mockTimeLimit = 20;
    serve({ dueAt: inMinutes(200), deadlineAt: inMinutes(20) });
    render(<Attempt />);
    expect(await screen.findByRole('timer')).not.toHaveTextContent('hạn nộp');
  });

  it('tới hạn: hộp thoại nói rõ số câu được chốt', async () => {
    serve({
      status: 'AUTO_CLOSED',
      assignmentStatus: 'CLOSED',
      closeReason: 'DUE_DATE',
      dueAt: inMinutes(-1),
    });
    render(<Attempt />);
    expect(
      await screen.findByRole('dialog', { name: tr(cAttempt, 'due.title') }),
    ).toHaveTextContent('0/1 câu đã lưu; 1 câu còn lại');
  });

  it('người giao lùi hạn giữa chừng: đồng hồ theo hạn mới dù bài chưa đổi version', async () => {
    const near = inMinutes(4);
    serve({ dueAt: near, deadlineAt: near });
    render(<Attempt />);
    expect(await screen.findByRole('timer')).toHaveTextContent('tới hạn nộp');

    const far = inMinutes(200);
    serve({ dueAt: far, deadlineAt: far });
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(await screen.findByText(/^Hạn nộp \d\d:\d\d /)).toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  });
});
