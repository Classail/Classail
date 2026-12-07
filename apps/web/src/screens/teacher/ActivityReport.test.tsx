import type { ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  ActivityReport as ActivityReportView,
  QuestionStat,
} from '@aquora/contracts';
import { tr } from '@aquora/web-core/i18n';
import { eReport } from '../../lib/i18n/messages/e-report';
import ActivityReport from './ActivityReport';

const apiMock = jest.fn();

jest.mock('@aquora/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  Navigate: () => null,
  useNavigate: () => jest.fn(),
  useParams: () => ({ id: 'live_s1' }),
}));

// Khung trang giảng viên đọc phiên đăng nhập và thanh bên; test chỉ cần nội dung báo cáo.
jest.mock('../../shells', () => ({
  TeacherShell: ({ children }: { children: ReactNode }) => (
    <main>{children}</main>
  ),
}));

jest.mock('@aquora/web-core/api', () => {
  const actual = jest.requireActual('@aquora/web-core/api');
  return { ...actual, api: (...a: unknown[]) => apiMock(...a) };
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
