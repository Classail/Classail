'use client';

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileDown,
  Lock,
  RotateCcw,
  Shuffle,
  Timer,
  Trash2,
} from 'lucide-react';
import {
  ATTENDANCE_LABELS,
  INCIDENT_ACTIONS,
  INCIDENT_ACTION_LABELS,
  ROOM_LIMITS,
  SEATING_ORDERS,
  SEATING_ORDER_LABELS,
  SEATING_SPACINGS,
  SEATING_SPACING_LABELS,
  seatFillOrder,
  seatLabels,
  type AttendanceStatus,
  type ExamParticipantView,
  type ExamSeatingDetail,
  type IncidentAction,
  type SeatingOrder,
  type SeatingReconcileReport,
  type SeatingSpacing,
} from '@aquora/contracts';
import { useNavigate, useParams } from '@/lib/router';
import { TeacherShell } from '../../shells';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Notice,
  SelectField,
  SkelCards,
  Tabs,
  TextArea,
  TextField,
  toast,
} from '../../ui';
import { P } from '../../routes';
import { errorMessage } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { Gate } from './Gate';
import { CELL_STYLE } from './ExamRoomEditor';
import {
  arrangeSeating,
  createIncident,
  deleteIncident,
  deleteSeating,
  downloadSeatingPdf,
  finishSeating,
  getSeating,
  moveSeat,
  reconcileSeating,
  reopenSeating,
  setAttendance,
  updateSeating,
} from './examRoomApi';

type Tab = 'seats' | 'proctor' | 'people' | 'reconcile';

const ATTENDANCE_COLOR: Record<AttendanceStatus, string> = {
  PRESENT: 'var(--success-bg)',
  ABSENT: 'var(--danger-bg)',
  LATE: 'var(--warning-bg)',
};

const vnTime = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });

/**
 * Buổi thi (F45 đến F47; BRD v1.0 RB-88 đến RB-92): xếp chỗ và đổi chỗ trên sơ đồ, mã đề theo ghế, chế độ coi thi
 * (điểm danh, vi phạm), kết thúc và mở lại, xuất PDF, đối chiếu với phiếu đã quét.
 */
export default function ExamSeating() {
  const { seatingId = '' } = useParams<{ seatingId: string }>();
  const q = useApiQuery(['exam-seating', seatingId], () =>
    getSeating(seatingId),
  );
  return (
    <Gate
      state={q.state}
      retry={q.retry}
      loading={
        <TeacherShell active="Phòng thi" title="Buổi thi">
          <SkelCards n={3} />
        </TeacherShell>
      }
      error={{ title: 'Không tải được buổi thi' }}
    >
      {q.data && <Seating initial={q.data} />}
    </Gate>
  );
}

function Seating({ initial }: { initial: ExamSeatingDetail }) {
  const navigate = useNavigate();
  const [s, setS] = useState(initial);
  const [tab, setTab] = useState<Tab>('seats');
  const [busy, setBusy] = useState(false);
  const open = s.status === 'OPEN';

  const run = async (
    fn: () => Promise<ExamSeatingDetail>,
    fallback: string,
    done?: string,
  ) => {
    setBusy(true);
    try {
      setS(await fn());
      if (done) toast(done);
    } catch (e) {
      toast(errorMessage(e, fallback));
    } finally {
      setBusy(false);
    }
  };

  const clockUrl = `/teacher/exam-clock?${new URLSearchParams({
    title: s.title,
    room: s.roomName,
    ...(s.startsAt ? { start: s.startsAt } : {}),
    ...(s.durationMin ? { duration: String(s.durationMin) } : {}),
  }).toString()}`;

  return (
    <TeacherShell
      active="Phòng thi"
      title={s.title}
      sub={`${s.className} · phòng ${s.roomName} · ${s.participants.length} dự thi · đã xếp ${s.seatedCount}${s.paperExamTitle ? ` · ${s.paperExamTitle} (${s.versionCodes.length} mã đề)` : ''}`}
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="secondary" icon={Timer} to={clockUrl}>
            Đồng hồ
          </Button>
          {open ? (
            <Button
              icon={Lock}
              disabled={busy}
              onClick={() =>
                window.confirm(
                  'Kết thúc buổi thi? Điểm danh và vi phạm được chốt; mở lại được trong 24 giờ.',
                ) &&
                void run(
                  () => finishSeating(s.id),
                  'Không kết thúc được buổi thi.',
                  'Đã kết thúc buổi thi',
                )
              }
            >
              Kết thúc
            </Button>
          ) : (
            <Button
              variant="secondary"
              icon={RotateCcw}
              disabled={busy}
              onClick={() =>
                void run(
                  () => reopenSeating(s.id),
                  'Không mở lại được buổi thi.',
                  'Đã mở lại buổi thi',
                )
              }
            >
              Mở lại
            </Button>
          )}
          <Button
            variant="ghost"
            icon={Trash2}
            iconOnly
            aria-label="Xoá buổi thi"
            onClick={async () => {
              if (!window.confirm('Xoá buổi thi này? Không khôi phục được.'))
                return;
              try {
                await deleteSeating(s.id);
                navigate(P.examRooms);
              } catch (e) {
                toast(errorMessage(e, 'Không xoá được buổi thi.'));
              }
            }}
          />
        </div>
      }
    >
      <div
        style={{
          display: 'grid',
          gap: 16,
          gridTemplateColumns: 'minmax(0, 1fr)',
        }}
      >
        {!open && (
          <Notice tone="success" title="Buổi thi đã kết thúc">
            Kết thúc lúc {s.finishedAt ? vnTime(s.finishedAt) : ''}; mở lại được
            tới {s.reopenUntil ? vnTime(s.reopenUntil) : ''}.
          </Notice>
        )}
        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <Tabs
            label="Buổi thi"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'seats', label: 'Xếp chỗ' },
              { id: 'proctor', label: 'Coi thi' },
              { id: 'people', label: 'Danh sách dự thi' },
              ...(s.paperExamId
                ? [{ id: 'reconcile' as const, label: 'Đối chiếu phiếu' }]
                : []),
            ]}
          />
          <span style={{ flex: 1 }} />
          {(
            [
              ['seat-list', 'Danh sách theo chỗ'],
              ['sign-sheet', 'Danh sách ký tên'],
              ['minutes', 'Biên bản'],
            ] as const
          ).map(([kind, label]) => (
            <Button
              key={kind}
              variant="ghost"
              size="sm"
              icon={FileDown}
              onClick={() =>
                void downloadSeatingPdf(s.id, kind, s.roomName).catch((e) =>
                  toast(errorMessage(e, 'Không tải được PDF.')),
                )
              }
            >
              {label}
            </Button>
          ))}
        </div>
        {tab === 'seats' && (
          <SeatsTab s={s} open={open} busy={busy} run={run} />
        )}
        {tab === 'proctor' && (
          <ProctorTab s={s} open={open} busy={busy} run={run} />
        )}
        {tab === 'people' && (
          <PeopleTab s={s} open={open} busy={busy} run={run} />
        )}
        {tab === 'reconcile' && <ReconcileTab seatingId={s.id} />}
      </div>
    </TeacherShell>
  );
}

type Run = (
  fn: () => Promise<ExamSeatingDetail>,
  fallback: string,
  done?: string,
) => Promise<void>;

function SeatMap({
  s,
  selected,
  highlight,
  onSeat,
}: {
  s: ExamSeatingDetail;
  selected: string | null;
  highlight?: Set<number>;
  onSeat: (index: number, person: ExamParticipantView | undefined) => void;
}) {
  const labels = useMemo(() => seatLabels(s.layout), [s.layout]);
  const bySeat = useMemo(
    () =>
      new Map(
        s.participants
          .filter((p) => p.seatIndex !== null)
          .map((p) => [p.seatIndex as number, p]),
      ),
    [s.participants],
  );
  // Ô nhỏ dần theo số cột; sơ đồ rộng hơn khung thì cuộn ngang bên trong, không làm tràn cả trang.
  const size = s.layout.cols > 14 ? 60 : s.layout.cols > 8 ? 68 : 84;
  const board = (
    <div
      style={{
        textAlign: 'center',
        padding: 6,
        borderRadius: 8,
        background: 'var(--ink)',
        color: 'var(--surface)',
        fontWeight: 600,
        fontSize: 13,
      }}
    >
      Bảng
    </div>
  );
  return (
    <div style={{ overflowX: 'auto', maxWidth: '100%', minWidth: 0 }}>
      <div style={{ display: 'grid', gap: 8, width: 'max-content' }}>
        {s.layout.board === 'TOP' && board}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${s.layout.cols}, ${size}px)`,
            gap: 4,
          }}
        >
          {s.layout.cells.map((c, i) => {
            const p = bySeat.get(i);
            const usable = c === 'SEAT';
            return (
              <button
                key={i}
                type="button"
                disabled={!usable}
                onClick={() => usable && onSeat(i, p)}
                aria-label={
                  usable
                    ? `Ghế ${labels[i]}${p ? `: ${p.name}` : ', trống'}`
                    : undefined
                }
                style={{
                  ...CELL_STYLE[c],
                  height: size * 0.72,
                  borderRadius: 8,
                  padding: 2,
                  display: 'grid',
                  alignContent: 'center',
                  gap: 1,
                  fontSize: 10,
                  lineHeight: 1.15,
                  cursor: usable ? 'pointer' : 'default',
                  color: 'var(--ink)',
                  background: p?.attendance
                    ? ATTENDANCE_COLOR[p.attendance]
                    : highlight?.has(i)
                      ? 'var(--warning-bg)'
                      : CELL_STYLE[c].background,
                  outline:
                    p && p.accountId === selected
                      ? '3px solid var(--primary)'
                      : 'none',
                }}
              >
                {labels[i] && (
                  <span style={{ fontWeight: 600 }}>
                    {labels[i]}
                    {p?.versionCode ? ` · ${p.versionCode}` : ''}
                  </span>
                )}
                {p && (
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {p.name.split(' ').slice(-2).join(' ')}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {s.layout.board === 'BOTTOM' && board}
      </div>
    </div>
  );
}

function SeatsTab({
  s,
  open,
  busy,
  run,
}: {
  s: ExamSeatingDetail;
  open: boolean;
  busy: boolean;
  run: Run;
}) {
  const [order, setOrder] = useState<SeatingOrder>(s.order ?? 'RANDOM');
  const [spacing, setSpacing] = useState<SeatingSpacing>(s.spacing ?? 'EVERY');
  const [selected, setSelected] = useState<string | null>(null);
  const capacity = seatFillOrder(s.layout, spacing).length;
  const unseated = s.participants.filter((p) => p.seatIndex === null);

  const onSeat = (index: number, person: ExamParticipantView | undefined) => {
    if (!open) return;
    if (selected) {
      if (person?.accountId === selected) {
        setSelected(null);
        return;
      }
      void run(
        () => moveSeat(s.id, { accountId: selected, seatIndex: index }),
        'Không đổi được chỗ.',
      );
      setSelected(null);
    } else if (person) setSelected(person.accountId);
  };

  return (
    <div
      style={{
        display: 'grid',
        gap: 16,
        gridTemplateColumns: 'minmax(0, 1fr)',
      }}
    >
      <Card
        style={{
          padding: 16,
          display: 'flex',
          gap: 12,
          flexWrap: 'wrap',
          alignItems: 'end',
        }}
      >
        <SelectField
          label="Cách xếp"
          value={order}
          onChange={(e) => setOrder(e.target.value as SeatingOrder)}
          options={SEATING_ORDERS.map((o) => ({
            value: o,
            label: SEATING_ORDER_LABELS[o],
          }))}
        />
        <SelectField
          label="Giãn cách"
          value={spacing}
          onChange={(e) => setSpacing(e.target.value as SeatingSpacing)}
          options={SEATING_SPACINGS.map((o) => ({
            value: o,
            label: SEATING_SPACING_LABELS[o],
          }))}
        />
        <Button
          icon={Shuffle}
          disabled={!open || busy}
          onClick={() =>
            (s.seatedCount === 0 ||
              window.confirm(
                'Xếp lại sẽ thay toàn bộ chỗ hiện tại. Tiếp tục?',
              )) &&
            void run(
              () => arrangeSeating(s.id, { order, spacing }),
              'Không xếp được chỗ.',
              'Đã xếp chỗ',
            )
          }
        >
          {s.seatedCount ? 'Xếp lại' : 'Xếp chỗ'}
        </Button>
        <p className="sm muted" style={{ flexBasis: '100%' }}>
          {capacity} ghế dùng được với cách giãn cách này cho{' '}
          {s.participants.length} người
          {capacity < s.participants.length
            ? ` · thiếu ${s.participants.length - capacity} ghế`
            : ''}
          . Bấm một người trên sơ đồ rồi bấm ghế khác để đổi chỗ hay chuyển sang
          ghế trống.
          {s.versionCodes.length >= 2 &&
            ` Mã đề gán theo ghế; ${s.versionConflicts ? `còn ${s.versionConflicts} cặp ghế kề trùng mã` : 'không cặp ghế kề nào trùng mã'}.`}
        </p>
      </Card>
      <Card style={{ padding: 16 }}>
        <SeatMap s={s} selected={selected} onSeat={onSeat} />
      </Card>
      {unseated.length > 0 && (
        <Card style={{ padding: 16, display: 'grid', gap: 8 }}>
          <h3 className="h3">Chưa có ghế ({unseated.length})</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {unseated.map((p) => (
              <Button
                key={p.accountId}
                size="sm"
                variant={selected === p.accountId ? 'purple' : 'secondary'}
                onClick={() =>
                  setSelected(selected === p.accountId ? null : p.accountId)
                }
                disabled={!open}
              >
                {p.name}
              </Button>
            ))}
          </div>
          <p className="sm muted">
            Chọn một người rồi bấm ghế trống trên sơ đồ.
          </p>
        </Card>
      )}
    </div>
  );
}

function ProctorTab({
  s,
  open,
  busy,
  run,
}: {
  s: ExamSeatingDetail;
  open: boolean;
  busy: boolean;
  run: Run;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [behavior, setBehavior] = useState('');
  const [action, setAction] = useState<IncidentAction>('REMIND');
  const [note, setNote] = useState(s.note);
  const person = s.participants.find((p) => p.accountId === selected);
  const count = (st: AttendanceStatus) =>
    s.participants.filter((p) => p.attendance === st).length;

  const mark = (status: AttendanceStatus | null) =>
    person &&
    void run(
      () => setAttendance(s.id, { accountId: person.accountId, status }),
      'Không điểm danh được.',
    );

  return (
    <div
      style={{
        display: 'grid',
        gap: 16,
        gridTemplateColumns: 'minmax(0, 1fr)',
      }}
    >
      <Card style={{ padding: 16, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <Badge bg="var(--success-bg)">Có mặt {count('PRESENT')}</Badge>
        <Badge bg="#FFF0D6">Đến muộn {count('LATE')}</Badge>
        <Badge bg="var(--danger-bg)">Vắng {count('ABSENT')}</Badge>
        <Badge bg="#F3EFFA">
          Chưa điểm danh {s.participants.filter((p) => !p.attendance).length}
        </Badge>
        {open && (
          <Button
            size="sm"
            variant="secondary"
            icon={CheckCircle2}
            disabled={busy}
            onClick={async () => {
              for (const p of s.participants.filter((x) => !x.attendance))
                await setAttendance(s.id, {
                  accountId: p.accountId,
                  status: 'PRESENT',
                })
                  .then(() => undefined)
                  .catch(() => undefined);
              void run(() => getSeating(s.id), 'Không tải lại được.');
            }}
          >
            Còn lại có mặt hết
          </Button>
        )}
      </Card>
      <div
        style={{
          display: 'grid',
          gap: 16,
          gridTemplateColumns: 'minmax(0, 1fr) minmax(260px, 340px)',
          alignItems: 'start',
        }}
      >
        <Card style={{ padding: 16 }}>
          <SeatMap
            s={s}
            selected={selected}
            onSeat={(_, p) => setSelected(p?.accountId ?? null)}
          />
        </Card>
        <div style={{ display: 'grid', gap: 12 }}>
          <Card style={{ padding: 16, display: 'grid', gap: 8 }}>
            {person ? (
              <>
                <h3 className="h3">{person.name}</h3>
                <p className="sm muted">
                  {person.studentId ?? 'Chưa có MSSV'} · ghế{' '}
                  {person.seatLabel ?? '—'}
                  {person.versionCode ? ` · mã đề ${person.versionCode}` : ''}
                  {person.attendance
                    ? ` · ${ATTENDANCE_LABELS[person.attendance]}${person.arrivedAt ? ` lúc ${vnTime(person.arrivedAt)}` : ''}`
                    : ''}
                </p>
                {open && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <Button
                      size="sm"
                      variant="success"
                      onClick={() => mark('PRESENT')}
                    >
                      Có mặt
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => mark('LATE')}
                    >
                      Đến muộn
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => mark('ABSENT')}
                    >
                      Vắng
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => mark(null)}
                    >
                      Bỏ
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <p className="sm muted">
                Bấm một ghế trên sơ đồ để điểm danh hay ghi vi phạm cho người
                ngồi đó.
              </p>
            )}
          </Card>
          {open && (
            <Card style={{ padding: 16, display: 'grid', gap: 8 }}>
              <h3 className="h3">Ghi vi phạm</h3>
              <p className="sm muted">
                {person
                  ? `Cho ${person.name}`
                  : 'Chung cho phòng (chưa chọn người)'}
              </p>
              <TextField
                label="Hành vi"
                placeholder="Sử dụng tài liệu"
                value={behavior}
                maxLength={ROOM_LIMITS.incidentMaxLength}
                onChange={(e) => setBehavior(e.target.value)}
              />
              <SelectField
                label="Xử lý"
                value={action}
                onChange={(e) => setAction(e.target.value as IncidentAction)}
                options={INCIDENT_ACTIONS.map((a) => ({
                  value: a,
                  label: INCIDENT_ACTION_LABELS[a],
                }))}
              />
              <Button
                disabled={busy || !behavior.trim()}
                onClick={() => {
                  void run(
                    () =>
                      createIncident(s.id, {
                        accountId: person?.accountId ?? null,
                        behavior: behavior.trim(),
                        action,
                      }),
                    'Không ghi được vi phạm.',
                    'Đã ghi vi phạm',
                  );
                  setBehavior('');
                }}
              >
                Ghi vi phạm
              </Button>
            </Card>
          )}
        </div>
      </div>
      <Card style={{ padding: 16, display: 'grid', gap: 8 }}>
        <h3 className="h3">Vi phạm ({s.incidents.length})</h3>
        {s.incidents.length === 0 ? (
          <p className="sm muted">Chưa có.</p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>
            {s.incidents.map((i) => (
              <li key={i.id} className="sm">
                {vnTime(i.at)} · {i.studentName ?? 'Chung'} · {i.behavior} ·{' '}
                {INCIDENT_ACTION_LABELS[i.action]}
                {open && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void run(
                        () => deleteIncident(s.id, i.id),
                        'Không xoá được vi phạm.',
                      )
                    }
                  >
                    Xoá
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <TextArea
          label="Ghi chú chung của phòng thi (vào biên bản)"
          rows={3}
          value={note}
          disabled={!open}
          maxLength={ROOM_LIMITS.noteMaxLength}
          onChange={(e) => setNote(e.target.value)}
        />
        {open && note !== s.note && (
          <div>
            <Button
              size="sm"
              onClick={() =>
                void run(
                  () => updateSeating(s.id, { note }),
                  'Không lưu được ghi chú.',
                  'Đã lưu ghi chú',
                )
              }
            >
              Lưu ghi chú
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}

function PeopleTab({
  s,
  open,
  busy,
  run,
}: {
  s: ExamSeatingDetail;
  open: boolean;
  busy: boolean;
  run: Run;
}) {
  const ids = s.participants.map((p) => p.accountId);
  const save = (next: string[]) =>
    void run(
      () => updateSeating(s.id, { participantIds: next }),
      'Không đổi được danh sách dự thi.',
      'Đã cập nhật danh sách dự thi',
    );
  return (
    <div
      style={{
        display: 'grid',
        gap: 16,
        gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
      }}
    >
      <Card
        style={{ padding: 16, display: 'grid', gap: 8, alignContent: 'start' }}
      >
        <h3 className="h3">Dự thi ({s.participants.length})</h3>
        {s.participants.map((p) => (
          <div
            key={p.accountId}
            className="sm"
            style={{ display: 'flex', gap: 8, alignItems: 'center' }}
          >
            <span style={{ flex: 1 }}>
              {p.name} · {p.studentId ?? 'chưa có MSSV'} · ghế{' '}
              {p.seatLabel ?? '—'}
              {p.versionCode ? ` · ${p.versionCode}` : ''}
            </span>
            {open && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => save(ids.filter((x) => x !== p.accountId))}
              >
                Bỏ
              </Button>
            )}
          </div>
        ))}
      </Card>
      <Card
        style={{ padding: 16, display: 'grid', gap: 8, alignContent: 'start' }}
      >
        <h3 className="h3">
          Trong lớp, không dự thi ở buổi này ({s.notParticipating.length})
        </h3>
        {s.notParticipating.length === 0 ? (
          <p className="sm muted">Cả lớp đều trong danh sách dự thi.</p>
        ) : (
          s.notParticipating.map((p) => (
            <div
              key={p.accountId}
              className="sm"
              style={{ display: 'flex', gap: 8, alignItems: 'center' }}
            >
              <span style={{ flex: 1 }}>
                {p.name} · {p.studentId ?? 'chưa có MSSV'}
              </span>
              {open && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => save([...ids, p.accountId])}
                >
                  Thêm
                </Button>
              )}
            </div>
          ))
        )}
        <p className="sm muted">
          Thi nhiều phòng: tạo mỗi phòng một buổi cùng bài giấy; máy chủ chặn
          xếp một sinh viên ở hai buổi.
        </p>
      </Card>
    </div>
  );
}

function ReconcileTab({ seatingId }: { seatingId: string }) {
  const q = useApiQuery(['seating-reconcile', seatingId], () =>
    reconcileSeating(seatingId),
  );
  const section = (title: string, rows: string[]) => (
    <Card style={{ padding: 16, display: 'grid', gap: 6 }}>
      <h3 className="h3">
        {title} ({rows.length})
      </h3>
      {rows.length === 0 ? (
        <p className="sm muted">Không có.</p>
      ) : (
        <ul className="sm" style={{ margin: 0, paddingLeft: 18 }}>
          {rows.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      )}
    </Card>
  );
  const fmt = (p: { name: string; studentId: string | null }) =>
    `${p.name} · ${p.studentId ?? 'chưa có MSSV'}`;
  return (
    <Gate
      state={q.state}
      retry={q.retry}
      loading={<SkelCards n={2} />}
      error={{ title: 'Không đối chiếu được' }}
    >
      {q.data ? (
        <div style={{ display: 'grid', gap: 12 }}>
          <p className="sm muted">
            So điểm danh với phiếu đã xác nhận của bài kiểm tra giấy (RB-92).
            Chỉ báo để bạn xử lý, không tự sửa phiếu hay điểm.
          </p>
          {section(
            'Có mặt nhưng chưa có phiếu',
            q.data.presentWithoutSheet.map(fmt),
          )}
          {section('Vắng nhưng có phiếu', q.data.absentWithSheet.map(fmt))}
          {section(
            'Sai mã đề so với ghế',
            q.data.wrongVersion.map(
              (w: SeatingReconcileReport['wrongVersion'][number]) =>
                `${w.name}: được gán ${w.expected}, phiếu ghi ${w.actual ?? 'không đọc được'}`,
            ),
          )}
          {section(
            'Phiếu không thuộc buổi thi nào của bài',
            q.data.sheetsOutsideSeatings.map(
              (x) => `MSSV ${x.studentId ?? 'không đọc được'}`,
            ),
          )}
        </div>
      ) : (
        <EmptyState title="Không có dữ liệu" text="Thử tải lại trang." />
      )}
    </Gate>
  );
}
