import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ClassSummary, SubjectDetail as View } from '@classail/contracts';
import { tr, type MessageKey } from '@classail/web-core/i18n';
import { eSubject } from '../../lib/i18n/messages/e-subject';
import { dAssignmentSettings } from '../../lib/i18n/messages/d-assignment-settings';
import SubjectDetail from './SubjectDetail';

const apiMock = jest.fn();

jest.mock('@classail/web-core/router', () => ({
  useNavigate: () => jest.fn(),
  useParams: () => ({ subjectId: 'subject-csc10006' }),
}));

jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...a: unknown[]) => apiMock(...a),
}));

jest.mock('../../shells', () => ({
  TeacherShell: ({ children }: { children: ReactNode }) => (
    <main>{children}</main>
  ),
}));

const cls = {
  id: 'class-1',
  name: 'CSC10006 · Nhóm 1',
  code: 'CSC10006-1',
  memberCount: 40,
  archived: false,
  academicYear: '2026-2027',
} as unknown as ClassSummary;

const subject = {
  id: 'subject-csc10006',
  orgId: 'org-hcmus',
  code: 'CSC10006',
  name: 'Cơ sở dữ liệu',
  archived: false,
  classCount: 1,
  quizCount: 1,
  createdAt: '2026-09-01T00:00:00.000Z',
  terms: [{ academicYear: '2026-2027', semester: 'HK1', classes: [cls] }],
  quizzes: [
    {
      id: 'quiz-sql',
      title: 'SQL cơ bản',
      status: 'PUBLISHED',
      questionCount: 10,
      updatedAt: '2026-09-01T00:00:00.000Z',
      addedAt: '2026-09-01T00:00:00.000Z',
    },
  ],
} as View;

jest.mock('@classail/web-core/query', () => ({
  useApiQuery: () => ({
    state: 'ready',
    data: { subject, quizzes: [], unclassified: [] },
    error: null,
    reload: jest.fn(),
  }),
}));

const ts = (key: MessageKey<(typeof dAssignmentSettings)['vi']>) =>
  tr(dAssignmentSettings, key);

beforeEach(() => {
  apiMock.mockReset().mockResolvedValue({ id: 'assignment-1' });
});

describe('SubjectDetail: hộp Giao bài gửi giới hạn thời gian và chống gian lận (SCRUM-376)', () => {
  it('gửi lớp, quiz và cài đặt giảng viên đặt', async () => {
    const user = userEvent.setup();
    render(<SubjectDetail />);
    await user.click(
      screen.getByRole('button', { name: tr(eSubject, 'detail.assign') }),
    );
    await user.type(screen.getByLabelText(ts('timeLimit')), '30');
    await user.click(screen.getByRole('switch', { name: ts('antiCheat') }));
    await user.click(
      screen.getByRole('switch', { name: ts('flag.requireFullscreen') }),
    );
    await user.type(screen.getByLabelText(ts('maxViolations')), '5');
    const dialog = screen.getByRole('dialog');
    const buttons = Array.from(dialog.querySelectorAll('button')).filter(
      (b) => b.textContent === tr(eSubject, 'detail.assign'),
    );
    await user.click(buttons[0]);

    expect(apiMock).toHaveBeenCalledWith('/assignments', {
      method: 'POST',
      body: {
        quizId: 'quiz-sql',
        classId: 'class-1',
        timeLimitMinutes: 30,
        antiCheat: {
          detectLeavePage: true,
          requireFullscreen: true,
          blockCopy: false,
          blurOnLeave: true,
          watermark: false,
          maxViolations: 5,
        },
      },
    });
  });

  it('hộp Live không có ô giới hạn thời gian và chống gian lận', async () => {
    const user = userEvent.setup();
    render(<SubjectDetail />);
    await user.click(
      screen.getByRole('button', { name: tr(eSubject, 'detail.live') }),
    );

    expect(screen.queryByLabelText(ts('timeLimit'))).not.toBeInTheDocument();
    expect(
      screen.queryByRole('switch', { name: ts('antiCheat') }),
    ).not.toBeInTheDocument();
  });
});
