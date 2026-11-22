'use client';

import { useState } from 'react';
import { DoorOpen, Plus, Timer } from 'lucide-react';
import {
  ROOM_LIMITS,
  blankRoomLayout,
  type PaperExamSummary,
} from '@aquora/contracts';
import { useNavigate } from '@/lib/router';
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
} from '../../ui';
import { P } from '../../routes';
import { errorMessage } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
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

/**
 * Phòng thi (F45 đến F47; BRD v1.0 BR-19): sơ đồ phòng của tôi và các buổi thi. Tạo sơ đồ mới hay buổi thi mới cho
 * một lớp trên một sơ đồ.
 */
export default function ExamRooms() {
  const navigate = useNavigate();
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
        name: `Phòng mới ${(q.data?.rooms.length ?? 0) + 1}`,
        layout: blankRoomLayout(),
      });
      navigate(P.examRoom(room.id));
    } catch (e) {
      toast(errorMessage(e, 'Không tạo được sơ đồ phòng.'));
    }
  };

  return (
    <TeacherShell
      active="Phòng thi"
      title="Phòng thi"
      sub="Dựng sơ đồ phòng theo cấu trúc thật, xếp sinh viên vào chỗ, gán mã đề theo chỗ, điểm danh và lập biên bản."
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="secondary" icon={Timer} to={P.examClock}>
            Đồng hồ phòng thi
          </Button>
          <Button
            variant="secondary"
            icon={DoorOpen}
            onClick={() => void newRoom()}
          >
            Sơ đồ phòng mới
          </Button>
          <Button
            icon={Plus}
            onClick={() => setCreating(true)}
            disabled={!q.data?.rooms.length}
          >
            Buổi thi mới
          </Button>
        </div>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        loading={<SkelCards n={3} />}
        error={{ title: 'Không tải được phòng thi' }}
      >
        {q.data && (
          <div style={{ display: 'grid', gap: 24 }}>
            <section style={{ display: 'grid', gap: 12 }}>
              <h2 className="h3">Buổi thi</h2>
              {q.data.seatings.length === 0 ? (
                <EmptyState
                  title="Chưa có buổi thi"
                  text={
                    q.data.rooms.length
                      ? 'Bấm "Buổi thi mới", chọn lớp và sơ đồ phòng để xếp chỗ.'
                      : 'Dựng một sơ đồ phòng trước, rồi tạo buổi thi cho lớp.'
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
                          {s.className} · phòng {s.roomName} · đã xếp{' '}
                          {s.seatedCount}/{s.participantCount}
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
                        {s.status === 'OPEN' ? 'Đang mở' : 'Đã kết thúc'}
                      </Badge>
                      <Button variant="secondary" to={P.examSeating(s.id)}>
                        Mở
                      </Button>
                    </div>
                  </Card>
                ))
              )}
            </section>
            <section style={{ display: 'grid', gap: 12 }}>
              <h2 className="h3">Sơ đồ phòng</h2>
              {q.data.rooms.length === 0 ? (
                <EmptyState
                  title="Chưa có sơ đồ phòng"
                  text="Mỗi phòng một sơ đồ dạng lưới: ghế, lối đi, ô trống, ghế không dùng. Dùng lại cho nhiều buổi thi."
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
                      <h3 className="h3">Phòng {r.name}</h3>
                      <p className="sm muted">
                        {r.layout.rows} hàng × {r.layout.cols} cột ·{' '}
                        {r.seatCount} ghế
                      </p>
                      <Button variant="secondary" to={P.examRoom(r.id)}>
                        Sửa sơ đồ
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
      toast('Chọn lớp, sơ đồ phòng và nhập tên buổi thi.');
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
      toast(errorMessage(e, 'Không tạo được buổi thi.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Buổi thi mới"
      onClose={onClose}
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>
            Huỷ
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>
            Tạo buổi thi
          </Button>
        </>
      }
    >
      <div style={{ display: 'grid', gap: 12 }}>
        <SelectField
          label="Lớp"
          value={classId}
          onChange={(e) => {
            setClassId(e.target.value);
            setPaperExamId('');
          }}
          options={[
            { value: '', label: classes.data ? 'Chọn lớp' : 'Đang tải…' },
            ...activeClasses.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        <SelectField
          label="Sơ đồ phòng"
          value={roomId}
          onChange={(e) => setRoomId(e.target.value)}
          options={rooms.map((r) => ({
            value: r.id,
            label: `Phòng ${r.name} · ${r.seats} ghế`,
          }))}
        />
        <TextField
          label="Tên buổi thi"
          placeholder="Giữa kỳ CSC10004 · phòng I.42"
          value={title}
          maxLength={ROOM_LIMITS.titleMaxLength}
          onChange={(e) => setTitle(e.target.value)}
        />
        <SelectField
          label="Bài kiểm tra giấy (để gán mã đề theo chỗ và đối chiếu phiếu)"
          value={paperExamId}
          onChange={(e) => setPaperExamId(e.target.value)}
          disabled={!classId}
          options={[
            { value: '', label: 'Không gắn' },
            ...(exams.data?.data ?? []).map((x: PaperExamSummary) => ({
              value: x.id,
              label: `${x.title} · ${x.versionCount} mã đề`,
            })),
          ]}
        />
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <TextField
            label="Giờ bắt đầu (tuỳ chọn)"
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
          />
          <TextField
            label="Thời lượng (phút)"
            type="number"
            min={ROOM_LIMITS.duration.min}
            max={ROOM_LIMITS.duration.max}
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          />
        </div>
        <p className="sm muted">
          Danh sách dự thi lấy từ danh sách lớp lúc tạo; sinh viên đã ở buổi
          khác của cùng bài giấy được bỏ ra để chia nhiều phòng.
        </p>
      </div>
    </Dialog>
  );
}
