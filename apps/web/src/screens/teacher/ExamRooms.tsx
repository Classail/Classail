'use client';

import { useState } from 'react';
import { DoorOpen, Plus, Timer } from 'lucide-react';
import {
  ROOM_LIMITS,
  blankRoomLayout,
  type PaperExamSummary,
} from '@classail/contracts';
import { useNavigate } from '@classail/web-core/router';
import { TeacherShell } from '../../shells';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  SelectField,
  SkelCards,
  TextField,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { errorMessage } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { Gate } from './Gate';
import {
  createExamRoom,
  createSeating,
  listClassPaperExams,
  listExamRooms,
  listMyClasses,
  listSeatings,
} from './examRoomApi';
import { dmy } from './format';
import { common, tr, useT } from '@classail/web-core/i18n';
import { gExamRoom } from '@/lib/i18n/messages/g-exam-room';

/**
 * Phòng thi (F45 đến F47; BRD v1.0 BR-19): sơ đồ phòng của tôi và các buổi thi. Tạo sơ đồ mới hay buổi thi mới cho
 * một lớp trên một sơ đồ.
 */
export default function ExamRooms() {
  const navigate = useNavigate();
  const t = useT(gExamRoom);
  const tc = useT(common);
  const [creating, setCreating] = useState(false);
  const q = useApiQuery(['exam-rooms-home'], async () => {
    const [rooms, seatings] = await Promise.all([
      listExamRooms(),
      listSeatings(),
    ]);
    return { rooms, seatings };
  });

  const newRoom = async () => {
    try {
      const room = await createExamRoom({
        name: tr(gExamRoom, 'rooms.newRoomName', {
          n: (q.data?.rooms.length ?? 0) + 1,
        }),
        layout: blankRoomLayout(),
      });
      navigate(P.examRoom(room.id));
    } catch (e) {
      toast(errorMessage(e, tr(gExamRoom, 'rooms.createRoomFailed')));
    }
  };

  return (
    <TeacherShell
      active="examRooms"
      title={t('rooms.title')}
      sub={t('rooms.sub')}
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="secondary" icon={Timer} to={P.examClock}>
            {t('rooms.clock')}
          </Button>
          <Button
            variant="secondary"
            icon={DoorOpen}
            onClick={() => void newRoom()}
          >
            {t('rooms.newRoom')}
          </Button>
          <Button
            icon={Plus}
            onClick={() => setCreating(true)}
            disabled={!q.data?.rooms.length}
          >
            {t('rooms.newSession')}
          </Button>
        </div>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        loading={<SkelCards n={3} />}
        error={{ title: t('rooms.loadFailed') }}
      >
        {q.data && (
          <div style={{ display: 'grid', gap: 24 }}>
            <section style={{ display: 'grid', gap: 12 }}>
              <h2 className="h3">{t('rooms.sessions')}</h2>
              {q.data.seatings.length === 0 ? (
                <EmptyState
                  title={t('rooms.noSessionsTitle')}
                  text={
                    q.data.rooms.length
                      ? t('rooms.noSessionsWithRooms')
                      : t('rooms.noSessionsNoRooms')
                  }
                />
              ) : (
                q.data.seatings.map((s) => (
                  <Card key={s.id} style={{ padding: 16 }}>
                    <div
                      style={{
                        display: 'flex',
                        gap: 12,
                        alignItems: 'center',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <h3 className="h3">{s.title}</h3>
                        <p className="sm muted">
                          {t('rooms.sessionMeta', {
                            className: s.className,
                            room: s.roomName,
                            seated: s.seatedCount,
                            total: s.participantCount,
                          })}
                          {s.paperExamTitle ? ` · ${s.paperExamTitle}` : ''}
                          {s.startsAt
                            ? ` · ${dmy(Date.parse(s.startsAt))}`
                            : ''}
                        </p>
                      </div>
                      <Badge
                        bg={
                          s.status === 'OPEN'
                            ? 'var(--info-bg)'
                            : 'var(--success-bg)'
                        }
                      >
                        {s.status === 'OPEN'
                          ? t('rooms.open')
                          : t('rooms.finished')}
                      </Badge>
                      <Button variant="secondary" to={P.examSeating(s.id)}>
                        {tc('action.open')}
                      </Button>
                    </div>
                  </Card>
                ))
              )}
            </section>
            <section style={{ display: 'grid', gap: 12 }}>
              <h2 className="h3">{t('rooms.plans')}</h2>
              {q.data.rooms.length === 0 ? (
                <EmptyState
                  title={t('rooms.noPlansTitle')}
                  text={t('rooms.noPlansText')}
                />
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gap: 12,
                    gridTemplateColumns:
                      'repeat(auto-fill, minmax(220px, 1fr))',
                  }}
                >
                  {q.data.rooms.map((r) => (
                    <Card
                      key={r.id}
                      style={{ padding: 16, display: 'grid', gap: 8 }}
                    >
                      <h3 className="h3">{t('roomName', { name: r.name })}</h3>
                      <p className="sm muted">
                        {t('rooms.planMeta', {
                          rows: r.layout.rows,
                          cols: r.layout.cols,
                          seats: r.seatCount,
                        })}
                      </p>
                      <Button variant="secondary" to={P.examRoom(r.id)}>
                        {t('rooms.editPlan')}
                      </Button>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </Gate>
      {creating && q.data && (
        <CreateSeatingDialog
          rooms={q.data.rooms.map((r) => ({
            id: r.id,
            name: r.name,
            seats: r.seatCount,
          }))}
          onClose={() => setCreating(false)}
          onCreated={(id) => navigate(P.examSeating(id))}
        />
      )}
    </TeacherShell>
  );
}

function CreateSeatingDialog({
  rooms,
  onClose,
  onCreated,
}: {
  rooms: { id: string; name: string; seats: number }[];
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const t = useT(gExamRoom);
  const tc = useT(common);
  const classes = useApiQuery(['seating-classes'], () => listMyClasses());
  const [classId, setClassId] = useState('');
  const [roomId, setRoomId] = useState(rooms[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [paperExamId, setPaperExamId] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [duration, setDuration] = useState('90');
  const [busy, setBusy] = useState(false);
  const exams = useApiQuery(
    ['seating-paper-exams', classId],
    () => listClassPaperExams(classId),
    { enabled: Boolean(classId) },
  );
  const activeClasses = (classes.data?.data ?? []).filter((c) => !c.archived);

  const submit = async () => {
    if (!classId || !roomId || !title.trim()) {
      toast(tr(gExamRoom, 'rooms.createMissing'));
      return;
    }
    setBusy(true);
    try {
      const s = await createSeating({
        classId,
        roomId,
        title: title.trim(),
        paperExamId: paperExamId || null,
        startsAt: startsAt ? new Date(startsAt).toISOString() : null,
        durationMin: duration ? Number(duration) : null,
      });
      onCreated(s.id);
    } catch (e) {
      toast(errorMessage(e, tr(gExamRoom, 'rooms.createFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={t('rooms.newSession')}
      onClose={onClose}
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tc('action.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {t('rooms.create')}
          </Button>
        </>
      }
    >
      <div style={{ display: 'grid', gap: 12 }}>
        <SelectField
          label={t('rooms.class')}
          value={classId}
          onChange={(e) => {
            setClassId(e.target.value);
            setPaperExamId('');
          }}
          options={[
            {
              value: '',
              label: classes.data
                ? t('rooms.chooseClass')
                : tc('state.loading'),
            },
            ...activeClasses.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        <SelectField
          label={t('rooms.roomPlan')}
          value={roomId}
          onChange={(e) => setRoomId(e.target.value)}
          options={rooms.map((r) => ({
            value: r.id,
            label: t('rooms.roomOption', { name: r.name, seats: r.seats }),
          }))}
        />
        <TextField
          label={t('rooms.sessionName')}
          placeholder={t('rooms.sessionPlaceholder')}
          value={title}
          maxLength={ROOM_LIMITS.titleMaxLength}
          onChange={(e) => setTitle(e.target.value)}
        />
        <SelectField
          label={t('rooms.paperExam')}
          value={paperExamId}
          onChange={(e) => setPaperExamId(e.target.value)}
          disabled={!classId}
          options={[
            { value: '', label: t('rooms.noPaper') },
            ...(exams.data?.data ?? []).map((x: PaperExamSummary) => ({
              value: x.id,
              label: t('rooms.paperOption', {
                title: x.title,
                count: x.versionCount,
              }),
            })),
          ]}
        />
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <TextField
            label={t('rooms.startsAt')}
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
          />
          <TextField
            label={t('rooms.duration')}
            type="number"
            min={ROOM_LIMITS.duration.min}
            max={ROOM_LIMITS.duration.max}
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          />
        </div>
        <p className="sm muted">{t('rooms.dialogNote')}</p>
      </div>
    </Dialog>
  );
}
