import { PDFArray, PDFDocument, PDFDict, PDFName, PDFRawStream } from 'pdf-lib';
import { PAPER_LIMITS } from '@classail/contracts';
import { AppError } from '../../common/errors/app-error';

/**
 * Lấy ảnh của từng trang trong PDF quét từ máy scan (F22). Máy scan thường nhúng mỗi trang một ảnh JPEG
 * (bộ lọc DCTDecode): lấy thẳng ảnh lớn nhất của trang, không cần dựng lại trang. Trang không có ảnh JPEG (quét đen
 * trắng nén CCITT, PDF xuất từ phần mềm) trả null để service báo trang đó cần chụp lại.
 */
export async function extractScannedPages(
  pdf: Buffer,
): Promise<(Buffer | null)[]> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(pdf, {
      ignoreEncryption: false,
      updateMetadata: false,
    });
  } catch {
    throw new AppError('PAPER_SHEET_IMAGE_INVALID', 'Không đọc được tệp PDF.');
  }
  const pages = doc.getPages();
  if (pages.length === 0)
    throw new AppError(
      'PAPER_SHEET_IMAGE_INVALID',
      'Tệp PDF không có trang nào.',
    );
  if (pages.length > PAPER_LIMITS.maxPdfPages)
    throw new AppError(
      'PAPER_SHEET_IMAGE_INVALID',
      `Tệp PDF tối đa ${PAPER_LIMITS.maxPdfPages} trang, mỗi trang một phiếu.`,
    );

  return pages.map((page) => {
    const resources = page.node.Resources();
    const xobjects = resources?.lookupMaybe(PDFName.of('XObject'), PDFDict);
    if (!xobjects) return null;
    let best: Uint8Array | null = null;
    for (const [, ref] of xobjects.entries()) {
      const stream = doc.context.lookup(ref);
      if (!(stream instanceof PDFRawStream)) continue;
      const subtype = stream.dict.get(PDFName.of('Subtype'));
      const filter = stream.dict.get(PDFName.of('Filter'));
      const dct = PDFName.of('DCTDecode');
      const isJpeg =
        filter === dct ||
        (filter instanceof PDFArray && filter.asArray().includes(dct));
      if (subtype !== PDFName.of('Image') || !isJpeg) continue;
      if (!best || stream.contents.length > best.length) best = stream.contents;
    }
    return best ? Buffer.from(best) : null;
  });
}
