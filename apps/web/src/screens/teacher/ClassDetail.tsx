'use client';

import { useMemo, useState } from 'react';
import type {
  ClassDetail as ClassDetailView,
  ClassMemberView,
  Paginated,
  QuizSummary,
  RotateCodeResponse,
  LiveForm,
} from '@aquora/contracts';
import { validateLiveForm } from '@aquora/contracts';
import FormEditor from '../live/FormEditor';
import { Link, useNavigate, useParams } from '@/lib/router';
import { Link2, Mail, QrCode, RefreshCw, Upload, Users } from 'lucide-react';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  QrCard,
  SkelTable,
  StatusBadge,
  toast,
  type BadgeKind,
} from '../../ui';
import { P, BASE_URL } from '../../routes';
import { api, errorMessage } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { Forbidden } from './Gate';
import { dayShort, dmy } from './format';
import {
  getClass,
  getClassAssignments,
  getClassMembers,
  isClassForbidden,
  resendActivation,
  resendAllActivations,
  ts,
} from './classApi';
import { ClassGradebook } from './ClassGradebook';
import { ImportStudentsDialog } from './ImportStudentsDialog';

type Act = {
  id: string;
  title: string;
  kind: string;
  at: number;
  badge: BadgeKind;
  to: string;
};

/** Lớp, danh sách người học và hoạt động của lớp (hiện chỉ có bài giao, xem loadClass). */
async function loadClass(classId: string) {
  const [cls, members, assignments] = await Promise.all([
    getClass(classId),
    getClassMembers(classId),
    getClassAssignments(classId),
  ]);
  return { cls, members, assignments };
}

/** Quiz đã xuất bản của tôi để giao cho lớp (bản sửa luôn là nháp nên không lọt vào). */
async function loadPublished() {
  const page = await api<Paginated<QuizSummary>>('/quizzes', {
    query: { status: 'PUBLISHED', pageSize: 100 },
  });
  return page.data;
}

/** T-12 Chi tiết lớp: mã tham gia, QR, roster, hoạt động, lưu trữ. */
export default function ClassDetail() {
  const { classId = '' } = useParams();
  const nav = useNavigate();
  const q = useApiQuery(['class', classId], () => loadClass(classId), {
    enabled: !!classId,
  });
  const quizzes = useApiQuery('published-quizzes', loadPublished);
  const published = quizzes.data ?? [];

  const [qr, setQr] = useState(false);
  const [rotate, setRotate] = useState(false);
  const [removing, setRemoving] = useState<ClassMemberView | null>(null);
  const [archive, setArchive] = useState(false);
  const [picker, setPicker] = useState(false);
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formDraft, setFormDraft] = useState<LiveForm | null>(null);

  const assignments = q.data?.assignments;
  const acts = useMemo<Act[]>(
    () =>
      (assignments ?? []).map((x) => ({
        id: x.id,
        title: x.title,
        kind: 'Giao bài',
        at: ts(x.openedAt),
        badge: x.status === 'OPEN' ? 'assign-open' : 'assign-closed',
        to: x.status === 'OPEN' ? P.assignment(x.id) : P.report(x.id),
      })),
    [assignments],
  );

  if (q.error && isClassForbidden(q.error)) return <Forbidden />;

  if (q.state === 'loading')
    return (
      <TeacherShell active="Lớp" title="Lớp">
        <SkelTable heads={['Tên', 'Email', 'Tham gia', '']} rows={4} />
      </TeacherShell>
    );
  if (q.state === 'error' || !q.data)
    return (
      <TeacherShell active="Lớp" title="Lớp">
        <ErrorState title="Không tải được chi tiết lớp" onRetry={q.retry} />
      </TeacherShell>
    );

  const data = q.data;
  const { cls, members } = data;
  /** Sửa dữ liệu đang hiện sau khi ghi thành công, không tải lại cả trang. */
  const patch = (fn: (d: typeof data) => typeof data) =>
    q.setData((d) => fn(d ?? data));
  const setCls = (next: Partial<ClassDetailView>) =>
    patch((d) => ({ ...d, cls: { ...d.cls, ...next } }));

  /** Chạy một thao tác ghi; lỗi hiện toast, lớp không còn quyền thì tải lại để sang trang Không có quyền. */
  const run = async (fn: () => Promise<void>, fallback: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast(errorMessage(e, fallback), 'danger');
      void q.reload();
    } finally {
      setBusy(false);
    }
  };

  const handleResendOne = (member: ClassMemberView) => {
    void run(async () => {
      await resendActivation(cls.id, member.accountId);
      toast(`Đã gửi lại email kích hoạt cho ${member.name} (${member.email})`);
    }, 'Không gửi lại được email kích hoạt.');
  };

  const handleResendAll = () => {
    void run(async () => {
      const res = await resendAllActivations(cls.id);
      toast(`Đã gửi lại email kích hoạt cho ${res.resentCount} sinh viên`);
    }, 'Không gửi lại được email kích hoạt.');
  };

  const link = `${BASE_URL}${P.joinClass(cls.code)}`;
  const shortLink = link.replace(/^https?:\/\//, '');
  const copy = () => {
    void navigator.clipboard?.writeText(link);
    toast('Đã sao chép link');
  };
  const sub = cls.archived
    ? `Đã lưu trữ · tạo ${dmy(ts(cls.createdAt))}`
    : `Tạo ${dmy(ts(cls.createdAt))} · ${cls.memberCount} người học`;

  const head = (actions?: React.ReactNode) => ({
    title: cls.name,
    sub,
    actions,
  });

  return (
    <TeacherShell
      active="Lớp"
      {...head(
        cls.archived ? undefined : (
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="secondary" to={P.paperExams(cls.id)}>
              Kiểm tra giấy
            </Button>
            <Button variant="secondary" to={P.essayExams(cls.id)}>
              Bài tự luận
            </Button>
            <Button variant="secondary" to={P.classTools(cls.id)}>
              Chọn người, chia nhóm
            </Button>
            <Button
              variant="secondary"
              icon={Upload}
              onClick={() => setImporting(true)}
            >
              Nhập sinh viên
            </Button>
            <Button
              onClick={() => setPicker(true)}
              disabled={published.length === 0}
            >
              Giao bài cho lớp
            </Button>
          </div>
        ),
      )}
    >
      <ClassGradebook classId={classId} />
      <Card style={{ padding: 20, marginBottom: 20 }}>
        <h2 className="h3">Biểu mẫu vào live của lớp</h2>
        <p className="sm muted">
          Mẫu này được chụp khi mở phiên; bạn có thể chỉnh riêng từng phiên.
        </p>
        {formDraft === null ? (
          <>
            <p>
              {cls.liveForm
                ? `${cls.liveForm.fields.length} trường đã lưu`
                : 'Chưa đặt biểu mẫu mặc định.'}
            </p>
            {!cls.archived && (
              <Button
                onClick={() =>
                  setFormDraft(structuredClone(cls.liveForm ?? { fields: [] }))
                }
              >
                Chỉnh biểu mẫu
              </Button>
            )}
          </>
        ) : (
          <>
            <FormEditor value={formDraft} onChange={setFormDraft} />
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <Button
                disabled={busy || validateLiveForm(formDraft).length > 0}
                onClick={() =>
                  void run(async () => {
                    const saved = await api<ClassDetailView>(
                      `/classes/${classId}/live-form`,
                      { method: 'PATCH', body: { form: formDraft } },
                    );
                    setCls(saved);
                    setFormDraft(null);
                    toast('Đã lưu biểu mẫu live của lớp');
                  }, 'Không lưu được biểu mẫu.')
                }
              >
                Lưu biểu mẫu
              </Button>
              <Button variant="secondary" onClick={() => setFormDraft(null)}>
                Hủy
              </Button>
            </div>
          </>
        )}
      </Card>
      {cls.archived ? (
        <Card style={{ padding: '20px 24px' }}>
          <span className="label muted">Mã tham gia</span>
          <p className="sm muted" style={{ marginTop: 6 }}>
            Lớp đã lưu trữ nên không còn mã tham gia và không nhận thành viên
            hay hoạt động mới. Lịch sử và kết quả cũ được giữ nguyên.
          </p>
        </Card>
      ) : (
        <Card
          style={{
            padding: '20px 24px',
            display: 'flex',
            gap: 28,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              flex: 1,
              minWidth: 280,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <span className="label muted">Mã tham gia</span>
            <div
              className="num"
              style={{
                fontSize: 32,
                lineHeight: '40px',
                fontWeight: 600,
                letterSpacing: '.06em',
              }}
            >
              {cls.code}
            </div>
            <p className="sm muted">
              Người học nhập mã ở Vào lớp bằng mã, hoặc bấm Chiếu mã QR để cả
              lớp quét vào lớp ngay. Đổi mã khi mã bị lộ: mã QR đổi theo, mã cũ
              không nhận người mới, thành viên hiện tại giữ nguyên.
            </p>
            <span className="sm md num muted">{shortLink}</span>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              alignItems: 'stretch',
            }}
          >
            <Button icon={QrCode} onClick={() => setQr(true)}>
              Chiếu mã QR
            </Button>
            <Button variant="secondary" icon={Link2} onClick={copy}>
              Sao chép link
            </Button>
            <Button
              variant="secondary"
              icon={RefreshCw}
              onClick={() => setRotate(true)}
            >
              Đổi mã
            </Button>
          </div>
        </Card>
      )}

      <div
        style={{
          display: 'flex',
          gap: 24,
          alignItems: 'flex-start',
          flexWrap: 'wrap',
        }}
        className={qr ? 'blur-pii' : undefined}
      >
        <Card style={{ flex: '1 1 420px', minWidth: 0, overflow: 'hidden' }}>
          {members.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Chưa có người học nào"
              text="Chia sẻ mã tham gia, chiếu mã QR hoặc nhập danh sách sinh viên bằng file."
              action={
                cls.archived ? undefined : (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button icon={QrCode} onClick={() => setQr(true)}>
                      Chiếu mã QR
                    </Button>
                    <Button
                      variant="secondary"
                      icon={Upload}
                      onClick={() => setImporting(true)}
                    >
                      Nhập sinh viên
                    </Button>
                  </div>
                )
              }
            />
          ) : (
            <>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '12px 16px',
                  borderBottom: '1px solid var(--border)',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span className="label">Người học · {members.length}</span>
                  <span className="cap muted">
                    Loại khỏi lớp không xoá kết quả cũ
                  </span>
                </div>
                {!cls.archived && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    {members.some((m) => m.status === 'INACTIVE') && (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={Mail}
                        disabled={busy}
                        onClick={handleResendAll}
                      >
                        Gửi lại tất cả chưa kích hoạt
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={Upload}
                      onClick={() => setImporting(true)}
                    >
                      Nhập sinh viên
                    </Button>
                  </div>
                )}
              </div>
              <div style={{ maxHeight: 420, overflow: 'auto' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Tên</th>
                      <th>MSSV</th>
                      <th>Email</th>
                      <th>Trạng thái</th>
                      <th>Tham gia</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((m) => (
                      <tr key={m.accountId}>
                        <td className="md">
                          <Link to={P.classLearner(cls.id, m.accountId)}>
                            {m.name}
                          </Link>
                        </td>
                        <td className="num">{m.studentId || '—'}</td>
                        <td className="muted">{m.email}</td>
                        <td>
                          {m.status === 'INACTIVE' ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '2px 8px',
                                borderRadius: 4,
                                fontSize: 12,
                                fontWeight: 500,
                                color: 'var(--warning, #b45309)',
                                backgroundColor: 'var(--warning-bg)',
                              }}
                            >
                              Chưa kích hoạt
                            </span>
                          ) : (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '2px 8px',
                                borderRadius: 4,
                                fontSize: 12,
                                fontWeight: 500,
                                color: 'var(--success, #059669)',
                                backgroundColor: 'var(--success-bg)',
                              }}
                            >
                              Đã kích hoạt
                            </span>
                          )}
                        </td>
                        <td className="muted">Vào {dmy(ts(m.joinedAt))}</td>
                        <td style={{ textAlign: 'right' }}>
                          {!cls.archived && (
                            <div
                              style={{
                                display: 'inline-flex',
                                gap: 6,
                                alignItems: 'center',
                              }}
                            >
                              {m.status === 'INACTIVE' && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  icon={Mail}
                                  disabled={busy}
                                  onClick={() => handleResendOne(m)}
                                >
                                  Gửi lại kích hoạt
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                style={{ color: 'var(--danger)' }}
                                onClick={() => setRemoving(m)}
                              >
                                Loại khỏi lớp
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
        <Card
          style={{ flex: '0 1 360px', minWidth: 280, padding: '16px 20px' }}
        >
          <span className="label">Hoạt động của lớp</span>
          {acts.length === 0 ? (
            <p className="sm muted" style={{ marginTop: 8 }}>
              Lớp chưa có hoạt động nào.
            </p>
          ) : (
            <ul>
              {acts.map((a) => (
                <li
                  key={a.id}
                  style={{
                    display: 'flex',
                    gap: 12,
                    alignItems: 'center',
                    padding: '12px 0',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <Link
                    to={a.to}
                    className="md"
                    style={{
                      flex: 1,
                      color: 'var(--text)',
                      textDecoration: 'none',
                    }}
                  >
                    {a.title}
                  </Link>
                  <span className="sm muted">
                    {a.kind} · {dayShort(a.at)}
                  </span>
                  <StatusBadge kind={a.badge} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {!cls.archived && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button
            variant="ghost"
            style={{ color: 'var(--danger)' }}
            onClick={() => setArchive(true)}
          >
            Lưu trữ lớp
          </Button>
        </div>
      )}

      {qr && (
        <Dialog
          title="Quét để vào lớp"
          blur
          width={520}
          onClose={() => setQr(false)}
          actions={
            <>
              <Button variant="secondary" icon={Link2} onClick={copy}>
                Sao chép link
              </Button>
              <Button onClick={() => setQr(false)}>Đóng</Button>
            </>
          }
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 16,
              textAlign: 'center',
            }}
          >
            <p className="sm muted" style={{ marginTop: -8 }}>
              {cls.name}
            </p>
            <QrCard
              value={link}
              size={220}
              label={`Mã QR vào lớp ${cls.name}`}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span className="label muted">Hoặc nhập mã</span>
              <span
                className="num"
                style={{
                  fontSize: 40,
                  lineHeight: '48px',
                  fontWeight: 600,
                  letterSpacing: '.06em',
                }}
              >
                {cls.code}
              </span>
            </div>
            <p className="sm muted" style={{ maxWidth: 380 }}>
              Mở camera điện thoại và quét mã. Người học đăng nhập rồi vào lớp.
              Mã đổi thì mã QR trên màn hình này hết hiệu lực.
            </p>
          </div>
        </Dialog>
      )}
      {rotate && (
        <Dialog
          title="Đổi mã tham gia?"
          onClose={() => setRotate(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setRotate(false)}>
                Huỷ
              </Button>
              <Button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const { code } = await api<RotateCodeResponse>(
                      `/classes/${cls.id}/rotate-code`,
                      { method: 'POST' },
                    );
                    setCls({ code });
                    setRotate(false);
                    toast(`Đã đổi mã thành ${code}`);
                  }, 'Không đổi được mã tham gia.')
                }
              >
                Đổi mã
              </Button>
            </>
          }
        >
          Mã mới có hiệu lực ngay và mã QR đổi theo. Mã cũ không nhận người mới;
          thành viên hiện tại giữ nguyên.
        </Dialog>
      )}
      {removing && (
        <Dialog
          title={`Loại ${removing.name} khỏi lớp?`}
          onClose={() => setRemoving(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setRemoving(null)}>
                Huỷ
              </Button>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const id = removing.accountId;
                    await api(`/classes/${cls.id}/members/${id}`, {
                      method: 'DELETE',
                    });
                    patch((d) => ({
                      ...d,
                      cls: {
                        ...d.cls,
                        memberCount: Math.max(0, d.cls.memberCount - 1),
                      },
                      members: d.members.filter((m) => m.accountId !== id),
                    }));
                    setRemoving(null);
                    toast('Đã loại khỏi lớp');
                  }, 'Không loại được người học khỏi lớp.')
                }
              >
                Loại khỏi lớp
              </Button>
            </>
          }
        >
          Bài đã giao và kết quả cũ của họ giữ nguyên. Họ không nhận hoạt động
          mới của lớp này.
        </Dialog>
      )}
      {archive && (
        <Dialog
          title="Lưu trữ lớp?"
          onClose={() => setArchive(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setArchive(false)}>
                Huỷ
              </Button>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const next = await api<ClassDetailView>(
                      `/classes/${cls.id}/archive`,
                      { method: 'POST' },
                    );
                    setCls(next);
                    setArchive(false);
                    toast('Đã lưu trữ lớp');
                  }, 'Không lưu trữ được lớp.')
                }
              >
                Lưu trữ lớp
              </Button>
            </>
          }
        >
          Lớp sẽ không nhận thành viên hay hoạt động mới. Hoạt động đang mở vẫn
          tiếp tục và lịch sử được giữ nguyên.
        </Dialog>
      )}
      {picker && (
        <Dialog
          title="Chọn quiz để giao cho lớp"
          onClose={() => setPicker(false)}
          actions={
            <Button variant="ghost" onClick={() => setPicker(false)}>
              Huỷ
            </Button>
          }
        >
          <ul style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {published.map((x) => (
              <li key={x.id}>
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  style={{ justifyContent: 'space-between' }}
                  onClick={() =>
                    nav(`${P.quizHost(x.id)}?mode=assign&class=${cls.id}`)
                  }
                >
                  <span>{x.title}</span>
                  <span className="muted num">{x.questionCount} câu</span>
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
      {importing && (
        <ImportStudentsDialog
          classId={cls.id}
          className={cls.name}
          onClose={() => setImporting(false)}
          onSuccess={() => void q.reload()}
        />
      )}
    </TeacherShell>
  );
}
