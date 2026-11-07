'use client';

import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from '@/lib/router';
import {
  Check,
  Clock,
  Copy,
  Lock,
  QrCode,
  SkipForward,
  Timer as TimerIcon,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { HostShell } from '../../shells';
import {
  AvatarFace,
  Button,
  Dialog,
  HostChoice,
  Ic,
  QrCard,
  StatusBadge,
  LETTERS,
  toast,
} from '../../ui';
import { BASE_URL, P } from '../../routes';
import { useDemo, useMockQuery, useNow } from '../../mock/demo';
import { useMe, useStore } from '../../mock/store';
import {
  activeParticipants,
  answeredCount,
  autoProgress,
  fmtClock,
  fmtPin,
  teacherRemainingMs,
} from '../../mock/live';
import { leaderboard } from '../../mock/scoring';
import type { LiveSession } from '../../mock/types';
import { useLiveSession, useLiveTicker } from './common';

const MUTED = { color: 'var(--text-muted-on-dark)' } as const;

/** Host: một route, nội dung đổi theo trạng thái phiên (T-05 chờ → T-06 chạy → T-07 xếp hạng). */
export default function HostLive() {
  const { sid } = useParams();
  const live = useLiveSession(sid);
  const me = useMe();
  const offline = useDemo((s) => s.offline);
  const q = useMockQuery(live);
  useLiveTicker(sid);
  const now = useNow(250);

  const sawRunning = useRef(live?.status === 'running');
  useEffect(() => {
    if (live?.status === 'running') sawRunning.current = true;
  }, [live?.status]);
  const [boardOpen, setBoardOpen] = useState(false);

  if (!live) {
    return (
      <HostShell title="Phiên live">
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            className="card-host"
            style={{ padding: 32, maxWidth: 480, textAlign: 'center' }}
          >
            <h2 className="h2">Không tìm thấy phiên</h2>
            <p className="sm" style={{ ...MUTED, margin: '8px 0 20px' }}>
              Phiên này không còn hoặc đường dẫn bị sai. Về danh sách hoạt động
              để mở lại.
            </p>
            <Button to={P.activities}>Về Hoạt động</Button>
          </div>
        </div>
      </HostShell>
    );
  }
  if (me && live.ownerId !== me.id)
    return <Navigate to={P.forbidden} replace />;

  if (q.state === 'error') {
    return (
      <HostShell title={live.title}>
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            className="card-host"
            style={{ padding: 32, maxWidth: 480, textAlign: 'center' }}
          >
            <h2 className="h2">Chưa tải được phiên</h2>
            <p className="sm" style={{ ...MUTED, margin: '8px 0 20px' }}>
              Kiểm tra kết nối mạng rồi bấm Thử lại. Người đã vào phòng vẫn giữ
              chỗ.
            </p>
            <Button variant="dark" onClick={q.retry}>
              Thử lại
            </Button>
          </div>
        </div>
      </HostShell>
    );
  }
  const loading = q.state === 'loading';

  if (live.status === 'waiting')
    return <Lobby live={live} loading={loading} offline={offline} />;
  if (live.status === 'running')
    return live.mode === 'auto' ? (
      <AutoRun live={live} now={now} />
    ) : (
      <TeacherRun live={live} now={now} offline={offline} />
    );
  if (
    live.mode === 'auto' &&
    !live.endedEarly &&
    sawRunning.current &&
    !boardOpen
  )
    return (
      <AutoRun live={live} now={now} done onBoard={() => setBoardOpen(true)} />
    );
  return <Board live={live} loading={loading} />;
}

/* ------------------------------------------------------------------ T-05 */

function HostSwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label="Hiện nhân vật trên màn chiếu"
      onClick={() => onChange(!checked)}
      style={{
        position: 'relative',
        width: 48,
        height: 28,
        borderRadius: 999,
        border: '2.5px solid var(--host-shade)',
        background: checked ? 'var(--c-primary)' : 'var(--host-border)',
        padding: 0,
        flex: 'none',
        cursor: 'pointer',
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 2,
          left: checked ? 22 : 2,
          width: 19,
          height: 19,
          borderRadius: 999,
          background: 'var(--surface)',
          border: '2px solid var(--host-shade)',
          transition: 'left .12s',
        }}
      />
    </button>
  );
}

function Lobby({
  live,
  loading,
  offline,
}: {
  live: LiveSession;
  loading: boolean;
  offline: boolean;
}) {
  const nav = useNavigate();
  const startLive = useStore((s) => s.startLive);
  const endLive = useStore((s) => s.endLive);
  const kick = useStore((s) => s.kickParticipant);
  const setHide = useStore((s) => s.setHideAvatars);
  const addBots = useStore((s) => s.addBots);
  const cls = useStore((s) => s.classes.find((c) => c.id === live.classId));
  const [qr, setQr] = useState(false);
  const [kicking, setKicking] = useState<string | null>(null);
  const [cancel, setCancel] = useState(false);

  const people = activeParticipants(live);
  const url = `${BASE_URL}${P.joinRoom(live.pin)}`;
  const hostName =
    typeof window !== 'undefined' ? window.location.host : 'aquora.vn';
  const roster = cls?.members ?? [];
  const waiting = roster.filter(
    (m) => !people.some((p) => p.accountId === m.accountId),
  );
  const kicked = people.find((p) => p.id === kicking);
  const canStart = people.length >= 1 && !offline && !loading;

  const right = loading
    ? 'Đang mở phòng'
    : live.kind === 'class'
      ? `${live.className ?? 'Lớp'} · ${people.length} / ${roster.length} đã vào`
      : `${people.length} người`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast('Đã sao chép link');
    } catch {
      toast('Không sao chép được. Chọn và sao chép link thủ công.', 'warning');
    }
  };

  const footerNote = offline ? (
    <>
      <Ic i={WifiOff} size={18} />
      Mất kết nối. Đang kết nối lại… Người đã vào vẫn giữ chỗ.
    </>
  ) : people.length === 0 && !loading ? (
    'Cần ít nhất 1 người tham gia để bắt đầu'
  ) : (
    <>
      <Ic i={live.mode === 'auto' ? TimerIcon : SkipForward} size={18} />
      Chuyển câu:{' '}
      {live.mode === 'auto' ? 'tự động theo người tham gia' : 'giáo viên bấm'}
    </>
  );

  return (
    <HostShell
      title={live.title}
      badge={<StatusBadge kind="live-waiting" dark />}
      right={right}
      footer={
        <>
          <span
            className="sm md"
            style={{
              ...MUTED,
              marginRight: 'auto',
              display: 'inline-flex',
              gap: 8,
              alignItems: 'center',
            }}
          >
            {footerNote}
          </span>
          <Button
            variant="dark"
            disabled={loading}
            onClick={() => setCancel(true)}
          >
            Huỷ phiên
          </Button>
          <Button disabled={!canStart} onClick={() => startLive(live.id)}>
            Bắt đầu phiên
          </Button>
        </>
      }
    >
      {loading ? (
        <div
          aria-busy="true"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
            justifyContent: 'center',
          }}
        >
          <span className="h3" style={MUTED}>
            Đang mở phòng…
          </span>
          {[320, 220, 280].map((w) => (
            <span
              key={w}
              className="skel skel-pulse"
              style={{
                width: w,
                height: 24,
                background: 'var(--host-surface)',
              }}
            />
          ))}
        </div>
      ) : (
        <>
          <div
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 12,
            }}
          >
            <span className="h3" style={{ ...MUTED, fontWeight: 500 }}>
              Vào{' '}
              <span style={{ color: 'var(--text-on-dark)', fontWeight: 600 }}>
                {hostName}/join
              </span>{' '}
              rồi nhập mã
            </span>
            <div className="pin" style={{ color: 'var(--live-on-dark)' }}>
              {fmtPin(live.pin)}
            </div>
            <div
              style={{
                display: 'flex',
                gap: 28,
                alignItems: 'center',
                marginTop: 12,
                flexWrap: 'wrap',
              }}
            >
              <button
                type="button"
                aria-label="Chiếu mã QR cỡ lớn"
                onClick={() => setQr(true)}
                style={{
                  flex: 'none',
                  padding: 0,
                  border: 0,
                  background: 'none',
                  cursor: 'pointer',
                }}
              >
                <QrCard
                  value={url}
                  size={132}
                  label={`Mã QR vào phòng ${fmtPin(live.pin)}`}
                />
              </button>
              <div
                style={{
                  flex: 1,
                  minWidth: 260,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <span className="h3">Hoặc quét mã QR</span>
                <p className="sm" style={MUTED}>
                  Mở camera điện thoại và quét để vào phòng, mã PIN điền sẵn.
                </p>
                <div
                  style={{
                    display: 'flex',
                    gap: 12,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                  }}
                >
                  <span
                    className="md num"
                    style={{ ...MUTED, wordBreak: 'break-all' }}
                  >
                    {hostName}
                    {P.joinRoom(live.pin)}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <Button variant="dark" size="sm" icon={Copy} onClick={copy}>
                    Sao chép link
                  </Button>
                  <Button
                    variant="dark"
                    size="sm"
                    icon={QrCode}
                    onClick={() => setQr(true)}
                  >
                    Chiếu mã QR
                  </Button>
                </div>
                <p className="sm" style={MUTED}>
                  Phòng chỉ nhận người mới khi đang chờ. Sau khi bắt đầu, người
                  đến muộn thấy thông báo phòng đã chạy.
                </p>
              </div>
            </div>
          </div>

          <div
            style={{
              width: 480,
              maxWidth: '100%',
              flex: 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            {people.length === 0 ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  alignItems: 'flex-start',
                }}
              >
                <div
                  style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}
                >
                  <span className="display num">0</span>
                  <span className="h3" style={{ ...MUTED, fontWeight: 500 }}>
                    Chưa có ai vào phòng
                  </span>
                </div>
                <p className="sm" style={MUTED}>
                  Chia sẻ mã PIN, link hoặc mã QR. Nút Bắt đầu mở khi có ít nhất
                  một người.
                </p>
              </div>
            ) : (
              <>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: 8,
                    whiteSpace: 'nowrap',
                  }}
                >
                  <span className="display num">
                    {people.length}
                    {live.kind === 'class' && (
                      <span style={{ ...MUTED, fontWeight: 500 }}>
                        {' '}
                        / {roster.length}
                      </span>
                    )}
                  </span>
                  <span className="h3" style={{ ...MUTED, fontWeight: 500 }}>
                    {live.kind === 'class'
                      ? 'người học đã vào'
                      : 'người đã vào'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <span className="sm" style={MUTED}>
                      Hiện nhân vật trên màn chiếu
                    </span>
                    <HostSwitch
                      checked={!live.hideAvatars}
                      onChange={(v) => setHide(live.id, !v)}
                    />
                    <span className="sm md">
                      {live.hideAvatars ? 'Ẩn' : 'Hiện'}
                    </span>
                  </span>
                </div>
                <ul
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 8,
                    listStyle: 'none',
                    padding: 0,
                    margin: 0,
                  }}
                >
                  {people.map((p) => (
                    <li
                      key={p.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        height: 44,
                        padding: live.hideAvatars ? '0 14px' : '0 14px 0 6px',
                        borderRadius: 999,
                        background: 'var(--host-surface)',
                        border: '1px solid var(--host-border)',
                        fontWeight: 500,
                      }}
                    >
                      {!live.hideAvatars && (
                        <AvatarFace avatar={p.avatar} size={32} />
                      )}
                      {p.name}
                      <button
                        type="button"
                        aria-label={`Loại ${p.name} khỏi phòng`}
                        onClick={() => setKicking(p.id)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: 28,
                          height: 28,
                          marginRight: -8,
                          borderRadius: 999,
                          background: 'transparent',
                          border: 0,
                          cursor: 'pointer',
                          color: 'var(--text-muted-on-dark)',
                        }}
                      >
                        <Ic i={X} size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {live.kind === 'class' && waiting.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  marginTop: 4,
                }}
              >
                <span className="sm md" style={MUTED}>
                  Chưa vào · {waiting.length} người học
                </span>
                <span className="sm" style={MUTED}>
                  {waiting
                    .slice(0, 3)
                    .map((m) => m.name)
                    .join(', ')}
                  {waiting.length > 3
                    ? ` và ${waiting.length - 3} người khác`
                    : ''}
                </span>
              </div>
            )}
            <div style={{ marginTop: 8 }}>
              <Button
                variant="dark"
                size="sm"
                icon={Users}
                onClick={() => addBots(live.id, 4)}
              >
                Thêm người mẫu (chỉ để demo)
              </Button>
            </div>
          </div>
        </>
      )}

      {qr && (
        <Dialog
          title="Quét để vào phòng"
          blur
          width={560}
          onClose={() => setQr(false)}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12,
              textAlign: 'center',
            }}
          >
            <QrCard
              value={url}
              size={280}
              label={`Mã QR vào phòng ${fmtPin(live.pin)}`}
            />
            <div
              className="pin"
              style={{ color: 'var(--ink)', fontSize: 56, lineHeight: '64px' }}
            >
              {fmtPin(live.pin)}
            </div>
            <p className="sm muted">
              Nền phía sau được làm mờ vì có thể hiện tên người tham gia. Link
              chỉ chứa mã PIN.
            </p>
          </div>
        </Dialog>
      )}
      {kicked && (
        <Dialog
          title={`Loại ${kicked.name} khỏi phòng?`}
          onClose={() => setKicking(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setKicking(null)}>
                Huỷ
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  kick(live.id, kicked.id);
                  setKicking(null);
                  toast(`Đã loại ${kicked.name} khỏi phòng`);
                }}
              >
                Loại khỏi phòng
              </Button>
            </>
          }
        >
          Bạn ấy sẽ thấy thông báo và có thể vào lại bằng tên khác. Chỉ loại
          được khi phòng còn chờ; sau khi bắt đầu thì không loại người tham gia.
        </Dialog>
      )}
      {cancel && (
        <Dialog
          title="Huỷ phiên này?"
          onClose={() => setCancel(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setCancel(false)}>
                Giữ phiên
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  endLive(live.id, true);
                  nav(P.activities);
                }}
              >
                Huỷ phiên
              </Button>
            </>
          }
        >
          Phòng sẽ đóng và người đã vào thấy thông báo phòng đã kết thúc. Không
          mở lại phiên này được.
        </Dialog>
      )}
    </HostShell>
  );
}

/* ------------------------------------------------------------------ T-06 (giáo viên chuyển câu) */

function TeacherRun({
  live,
  now,
  offline,
}: {
  live: LiveSession;
  now: number;
  offline: boolean;
}) {
  const next = useStore((s) => s.nextQuestion);
  const end = useStore((s) => s.endLive);
  const [confirmNext, setConfirmNext] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [people, setPeople] = useState(false);

  const total = activeParticipants(live).length;
  const answered = answeredCount(live);
  const remaining = teacherRemainingMs(live, now);
  const locked = remaining <= 0;
  const qn = live.questions[live.index];
  const isLast = live.index + 1 >= live.questions.length;
  const notAnswered = total - answered;
  const secs = Math.ceil(remaining / 1000);
  const unopened = live.questions.length - live.index - 1;

  const onNext = () => {
    if (!locked) setConfirmNext(true);
    else next(live.id);
  };

  const timerColor =
    locked || offline ? 'var(--text-muted-on-dark)' : 'var(--live-on-dark)';
  return (
    <HostShell
      title={live.title}
      badge={<StatusBadge kind="live-running" dark />}
      right={`${total} người · Câu ${live.index + 1}/${live.questions.length}`}
      footer={
        <>
          <span className="sm" style={{ ...MUTED, marginRight: 'auto' }}>
            {offline
              ? 'Đang kết nối lại… Máy chủ vẫn giữ thời gian; câu trả lời của người tham gia không bị mất.'
              : locked
                ? 'Đáp án đúng chỉ hiện trên màn host. Người tham gia không thấy đúng/sai trước khi phiên kết thúc.'
                : ''}
          </span>
          <Button
            variant="dark"
            disabled={offline}
            onClick={() => setConfirmEnd(true)}
          >
            Kết thúc phiên
          </Button>
          <Button disabled={offline} onClick={onNext}>
            {isLast ? 'Kết thúc và xem xếp hạng' : 'Chuyển câu'}
          </Button>
        </>
      }
    >
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 24,
        }}
      >
        <span className="label" style={MUTED}>
          Câu {live.index + 1} / {live.questions.length}
        </span>
        <h2 className="h2" style={{ fontSize: 30, lineHeight: '40px' }}>
          {qn.text}
        </h2>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 24,
          }}
        >
          {qn.options.map((o, i) => (
            <HostChoice
              key={i}
              letter={LETTERS[i]}
              correct={locked && qn.correct === i}
            >
              {o}
            </HostChoice>
          ))}
        </div>
      </div>
      <div
        style={{
          width: 320,
          flex: 'none',
          display: 'flex',
          flexDirection: 'column',
          gap: 32,
          paddingLeft: 48,
          borderLeft: '1px solid var(--host-border)',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div
            className={`pin ${!locked && !offline && secs <= 5 ? 'timer-pulse' : ''}`}
            style={{ color: timerColor }}
            aria-label={`Còn ${secs} giây`}
          >
            {fmtClock(remaining)}
          </div>
          <span
            className="h3"
            style={{
              display: 'inline-flex',
              gap: 8,
              alignItems: 'center',
              fontWeight: 500,
              color: offline
                ? 'var(--live-on-dark)'
                : 'var(--text-muted-on-dark)',
            }}
          >
            {offline ? (
              <>
                <Ic i={WifiOff} size={20} />
                Mất kết nối
              </>
            ) : locked ? (
              <>
                <Ic i={Lock} size={20} />
                Hết giờ · đã khoá nhận
              </>
            ) : (
              <>
                <Ic i={Clock} size={20} />
                giây còn lại
              </>
            )}
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="display num">
            {answered}
            <span style={{ ...MUTED, fontWeight: 500 }}>/{total}</span>
          </span>
          <span className="h3" style={{ fontWeight: 500, ...MUTED }}>
            {offline ? 'đã trả lời (trước khi mất mạng)' : 'đã trả lời'}
          </span>
        </div>
        <div>
          <Button
            variant="dark"
            size="sm"
            icon={Users}
            onClick={() => setPeople(true)}
          >
            Xem danh sách người tham gia
          </Button>
        </div>
      </div>

      {confirmNext && (
        <Dialog
          title={
            isLast
              ? `Kết thúc phiên khi còn ${secs} giây?`
              : `Chuyển câu khi còn ${secs} giây?`
          }
          onClose={() => setConfirmNext(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirmNext(false)}>
                Huỷ
              </Button>
              <Button
                onClick={() => {
                  setConfirmNext(false);
                  next(live.id);
                }}
              >
                {isLast ? 'Kết thúc và xem xếp hạng' : 'Chuyển câu'}
              </Button>
            </>
          }
        >
          {notAnswered} người chưa trả lời sẽ bị khoá nhận ở câu này. Timer do
          máy chủ giữ nên không hoàn lại thời gian.
        </Dialog>
      )}
      {confirmEnd && (
        <Dialog
          title="Kết thúc phiên sớm?"
          onClose={() => setConfirmEnd(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirmEnd(false)}>
                Huỷ
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirmEnd(false);
                  end(live.id, true);
                }}
              >
                Kết thúc phiên
              </Button>
            </>
          }
        >
          {unopened > 0 ? `Còn ${unopened} câu chưa mở. ` : ''}Người tham gia sẽ
          thấy bảng xếp hạng tính trên các câu đã chơi. Không mở lại phiên này
          được.
        </Dialog>
      )}
      {people && (
        <div
          className="scrim-fixed"
          style={{
            justifyContent: 'flex-end',
            alignItems: 'stretch',
            padding: 0,
          }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="pdlg"
            className="aq m"
            style={{
              width: 440,
              maxWidth: '100%',
              background: 'var(--host-bg)',
              color: 'var(--text-on-dark)',
              borderLeft: '3px solid var(--host-border)',
              padding: '20px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              overflow: 'auto',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <h2 id="pdlg" className="h2">
                Người tham gia · {total}
              </h2>
              <Button variant="dark" size="sm" onClick={() => setPeople(false)}>
                Đóng
              </Button>
            </div>
            <p className="sm" style={MUTED}>
              {answered} đã trả lời câu {live.index + 1}, {notAnswered} chưa.
              Chỉ hiện trạng thái trả lời, không hiện đúng hay sai.
            </p>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {activeParticipants(live).map((p) => {
                const done = live.answers[p.id]?.[live.index] !== undefined;
                return (
                  <li
                    key={p.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      height: 44,
                      borderBottom: '1px solid var(--host-border)',
                    }}
                  >
                    {!live.hideAvatars && (
                      <AvatarFace avatar={p.avatar} size={32} />
                    )}
                    <span
                      className="md"
                      style={{
                        flex: 1,
                        minWidth: 0,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {p.name}
                    </span>
                    <span
                      className={`sm ${done ? 'md' : ''}`}
                      style={{
                        display: 'inline-flex',
                        gap: 6,
                        alignItems: 'center',
                        color: done
                          ? 'var(--c-success)'
                          : 'var(--text-muted-on-dark)',
                      }}
                    >
                      <Ic i={done ? Check : Clock} size={16} />
                      {done ? 'Đã trả lời' : 'Chưa trả lời'}
                    </span>
                  </li>
                );
              })}
            </ul>
          </aside>
        </div>
      )}
    </HostShell>
  );
}

/* ------------------------------------------------------------------ T-06 (tự động theo người tham gia) */

function AutoRun({
  live,
  now,
  done,
  onBoard,
}: {
  live: LiveSession;
  now: number;
  done?: boolean;
  onBoard?: () => void;
}) {
  const end = useStore((s) => s.endLive);
  const [confirm, setConfirm] = useState(false);
  const n = live.questions.length;
  const rows = autoProgress(live, now).sort((a, b) => b.done - a.done);
  const finished = rows.filter((r) => r.finished).length;
  const working = rows.length - finished;
  const half = Math.ceil(rows.length / 2);

  const list = (xs: typeof rows) => (
    <ul
      style={{
        listStyle: 'none',
        padding: 0,
        margin: 0,
        borderTop: '1px solid var(--host-border)',
      }}
    >
      {xs.map((r) => (
        <li
          key={r.participant.id}
          style={{
            display: 'grid',
            gridTemplateColumns: live.hideAvatars
              ? 'minmax(0,1fr) 150px 72px'
              : '40px minmax(0,1fr) 150px 72px',
            gap: 12,
            alignItems: 'center',
            height: 52,
            padding: '0 12px',
            borderBottom: '1px solid var(--host-border)',
          }}
        >
          {!live.hideAvatars && (
            <AvatarFace avatar={r.participant.avatar} size={36} />
          )}
          <span
            className="md"
            style={{
              fontSize: 18,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {r.participant.name}
          </span>
          <span
            role="progressbar"
            aria-valuenow={r.done}
            aria-valuemax={n}
            aria-label={`${r.participant.name}: ${r.done} trên ${n} câu`}
            style={{
              height: 14,
              borderRadius: 999,
              border: '2px solid var(--host-border)',
              background: 'var(--host-surface)',
              overflow: 'hidden',
            }}
          >
            <span
              style={{
                display: 'block',
                height: '100%',
                width: `${(r.done / n) * 100}%`,
                background: 'var(--c-success)',
              }}
            />
          </span>
          <span
            className="num h3"
            style={{
              display: 'inline-flex',
              gap: 4,
              alignItems: 'center',
              justifyContent: 'flex-end',
              whiteSpace: 'nowrap',
            }}
          >
            {r.finished && <Ic i={Check} size={18} />}
            {r.done}
            <span style={{ ...MUTED, fontWeight: 500 }}>/{n}</span>
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <HostShell
      title={live.title}
      badge={<StatusBadge kind={done ? 'live-ended' : 'live-running'} dark />}
      right={
        done
          ? `${rows.length} người · ${n} câu · Tự động chuyển câu`
          : `${rows.length} người · Tự động chuyển câu`
      }
      footer={
        done ? (
          <>
            <span className="sm" style={{ ...MUTED, marginRight: 'auto' }}>
              Phiên đã kết thúc tự động vì cả phòng đã làm xong.
            </span>
            <Button onClick={onBoard}>Xem bảng xếp hạng</Button>
          </>
        ) : (
          <>
            <span className="sm" style={{ ...MUTED, marginRight: 'auto' }}>
              Phiên kết thúc khi mọi người làm xong hoặc khi bạn bấm Kết thúc
              phiên.
            </span>
            <Button variant="dark" onClick={() => setConfirm(true)}>
              Kết thúc phiên
            </Button>
          </>
        )
      }
    >
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 24,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2 className="h2">
              {done ? 'Tất cả đã xong' : 'Tiến độ từng người'}
            </h2>
            <p className="sm" style={MUTED}>
              Chỉ hiện số câu đã qua, không hiện đúng hay sai. Mỗi người làm
              theo nhịp riêng, mỗi câu giới hạn {live.duration} giây.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 32 }}>
            <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <span
                className="display num"
                style={{ fontSize: 40, lineHeight: '48px' }}
              >
                {finished}
                <span style={{ ...MUTED, fontWeight: 500 }}>
                  /{rows.length}
                </span>
              </span>
              <span className="h3" style={{ fontWeight: 500, ...MUTED }}>
                đã xong cả bài
              </span>
            </span>
            <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <span
                className="display num"
                style={{ fontSize: 40, lineHeight: '48px' }}
              >
                {working}
              </span>
              <span className="h3" style={{ fontWeight: 500, ...MUTED }}>
                đang làm
              </span>
            </span>
          </div>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: '0 48px',
          }}
        >
          {list(rows.slice(0, half))}
          {list(rows.slice(half))}
        </div>
      </div>
      {confirm && (
        <Dialog
          title="Kết thúc phiên sớm?"
          onClose={() => setConfirm(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirm(false)}>
                Huỷ
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirm(false);
                  end(live.id, true);
                }}
              >
                Kết thúc phiên
              </Button>
            </>
          }
        >
          {working} người chưa làm xong. Các câu họ chưa làm tính là chưa trả
          lời. Không mở lại phiên này được.
        </Dialog>
      )}
    </HostShell>
  );
}

/* ------------------------------------------------------------------ T-07 */

function Board({ live, loading }: { live: LiveSession; loading: boolean }) {
  const rows = leaderboard(live);
  const n = live.questions.length;
  const duration = live.endedAt ? fmtClock(live.endedAt - live.createdAt) : '';
  const half = Math.ceil(rows.length / 2);
  const hide = live.hideAvatars;

  const list = (xs: typeof rows) => (
    <ul
      style={{
        listStyle: 'none',
        padding: 0,
        margin: 0,
        borderTop: '1px solid var(--host-border)',
      }}
    >
      {xs.map((r) => (
        <li
          key={r.id}
          style={{
            display: 'grid',
            gridTemplateColumns: hide
              ? '48px 1fr 96px 72px'
              : '48px 40px 1fr 96px 72px',
            gap: 12,
            alignItems: 'center',
            height: 52,
            padding: '0 16px',
            borderBottom: '1px solid var(--host-border)',
          }}
        >
          <span
            className="num h3"
            style={{
              color:
                r.rank <= 3
                  ? 'var(--live-on-dark)'
                  : 'var(--text-muted-on-dark)',
            }}
          >
            {r.rank}
          </span>
          {!hide && <AvatarFace avatar={r.avatar} size={36} />}
          <span
            className="md"
            style={{
              fontSize: 18,
              minWidth: 0,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {r.name}
          </span>
          <span className="num h3" style={{ textAlign: 'right' }}>
            {r.score.points}
          </span>
          <span className="num" style={{ ...MUTED, textAlign: 'right' }}>
            {r.score.correct}/{r.score.total}
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <HostShell
      title={live.title}
      badge={<StatusBadge kind="live-ended" dark />}
      right={
        loading
          ? `${rows.length} người`
          : `${rows.length} người · ${n} câu · ${duration}`
      }
      footer={
        <>
          <Button variant="dark" to={P.activities}>
            Về Hoạt động
          </Button>
          {loading ? (
            <Button variant="dark" disabled>
              Xem báo cáo
            </Button>
          ) : (
            <Button to={P.report(live.id)}>Xem báo cáo</Button>
          )}
        </>
      }
    >
      {loading ? (
        <div
          aria-busy="true"
          style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <h2 className="h2">Đang tổng hợp kết quả…</h2>
          <p className="sm" style={MUTED}>
            Chốt điểm {rows.length} người tham gia. Mất vài giây.
          </p>
          {Array.from({ length: 6 }).map((_, i) => (
            <span
              key={i}
              className="skel skel-pulse"
              style={{
                height: 40,
                borderRadius: 16,
                background: 'var(--host-surface)',
              }}
            />
          ))}
        </div>
      ) : (
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <h2 className="h2">Bảng xếp hạng</h2>
            <span className="sm" style={MUTED}>
              Đồng điểm chia hạng 1, 1, 3 · tên trùng đánh số
            </span>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: '0 32px',
            }}
          >
            {list(rows.slice(0, half))}
            {list(rows.slice(half))}
          </div>
        </div>
      )}
    </HostShell>
  );
}
