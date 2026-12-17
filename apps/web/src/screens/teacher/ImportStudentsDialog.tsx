'use client';

import { useId, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Upload,
} from 'lucide-react';
import type {
  ImportPreviewItem,
  ImportStudentOutcome,
  ImportStudentRow,
  ImportStudentsPreviewResponse,
} from '@classail/contracts';
import { Button, Dialog, toast } from '@classail/ui';
import { errorMessage } from '@classail/web-core/api';
import { importStudents, previewImportStudents } from './classApi';
import { common, tr, useT } from '@classail/web-core/i18n';
import { eClass } from '../../lib/i18n/messages/e-class';

/** Màu theo kết quả kiểm tra từng dòng; nhãn lấy theo khoá `importStudents.outcome.<giá trị>`. */
const OUTCOME_STYLES: Record<
  ImportStudentOutcome,
  { color: string; bg: string }
> = {
  VALID: {
    color: 'var(--success)',
    bg: 'var(--success-bg)',
  },
  EXISTING_ACCOUNT: {
    color: 'var(--info)',
    bg: 'var(--info-bg)',
  },
  ALREADY_IN_CLASS: {
    color: 'var(--muted-foreground)',
    bg: 'var(--neutral-bg)',
  },
  DUPLICATE_IN_FILE: {
    color: 'var(--danger)',
    bg: 'var(--danger-bg)',
  },
  DUPLICATE_STUDENT_ID_DIFF_EMAIL: {
    color: 'var(--danger)',
    bg: 'var(--danger-bg)',
  },
  INVALID_STUDENT_ID: {
    color: 'var(--danger)',
    bg: 'var(--danger-bg)',
  },
  INVALID_EMAIL: {
    color: 'var(--danger)',
    bg: 'var(--danger-bg)',
  },
  MISSING_STUDENT_ID: {
    color: 'var(--danger)',
    bg: 'var(--danger-bg)',
  },
  MISSING_NAME: {
    color: 'var(--danger)',
    bg: 'var(--danger-bg)',
  },
};

/** Tách dòng CSV có hỗ trợ dấu phẩy/chấm phẩy/tab và chuỗi trong dấu nháy kép. */
function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

/** Đọc nội dung CSV sang danh sách ImportStudentRow. */
function parseCsvContent(content: string): ImportStudentRow[] {
  // Chuẩn hóa dòng và bỏ BOM nếu có
  const clean = content.replace(/^\uFEFF/, '').trim();
  const rawLines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (rawLines.length === 0) return [];

  const firstLine = rawLines[0];
  const delimiter = firstLine.includes('\t')
    ? '\t'
    : firstLine.includes(';')
      ? ';'
      : ',';

  const headers = parseCsvLine(firstLine, delimiter).map((h) =>
    h.toLowerCase().trim(),
  );

  let idIdx = headers.findIndex(
    (h) =>
      h === 'mssv' ||
      h.includes('mã') || // i18n-ignore: tên cột trong file nhập
      h === 'student_id' ||
      h === 'studentid',
  );
  let nameIdx = headers.findIndex(
    (h) =>
      h.includes('họ và tên') || // i18n-ignore: tên cột trong file nhập
      h.includes('họ tên') || // i18n-ignore
      h === 'tên' || // i18n-ignore
      h === 'name' ||
      h.includes('fullname'),
  );
  let emailIdx = headers.findIndex(
    // i18n-ignore: tên cột trong file nhập
    (h) => h.includes('email') || h.includes('thư'),
  );

  // Mặc định nếu không tìm thấy header rõ ràng: cột 0 = MSSV, 1 = Tên, 2 = Email
  if (idIdx === -1) idIdx = 0;
  if (nameIdx === -1) nameIdx = 1;
  if (emailIdx === -1) emailIdx = 2;

  const rows: ImportStudentRow[] = [];
  for (let i = 1; i < rawLines.length; i++) {
    const cols = parseCsvLine(rawLines[i], delimiter);
    if (cols.length === 0 || cols.every((c) => !c)) continue;
    rows.push({
      studentId: cols[idIdx] ?? '',
      name: cols[nameIdx] ?? '',
      email: cols[emailIdx] ?? '',
    });
  }
  return rows;
}

/** Chuyển tên cột Excel như A, B, AA sang index 0-based. */
function colRefToIndex(col: string): number {
  let index = 0;
  for (let i = 0; i < col.length; i++) {
    index = index * 26 + (col.charCodeAt(i) - 64);
  }
  return index - 1;
}

/** Đọc nội dung file Excel .xlsx (ZIP XML) sang danh sách ImportStudentRow. */
async function parseXlsxContent(
  buffer: ArrayBuffer,
): Promise<ImportStudentRow[]> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // Tìm End of Central Directory Record (EOCD) từ cuối file
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= 0 && i >= bytes.length - 65557; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error(tr(eClass, 'importStudents.xlsxInvalid'));
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  // Đọc danh mục tập tin trong ZIP
  let p = cdOffset;
  const files = new Map<
    string,
    { method: number; compSize: number; localOffset: number }
  >();
  for (let i = 0; i < totalEntries; i++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const fnLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commLen = view.getUint16(p + 32, true);
    const localOffset = view.getUint32(p + 42, true);
    const filename = new TextDecoder().decode(
      bytes.subarray(p + 46, p + 46 + fnLen),
    );
    files.set(filename, { method, compSize, localOffset });
    p += 46 + fnLen + extraLen + commLen;
  }

  const extractFileText = async (name: string): Promise<string | null> => {
    const key = Array.from(files.keys()).find(
      (k) => k.toLowerCase() === name.toLowerCase(),
    );
    if (!key) return null;
    const entry = files.get(key)!;
    if (view.getUint32(entry.localOffset, true) !== 0x04034b50) return null;
    const localFnLen = view.getUint16(entry.localOffset + 26, true);
    const localExtraLen = view.getUint16(entry.localOffset + 28, true);
    const dataStart = entry.localOffset + 30 + localFnLen + localExtraLen;
    const compressed = bytes.subarray(dataStart, dataStart + entry.compSize);

    if (entry.method === 0) {
      return new TextDecoder().decode(compressed);
    }
    if (entry.method === 8) {
      const ds = new DecompressionStream('deflate-raw');
      const stream = new Response(compressed).body?.pipeThrough(ds);
      if (!stream) return null;
      return await new Response(stream).text();
    }
    return null;
  };

  // Đọc bảng chuỗi dùng chung (sharedStrings.xml) nếu có
  const sstXml = await extractFileText('xl/sharedStrings.xml');
  const sharedStrings: string[] = [];
  if (sstXml && typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(sstXml, 'application/xml');
    const sis = doc.querySelectorAll('si');
    sis.forEach((si) => {
      const ts = Array.from(si.querySelectorAll('t')).map(
        (t) => t.textContent || '',
      );
      sharedStrings.push(ts.join(''));
    });
  }

  // Đọc worksheet đầu tiên
  let sheetXml = await extractFileText('xl/worksheets/sheet1.xml');
  if (!sheetXml) {
    const firstSheetKey = Array.from(files.keys()).find((k) =>
      k.toLowerCase().startsWith('xl/worksheets/sheet'),
    );
    if (firstSheetKey) {
      sheetXml = await extractFileText(firstSheetKey);
    }
  }
  if (!sheetXml || typeof DOMParser === 'undefined') {
    throw new Error(tr(eClass, 'importStudents.xlsxUnreadable'));
  }

  const doc = new DOMParser().parseFromString(sheetXml, 'application/xml');
  const rowsXml = doc.querySelectorAll('row');
  const table: string[][] = [];

  rowsXml.forEach((r) => {
    const rowCells: { col: number; val: string }[] = [];
    const cells = r.querySelectorAll('c');
    cells.forEach((c) => {
      const ref = c.getAttribute('r') || '';
      const colLetters = ref.replace(/[0-9]/g, '').toUpperCase();
      const colIdx = colLetters ? colRefToIndex(colLetters) : rowCells.length;
      const type = c.getAttribute('t');
      let val = '';
      if (type === 's') {
        const v = c.querySelector('v')?.textContent?.trim();
        const sIdx = v ? parseInt(v, 10) : -1;
        val =
          sIdx >= 0 && sIdx < sharedStrings.length ? sharedStrings[sIdx] : '';
      } else if (type === 'inlineStr') {
        val = Array.from(c.querySelectorAll('t'))
          .map((t) => t.textContent || '')
          .join('');
      } else {
        val = c.querySelector('v')?.textContent || '';
      }
      rowCells.push({ col: colIdx, val: val.trim() });
    });

    if (rowCells.length > 0) {
      const maxCol = Math.max(...rowCells.map((rc) => rc.col));
      const rowData: string[] = new Array(maxCol + 1).fill('');
      rowCells.forEach((rc) => {
        rowData[rc.col] = rc.val;
      });
      table.push(rowData);
    }
  });

  if (table.length === 0) return [];
  const headers = table[0].map((h) => h.toLowerCase().trim());
  let idIdx = headers.findIndex(
    (h) =>
      h === 'mssv' ||
      h.includes('mã') || // i18n-ignore: tên cột trong file nhập
      h === 'student_id' ||
      h === 'studentid',
  );
  let nameIdx = headers.findIndex(
    (h) =>
      h.includes('họ và tên') || // i18n-ignore: tên cột trong file nhập
      h.includes('họ tên') || // i18n-ignore
      h === 'tên' || // i18n-ignore
      h === 'name' ||
      h.includes('fullname'),
  );
  let emailIdx = headers.findIndex(
    // i18n-ignore: tên cột trong file nhập
    (h) => h.includes('email') || h.includes('thư'),
  );

  if (idIdx === -1) idIdx = 0;
  if (nameIdx === -1) nameIdx = 1;
  if (emailIdx === -1) emailIdx = 2;

  const rows: ImportStudentRow[] = [];
  for (let i = 1; i < table.length; i++) {
    const cols = table[i];
    if (!cols || cols.every((c) => !c)) continue;
    rows.push({
      studentId: cols[idIdx] ?? '',
      name: cols[nameIdx] ?? '',
      email: cols[emailIdx] ?? '',
    });
  }
  return rows;
}

interface ImportStudentsDialogProps {
  classId: string;
  className: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function ImportStudentsDialog({
  classId,
  className,
  onClose,
  onSuccess,
}: ImportStudentsDialogProps) {
  const fileInputId = useId();
  const [fileName, setFileName] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<ImportStudentRow[]>([]);
  const [preview, setPreview] = useState<ImportStudentsPreviewResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const t = useT(eClass);
  const tc = useT(common);

  const handleDownloadTemplate = () => {
    // Tệp mẫu: tiêu đề cột giữ tiếng Việt để bộ đọc nhận ra cột; dữ liệu mẫu HCMUS.
    const csv =
      // i18n-ignore
      'MSSV,Họ và tên,Email\n20120001,Nguyễn Văn A,a.nguyen@hcmus.edu.vn\n20120002,Trần Thị B,b.tran@hcmus.edu.vn\n20120003,Lê Văn C,c.le@hcmus.edu.vn\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mau_nhap_sinh_vien_${className.replace(/\s+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isCsv = file.name.endsWith('.csv');
    const isXlsx = file.name.endsWith('.xlsx');

    if (!isCsv && !isXlsx) {
      toast(t('importStudents.wrongType'), 'danger');
      return;
    }

    setFileName(file.name);
    setLoading(true);

    try {
      let rows: ImportStudentRow[] = [];
      if (isCsv) {
        const text = await file.text();
        rows = parseCsvContent(text);
      } else {
        const buffer = await file.arrayBuffer();
        rows = await parseXlsxContent(buffer);
      }

      if (rows.length === 0) {
        toast(t('importStudents.noData'), 'danger');
        setLoading(false);
        return;
      }
      if (rows.length > 500) {
        toast(t('importStudents.tooMany'), 'danger');
        setLoading(false);
        return;
      }

      setParsedRows(rows);
      const res = await previewImportStudents(classId, rows);
      setPreview(res);
    } catch (err) {
      toast(errorMessage(err, t('importStudents.readFailed')), 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!preview || parsedRows.length === 0 || importing) return;
    setImporting(true);
    try {
      const res = await importStudents(classId, parsedRows);
      toast(
        t('importStudents.done', {
          added: res.totalAdded,
          created: res.newAccountsCreated,
        }),
      );
      onSuccess();
      onClose();
    } catch (err) {
      toast(errorMessage(err, t('importStudents.failed')), 'danger');
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog
      title={t('importStudents.title')}
      width={720}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose} disabled={importing}>
            {tc('action.cancel')}
          </Button>
          {preview && (
            <Button
              disabled={importing || preview.validCount === 0}
              onClick={() => void handleConfirmImport()}
            >
              {importing
                ? t('importStudents.importing')
                : t(
                    preview.validCount === 1
                      ? 'importStudents.confirmOne'
                      : 'importStudents.confirmMany',
                    { count: preview.validCount },
                  )}
            </Button>
          )}
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '12px 16px',
            background: 'var(--surface)',
            borderRadius: 8,
            border: '1px solid var(--border)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FileSpreadsheet size={24} style={{ color: 'var(--primary)' }} />
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>
                {t('importStudents.templateTitle')}
              </div>
              <div className="sm muted">{t('importStudents.templateHint')}</div>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            icon={Download}
            onClick={handleDownloadTemplate}
          >
            {t('importStudents.downloadTemplate')}
          </Button>
        </div>

        {!preview ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              border: '2px dashed var(--border)',
              borderRadius: 8,
              padding: 36,
              gap: 12,
              textAlign: 'center',
            }}
          >
            <Upload size={36} className="muted" />
            <div>
              <p style={{ fontWeight: 600, margin: 0 }}>
                {fileName ? fileName : t('importStudents.choose')}
              </p>
              <p className="sm muted" style={{ marginTop: 4 }}>
                {t('importStudents.formats')}
              </p>
            </div>
            <input
              id={fileInputId}
              type="file"
              accept=".csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              style={{ display: 'none' }}
              onChange={(e) => void handleFileChange(e)}
            />
            <label htmlFor={fileInputId}>
              <span className="btn btn-secondary">
                {loading
                  ? t('importStudents.reading')
                  : t('importStudents.upload')}
              </span>
            </label>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                display: 'flex',
                gap: 12,
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="chip">
                  {t('importStudents.total', { count: preview.total })}
                </span>
                <span
                  className="chip"
                  style={{
                    color: 'var(--success)',
                    fontWeight: 600,
                  }}
                >
                  <CheckCircle2
                    size={14}
                    style={{ display: 'inline', marginRight: 4 }}
                  />
                  {t('importStudents.valid', { count: preview.validCount })}
                </span>
                {preview.errorCount > 0 && (
                  <span
                    className="chip"
                    style={{
                      color: 'var(--danger)',
                      fontWeight: 600,
                    }}
                  >
                    <AlertCircle
                      size={14}
                      style={{ display: 'inline', marginRight: 4 }}
                    />
                    {t('importStudents.errors', { count: preview.errorCount })}
                  </span>
                )}
              </div>
              <input
                id={fileInputId}
                type="file"
                accept=".csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                style={{ display: 'none' }}
                onChange={(e) => void handleFileChange(e)}
              />
              <label htmlFor={fileInputId}>
                <span className="btn btn-ghost btn-sm">
                  {t('importStudents.chooseAnother')}
                </span>
              </label>
            </div>

            <div
              style={{
                maxHeight: 320,
                overflowY: 'auto',
                border: '1px solid var(--border)',
                borderRadius: 6,
              }}
            >
              <table className="table" style={{ fontSize: 13 }}>
                <thead>
                  <tr>
                    <th style={{ width: 48 }}>{t('importStudents.row')}</th>
                    <th style={{ width: 100 }}>
                      {t('importStudents.studentId')}
                    </th>
                    <th>{t('importStudents.name')}</th>
                    <th>{t('importStudents.email')}</th>
                    <th>{t('importStudents.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.items.map((item: ImportPreviewItem) => {
                    const style = OUTCOME_STYLES[item.outcome];
                    const meta = style
                      ? {
                          ...style,
                          label: t(`importStudents.outcome.${item.outcome}`),
                        }
                      : {
                          label: item.outcome,
                          color: 'var(--text)',
                          bg: 'transparent',
                        };
                    return (
                      <tr key={item.row}>
                        <td className="muted">{item.row}</td>
                        <td className="num">{item.studentId || '—'}</td>
                        <td className="md">{item.name || '—'}</td>
                        <td className="muted">{item.email || '—'}</td>
                        <td>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: 4,
                              fontSize: 12,
                              fontWeight: 500,
                              color: meta.color,
                              backgroundColor: meta.bg,
                            }}
                          >
                            {meta.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="sm muted" style={{ display: 'flex', gap: 6 }}>
              <Info size={16} style={{ flexShrink: 0 }} />
              <span>{t('importStudents.note')}</span>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
