import type { ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import type { PaperExamDetail } from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { fPaper } from '../../lib/i18n/messages/f-paper';
import { fPaperScan } from '../../lib/i18n/messages/f-paper-scan';
import PaperExamEditor from './PaperExamEditor';

const invalidate = jest.fn();
let pending: { id: string }[];
type Listener = (o: { kind: string; item: { examId: string } }) => void;
let emit: Listener = () => undefined;

const exam = {
  id: 'exam-1',
  classId: 'class-1',
  className: 'CSC10004',
  title: 'Kiểm tra giữa kỳ CSC10004',
  status: 'SCANNING',
  layout: 'Q20',
  versionCount: 1,
  sheetCount: 1,
  needsReviewCount: 0,
  questionCount: 0,
  versions: [],
  questions: [],
  excludedQuestions: [],
} as unknown as PaperExamDetail;

jest.mock('@classail/web-core/router', () => ({
  useNavigate: () => jest.fn(),
  useParams: () => ({ examId: 'exam-1' }),
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));

jest.mock('../../shells', () => ({
  PageShell: ({
    children,
    actions,
  }: {
    children: ReactNode;
    actions: ReactNode;
  }) => (
    <main>
      {actions}
      {children}
    </main>
  ),
}));

jest.mock('./PaperSheets', () => ({ PaperSheets: () => null }));

jest.mock('@classail/web-core/query', () => ({
  invalidateApiQueries: (...a: unknown[]) => invalidate(...a),
  useApiQuery: ([key]: string[]) => ({
    state: 'ready',
    error: null,
    retry: jest.fn(),
    reload: jest.fn(),
    data: key === 'paper-exam' ? exam : undefined,
  }),
}));

jest.mock('@/lib/paperScan/uploads', () => ({
  usePaperScanQueue: () => pending,
  paperScanQueue: () => ({
    onOutcome: (fn: Listener) => {
      emit = fn;
      return () => undefined;
    },
  }),
}));

const openPublish = async () => {
  render(<PaperExamEditor />);
  await act(async () =>
    screen.getByRole('button', { name: tr(fPaper, 'editor.publish') }).click(),
  );
  return within(screen.getByRole('dialog'));
};

beforeEach(() => {
  jest.useFakeTimers();
  invalidate.mockReset().mockResolvedValue(undefined);
  pending = [];
});
afterEach(() => jest.useRealTimers());

describe('PaperExamEditor: ảnh phiếu còn chờ gửi (RB-51, RB-73)', () => {
  it('còn ảnh chưa gửi thì chưa cho công bố điểm', async () => {
    pending = [{ id: 'a' }, { id: 'b' }];
    const dialog = await openPublish();
    expect(
      dialog.getByText(tr(fPaperScan, 'scan.pendingTitle', { count: 2 })),
    ).toBeTruthy();
    expect(
      dialog.getByRole('button', { name: tr(fPaper, 'publish.confirm') }),
    ).toHaveProperty('disabled', true);
  });

  it('đã gửi hết thì công bố được', async () => {
    const dialog = await openPublish();
    expect(
      dialog.getByRole('button', { name: tr(fPaper, 'publish.confirm') }),
    ).toHaveProperty('disabled', false);
  });

  it('phiếu gửi xong ở nền thì tải lại bài, danh sách phiếu và kết quả, gộp nhiều phiếu một lần', () => {
    render(<PaperExamEditor />);
    emit({ kind: 'uploaded', item: { examId: 'exam-khac' } });
    act(() => jest.advanceTimersByTime(10_000));
    expect(invalidate).not.toHaveBeenCalled();
    emit({ kind: 'uploaded', item: { examId: 'exam-1' } });
    emit({ kind: 'uploaded', item: { examId: 'exam-1' } });
    act(() => jest.advanceTimersByTime(10_000));
    expect(invalidate.mock.calls.map(([k]) => k)).toEqual([
      ['paper-exam', 'exam-1'],
      ['paper-sheets', 'exam-1'],
      ['paper-exam-results', 'exam-1'],
    ]);
  });
});
