import type { ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  ActivityReport as ActivityReportView,
  AssignmentDetail,
  QuestionStat,
} from '@classail/contracts';
import { common, tr } from '@classail/web-core/i18n';
import { ApiError } from '@classail/web-core/api';
import { eReport } from '../../lib/i18n/messages/e-report';
import { dViolations } from '../../lib/i18n/messages/d-violations';
import ActivityReport from './ActivityReport';

const apiMock = jest.fn();
const toastMock = jest.fn();
const downloadCsvMock = jest.fn();
let routeId = 'live_s1';

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  Navigate: () => null,
  useNavigate: () => jest.fn(),
  useParams: () => ({ id: routeId }),
}));

// Khung trang giảng viên đọc phiên đăng nhập và thanh bên; test chỉ cần nội dung báo cáo và nút ở `actions`.
jest.mock('../../shells', () => ({
  TeacherShell: ({
    children,
    actions,
  }: {
    children: ReactNode;
    actions?: ReactNode;
  }) => (
    <main>
      {actions}
      {children}
    </main>
  ),
}));

// Trình duyệt test không tạo được tệp tải về: chỉ ghi lại bảng CSV được ghép.
jest.mock('./format', () => ({
  ...jest.requireActual('./format'),
  downloadCsv: (...a: unknown[]) => downloadCsvMock(...a),
}));

jest.mock('@classail/web-core/api', () => {
  const actual = jest.requireActual('@classail/web-core/api');
  return { ...actual, api: (...a: unknown[]) => apiMock(...a) };
});

jest.mock('@classail/ui', () => {
  const actual = jest.requireActual('@classail/ui');
  return { ...actual, toast: (...a: unknown[]) => toastMock(...a) };
});

function stat(
  index: number,
  correctCount: number,
  extra: Partial<QuestionStat> = {},
): QuestionStat {
  return {
    index,
    text: `Câu hỏi CSC10001 số ${index + 1}`,
    correctIndex: 0,
    choiceCounts: [correctCount, 1 - correctCount, 0, 0],
    answeredCount: 1,
    correctCount,
    accuracy: correctCount * 100,
    ...extra,
  };
}

/** Quiz 8 câu: 6 câu chấm điểm (đúng 3) + 1 POLL + 1 OPEN_ENDED, một người tham gia (RB-17a). */
const report: ActivityReportView = {
  activityId: 's1',
  type: 'LIVE',
  title: 'Ôn tập CSC10001',
  className: null,
  advanceMode: 'TEACHER',
  questionCount: 8,
  gradedQuestionCount: 6,
  denominator: 1,
  recipientCount: null,
  averageScore: 300,
  averageAccuracy: 50,
  participants: [
    {
      id: 'p1',
      rank: 1,
      name: 'Nguyễn Văn An',
      status: null,
      correctCount: 3,
      wrongCount: 3,
      blankCount: 0,
      score: 300,
      accuracy: 50,
    },
  ],
  questions: [
    stat(0, 1),
    stat(1, 1),
    stat(2, 1),
    stat(3, 0),
    stat(4, 0),
    stat(5, 0),
    stat(6, 0, {
      type: 'POLL',
      correctIndex: undefined,
      answerDistribution: [
        { label: 'Có', count: 1, percentage: 100 },
        { label: 'Không', count: 0, percentage: 0 },
      ],
    }),
    stat(7, 0, {
      type: 'OPEN_ENDED',
      correctIndex: undefined,
      choiceCounts: [0, 0, 0, 0],
      openEndedAnswers: ['Ý kiến của sinh viên'],
    }),
  ],
  createdAt: '2026-12-02T08:00:00.000Z',
  endedAt: '2026-12-02T08:30:00.000Z',
};

const questionRow = (n: number) =>
  screen
    .getByText(tr(eReport, 'questionN', { n }))
    .closest('li') as HTMLElement;

describe('ActivityReport: câu không chấm điểm (RB-17a)', () => {
  beforeEach(() => {
    apiMock.mockReset();
    apiMock.mockResolvedValue(report);
    routeId = 'live_s1';
  });

  it('báo cáo live không đọc trang theo dõi, không có cột vi phạm', async () => {
    render(<ActivityReport />);
    await screen.findByText('Nguyễn Văn An');
    expect(apiMock).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole('columnheader', {
        name: tr(dViolations, 'col.counted'),
      }),
    ).not.toBeInTheDocument();
  });

  it('thẻ Độ chính xác lấy mẫu số là số câu chấm điểm', async () => {
    render(<ActivityReport />);

    expect(
      await screen.findByText(
        tr(eReport, 'stat.accuracySub', { correct: 3, total: 6 }),
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        tr(eReport, 'stat.accuracySub', { correct: 3, total: 8 }),
      ),
    ).not.toBeInTheDocument();
  });

  it('tab Theo câu ghi "Không chấm điểm" cho POLL và OPEN_ENDED, không tô cảnh báo 0%', async () => {
    render(<ActivityReport />);
    await screen.findByText(tr(eReport, 'tabs.questions'));
    await userEvent.click(
      screen.getByRole('tab', { name: tr(eReport, 'tabs.questions') }),
    );

    for (const n of [7, 8]) {
      const row = questionRow(n);
      expect(
        within(row).getByText(tr(eReport, 'notGraded')),
      ).toBeInTheDocument();
      expect(
        within(row).queryByText(
          tr(eReport, 'correctOf', { correct: 0, total: 1 }),
        ),
      ).not.toBeInTheDocument();
      expect(within(row).queryByText('0%')).not.toBeInTheDocument();
      expect(row.innerHTML).not.toContain('var(--warning)');
    }

    // Câu chấm điểm sai hết vẫn giữ cảnh báo như cũ.
    const wrong = questionRow(4);
    expect(
      within(wrong).getByText(
        tr(eReport, 'correctOf', { correct: 0, total: 1 }),
      ),
    ).toBeInTheDocument();
    expect(wrong.innerHTML).toContain('var(--warning)');
  });
});

describe('ActivityReport: thêm đáp án chấp nhận cho câu điền (BR-25, RB-104)', () => {
  const fillInReport: ActivityReportView = {
    ...report,
    questions: [
      stat(0, 1),
      stat(1, 0, {
        type: 'FILL_IN',
        correctIndex: undefined,
        choiceCounts: [0, 0, 0, 0],
        answerDistribution: [
          { label: 'Thủ đô Hà Nội', count: 3, percentage: 100 },
        ],
      }),
    ],
  };
  const path = '/live-sessions/s1/questions/1/accepted-answers';

  beforeEach(() => {
    apiMock.mockReset();
    toastMock.mockReset();
  });

  async function openQuestions() {
    render(<ActivityReport />);
    await screen.findByText(tr(eReport, 'tabs.questions'));
    await userEvent.click(
      screen.getByRole('tab', { name: tr(eReport, 'tabs.questions') }),
    );
  }

  it('chỉ câu điền có khung đáp án chấp nhận, hiện câu trả lời kèm số lượt', async () => {
    apiMock.mockResolvedValue(fillInReport);
    await openQuestions();

    expect(
      within(questionRow(1)).queryByText(tr(eReport, 'accepted.title')),
    ).not.toBeInTheDocument();
    const row = questionRow(2);
    expect(
      within(row).getByText(tr(eReport, 'accepted.title')),
    ).toBeInTheDocument();
    expect(within(row).getByText('Thủ đô Hà Nội')).toBeInTheDocument();
    expect(
      within(row).getByText(tr(eReport, 'accepted.responses', { count: 3 })),
    ).toBeInTheDocument();
  });

  it('API còn trả 501 thì báo tính năng đang phát triển, màn không vỡ', async () => {
    apiMock.mockImplementation((p: string) =>
      p === path
        ? Promise.reject(
            new ApiError(501, 'NOT_IMPLEMENTED', 'TODO(SCRUM-249): chi tiết'),
          )
        : Promise.resolve(fillInReport),
    );
    await openQuestions();

    await userEvent.click(
      screen.getByRole('button', {
        name: tr(eReport, 'accepted.acceptAria', { answer: 'Thủ đô Hà Nội' }),
      }),
    );

    expect(toastMock).toHaveBeenCalledWith(
      tr(common, 'inDevelopment'),
      'warning',
    );
    expect(
      within(questionRow(2)).getByText('Thủ đô Hà Nội'),
    ).toBeInTheDocument();
  });

  it('thêm đáp án mới: gửi POST, báo số bài được tăng điểm rồi tải lại báo cáo', async () => {
    apiMock.mockImplementation((p: string) =>
      p === path
        ? Promise.resolve({
            activityId: 's1',
            type: 'LIVE',
            questionIndex: 1,
            acceptedAnswers: ['Hà Nội', 'Thủ đô Hà Nội'],
            changedCount: 3,
          })
        : Promise.resolve(fillInReport),
    );
    await openQuestions();
    const reportCalls = apiMock.mock.calls.length;

    await userEvent.type(
      screen.getByLabelText(tr(eReport, 'accepted.newLabel')),
      'Thủ đô Hà Nội',
    );
    await userEvent.click(
      screen.getByRole('button', { name: tr(eReport, 'accepted.add') }),
    );

    expect(apiMock).toHaveBeenCalledWith(path, {
      method: 'POST',
      body: { answer: 'Thủ đô Hà Nội' },
    });
    expect(toastMock).toHaveBeenCalledWith(
      tr(eReport, 'accepted.done', { answer: 'Thủ đô Hà Nội', count: 3 }),
    );
    expect(apiMock.mock.calls.length).toBeGreaterThan(reportCalls + 1);
    const row = questionRow(2);
    expect(
      within(row).getByText(
        tr(eReport, 'accepted.current', {
          answers: 'Hà Nội · Thủ đô Hà Nội',
          count: 2,
          max: 10,
        }),
      ),
    ).toBeInTheDocument();
    expect(
      within(row).getByText(tr(eReport, 'accepted.isAccepted')),
    ).toBeInTheDocument();
  });
});

describe('ActivityReport: số vi phạm của bài giao bật chống gian lận (RB-107, RB-108)', () => {
  const tv = (key: string, vars?: Record<string, string | number>) =>
    tr(dViolations, key as never, vars);
  const asgReport: ActivityReportView = {
    ...report,
    activityId: 'a1',
    type: 'ASSIGNMENT',
    title: 'CSC10003 · Kiểm tra giữa kỳ',
    className: 'CSC10003 · Nhóm 1',
    advanceMode: null,
    recipientCount: 2,
    denominator: 2,
    participants: [
      {
        ...report.participants[0],
        id: 'hcmus-an',
        rank: null,
        status: 'SUBMITTED',
      },
      {
        ...report.participants[0],
        id: 'hcmus-ngoc',
        name: 'Trần Bảo Ngọc',
        rank: null,
        status: 'AUTO_CLOSED',
        score: 100,
      },
    ],
  };
  const tracking = (
    antiCheat: AssignmentDetail['antiCheat'],
  ): AssignmentDetail => ({
    id: 'a1',
    title: asgReport.title,
    classId: 'class-csc10003',
    className: asgReport.className,
    status: 'CLOSED',
    recipientCount: 2,
    submittedCount: 1,
    openedAt: '2026-12-01T08:00:00.000Z',
    closedAt: '2026-12-02T08:00:00.000Z',
    antiCheat,
    quizId: 'quiz-csc10003',
    questionCount: 8,
    completionRate: 100,
    recipients: [
      {
        accountId: 'hcmus-an',
        name: 'Nguyễn Văn An',
        status: 'SUBMITTED',
        answeredCount: 8,
        submittedAt: '2026-12-01T09:00:00.000Z',
        violationCount: 1,
        violations: { LEAVE_PAGE: 1 },
      },
      {
        accountId: 'hcmus-ngoc',
        name: 'Trần Bảo Ngọc',
        status: 'AUTO_CLOSED',
        closeReason: 'VIOLATIONS',
        answeredCount: 3,
        submittedAt: null,
        violationCount: 3,
        violations: { LEAVE_PAGE: 2, SCREENSHOT_KEY: 1 },
      },
    ],
  });
  const serve = (detail: AssignmentDetail) =>
    apiMock.mockImplementation((path: string) =>
      Promise.resolve(path.endsWith('/report') ? asgReport : detail),
    );

  beforeEach(() => {
    apiMock.mockReset();
    downloadCsvMock.mockReset();
    routeId = 'asg_a1';
  });

  it('bài không bật: không có cột vi phạm', async () => {
    serve(tracking(null));
    render(<ActivityReport />);
    await screen.findByText('Trần Bảo Ngọc');
    expect(apiMock).toHaveBeenCalledWith('/assignments/a1');
    expect(
      screen.queryByRole('columnheader', { name: tv('col.counted') }),
    ).not.toBeInTheDocument();
  });

  it('bài bật: cột rời trang, vi phạm tính, nhãn tự nộp; CSV theo người ghép ở web có cột vi phạm', async () => {
    serve(
      tracking({
        detectLeavePage: true,
        requireFullscreen: false,
        blockCopy: false,
        blurOnLeave: false,
        watermark: false,
        maxViolations: 2,
      }),
    );
    render(<ActivityReport />);

    expect(
      await screen.findByRole('columnheader', { name: tv('col.leavePage') }),
    ).toBeInTheDocument();
    // Biện pháp tắt thì không có cột.
    expect(
      screen.queryByRole('columnheader', { name: tv('col.fullscreenExit') }),
    ).not.toBeInTheDocument();
    const ngoc = screen.getByText('Trần Bảo Ngọc').closest('tr') as HTMLElement;
    expect(within(ngoc).getByText(tv('autoSubmitted'))).toBeInTheDocument();
    expect(within(ngoc).getByText('3/2')).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: tr(eReport, 'exportCsv') }),
    );
    expect(downloadCsvMock).toHaveBeenCalledTimes(1);
    const [name, rows] = downloadCsvMock.mock.calls[0] as [
      string,
      (string | number)[][],
    ];
    expect(name).toBe('bao-cao-a1.csv');
    expect(rows[0]).toContain(tv('csv.counted'));
    expect(rows[2]).toEqual(
      expect.arrayContaining(['Trần Bảo Ngọc', 3, 2, tv('csv.yes')]),
    );
  });
});
