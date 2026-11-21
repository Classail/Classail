'use client';

import { useState } from 'react';
import { CheckCheck, Megaphone, ScanLine } from 'lucide-react';
import type { EssayPageView } from '@aquora/contracts';
import { useParams } from '@/lib/router';
import { TeacherShell } from '../../shells';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Notice,
  SkelTable,
  Tabs,
  TextField,
  toast,
} from '../../ui';
import { P } from '../../routes';
import { errorMessage, fieldErrors } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import {
  PAGE_ISSUE,
  SCRIPT_STATUS,
  approveConfidentScripts,
  formatPoints,
  getEssayExam,
  listEssayPages,
  listEssayScripts,
  publishEssayExam,
  resolveEssayPage,
} from './essayApi';
import { ESSAY_STATUS } from './EssayExams';

type Tab = 'scripts' | 'pages';

/**
 * Bài làm và duyệt của một bài tự luận (F30, BRD v0.9 BR-TEA-15, RB-77 đến RB-82): danh sách bài làm theo MSSV, duyệt
 * hàng loạt bài chắc chắn, xử lý trang chờ (gán MSSV và số trang hoặc bỏ), công bố vào bảng điểm lớp.
 */
export default function EssayReview() {
  const { examId = '' } = useParams<{ examId: string }>();
  const exam = useApiQuery(['essay-exam', examId], () => getEssayExam(examId));
  const scripts = useApiQuery(['essay-scripts', examId], () =>
    listEssayScripts(examId),
  );
  const pages = useApiQuery(['essay-pages', examId, 'NEEDS_REVIEW'], () =>
    listEssayPages(examId, 'NEEDS_REVIEW'),
  );
  const [tab, setTab] = useState<Tab>('scripts');
  const [busy, setBusy] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [resolving, setResolving] = useState<EssayPageView | null>(null);

  if (exam.state === 'loading')
    return (
      <TeacherShell active="Lớp" title="Bài làm">
        <SkelTable heads={['MSSV', 'Họ tên', 'Trang', 'Trạng thái', 'Điểm']} />
      </TeacherShell>
    );
  if (exam.state === 'error' || !exam.data)
    return (
      <TeacherShell active="Lớp" title="Bài làm">
        <ErrorState title="Không tải được bài tự luận" onRetry={exam.retry} />
      </TeacherShell>
    );

  const e = exam.data;
  const published = e.status === 'PUBLISHED';
  const list = scripts.data ?? [];
  const waiting = pages.data ?? [];
  const approved = list.filter((s) => s.status === 'APPROVED').length;
  const totalPoints = e.questions.reduce((s, q) => s + q.maxPoints, 0);

  const refresh = () => {
    scripts.retry();
    pages.retry();
  };

  const approveConfident = async () => {
    setBusy(true);
    try {
      const r = await approveConfidentScripts(e.id);
      toast(
        r.approvedCount
          ? `Đã duyệt ${r.approvedCount} bài; ${r.skippedCount} bài cần duyệt từng bài.`
          : 'Không có bài nào đủ chắc chắn để duyệt hàng loạt.',
      );
      refresh();
    } catch (err) {
      toast(errorMessage(err, 'Không duyệt hàng loạt được.'));
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    setBusy(true);
    try {
      exam.setData(await publishEssayExam(e.id));
      setConfirmPublish(false);
      toast('Đã công bố điểm. Sinh viên xem được điểm và nhận xét.');
    } catch (err) {
      toast(errorMessage(err, 'Chưa công bố được.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <TeacherShell
      active="Lớp"
      title={e.title}
      sub={`${e.className} · ${list.length} bài làm · ${approved} đã duyệt · thang ${formatPoints(totalPoints)} điểm`}
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="ghost" to={P.essayExam(e.id)}>
            Đề và rubric
          </Button>
          {!published && (
            <>
              <Button
                variant="secondary"
                icon={CheckCheck}
                onClick={() => void approveConfident()}
                disabled={busy}
              >
                Duyệt bài chắc chắn
              </Button>
              <Button
                icon={Megaphone}
                onClick={() => setConfirmPublish(true)}
                disabled={busy || list.length === 0}
              >
                Công bố điểm
              </Button>
            </>
          )}
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Badge bg={ESSAY_STATUS[e.status].bg}>
            {ESSAY_STATUS[e.status].label}
          </Badge>
          {!e.aiEnabled && (
            <span className="sm muted">AI đang tắt: chấm tay toàn bộ</span>
          )}
        </div>
        {published ? (
          <Notice tone="success" title="Đã công bố">
            Điểm đã vào bảng điểm lớp theo thang 10 và không sửa được nữa. Ảnh
            bài làm tự xoá sau 30 ngày kể từ khi công bố; điểm và nhận xét giữ
            nguyên.
          </Notice>
        ) : (
          <Notice tone="info" title="AI chỉ gợi ý">
            Mở từng bài để xem chữ AI chép cạnh ảnh câu trả lời, sửa điểm rồi
            duyệt. Duyệt hàng loạt chỉ áp dụng cho bài mà mọi câu đều trên
            ngưỡng tin cậy; câu "Cần chấm tay" phải chấm trong từng bài.
          </Notice>
        )}

        <Tabs<Tab>
          label="Bài làm và trang chờ"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'scripts', label: `Bài làm (${list.length})` },
            { id: 'pages', label: `Trang chờ xử lý (${waiting.length})` },
          ]}
        />

        {tab === 'scripts' &&
          (scripts.state === 'loading' ? (
            <SkelTable
              heads={['MSSV', 'Họ tên', 'Trang', 'Trạng thái', 'Điểm']}
            />
          ) : scripts.state === 'error' ? (
            <ErrorState
              title="Không tải được bài làm"
              onRetry={scripts.retry}
            />
          ) : list.length === 0 ? (
            <Card>
              <EmptyState
                icon={ScanLine}
                title="Chưa có bài làm"
                text="Dùng app Aquora dành cho giảng viên để chụp từng trang phiếu tự luận; các trang được gom theo MSSV."
              />
            </Card>
          ) : (
            <Card style={{ padding: 0, overflowX: 'auto' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>MSSV</th>
                    <th>Họ tên</th>
                    <th>Trang</th>
                    <th>Trạng thái</th>
                    <th>Điểm (thang 10)</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.map((s) => (
                    <tr key={s.id}>
                      <td className="mono">{s.studentId ?? '—'}</td>
                      <td>{s.studentName ?? 'Ngoài danh sách lớp'}</td>
                      <td>
                        {s.pagesReceived}/{e.pageCount}
                      </td>
                      <td>
                        <Badge bg={SCRIPT_STATUS[s.status].bg}>
                          {SCRIPT_STATUS[s.status].label}
                        </Badge>
                      </td>
                      <td>
                        {s.grade10 === null ? '—' : formatPoints(s.grade10)}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <Button
                          size="sm"
                          variant="ghost"
                          to={P.essayScript(s.id)}
                        >
                          {s.status === 'APPROVED' || published
                            ? 'Xem'
                            : 'Chấm'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          ))}

        {tab === 'pages' &&
          (pages.state === 'loading' ? (
            <SkelTable
              heads={['MSSV', 'Họ tên', 'Trang', 'Trạng thái', 'Điểm']}
            />
          ) : waiting.length === 0 ? (
            <Card>
              <EmptyState
                icon={CheckCheck}
                title="Không có trang chờ"
                text="Mọi trang đã đọc được mã QR hoặc MSSV và đã gom vào bài làm."
              />
            </Card>
          ) : (
            <div
              style={{
                display: 'grid',
                gap: 16,
                gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
              }}
            >
              {waiting.map((p) => (
                <Card
                  key={p.id}
                  style={{ padding: 12, display: 'grid', gap: 8 }}
                >
                  {p.imageUrl ? (
                    <img
                      src={p.imageUrl}
                      alt="Ảnh trang chờ xử lý"
                      style={{
                        width: '100%',
                        aspectRatio: '210 / 297',
                        objectFit: 'cover',
                        borderRadius: 12,
                        background: 'var(--muted)',
                      }}
                    />
                  ) : (
                    <span className="sm muted">Ảnh đã xoá</span>
                  )}
                  <span className="sm">
                    {p.issues.map((i) => PAGE_ISSUE[i]).join(' · ') ||
                      'Chưa gom được'}
                  </span>
                  {!published && (
                    <Button size="sm" onClick={() => setResolving(p)}>
                      Xử lý trang
                    </Button>
                  )}
                </Card>
              ))}
            </div>
          ))}
      </div>

      {confirmPublish && (
        <Dialog
          title="Công bố điểm?"
          onClose={() => setConfirmPublish(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirmPublish(false)}>
                Huỷ
              </Button>
              <Button onClick={() => void publish()} disabled={busy}>
                Công bố
              </Button>
            </>
          }
        >
          <p>
            Điểm thang 10 của {approved} bài đã duyệt vào bảng điểm lớp, sinh
            viên xem được điểm và nhận xét. Sau khi công bố không sửa điểm được
            nữa. Phải duyệt hết bài làm và xử lý hết trang chờ trước.
          </p>
        </Dialog>
      )}

      {resolving && (
        <ResolvePageDialog
          page={resolving}
          pageCount={e.pageCount}
          onClose={() => setResolving(null)}
          onDone={() => {
            setResolving(null);
            refresh();
          }}
        />
      )}
    </TeacherShell>
  );
}

/** Gán trang chờ cho MSSV và số trang, hoặc bỏ trang (RB-77). */
function ResolvePageDialog({
  page,
  pageCount,
  onClose,
  onDone,
}: {
  page: EssayPageView;
  pageCount: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [studentId, setStudentId] = useState(page.studentId ?? '');
  const [pageNo, setPageNo] = useState(String(page.page ?? 1));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (reject: boolean) => {
    setBusy(true);
    setErrors({});
    try {
      await resolveEssayPage(
        page.id,
        reject
          ? { reject: true }
          : { studentId: studentId.trim(), page: Number(pageNo) },
      );
      toast(reject ? 'Đã bỏ trang.' : 'Đã gom trang vào bài làm.');
      onDone();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err, 'Chưa xử lý được trang.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Xử lý trang chờ"
      onClose={onClose}
      width={640}
      actions={
        <>
          <Button
            variant="ghost"
            onClick={() => void submit(true)}
            disabled={busy}
          >
            Bỏ trang
          </Button>
          <Button onClick={() => void submit(false)} disabled={busy}>
            Gom vào bài làm
          </Button>
        </>
      }
    >
      <div style={{ display: 'grid', gap: 12 }}>
        {page.imageUrl && (
          <img
            src={page.imageUrl}
            alt="Ảnh trang chờ xử lý"
            style={{ width: '100%', borderRadius: 12 }}
          />
        )}
        <TextField
          label="MSSV"
          inputMode="numeric"
          value={studentId}
          error={errors.studentId}
          onChange={(ev) => setStudentId(ev.target.value)}
        />
        <TextField
          label={`Trang số (1 đến ${pageCount})`}
          type="number"
          min={1}
          max={pageCount}
          value={pageNo}
          error={errors.page}
          onChange={(ev) => setPageNo(ev.target.value)}
        />
      </div>
    </Dialog>
  );
}
