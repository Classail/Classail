'use client';

import { activityLabel } from '../../lib/gradebook';
import { useState } from 'react';
import type { ClassGradebook as Gradebook } from '@aquora/contracts';
import { Download, GraduationCap } from 'lucide-react';
import { api, downloadFile, errorMessage } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  SkelTable,
  toast,
} from '../../ui';
import { Forbidden } from './Gate';
import { isClassForbidden } from './classApi';

/** Bảng điểm lấy trực tiếp từ các hoạt động đã công bố (RB-60). */
export function ClassGradebook({ classId }: { classId: string }) {
  const q = useApiQuery(['gradebook', classId], () =>
    api<Gradebook>(`/classes/${classId}/gradebook`),
  );
  const [busy, setBusy] = useState(false);
  if (q.error && isClassForbidden(q.error)) return <Forbidden />;
  if (q.state === 'loading')
    return <SkelTable heads={['MSSV', 'Họ và tên', 'Trung bình']} rows={3} />;
  if (q.state === 'error' || !q.data)
    return <ErrorState title="Không tải được bảng điểm" onRetry={q.retry} />;
  const gb = q.data;
  const download = async () => {
    setBusy(true);
    try {
      await downloadFile(
        `/classes/${classId}/gradebook.xlsx`,
        'bang-diem.xlsx',
      );
    } catch (e) {
      toast(errorMessage(e, 'Không tải được bảng điểm. Thử lại.'), 'danger');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ padding: 20, marginBottom: 20 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
          marginBottom: 16,
        }}
      >
        <div>
          <h2 className="h3">Bảng điểm</h2>
          <p className="sm muted">
            Điểm thang 10. Ô chưa tham gia để trống và không tính vào trung
            bình.
          </p>
        </div>
        <Button
          icon={Download}
          variant="secondary"
          disabled={busy}
          onClick={() => void download()}
        >
          {busy ? 'Đang tải…' : 'Xuất Excel (.xlsx)'}
        </Button>
      </div>
      {gb.rows.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Lớp chưa có sinh viên"
          text="Thêm sinh viên vào lớp để theo dõi điểm."
        />
      ) : gb.columns.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Chưa có điểm đã công bố"
          text="Bảng điểm sẽ hiện khi bài được đóng hoặc phiên trực tiếp kết thúc."
        />
      ) : (
        <div
          style={{ overflowX: 'auto' }}
          tabIndex={0}
          role="region"
          aria-label="Bảng điểm lớp"
        >
          <table className="table">
            <caption className="sr-only">Bảng điểm {gb.className}</caption>
            <thead>
              <tr>
                <th scope="col">MSSV</th>
                <th scope="col">Họ và tên</th>
                <th scope="col">Trạng thái</th>
                {gb.columns.map((c) => (
                  <th scope="col" key={c.activityId}>
                    {c.title}
                    <div className="cap muted">
                      {activityLabel[c.type]}
                      <br />
                      {new Date(c.publishedAt).toLocaleDateString('vi-VN')}
                    </div>
                  </th>
                ))}
                <th scope="col">Trung bình (thang 10)</th>
              </tr>
            </thead>
            <tbody>
              {gb.rows.map((r) => (
                <tr key={r.accountId}>
                  <td>{r.studentId ?? '—'}</td>
                  <th scope="row">{r.name}</th>
                  <td>
                    {r.left ? (
                      <Badge tone="neutral">Đã rời lớp</Badge>
                    ) : r.activated ? (
                      'Đã kích hoạt'
                    ) : (
                      'Chưa kích hoạt'
                    )}
                  </td>
                  {r.cells.map((c, i) => (
                    <td key={gb.columns[i].activityId}>
                      {c ? (
                        <>
                          {c.grade10}
                          <div className="cap muted">
                            {c.correctCount}/{gb.columns[i].questionCount} câu
                            đúng
                          </div>
                        </>
                      ) : (
                        <span aria-label="Chưa tham gia">—</span>
                      )}
                    </td>
                  ))}
                  <td>
                    <strong>{r.average10 ?? '—'}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
