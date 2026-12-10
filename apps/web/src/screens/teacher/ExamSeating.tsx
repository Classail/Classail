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
  INCIDENT_ACTIONS,
  ROOM_LIMITS,
  SEATING_ORDERS,
  SEATING_SPACINGS,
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
import { useNavigate, useParams } from '@aquora/web-core/router';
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
} from '@aquora/ui';
import { P } from '../../routes';
import { errorMessage } from '@aquora/web-core/api';
import { useApiQuery } from '@aquora/web-core/query';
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
import { common, useLocaleTag, useT } from '@aquora/web-core/i18n';
import { gExamRoom } from '@/lib/i18n/messages/g-exam-room';

type Tab = 'seats' | 'proctor' | 'people' | 'reconcile';

const ATTENDANCE_COLOR: Record<AttendanceStatus, string> = {
  PRESENT: 'var(--success-bg)',
  ABSENT: 'var(--danger-bg)',
  LATE: 'var(--warning-bg)',
};

const shortTime = (iso: string, tag: string) =>
  new Date(iso).toLocaleString(tag, {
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
  const t = useT(gExamRoom);
  return (
    <Gate
      state={q.state}
      retry={q.retry}
      apiError={q.error}
      loading={
        <TeacherShell active="examRooms" title={t('seating.loadingTitle')}>
          <SkelCards n={3} />
        </TeacherShell>
      }
      error={{ title: t('seating.loadFailed') }}
    >
      {q.data && <Seating initial={q.data} />}
    </Gate>
  );
}

function Seating({ initial }: { initial: ExamSeatingDetail }) {
  const navigate = useNavigate();
  const t = useT(gExamRoom);
  const tag = useLocaleTag();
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
      active="examRooms"
      title={s.title}
      sub={`${t('seating.sub', { className: s.className, room: s.roomName, count: s.participants.length, seated: s.seatedCount })}${s.paperExamTitle ? ` · ${t('seating.paperSuffix', { title: s.paperExamTitle, count: s.versionCodes.length })}` : ''}`}
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="secondary" icon={Timer} to={clockUrl}>
            {t('seating.clock')}
          </Button>
          {open ? (
            <Button
              icon={Lock}
              disabled={busy}
              onClick={() =>
                window.confirm(t('seating.finishConfirm')) &&
                void run(
                  () => finishSeating(s.id),
                  t('seating.finishFailed'),
                  t('seating.finishedToast'),
                )
              }
            >
              {t('seating.finish')}
            </Button>
          ) : (
            <Button
              variant="secondary"
              icon={RotateCcw}
              disabled={busy}
              onClick={() =>
                void run(
                  () => reopenSeating(s.id),
                  t('seating.reopenFailed'),
                  t('seating.reopened'),
                )
              }
            >
              {t('seating.reopen')}
            </Button>
          )}
          <Button
            variant="ghost"
            icon={Trash2}
            iconOnly
            aria-label={t('seating.deleteLabel')}
            onClick={async () => {
              if (!window.confirm(t('seating.deleteConfirm'))) return;
              try {
                await deleteSeating(s.id);
                navigate(P.examRooms);
              } catch (e) {
                toast(errorMessage(e, t('seating.deleteFailed')));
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
          <Notice tone="success" title={t('seating.finishedTitle')}>
            {t('seating.finishedText', {
              finished: s.finishedAt ? shortTime(s.finishedAt, tag) : '',
              until: s.reopenUntil ? shortTime(s.reopenUntil, tag) : '',
            })}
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
            label={t('seating.tabsLabel')}
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'seats', label: t('seating.tabSeats') },
              { id: 'proctor', label: t('seating.tabProctor') },
              { id: 'people', label: t('seating.tabPeople') },
              ...(s.paperExamId
                ? [
                    {
                      id: 'reconcile' as const,
                      label: t('seating.tabReconcile'),
                    },
                  ]
                : []),
            ]}
          />
          <span style={{ flex: 1 }} />
          {(
            [
              ['seat-list', 'seating.pdfSeatList'],
              ['sign-sheet', 'seating.pdfSignSheet'],
              ['minutes', 'seating.pdfMinutes'],
            ] as const
          ).map(([kind, label]) => (
            <Button
              key={kind}
              variant="ghost"
              size="sm"
              icon={FileDown}
              onClick={() =>
                void downloadSeatingPdf(s.id, kind, s.roomName).catch((e) =>
                  toast(errorMessage(e, t('seating.pdfFailed'))),
                )
              }
            >
              {t(label)}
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
  const t = useT(gExamRoom);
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
      {t('board')}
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
                    ? p
                      ? t('seating.seatAria', {
                          label: labels[i] ?? '',
                          name: p.name,
                        })
                      : t('seating.seatAriaEmpty', { label: labels[i] ?? '' })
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
                  fontSize: 12,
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
  const t = useT(gExamRoom);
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
        t('seating.moveFailed'),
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
          label={t('seating.orderLabel')}
          value={order}
          onChange={(e) => setOrder(e.target.value as SeatingOrder)}
          options={SEATING_ORDERS.map((o) => ({
            value: o,
            label: t(`order.${o}`),
          }))}
        />
        <SelectField
          label={t('seating.spacingLabel')}
          value={spacing}
          onChange={(e) => setSpacing(e.target.value as SeatingSpacing)}
          options={SEATING_SPACINGS.map((o) => ({
            value: o,
            label: t(`spacing.${o}`),
          }))}
        />
        <Button
          variant="secondary"
          icon={Shuffle}
          disabled={!open || busy}
          onClick={() =>
            (s.seatedCount === 0 ||
              window.confirm(t('seating.rearrangeConfirm'))) &&
            void run(
              () => arrangeSeating(s.id, { order, spacing }),
              t('seating.arrangeFailed'),
              t('seating.arranged'),
            )
          }
        >
          {s.seatedCount ? t('seating.rearrange') : t('seating.arrange')}
        </Button>
        <p className="sm muted" style={{ flexBasis: '100%' }}>
          {t('seating.capacity', {
            capacity,
            count: s.participants.length,
          })}
          {capacity < s.participants.length
            ? ` · ${t('seating.shortBy', { n: s.participants.length - capacity })}`
            : ''}
          . {t('seating.moveHelp')}
          {s.versionCodes.length >= 2 &&
            ` ${
              s.versionConflicts
                ? t('seating.versionsConflict', { n: s.versionConflicts })
                : t('seating.versionsOk')
            }`}
        </p>
      </Card>
      <Card style={{ padding: 16 }}>
        <SeatMap s={s} selected={selected} onSeat={onSeat} />
      </Card>
      {unseated.length > 0 && (
        <Card style={{ padding: 16, display: 'grid', gap: 8 }}>
          <h3 className="h3">
            {t('seating.unseated', { count: unseated.length })}
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {unseated.map((p) => (
              <Button
                key={p.accountId}
                size="sm"
                variant="soft"
                aria-pressed={selected === p.accountId}
                onClick={() =>
                  setSelected(selected === p.accountId ? null : p.accountId)
                }
                disabled={!open}
              >
                {p.name}
              </Button>
            ))}
          </div>
          <p className="sm muted">{t('seating.unseatedHelp')}</p>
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
  const t = useT(gExamRoom);
  const tc = useT(common);
  const tag = useLocaleTag();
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
      t('seating.attendanceFailed'),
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
        <Badge bg="var(--success-bg)">
          {t('seating.countPresent', { n: count('PRESENT') })}
        </Badge>
        <Badge tone="warning">
          {t('seating.countLate', { n: count('LATE') })}
        </Badge>
        <Badge bg="var(--danger-bg)">
          {t('seating.countAbsent', { n: count('ABSENT') })}
        </Badge>
        <Badge tone="neutral">
          {t('seating.countUnmarked', {
            n: s.participants.filter((p) => !p.attendance).length,
          })}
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
              void run(() => getSeating(s.id), t('seating.reloadFailed'));
            }}
          >
            {t('seating.markRestPresent')}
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
                  {person.studentId ?? t('seating.noStudentId')} ·{' '}
                  {t('seating.seat', { label: person.seatLabel ?? '—' })}
                  {person.versionCode
                    ? ` · ${t('seating.version', { code: person.versionCode })}`
                    : ''}
                  {person.attendance
                    ? ` · ${
                        person.arrivedAt
                          ? t('seating.arrivedAt', {
                              status: t(`attendance.${person.attendance}`),
                              time: shortTime(person.arrivedAt, tag),
                            })
                          : t(`attendance.${person.attendance}`)
                      }`
                    : ''}
                </p>
                {open && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <Button
                      size="sm"
                      variant="soft"
                      aria-pressed={person.attendance === 'PRESENT'}
                      onClick={() => mark('PRESENT')}
                    >
                      {t('attendance.PRESENT')}
                    </Button>
                    <Button
                      size="sm"
                      variant="soft"
                      aria-pressed={person.attendance === 'LATE'}
                      onClick={() => mark('LATE')}
                    >
                      {t('attendance.LATE')}
                    </Button>
                    <Button
                      size="sm"
                      variant="soft"
                      aria-pressed={person.attendance === 'ABSENT'}
                      onClick={() => mark('ABSENT')}
                    >
                      {t('attendance.ABSENT')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => mark(null)}
                    >
                      {t('seating.clearMark')}
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <p className="sm muted">{t('seating.pickSeatHelp')}</p>
            )}
          </Card>
          {open && (
            <Card style={{ padding: 16, display: 'grid', gap: 8 }}>
              <h3 className="h3">{t('seating.recordIncident')}</h3>
              <p className="sm muted">
                {person
                  ? t('seating.forPerson', { name: person.name })
                  : t('seating.forRoom')}
              </p>
              <TextField
                label={t('seating.behavior')}
                placeholder={t('seating.behaviorPlaceholder')}
                value={behavior}
                maxLength={ROOM_LIMITS.incidentMaxLength}
                onChange={(e) => setBehavior(e.target.value)}
              />
              <SelectField
                label={t('seating.handling')}
                value={action}
                onChange={(e) => setAction(e.target.value as IncidentAction)}
                options={INCIDENT_ACTIONS.map((a) => ({
                  value: a,
                  label: t(`action.${a}`),
                }))}
              />
              <Button
                variant="secondary"
                disabled={busy || !behavior.trim()}
                onClick={() => {
                  void run(
                    () =>
                      createIncident(s.id, {
                        accountId: person?.accountId ?? null,
                        behavior: behavior.trim(),
                        action,
                      }),
                    t('seating.incidentFailed'),
                    t('seating.incidentRecorded'),
                  );
                  setBehavior('');
                }}
              >
                {t('seating.recordIncident')}
              </Button>
            </Card>
          )}
        </div>
      </div>
      <Card style={{ padding: 16, display: 'grid', gap: 8 }}>
        <h3 className="h3">
          {t('seating.incidents', { count: s.incidents.length })}
        </h3>
        {s.incidents.length === 0 ? (
          <p className="sm muted">{t('seating.noneYet')}</p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>
            {s.incidents.map((i) => (
              <li key={i.id} className="sm">
                {shortTime(i.at, tag)} ·{' '}
                {i.studentName ?? t('seating.wholeRoom')} · {i.behavior} ·{' '}
                {t(`action.${i.action}`)}
                {open && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void run(
                        () => deleteIncident(s.id, i.id),
                        t('seating.deleteIncidentFailed'),
                      )
                    }
                  >
                    {tc('action.delete')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <TextArea
          label={t('seating.noteLabel')}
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
              variant="secondary"
              onClick={() =>
                void run(
                  () => updateSeating(s.id, { note }),
                  t('seating.noteFailed'),
                  t('seating.noteSaved'),
                )
              }
            >
              {t('seating.saveNote')}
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
  const t = useT(gExamRoom);
  const ids = s.participants.map((p) => p.accountId);
  const save = (next: string[]) =>
    void run(
      () => updateSeating(s.id, { participantIds: next }),
      t('seating.peopleFailed'),
      t('seating.peopleSaved'),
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
        <h3 className="h3">
          {t('seating.participants', { count: s.participants.length })}
        </h3>
        {s.participants.map((p) => (
          <div
            key={p.accountId}
            className="sm"
            style={{ display: 'flex', gap: 8, alignItems: 'center' }}
          >
            <span style={{ flex: 1 }}>
              {p.name} · {p.studentId ?? t('seating.noStudentIdLower')} ·{' '}
              {t('seating.seat', { label: p.seatLabel ?? '—' })}
              {p.versionCode ? ` · ${p.versionCode}` : ''}
            </span>
            {open && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => save(ids.filter((x) => x !== p.accountId))}
              >
                {t('seating.remove')}
              </Button>
            )}
          </div>
        ))}
      </Card>
      <Card
        style={{ padding: 16, display: 'grid', gap: 8, alignContent: 'start' }}
      >
        <h3 className="h3">
          {t('seating.notParticipating', {
            count: s.notParticipating.length,
          })}
        </h3>
        {s.notParticipating.length === 0 ? (
          <p className="sm muted">{t('seating.allIn')}</p>
        ) : (
          s.notParticipating.map((p) => (
            <div
              key={p.accountId}
              className="sm"
              style={{ display: 'flex', gap: 8, alignItems: 'center' }}
            >
              <span style={{ flex: 1 }}>
                {p.name} · {p.studentId ?? t('seating.noStudentIdLower')}
              </span>
              {open && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => save([...ids, p.accountId])}
                >
                  {t('seating.add')}
                </Button>
              )}
            </div>
          ))
        )}
        <p className="sm muted">{t('seating.multiRoomNote')}</p>
      </Card>
    </div>
  );
}

function ReconcileTab({ seatingId }: { seatingId: string }) {
  const q = useApiQuery(['seating-reconcile', seatingId], () =>
    reconcileSeating(seatingId),
  );
  const t = useT(gExamRoom);
  const section = (title: string, rows: string[]) => (
    <Card style={{ padding: 16, display: 'grid', gap: 6 }}>
      <h3 className="h3">
        {title} ({rows.length})
      </h3>
      {rows.length === 0 ? (
        <p className="sm muted">{t('seating.none')}</p>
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
    `${p.name} · ${p.studentId ?? t('seating.noStudentIdLower')}`;
  return (
    <Gate
      state={q.state}
      retry={q.retry}
      apiError={q.error}
      loading={<SkelCards n={2} />}
      error={{ title: t('seating.reconcileFailed') }}
    >
      {q.data ? (
        <div style={{ display: 'grid', gap: 12 }}>
          <p className="sm muted">{t('seating.reconcileIntro')}</p>
          {section(
            t('seating.presentNoSheet'),
            q.data.presentWithoutSheet.map(fmt),
          )}
          {section(
            t('seating.absentWithSheet'),
            q.data.absentWithSheet.map(fmt),
          )}
          {section(
            t('seating.wrongVersion'),
            q.data.wrongVersion.map(
              (w: SeatingReconcileReport['wrongVersion'][number]) =>
                t('seating.wrongVersionRow', {
                  name: w.name,
                  expected: w.expected,
                  actual: w.actual ?? t('seating.unreadable'),
                }),
            ),
          )}
          {section(
            t('seating.outside'),
            q.data.sheetsOutsideSeatings.map((x) =>
              t('seating.studentIdRow', {
                id: x.studentId ?? t('seating.unreadable'),
              }),
            ),
          )}
        </div>
      ) : (
        <EmptyState
          title={t('seating.noData')}
          text={t('seating.reloadPage')}
        />
      )}
    </Gate>
  );
}
