import { createRequire } from 'node:module';
import { Worker } from 'node:worker_threads';
import { PAPER_LIMITS } from '@classail/contracts';
import { AppError } from '../../common/errors/app-error';

/** Hạn đọc một tệp PDF (ms). Tệp quét 100 trang đọc dưới một giây trên máy dev; máy staging yếu hơn nhiều. */
const READ_TIMEOUT_MS = 20_000;
/** Số tệp tối đa cùng lúc, tính cả tệp đang đọc; quá thì RATE_LIMITED. */
const MAX_PENDING_FILES = 3;
/** Bộ nhớ tối đa cho đối tượng JavaScript khi đọc một tệp (MB). Nội dung ảnh nằm ngoài phần này. */
const READER_HEAP_MB = 128;
/** Tổng dung lượng tối đa của phần nén (mục lục đối tượng) sau khi bung. Ảnh JPEG lấy nguyên, không tính vào đây. */
const MAX_INFLATED_BYTES = 128 * 1024 * 1024;

/** Kết quả luồng đọc gửi về. Trang dùng chung một ảnh thì chung một vùng nhớ. */
type ReaderReply =
  | { pages: (Uint8Array | null)[] }
  | { error: 'UNREADABLE' | 'EMPTY' | 'TOO_MANY_PAGES' | 'TOO_SLOW' }
  | { error: 'IMAGE_TOO_LARGE'; page: number };

/**
 * Mã của luồng đọc, viết dạng chuỗi vì API đóng gói thành một tệp main.js duy nhất (webpack), không có tệp riêng để
 * nạp. pdf-lib chạy đồng bộ và tin các con số ghi trong tệp: tệp hỏng có thể làm nó lặp mãi hoặc xin hết bộ nhớ, nên
 * không chạy ở luồng chính.
 */
const READER_SOURCE = `
const { parentPort, workerData } = require('node:worker_threads');
const { pdfLibPath, pdf, maxPages, maxImageBytes, maxInflatedBytes } = workerData;

// resourceLimits không tính vùng nhớ của Uint8Array: đếm riêng phần pdf-lib xin khi bung dữ liệu nén.
let allocated = 0;
globalThis.Uint8Array = new Proxy(Uint8Array, {
  construct(target, args, newTarget) {
    if (typeof args[0] === 'number') {
      allocated += args[0];
      if (allocated > maxInflatedBytes) process.exit(1);
    }
    return Reflect.construct(target, args, newTarget);
  },
});
// pdf-lib in cảnh báo cho từng đối tượng hỏng: không để một tệp làm đầy log.
console.warn = () => undefined;

const { PDFArray, PDFDocument, PDFDict, PDFName, PDFRawStream } = require(pdfLibPath);

async function read() {
  let pages;
  let doc;
  try {
    doc = await PDFDocument.load(pdf, { ignoreEncryption: false, updateMetadata: false });
    pages = doc.getPages();
  } catch {
    return { error: 'UNREADABLE' };
  }
  if (pages.length === 0) return { error: 'EMPTY' };
  if (pages.length > maxPages) return { error: 'TOO_MANY_PAGES' };

  const dct = PDFName.of('DCTDecode');
  const images = [];
  for (const [index, page] of pages.entries()) {
    const resources = page.node.Resources();
    const xobjects = resources && resources.lookupMaybe(PDFName.of('XObject'), PDFDict);
    let best = null;
    for (const [, ref] of xobjects ? xobjects.entries() : []) {
      const stream = doc.context.lookup(ref);
      if (!(stream instanceof PDFRawStream)) continue;
      const filter = stream.dict.get(PDFName.of('Filter'));
      const isJpeg = filter === dct || (filter instanceof PDFArray && filter.asArray().includes(dct));
      if (stream.dict.get(PDFName.of('Subtype')) !== PDFName.of('Image') || !isJpeg) continue;
      if (!best || stream.contents.length > best.length) best = stream.contents;
    }
    if (best && best.byteLength > maxImageBytes) return { error: 'IMAGE_TOO_LARGE', page: index + 1 };
    images.push(best);
  }
  return { pages: images };
}

read()
  .catch(() => ({ error: 'UNREADABLE' }))
  .then((reply) => {
    // Chuyển vùng nhớ của ảnh sang luồng chính, không chép.
    const buffers = new Set((reply.pages || []).filter(Boolean).map((p) => p.buffer));
    parentPort.postMessage(reply, [...buffers]);
  });
`;

/** Đọc PDF trong luồng riêng; luồng chết, hết bộ nhớ hay quá hạn đều trả lỗi, API vẫn phục vụ các yêu cầu khác. */
function readInWorker(pdf: Buffer, timeoutMs: number): Promise<ReaderReply> {
  return new Promise((resolve) => {
    const worker = new Worker(READER_SOURCE, {
      eval: true,
      resourceLimits: { maxOldGenerationSizeMb: READER_HEAP_MB },
      workerData: {
        pdfLibPath: createRequire(__filename).resolve('pdf-lib'),
        pdf,
        maxPages: PAPER_LIMITS.maxPdfPages,
        maxImageBytes: PAPER_LIMITS.maxImageBytes,
        maxInflatedBytes: MAX_INFLATED_BYTES,
      },
    });
    const finish = (reply: ReaderReply) => {
      clearTimeout(timer);
      void worker.terminate();
      resolve(reply);
    };
    const timer = setTimeout(() => finish({ error: 'TOO_SLOW' }), timeoutMs);
    worker.once('message', finish);
    worker.once('error', () => finish({ error: 'UNREADABLE' }));
    worker.once('exit', () => finish({ error: 'UNREADABLE' }));
  });
}

/** Mỗi lúc chỉ đọc một tệp: nhiều tệp nặng gửi cùng lúc không cộng dồn bộ nhớ. */
let queue: Promise<unknown> = Promise.resolve();
/** Số tệp đang đọc và đang chờ. Tệp chờ nằm trong bộ nhớ (tới 50 MB mỗi tệp) nên không cho xếp hàng vô hạn. */
let pending = 0;

/**
 * Lấy ảnh của từng trang trong PDF quét từ máy scan (F22). Máy scan thường nhúng mỗi trang một ảnh JPEG
 * (bộ lọc DCTDecode): lấy thẳng ảnh lớn nhất của trang, không cần dựng lại trang. Trang không có ảnh JPEG (quét đen
 * trắng nén CCITT, PDF xuất từ phần mềm) trả null để service báo trang đó cần chụp lại. Các trang dùng chung một ảnh
 * thì chung một vùng nhớ, không chép. Mỗi ảnh theo cùng giới hạn dung lượng như ảnh tải lên lẻ. Tệp hỏng, bung ra quá
 * lớn hay đọc quá `timeoutMs` thì PAPER_SHEET_IMAGE_INVALID; đang có quá nhiều tệp chờ thì RATE_LIMITED.
 */
export async function extractScannedPages(
  pdf: Buffer,
  timeoutMs = READ_TIMEOUT_MS,
): Promise<(Buffer | null)[]> {
  if (pending >= MAX_PENDING_FILES)
    throw new AppError(
      'RATE_LIMITED',
      'Hệ thống đang đọc nhiều tệp PDF khác. Gửi lại sau ít phút.',
    );
  pending++;
  const turn = queue
    .then(() => readInWorker(pdf, timeoutMs))
    .finally(() => pending--);
  queue = turn.catch(() => undefined);
  const reply = await turn;
  if ('pages' in reply)
    return reply.pages.map(
      (p) => p && Buffer.from(p.buffer, p.byteOffset, p.byteLength),
    );
  throw new AppError('PAPER_SHEET_IMAGE_INVALID', readerMessage(reply));
}

function readerMessage(
  reply: Exclude<ReaderReply, { pages: unknown }>,
): string {
  switch (reply.error) {
    case 'EMPTY':
      return 'Tệp PDF không có trang nào.';
    case 'TOO_MANY_PAGES':
      return `Tệp PDF tối đa ${PAPER_LIMITS.maxPdfPages} trang, mỗi trang một phiếu.`;
    case 'IMAGE_TOO_LARGE':
      return `Ảnh ở trang ${reply.page} vượt ${PAPER_LIMITS.maxImageBytes / 1024 / 1024} MB. Quét lại với độ phân giải thấp hơn (300 dpi là đủ).`;
    case 'TOO_SLOW':
      return 'Đọc tệp PDF quá lâu. Tách tệp thành nhiều phần nhỏ hoặc quét lại.';
    default:
      return 'Không đọc được tệp PDF.';
  }
}
