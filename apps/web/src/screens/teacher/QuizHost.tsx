'use client';

import { useMemo, useState } from 'react';
import {
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from '@/lib/router';
import { ClipboardList, Play } from 'lucide-react';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  ErrorState,
  Ic,
  Notice,
  Radio,
  SelectField,
  SkelCards,
  TextField,
  toast,
} from '../../ui';
import { P } from '../../routes';
import { canTeachClasses, useMe, useStore } from '../../mock/store';
import { useMockQuery } from '../../mock/demo';

type Mode = 'live' | 'assign';

/** T-04 Tổ chức: Quiz trực tiếp hoặc Giao bài. */
export default function QuizHost() {
  const { quizId = '' } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const me = useMe();
  const quiz = useStore((s) => s.quizzes.find((x) => x.id === quizId));
  const classes = useStore((s) => s.classes);
  const createLive = useStore((s) => s.createLive);
  const createAssignment = useStore((s) => s.createAssignment);
  const q = useMockQuery(quiz);

  const myClasses = useMemo(
    () => classes.filter((c) => c.ownerId === me?.id && !c.archived),
    [classes, me],
  );
  // Giao bài chỉ có trong tổ chức (cần vai trò Giảng viên).
  const [mode, setMode] = useState<Mode>(
    sp.get('mode') === 'assign' && canTeachClasses(me) ? 'assign' : 'live',
  );
  const preClass = sp.get('class');
  // Đối tượng live / người nhận bài: 'open' hoặc id lớp.
  const [audience, setAudience] = useState<string>('open');
  const [assignTo, setAssignTo] = useState<string>(
    preClass && myClasses.some((c) => c.id === preClass)
      ? preClass
      : (myClasses[0]?.id ?? 'open'),
  );
  const [advance, setAdvance] = useState<'teacher' | 'auto'>('teacher');
  const [duration, setDuration] = useState('30');

  if (!quiz) return <Navigate to={P.forbidden} replace />;
  const sub = `${quiz.title} · ${quiz.status === 'published' ? 'Đã xuất bản' : 'Nháp'} · ${quiz.questions.length} câu`;

  if (q.state === 'loading')
    return (
      <TeacherShell active="Quiz" title="Tổ chức quiz" sub={sub}>
        <SkelCards n={2} />
      </TeacherShell>
    );
  if (q.state === 'error')
    return (
      <TeacherShell active="Quiz" title="Tổ chức quiz" sub={sub}>
        <ErrorState onRetry={q.retry} />
      </TeacherShell>
    );
  if (quiz.status !== 'published')
    return (
      <TeacherShell active="Quiz" title="Tổ chức quiz" sub={sub}>
        <Notice tone="warning" title="Quiz chưa xuất bản">
          Kiểm tra và xuất bản quiz trước khi tổ chức live hoặc giao bài.
        </Notice>
        <div>
          <Button to={P.quizPublish(quiz.id)}>Kiểm tra & xuất bản</Button>
        </div>
      </TeacherShell>
    );

  const secs = Number(duration);
  const durationOk = /^\d+$/.test(duration.trim()) && secs >= 10 && secs <= 300;
  const classOf = (id: string) => myClasses.find((c) => c.id === id);

  const start = () => {
    if (!durationOk) return;
    const cls = audience === 'open' ? undefined : classOf(audience);
    const sid = createLive({
      quizId: quiz.id,
      kind: cls ? 'class' : 'open',
      classId: cls?.id,
      mode: advance,
      duration: secs,
    });
    nav(P.host(sid));
  };
  const assign = () => {
    const cls = assignTo === 'open' ? null : (classOf(assignTo)?.id ?? null);
    const id = createAssignment(quiz.id, cls);
    toast('Đã giao bài');
    nav(P.assignment(id));
  };

  const modeCard = (
    m: Mode,
    title: string,
    text: string,
    icon: typeof Play,
  ) => (
    <label
      key={m}
      className="card"
      style={{
        flex: '1 1 300px',
        display: 'flex',
        gap: 12,
        padding: 20,
        cursor: 'pointer',
        background: mode === m ? 'var(--primary-bg)' : undefined,
      }}
    >
      <input
        type="radio"
        name="mode"
        checked={mode === m}
        onChange={() => setMode(m)}
        style={{
          width: 20,
          height: 20,
          marginTop: 4,
          accentColor: 'var(--primary)',
          flex: 'none',
        }}
      />
      <span>
        <span
          className="h3"
          style={{ display: 'flex', gap: 8, alignItems: 'center' }}
        >
          <Ic i={icon} size={20} />
          {title}
        </span>
        <span className="sm muted" style={{ display: 'block', marginTop: 4 }}>
          {text}
        </span>
      </span>
    </label>
  );

  return (
    <TeacherShell active="Quiz" title="Tổ chức quiz" sub={sub}>
      <div
        style={{
          maxWidth: 880,
          display: 'flex',
          flexDirection: 'column',
          gap: 24,
        }}
      >
        <div
          style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}
          role="radiogroup"
          aria-label="Chế độ tổ chức"
        >
          {modeCard(
            'live',
            'Quiz trực tiếp',
            'Cả lớp trả lời cùng lúc theo PIN, có timer từng câu và bảng xếp hạng cuối phiên.',
            Play,
          )}
          {canTeachClasses(me) &&
            modeCard(
              'assign',
              'Giao bài',
              'Người học tự làm trong thời gian mở bài; kết quả công bố khi bạn đóng bài.',
              ClipboardList,
            )}
        </div>

        {mode === 'live' ? (
          <Card
            style={{
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              gap: 20,
            }}
          >
            <h2 className="h3">Thiết lập phiên trực tiếp</h2>
            <div className="field" role="radiogroup" aria-label="Đối tượng">
              <span className="label">Đối tượng</span>
              <Radio
                name="aud"
                label="Mở bằng mã PIN"
                sub="Ai có PIN đều vào được, không cần tài khoản."
                checked={audience === 'open'}
                onChange={() => setAudience('open')}
              />
              {myClasses.map((c) => (
                <Radio
                  key={c.id}
                  name="aud"
                  label={`Lớp ${c.name}`}
                  sub={`Chỉ ${c.members.length} người học trong lớp; kết quả ghi vào hồ sơ lớp.`}
                  checked={audience === c.id}
                  onChange={() => setAudience(c.id)}
                />
              ))}
            </div>
            <div
              className="field"
              role="radiogroup"
              aria-label="Cách chuyển câu"
            >
              <span className="label">Cách chuyển câu</span>
              <Radio
                name="adv"
                label="Giáo viên chuyển câu"
                sub="Cả phòng cùng một câu và một timer chung. Bạn bấm Chuyển câu khi hết giờ hoặc khi đủ người trả lời."
                checked={advance === 'teacher'}
                onChange={() => setAdvance('teacher')}
              />
              <Radio
                name="adv"
                label="Tự động theo người tham gia"
                sub="Mỗi người chọn xong là sang câu tiếp ngay, không chờ bạn. Mỗi câu vẫn có giới hạn thời gian. Bạn theo dõi tiến độ và có thể kết thúc phiên bất cứ lúc nào."
                checked={advance === 'auto'}
                onChange={() => setAdvance('auto')}
              />
            </div>
            <div style={{ maxWidth: 320 }}>
              <TextField
                label="Thời gian mỗi câu (giây)"
                inputMode="numeric"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                error={durationOk ? undefined : 'Nhập số từ 10 đến 300 giây.'}
                hint={
                  advance === 'auto'
                    ? 'Đếm riêng cho từng người từ lúc họ nhận câu. Hết giờ tự sang câu tiếp, câu đó tính là chưa trả lời.'
                    : 'Từ 10 đến 300 giây. Máy chủ giữ thời gian; hết giờ khoá nhận trả lời.'
                }
              />
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <Button variant="ghost" to={P.quizzes}>
                Huỷ
              </Button>
              <Button disabled={!durationOk} onClick={start}>
                Bắt đầu phiên
              </Button>
            </div>
          </Card>
        ) : (
          <Card
            style={{
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              gap: 20,
            }}
          >
            <h2 className="h3">Thiết lập bài giao</h2>
            <div className="field" role="radiogroup" aria-label="Giao cho">
              <span className="label">Giao cho</span>
              {myClasses.map((c) => (
                <Radio
                  key={c.id}
                  name="to"
                  label={`Lớp ${c.name}`}
                  sub={`${c.members.length} người học. Danh sách chốt khi giao; người vào lớp sau không nhận bài này.`}
                  checked={assignTo === c.id}
                  onChange={() => setAssignTo(c.id)}
                />
              ))}
              <Radio
                name="to"
                label="Link mở"
                sub="Ai có link và tài khoản đều làm được."
                checked={assignTo === 'open'}
                onChange={() => setAssignTo('open')}
              />
            </div>
            <div style={{ maxWidth: 320 }}>
              <SelectField
                label="Hạn nộp"
                options={[{ value: 'none', label: 'Không đặt hạn' }]}
                value="none"
                onChange={() => undefined}
                hint="Bài mở đến khi bạn bấm Đóng bài."
              />
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <Button variant="ghost" to={P.quizzes}>
                Huỷ
              </Button>
              <Button onClick={assign}>Giao bài</Button>
            </div>
          </Card>
        )}
      </div>
    </TeacherShell>
  );
}
