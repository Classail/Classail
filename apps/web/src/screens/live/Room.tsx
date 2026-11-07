'use client';

import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from '@/lib/router';
import { CircleCheck, Clock, KeyRound, Loader2, UserX } from 'lucide-react';
import { GuestShell } from '../../shells';
import {
  Avatar,
  AvatarFace,
  Badge,
  Button,
  Choice,
  Dialog,
  ErrorState,
  Ic,
  LETTERS,
  OfflineBanner,
  Skel,
  StatusBadge,
  toast,
  type AvatarConfig,
  type ChoiceState,
} from '../../ui';
import { P } from '../../routes';
import { useDemo, useMockQuery, useNow } from '../../mock/demo';
import { useStore } from '../../mock/store';
import {
  autoState,
  activeParticipants,
  isTeacherLocked,
  teacherRemainingMs,
} from '../../mock/live';
import { leaderboard } from '../../mock/scoring';
import type { LiveSession, Participant } from '../../mock/types';
import {
  AvatarPicker,
  CenterMessage,
  InfoCard,
  TimerLabel,
  clearPid,
  getPid,
  useLiveSession,
  useLiveTicker,
} from './common';

type Role = 'guest' | 'learner';

/**
 * G-02 → G-06 (khách) và luồng live lớp sau S-10 (người học): một route `/room/:sid`, nội dung đổi theo trạng thái phiên.
 * Danh tính người tham gia khôi phục từ localStorage `aq-pid-<sid>` nên refresh không mất chỗ (BR-GST-03).
 */
export default function Room() {
  const { sid } = useParams();
  const loc = useLocation();
  const nav = useNavigate();
  const live = useLiveSession(sid);
  const offline = useDemo((s) => s.offline);
  const q = useMockQuery(live);
  useLiveTicker(sid);
  const now = useNow(250);
  const pid = getPid(sid);
  const part = live?.participants.find((p) => p.id === pid);
  const fresh = Boolean((loc.state as { joined?: boolean } | null)?.joined);
  const sawRunning = useRef(live?.status === 'running');
  useEffect(() => {
    if (live?.status === 'running') sawRunning.current = true;
  }, [live?.status]);

  if (!live) return <Navigate to={P.roomClosed('not_found')} replace />;
  const role: Role = live.kind === 'class' ? 'learner' : 'guest';
  const retry = () =>
    nav(
      live.kind === 'class'
        ? `${P.classLive}?pin=${live.pin}`
        : P.joinRoom(live.pin),
    );

  // G-06 hết hạn: không có danh tính hợp lệ cho phòng này.
  if (!pid || !part) {
    if (live.status === 'ended')
      return <Navigate to={P.roomClosed('ended')} replace />;
    return (
      <GuestShell
        title={live.title}
        role={role}
        footer={
          <Button full onClick={retry}>
            Nhập mã PIN
          </Button>
        }
      >
        <CenterMessage icon={KeyRound} title="Không khôi phục được">
          Liên kết truy cập của bạn đã hết hạn. Nhập lại mã PIN để vào phòng;
          nếu phòng đang chạy, bạn chờ đến câu tiếp theo.
        </CenterMessage>
      </GuestShell>
    );
  }

  if (q.state === 'error')
    return (
      <GuestShell title={live.title} role={role}>
        <ErrorState
          title="Chưa tải được phòng"
          text="Kiểm tra kết nối mạng rồi bấm Thử lại. Bạn vẫn giữ chỗ trong phòng."
          onRetry={q.retry}
        />
      </GuestShell>
    );

  // G-06 đang khôi phục sau refresh.
  if (q.state === 'loading' && !fresh) {
    const where =
      live.status === 'running'
        ? live.mode === 'auto'
          ? `Câu ${Math.min(autoState(live, part.id, now).index + 1, live.questions.length)} / ${live.questions.length}`
          : `Câu ${live.index + 1} / ${live.questions.length}`
        : live.status === 'waiting'
          ? 'Sảnh chờ'
          : 'Bảng xếp hạng';
    return (
      <GuestShell
        title={live.title}
        role={role}
        right={
          <Badge bg="var(--info-bg)">
            <Ic i={Loader2} size={12} className="animate-spin" />
            Đang nối lại
          </Badge>
        }
      >
        <CenterMessage icon={Loader2} title="Đang khôi phục phiên…">
          Nối lại với phòng và câu đang chạy. Câu trả lời đã gửi vẫn được giữ.
        </CenterMessage>
        <InfoCard
          rows={[
            {
              label: 'Bạn là',
              value: (
                <>
                  <AvatarFace avatar={part.avatar} size={28} />
                  {part.name}
                </>
              ),
            },
            { label: 'Đang ở', value: where },
          ]}
        />
      </GuestShell>
    );
  }

  if (part.kicked) return <Kicked live={live} role={role} />;
  if (live.status === 'waiting')
    return <Waiting live={live} part={part} role={role} offline={offline} />;
  if (live.status === 'running')
    return live.mode === 'auto' ? (
      <AutoPlay
        live={live}
        part={part}
        role={role}
        now={now}
        offline={offline}
      />
    ) : (
      <TeacherPlay
        live={live}
        part={part}
        role={role}
        now={now}
        offline={offline}
      />
    );
  return (
    <Ended
      live={live}
      part={part}
      role={role}
      animate={sawRunning.current}
      slow={q.state === 'loading'}
    />
  );
}

/* ------------------------------------------------------------------ G-02 */

function Kicked({ live, role }: { live: LiveSession; role: Role }) {
  const nav = useNavigate();
  return (
    <GuestShell
      title={live.title}
      role={role}
      footer={
        <Button
          full
          onClick={() => {
            clearPid(live.id);
            nav(
              live.kind === 'class'
                ? `${P.classLive}?pin=${live.pin}`
                : P.joinRoom(live.pin),
            );
          }}
        >
          Vào lại bằng tên khác
        </Button>
      }
    >
      <CenterMessage
        icon={UserX}
        tone="warning"
        title="Bạn đã được mời ra khỏi phòng"
      >
        Giáo viên đã loại bạn khỏi phòng chờ. Bạn có thể vào lại bằng một tên
        khác.
      </CenterMessage>
    </GuestShell>
  );
}

function Waiting({
  live,
  part,
  role,
  offline,
}: {
  live: LiveSession;
  part: Participant;
  role: Role;
  offline: boolean;
}) {
  const nav = useNavigate();
  const updateAvatar = useStore((s) => s.updateAvatar);
  const kick = useStore((s) => s.kickParticipant);
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState<AvatarConfig>(part.avatar);
  const count = activeParticipants(live).length;
  const auto = live.mode === 'auto';

  return (
    <GuestShell
      title={live.title}
      role={role}
      right={<StatusBadge kind="live-waiting" />}
      banner={
        offline ? (
          <OfflineBanner sub="Bạn vẫn giữ chỗ trong phòng." />
        ) : undefined
      }
      footer={
        <>
          <Button
            full
            variant="secondary"
            onClick={() => {
              setDraft(part.avatar);
              setEdit(true);
            }}
          >
            Sửa nhân vật
          </Button>
          <Button
            full
            variant="ghost"
            onClick={() => {
              kick(live.id, part.id);
              clearPid(live.id);
              nav(role === 'learner' ? P.learnerHome : P.enter);
            }}
          >
            Rời phòng
          </Button>
        </>
      }
    >
      <CenterMessage
        visual={<Avatar {...part.avatar} size={150} bounce />}
        title="Đã vào phòng"
      >
        {auto
          ? 'Khi giáo viên bắt đầu, bạn làm từng câu theo nhịp của mình. Giữ màn hình này mở.'
          : 'Chờ giáo viên bắt đầu. Giữ màn hình này mở.'}
      </CenterMessage>
      <InfoCard
        rows={[
          {
            label: 'Bạn là',
            value: (
              <>
                <AvatarFace avatar={part.avatar} size={28} />
                {part.name}
              </>
            ),
          },
          {
            label: 'Trong phòng',
            value: <span className="num">{count} người</span>,
          },
          {
            label: 'Cách chuyển câu',
            value: auto ? 'Tự chuyển câu' : 'Giáo viên chuyển câu',
          },
        ]}
      />
      {edit && (
        <Dialog
          title="Sửa nhân vật"
          onClose={() => setEdit(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setEdit(false)}>
                Huỷ
              </Button>
              <Button
                onClick={() => {
                  if (updateAvatar(live.id, part.id, draft))
                    toast('Đã lưu nhân vật');
                  else
                    toast(
                      'Phòng đã bắt đầu, không sửa được nhân vật.',
                      'warning',
                    );
                  setEdit(false);
                }}
              >
                Lưu
              </Button>
            </>
          }
        >
          <AvatarPicker value={draft} onChange={setDraft} />
        </Dialog>
      )}
    </GuestShell>
  );
}

/* ------------------------------------------------------------------ G-03 / G-04 */

function QuestionBlock({
  live,
  index,
  selected,
  locked,
  disabled,
  onPick,
}: {
  live: LiveSession;
  index: number;
  selected: number | undefined;
  locked: boolean;
  disabled?: boolean;
  onPick?: (i: number) => void;
}) {
  const qn = live.questions[index];
  return (
    <>
      <h1 className="h3">{qn.text}</h1>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {qn.options.map((o, i) => {
          let state: ChoiceState = 'default';
          if (locked) state = selected === i ? 'locked-selected' : 'locked';
          return (
            <Choice
              key={i}
              letter={LETTERS[i]}
              state={state}
              disabled={disabled}
              onClick={() => onPick?.(i)}
            >
              {o}
            </Choice>
          );
        })}
      </div>
    </>
  );
}

const passed = (n: number, total: number) => (
  <div
    className="card"
    style={{
      padding: '12px 16px',
      display: 'flex',
      justifyContent: 'space-between',
    }}
  >
    <span className="sm muted">Đã qua</span>
    <span className="md num">
      {n} / {total} câu
    </span>
  </div>
);

function TeacherPlay({
  live,
  part,
  role,
  now,
  offline,
}: {
  live: LiveSession;
  part: Participant;
  role: Role;
  now: number;
  offline: boolean;
}) {
  const answer = useStore((s) => s.answerLive);
  const remaining = teacherRemainingMs(live, now);
  const locked = isTeacherLocked(live, now);
  const a = live.answers[part.id]?.[live.index];
  const total = live.questions.length;
  const banner = offline ? (
    <OfflineBanner sub="Câu trả lời đã gửi vẫn được giữ." />
  ) : undefined;
  const timer = <TimerLabel ms={remaining} active={!locked && !offline} />;
  const title = `Câu ${live.index + 1}/${total}`;

  // G-04: hết giờ
  if (locked) {
    return (
      <GuestShell title={title} role={role} right={timer} banner={banner}>
        {a === undefined ? (
          <CenterMessage icon={Clock} title="Hết giờ cho câu này">
            Chờ giáo viên chuyển câu. Bạn chưa gửi lựa chọn cho câu{' '}
            {live.index + 1}.
          </CenterMessage>
        ) : (
          <CenterMessage icon={CircleCheck} tone="success" title="Đã trả lời">
            Chờ câu tiếp. Kết quả và bảng xếp hạng hiện khi phiên kết thúc.
          </CenterMessage>
        )}
        {passed(live.index + 1, total)}
      </GuestShell>
    );
  }

  // G-03: đã nhận (khoá, không đổi lựa chọn, không hiện đúng/sai)
  if (a !== undefined) {
    return (
      <GuestShell
        title={title}
        role={role}
        right={timer}
        banner={banner}
        fixedHeight
        footer={
          <div
            role="status"
            className="banner-up"
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'center',
              padding: '12px 14px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--success-bg)',
              color: 'var(--success)',
            }}
          >
            <Ic i={CircleCheck} size={20} />
            <span className="md">Đã nhận câu trả lời</span>
            <span className="sm muted" style={{ marginLeft: 'auto' }}>
              Chờ giáo viên chuyển câu
            </span>
          </div>
        }
      >
        <QuestionBlock live={live} index={live.index} selected={a} locked />
      </GuestShell>
    );
  }

  // G-03: đang trả lời
  return (
    <GuestShell
      title={title}
      role={role}
      right={timer}
      banner={banner}
      fixedHeight
      footer={
        <p className="sm muted">
          {offline
            ? 'Chưa gửi được lựa chọn. Thử lại khi nối lại; thời gian vẫn do máy chủ tính.'
            : 'Chọn một đáp án. Không đổi được sau khi gửi.'}
        </p>
      }
    >
      <QuestionBlock
        live={live}
        index={live.index}
        selected={undefined}
        locked={false}
        disabled={offline}
        onPick={(i) => {
          const r = answer(live.id, part.id, i);
          if (r === 'locked')
            toast('Đã hết giờ, chưa gửi được lựa chọn.', 'warning');
        }}
      />
    </GuestShell>
  );
}

function AutoPlay({
  live,
  part,
  role,
  now,
  offline,
}: {
  live: LiveSession;
  part: Participant;
  role: Role;
  now: number;
  offline: boolean;
}) {
  const answer = useStore((s) => s.answerLive);
  const st = autoState(live, part.id, now);
  const n = live.questions.length;
  const prev = useRef(st.index);
  const lastMs = useRef(st.remainingMs);
  const [flash, setFlash] = useState<{
    qi: number;
    until: number;
    ms: number;
  } | null>(null);

  useEffect(() => {
    if (st.index > prev.current)
      setFlash({
        qi: prev.current,
        until: Date.now() + 900,
        ms:
          live.answers[part.id]?.[prev.current] !== undefined
            ? lastMs.current
            : 0,
      });
    prev.current = st.index;
  }, [st.index, live.answers, part.id]);

  const flashing = flash !== null && now < flash.until;
  useEffect(() => {
    if (!flashing) lastMs.current = st.remainingMs;
  });
  const banner = offline ? (
    <OfflineBanner sub="Câu trả lời đã gửi vẫn được giữ." />
  ) : undefined;

  if (st.finished && !flashing) {
    const all = activeParticipants(live);
    const done = all.filter((p) => (live.auto[p.id]?.index ?? 0) >= n).length;
    const answered = Object.keys(live.answers[part.id] ?? {}).length;
    return (
      <GuestShell
        title={live.title}
        role={role}
        right={<StatusBadge kind="live-running" />}
        banner={banner}
      >
        <CenterMessage
          icon={CircleCheck}
          tone="success"
          title="Bạn đã làm xong"
        >
          Đã gửi {answered}/{n} câu. Chờ các bạn còn lại. Bảng xếp hạng hiện khi
          phiên kết thúc.
        </CenterMessage>
        <div
          className="card"
          style={{
            padding: '12px 16px',
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span className="sm muted">Cả phòng đã xong</span>
          <span className="md num">
            {done} / {all.length} người
          </span>
        </div>
      </GuestShell>
    );
  }

  const di = flashing && flash ? flash.qi : Math.min(st.index, n - 1);
  const a = live.answers[part.id]?.[di];
  const ms = flashing && flash ? flash.ms : st.remainingMs;
  const title = `Câu ${di + 1}/${n}`;
  const right = <TimerLabel ms={ms} active={!flashing && !offline} />;

  if (flashing) {
    return (
      <GuestShell
        title={title}
        role={role}
        right={right}
        banner={banner}
        fixedHeight
        footer={
          <div
            role="status"
            className="banner-up"
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'center',
              padding: '12px 14px',
              borderRadius: 'var(--radius-sm)',
              background:
                a !== undefined ? 'var(--success-bg)' : 'var(--warning-bg)',
              color: a !== undefined ? 'var(--success)' : 'var(--warning)',
            }}
          >
            <Ic i={a !== undefined ? CircleCheck : Clock} size={20} />
            <span className="md">
              {a !== undefined
                ? di + 1 < n
                  ? `Đã nhận. Sang câu ${di + 2}…`
                  : 'Đã nhận. Hoàn thành bài…'
                : di + 1 < n
                  ? `Hết giờ. Câu này tính là chưa trả lời. Sang câu ${di + 2}…`
                  : 'Hết giờ. Câu này tính là chưa trả lời.'}
            </span>
          </div>
        }
      >
        <QuestionBlock live={live} index={di} selected={a} locked />
      </GuestShell>
    );
  }

  return (
    <GuestShell
      title={title}
      role={role}
      right={right}
      banner={banner}
      fixedHeight
      footer={
        <p className="sm muted">
          {offline
            ? 'Chưa gửi được lựa chọn. Thử lại khi nối lại; thời gian vẫn do máy chủ tính.'
            : 'Chọn xong là sang câu tiếp ngay. Không đổi được sau khi chọn.'}
        </p>
      }
    >
      <QuestionBlock
        live={live}
        index={di}
        selected={undefined}
        locked={false}
        disabled={offline}
        onPick={(i) => {
          const r = answer(live.id, part.id, i);
          if (r === 'locked')
            toast('Đã hết giờ, chưa gửi được lựa chọn.', 'warning');
        }}
      />
    </GuestShell>
  );
}

/* ------------------------------------------------------------------ G-05 */

function Ended({
  live,
  part,
  role,
  animate,
  slow,
}: {
  live: LiveSession;
  part: Participant;
  role: Role;
  animate: boolean;
  slow: boolean;
}) {
  const nav = useNavigate();
  const [ready, setReady] = useState(!animate);
  useEffect(() => {
    if (ready) return;
    const t = setTimeout(() => setReady(true), 900);
    return () => clearTimeout(t);
  }, [ready]);
  const loading = slow || !ready;
  const rows = leaderboard(live);
  const mine = rows.find((r) => r.id === part.id);
  const top = rows.slice(0, 10);
  const exit = () => {
    clearPid(live.id);
    nav(role === 'learner' ? P.learnerHome : P.enter);
  };

  const rowEl = (r: (typeof rows)[number], me: boolean) => (
    <li
      key={r.id}
      style={{
        display: 'grid',
        gridTemplateColumns: '28px 32px 1fr 56px',
        gap: 8,
        alignItems: 'center',
        height: 48,
        padding: '0 12px',
        borderBottom: '1px solid var(--border)',
        background: me ? 'var(--primary-bg)' : undefined,
      }}
    >
      <span
        className="num md"
        style={{
          color: r.rank <= 3 ? 'var(--live)' : 'var(--muted-foreground)',
        }}
      >
        {r.rank}
      </span>
      <AvatarFace avatar={r.avatar} size={32} />
      <span
        className={me ? 'md' : ''}
        style={{
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {r.name}
        {me ? ' (bạn)' : ''}
      </span>
      <span className="num md" style={{ textAlign: 'right' }}>
        {r.score.points}
      </span>
    </li>
  );

  return (
    <GuestShell
      title={live.title}
      role={role}
      right={<StatusBadge kind="live-ended" />}
      footer={
        <Button full variant="secondary" onClick={exit}>
          Thoát
        </Button>
      }
    >
      {loading ? (
        <div
          aria-busy="true"
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <h1 className="h3">Đang tổng hợp kết quả…</h1>
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="card"
              style={{ padding: 14, boxShadow: 'var(--shadow-xs)' }}
            >
              <Skel w={i % 2 ? '70%' : '90%'} />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div
            className="card"
            style={{
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <span className="label muted">Kết quả của bạn</span>
            <div style={{ display: 'flex', gap: 16 }}>
              <div style={{ flex: 1 }}>
                <span
                  className="display num"
                  style={{ color: 'var(--primary)' }}
                >
                  {mine?.rank ?? '–'}
                </span>
                <span className="sm muted" style={{ display: 'block' }}>
                  hạng / {rows.length}
                </span>
              </div>
              <div style={{ flex: 1 }}>
                <span className="display num">{mine?.score.points ?? 0}</span>
                <span className="sm muted" style={{ display: 'block' }}>
                  điểm
                </span>
              </div>
              <div style={{ flex: 1 }}>
                <span className="display num">{mine?.score.correct ?? 0}</span>
                <span className="sm muted" style={{ display: 'block' }}>
                  đúng / {live.questions.length}
                </span>
              </div>
            </div>
            {mine && (
              <p className="sm muted">
                Độ chính xác {mine.score.accuracy.toLocaleString('vi-VN')}% ·{' '}
                {mine.score.wrong} sai · {mine.score.blank} chưa trả lời
              </p>
            )}
          </div>
          <div className="card" style={{ overflow: 'hidden' }}>
            <div
              style={{
                padding: '10px 12px',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <span className="label">Top 10</span>
              <span className="cap muted">Đồng điểm chia hạng 1, 1, 3</span>
            </div>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {top.map((r) => rowEl(r, r.id === part.id))}
              {mine && !top.some((r) => r.id === mine.id) && (
                <>
                  <li
                    aria-hidden="true"
                    className="cap muted"
                    style={{ textAlign: 'center', padding: '4px 0' }}
                  >
                    …
                  </li>
                  {rowEl(mine, true)}
                </>
              )}
            </ul>
          </div>
        </>
      )}
    </GuestShell>
  );
}
