import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ApiError } from '@classail/web-core/api';
import { tr } from '@classail/web-core/i18n';
import { fPaperScan } from '../../lib/i18n/messages/f-paper-scan';
import PaperScan from './PaperScan';

const apiMock = jest.fn();

jest.mock('@classail/web-core/router', () => ({
  useParams: () => ({ examId: 'exam-1' }),
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));

jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...a: unknown[]) => apiMock(...a),
}));

jest.mock('../../shells', () => ({
  PageShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

jest.mock('./PaperScanCamera', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@classail/web-core/query', () => ({
  invalidateApiQueries: jest.fn().mockResolvedValue(undefined),
  useApiQuery: () => ({
    state: 'ready',
    error: null,
    retry: jest.fn(),
    data: { id: 'exam-1', title: 'CSC10004', status: 'SCANNING' },
  }),
}));

jest.mock('@/lib/paperScan/uploads', () => ({
  usePaperScanQueue: () => [],
  paperScanQueue: () => ({
    persistent: true,
    onOutcome: () => () => undefined,
  }),
}));

const pick = (file: File) =>
  fireEvent.change(screen.getByTestId('scan-files'), {
    target: { files: [file] },
  });

beforeAll(() => {
  if (!crypto.randomUUID)
    Object.defineProperty(crypto, 'randomUUID', {
      configurable: true,
      value: () => String(Math.random()),
    });
});
beforeEach(() => apiMock.mockReset().mockResolvedValue([]));

describe('PaperScan: gửi PDF từ máy scan (RB-71)', () => {
  it('tệp .pdf không có loại tệp vẫn gửi đúng loại PDF', async () => {
    render(<PaperScan />);
    pick(new File(['%PDF'], 'phieu.pdf', { type: '' }));
    await waitFor(() => expect(apiMock).toHaveBeenCalled());
    const sent = (apiMock.mock.calls[0][1].body as FormData).get('file');
    expect(sent).toMatchObject({ name: 'phieu.pdf', type: 'application/pdf' });
  });

  it.each([
    new ApiError(0, 'NETWORK', 'mất mạng'),
    new ApiError(524, 'HTTP_ERROR', 'hết giờ'),
  ])('đứt giữa chừng thì nói các trang có thể đã được lưu', async (error) => {
    apiMock.mockRejectedValue(error);
    render(<PaperScan />);
    pick(new File(['%PDF'], 'phieu.pdf', { type: 'application/pdf' }));
    expect(
      await screen.findByText(tr(fPaperScan, 'scan.pdfInterrupted')),
    ).toBeTruthy();
  });

  it('API từ chối tệp thì hiện đúng lý do', async () => {
    apiMock.mockRejectedValue(
      new ApiError(
        400,
        'PAPER_SHEET_IMAGE_INVALID',
        'Không lấy được ảnh ở trang 2.',
      ),
    );
    render(<PaperScan />);
    pick(new File(['%PDF'], 'phieu.pdf', { type: 'application/pdf' }));
    expect(
      await screen.findByText('Không lấy được ảnh ở trang 2.'),
    ).toBeTruthy();
  });
});
