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
} from '@aquora/contracts';
import { Button, Dialog, toast } from '../../ui';
import { errorMessage } from '../../lib/api';
import { importStudents, previewImportStudents } from './classApi';

const OUTCOME_LABELS: Record<
  ImportStudentOutcome,
  { label: string; color: string; bg: string }
> = {
  VALID: {
    label: 'Hợp lệ (tài khoản mới)',
    color: 'var(--success, #059669)',
    bg: '#ecfdf5',
  },
  EXISTING_ACCOUNT: {
    label: 'Đã có tài khoản',
    color: 'var(--info, #2563eb)',
    bg: '#eff6ff',
  },
  ALREADY_IN_CLASS: {
    label: 'Đã ở trong lớp',
    color: 'var(--muted-foreground, #6b7280)',
    bg: '#f3f4f6',
  },
  DUPLICATE_IN_FILE: {
    label: 'MSSV trùng trong file',
    color: 'var(--danger, #dc2626)',
    bg: '#fef2f2',
  },
  DUPLICATE_STUDENT_ID_DIFF_EMAIL: {
    label: 'MSSV trùng với email khác',
    color: 'var(--danger, #dc2626)',
    bg: '#fef2f2',
  },
  INVALID_EMAIL: {
    label: 'Email không hợp lệ',
    color: 'var(--danger, #dc2626)',
    bg: '#fef2f2',
  },
  MISSING_STUDENT_ID: {
    label: 'Thiếu MSSV',
    color: 'var(--danger, #dc2626)',
    bg: '#fef2f2',
  },
  MISSING_NAME: {
    label: 'Thiếu họ tên',
    color: 'var(--danger, #dc2626)',
    bg: '#fef2f2',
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
      h.includes('mã') ||
      h === 'student_id' ||
      h === 'studentid',
  );
  let nameIdx = headers.findIndex(
    (h) =>
      h.includes('họ và tên') ||
      h.includes('họ tên') ||
      h === 'tên' ||
      h === 'name' ||
      h.includes('fullname'),
  );
  let emailIdx = headers.findIndex(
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

  const handleDownloadTemplate = () => {
    const csv =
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

    if (!file.name.endsWith('.csv')) {
      toast('Vui lòng chọn file định dạng .csv', 'danger');
      return;
    }

    setFileName(file.name);
    setLoading(true);

    try {
      const text = await file.text();
      const rows = parseCsvContent(text);
      if (rows.length === 0) {
        toast('File không có dữ liệu hoặc sai định dạng.', 'danger');
        setLoading(false);
        return;
      }
      if (rows.length > 500) {
        toast('File vượt quá giới hạn tối đa 500 dòng.', 'danger');
        setLoading(false);
        return;
      }

      setParsedRows(rows);
      const res = await previewImportStudents(classId, rows);
      setPreview(res);
    } catch (err) {
      toast(errorMessage(err, 'Lỗi khi đọc file hoặc xem trước.'), 'danger');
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
        `Đã nhập ${res.totalAdded} sinh viên vào lớp (${res.newAccountsCreated} tài khoản mới tạo và gửi liên kết kích hoạt).`,
      );
      onSuccess();
      onClose();
    } catch (err) {
      toast(errorMessage(err, 'Không thể nhập sinh viên vào lớp.'), 'danger');
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog
      title="Nhập danh sách sinh viên vào lớp"
      width={720}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose} disabled={importing}>
            Huỷ
          </Button>
          {preview && (
            <Button
              disabled={importing || preview.validCount === 0}
              onClick={() => void handleConfirmImport()}
            >
              {importing
                ? 'Đang nhập...'
                : `Nhập ${preview.validCount} sinh viên`}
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
            background: 'var(--surface, #f9fafb)',
            borderRadius: 8,
            border: '1px solid var(--border)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FileSpreadsheet size={24} style={{ color: 'var(--primary)' }} />
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>
                File mẫu chuẩn HCMUS (.csv)
              </div>
              <div className="sm muted">
                Gồm 3 cột: MSSV, Họ và tên, Email (tối đa 500 sinh viên)
              </div>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            icon={Download}
            onClick={handleDownloadTemplate}
          >
            Tải file mẫu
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
                {fileName ? fileName : 'Chọn file danh sách sinh viên'}
              </p>
              <p className="sm muted" style={{ marginTop: 4 }}>
                Hỗ trợ định dạng .csv (tối đa 500 dòng)
              </p>
            </div>
            <input
              id={fileInputId}
              type="file"
              accept=".csv"
              style={{ display: 'none' }}
              onChange={(e) => void handleFileChange(e)}
            />
            <label htmlFor={fileInputId}>
              <span className="btn btn-secondary">
                {loading ? 'Đang đọc file...' : 'Tải lên từ máy tính'}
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
                <span className="chip">Tổng cộng: {preview.total}</span>
                <span
                  className="chip"
                  style={{
                    color: 'var(--success, #059669)',
                    fontWeight: 600,
                  }}
                >
                  <CheckCircle2
                    size={14}
                    style={{ display: 'inline', marginRight: 4 }}
                  />
                  Hợp lệ: {preview.validCount}
                </span>
                {preview.errorCount > 0 && (
                  <span
                    className="chip"
                    style={{
                      color: 'var(--danger, #dc2626)',
                      fontWeight: 600,
                    }}
                  >
                    <AlertCircle
                      size={14}
                      style={{ display: 'inline', marginRight: 4 }}
                    />
                    Lỗi: {preview.errorCount}
                  </span>
                )}
              </div>
              <input
                id={fileInputId}
                type="file"
                accept=".csv"
                style={{ display: 'none' }}
                onChange={(e) => void handleFileChange(e)}
              />
              <label htmlFor={fileInputId}>
                <span className="btn btn-ghost btn-sm">Chọn file khác</span>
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
                    <th style={{ width: 48 }}>Dòng</th>
                    <th style={{ width: 100 }}>MSSV</th>
                    <th>Họ và tên</th>
                    <th>Email</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.items.map((item: ImportPreviewItem) => {
                    const meta = OUTCOME_LABELS[item.outcome] ?? {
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
              <span>
                Sinh viên chưa có tài khoản sẽ được tạo tài khoản chờ kích hoạt
                và nhận email liên kết kích hoạt. Sinh viên đã có tài khoản sẽ
                được thêm ngay vào lớp.
              </span>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
