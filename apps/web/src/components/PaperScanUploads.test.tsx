import { act, render } from '@testing-library/react';
import { PaperScanUploads } from './PaperScanUploads';

type Listener = (o: { kind: string; item: { examId: string } }) => void;
let emit: Listener = () => undefined;
const toastMock = jest.fn();

jest.mock('@classail/ui', () => ({
  toast: (...a: unknown[]) => toastMock(...a),
}));

jest.mock('@/lib/paperScan/uploads', () => ({
  usePaperScanQueue: () => [],
  paperScanQueue: () => ({
    onOutcome: (fn: Listener) => {
      emit = fn;
      return () => undefined;
    },
  }),
}));

const drop = (examId: string, kind = 'dropped') =>
  emit({ kind, item: { examId } });

beforeEach(() => {
  jest.useFakeTimers();
  toastMock.mockReset();
});
afterEach(() => jest.useRealTimers());

describe('PaperScanUploads: ảnh phiếu bị bỏ không mất trong im lặng (RB-73)', () => {
  it('gộp nhiều ảnh bị bỏ vào một thông báo', () => {
    render(<PaperScanUploads />);
    drop('exam-1');
    drop('exam-1', 'expired');
    drop('exam-1', 'uploaded');
    act(() => jest.runAllTimers());
    expect(toastMock).toHaveBeenCalledTimes(1);
    expect(toastMock.mock.calls[0][0]).toMatch(/^2 /);
  });

  it('đang ở màn quét của bài đó thì để màn quét báo', () => {
    window.history.pushState({}, '', '/teacher/paper-exams/exam-1/scan');
    render(<PaperScanUploads />);
    drop('exam-1');
    act(() => jest.runAllTimers());
    expect(toastMock).not.toHaveBeenCalled();
  });
});
