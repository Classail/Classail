import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PaperExamDetail, PaperSheetDetail } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import { tr, type MessageKey } from '@classail/web-core/i18n';
import { fPaperScan } from '../../lib/i18n/messages/f-paper-scan';
import PaperSheetReview from './PaperSheetReview';

const apiMock = jest.fn();
const navigate = jest.fn();
let sheet: PaperSheetDetail;
let exam: PaperExamDetail;
let queue: { id: string }[];

jest.mock('@classail/web-core/router', () => ({
  useNavigate: () => navigate,
  useParams: () => ({ sheetId: 'sheet-1' }),
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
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

jest.mock('@classail/web-core/query', () => ({
  useApiQuery: ([key]: string[]) => ({
    state: 'ready',
    error: null,
    retry: jest.fn(),
    data: {
      'paper-sheet': sheet,
      'paper-exam': exam,
      'paper-sheets': { data: queue, meta: { total: queue.length } },
      'paper-exam-results': { missingStudents: [] },
    }[key],
  }),
}));

const t = (
  key: MessageKey<(typeof fPaperScan)['vi']>,
  vars?: Record<string, string | number>,
) => tr(fPaperScan, key, vars);
const confirm = () => screen.getByRole('button', { name: t('review.confirm') });
const bubble = (n: number, letter: string) =>
  screen.getByRole('button', { name: t('review.markAria', { n, letter }) });

beforeEach(() => {
  apiMock.mockReset().mockResolvedValue({});
  navigate.mockReset();
  queue = [{ id: 'sheet-1' }, { id: 'sheet-2' }];
  sheet = {
    id: 'sheet-1',
    examId: 'exam-1',
    status: 'NEEDS_REVIEW',
    issues: ['LOW_CONFIDENCE', 'MULTIPLE_MARKS'],
    studentId: '22120001',
    studentName: 'Trần Minh',
    versionCode: '101',
    result: null,
    imageUrl: null,
    marks: [[0], [], [1, 2]],
    recognition: {
      fill: [
        [0.8, 0, 0, 0, 0],
        [0.3, 0, 0, 0, 0],
        [0, 0.8, 0.8, 0, 0],
      ],
    },
  } as unknown as PaperSheetDetail;
  exam = {
    id: 'exam-1',
    title: 'Kiểm tra giữa kỳ CSC10004',
    status: 'SCANNING',
    needsReviewCount: 2,
    versions: [{ code: '101', questionOrder: [0, 1, 2] }],
    questions: [
      { type: 'SINGLE_CHOICE' },
      { type: 'SINGLE_CHOICE' },
      { type: 'SINGLE_CHOICE' },
    ],
  } as unknown as PaperExamDetail;
});

describe('PaperSheetReview: xem lại phiếu trên web (RB-50, RB-74)', () => {
  it('chỉ ra câu có ô tô mờ và câu một đáp án tô nhiều ô', () => {
    render(<PaperSheetReview />);
    expect(
      screen.getByText(t('review.marksFlagged', { list: '2, 3' })),
    ).toBeTruthy();
  });

  it('không sửa ô tô thì không gửi marks, xác nhận xong mở phiếu kế tiếp', async () => {
    render(<PaperSheetReview />);
    await userEvent.click(confirm());
    expect(apiMock).toHaveBeenCalledWith('/paper-sheets/sheet-1', {
      method: 'PATCH',
      body: { status: 'CONFIRMED', studentId: '22120001', versionCode: '101' },
    });
    expect(navigate).toHaveBeenCalledWith('/teacher/paper-sheets/sheet-2', {
      replace: true,
    });
  });

  it('sửa ô tô thì gửi cả bảng ô đã sửa', async () => {
    render(<PaperSheetReview />);
    await userEvent.click(bubble(2, 'A'));
    await userEvent.click(bubble(3, 'C'));
    await userEvent.click(confirm());
    expect(apiMock.mock.calls[0][1].body.marks).toEqual([[0], [0], [1]]);
  });

  it('hết phiếu cần xem lại thì về bài kiểm tra', async () => {
    queue = [{ id: 'sheet-1' }];
    render(<PaperSheetReview />);
    await userEvent.click(confirm());
    expect(navigate).toHaveBeenCalledWith('/teacher/paper-exams/exam-1', {
      replace: true,
    });
  });

  it('thiếu MSSV hoặc mã đề thì báo tại ô, không gọi API', async () => {
    sheet = { ...sheet, studentId: null, versionCode: null };
    render(<PaperSheetReview />);
    await userEvent.click(confirm());
    expect(apiMock).not.toHaveBeenCalled();
    expect(screen.getByText(t('review.versionMissing'))).toBeTruthy();
    expect(
      screen.getByText(t('review.studentIdInvalid', { digits: 8 })),
    ).toBeTruthy();
  });

  it('API từ chối MSSV trùng thì ở lại phiếu và báo tại ô MSSV', async () => {
    apiMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', 'Dữ liệu chưa hợp lệ', [
        { field: 'studentId', message: 'MSSV đã có phiếu khác' },
      ]),
    );
    render(<PaperSheetReview />);
    await userEvent.click(confirm());
    expect(await screen.findByText('MSSV đã có phiếu khác')).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('phiếu của bài khác chỉ loại được', () => {
    sheet = { ...sheet, issues: ['WRONG_EXAM'] };
    render(<PaperSheetReview />);
    expect(
      screen.queryByRole('button', { name: t('review.confirm') }),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: t('review.reject') }),
    ).toBeTruthy();
  });

  it('bài đã công bố thì chỉ xem', () => {
    exam = { ...exam, status: 'PUBLISHED' };
    render(<PaperSheetReview />);
    expect(screen.getByText(t('review.lockedTitle'))).toBeTruthy();
    expect(bubble(1, 'A')).toHaveProperty('disabled', true);
    expect(
      screen.queryByRole('button', { name: t('review.reject') }),
    ).toBeNull();
  });
});
