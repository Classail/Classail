'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AssignmentDetail,
  ClassSummary,
  ClassDetail,
  LiveForm,
  QuizDetail,
} from '@aquora/contracts';
import { validateLiveForm } from '@aquora/contracts';
import FormEditor from '../live/FormEditor';
import { ClipboardList, Play } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { useNavigate, useParams, useSearchParams } from '@/lib/router';
import { canTeachClasses, useMe } from '@/lib/session';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Ic,
  Notice,
  Radio,
  SelectField,
  TextField,
  toast,
} from '../../ui';
import { P } from '../../routes';
import { LiveApiError, liveApi } from '../live/api';

type HostMode = 'live' | 'assign';

/**
 * T-04: tổ chức một quiz đã xuất bản. Quiz trực tiếp tạo phiên live (POST /live-sessions);
 * Giao bài (chỉ Giảng viên trong tổ chức, RB-46) tạo bài giao cho lớp hoặc bằng link (POST /assignments).
 */
export default function QuizHost() {
  const { quizId = '' } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const me = useMe();
  const orgTeacher = canTeachClasses(me);
  const [mode, setMode] = useState<HostMode>(
    sp.get('mode') === 'assign' && orgTeacher ? 'assign' : 'live',
  );
  const [assignTo, setAssignTo] = useState<string>(sp.get('class') ?? 'open');
  const [assigning, setAssigning] = useState(false);
  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [audience, setAudience] = useState('open');
  const [formDraft, setFormDraft] = useState<LiveForm | null>(null);
  const [advance, setAdvance] = useState<'TEACHER' | 'AUTO'>('TEACHER');
  const [duration, setDuration] = useState('30');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [classError, setClassError] = useState('');
  const creatingRef = useRef(false);
  const [needsLogin, setNeedsLogin] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setQuiz(await liveApi.quiz(quizId));
      setError('');
      setNeedsLogin(false);
    } catch (cause) {
      setNeedsLogin(cause instanceof LiveApiError && cause.status === 401);
      setError(cause instanceof Error ? cause.message : 'Không tải được quiz.');
    } finally {
      setLoading(false);
    }
  }, [quizId]);
  useEffect(() => {
    void load();
    liveApi.classes().then(
      (page) => {
        setClasses(page.data);
        setClassError('');
      },
      () =>
        setClassError(
          'Chưa tải được danh sách lớp. Bạn vẫn có thể tạo phòng mở.',
        ),
    );
  }, [load]);

  const seconds = Number(duration);
  const validDuration =
    /^\d+$/.test(duration.trim()) && seconds >= 10 && seconds <= 300;
  const create = async () => {
    if (
      !quiz ||
      !validDuration ||
      creatingRef.current ||
      (formDraft && validateLiveForm(formDraft).length > 0)
    )
      return;
    creatingRef.current = true;
    setCreating(true);
    setError('');
    try {
      const session = await liveApi.create({
        quizId: quiz.id,
        kind: audience === 'open' ? 'OPEN' : 'CLASS',
        ...(audience === 'open' ? {} : { classId: audience }),
        advanceMode: advance,
        questionDuration: seconds,
        ...(audience !== 'open' && formDraft ? { form: formDraft } : {}),
      });
      nav(P.host(session.id));
    } catch (cause) {
      setNeedsLogin(cause instanceof LiveApiError && cause.status === 401);
      setError(
        cause instanceof Error ? cause.message : 'Không tạo được phiên.',
      );
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  const assign = async () => {
    if (!quiz || assigning) return;
    setAssigning(true);
    try {
      const created = await api<AssignmentDetail>('/assignments', {
        method: 'POST',
        body: {
          quizId: quiz.id,
          classId: assignTo === 'open' ? null : assignTo,
        },
      });
      toast('Đã giao bài');
      nav(P.assignment(created.id));
    } catch (cause) {
      toast(errorMessage(cause, 'Chưa giao được bài. Thử lại.'), 'danger');
    } finally {
      setAssigning(false);
    }
  };

  const modeCard = (
    m: HostMode,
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
    <TeacherShell active="Quiz" title="Tổ chức quiz" sub={quiz?.title}>
      <div
        style={{
          maxWidth: 820,
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        }}
      >
        {loading && <p>Đang tải quiz…</p>}
        {error && (
          <Notice tone="warning" title="Chưa thực hiện được">
            {error}{' '}
            {needsLogin ? (
              <Button size="sm" to={P.login(P.quizHost(quizId))}>
                Đăng nhập
              </Button>
            ) : (
              <Button size="sm" onClick={() => void load()}>
                Thử lại
              </Button>
            )}
          </Notice>
        )}
        {!loading && (!quiz || quiz.status !== 'PUBLISHED') && (
          <Button variant="ghost" to={P.quizzes}>
            Về danh sách quiz
          </Button>
        )}
        {!loading && quiz?.status === 'PUBLISHED' && orgTeacher && (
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
            {modeCard(
              'assign',
              'Giao bài',
              'Người học tự làm trong thời gian mở bài; kết quả công bố khi bạn đóng bài.',
              ClipboardList,
            )}
          </div>
        )}
        {!loading && quiz?.status === 'PUBLISHED' && mode === 'assign' && (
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
              {classes.map((c) => (
                <Radio
                  key={c.id}
                  name="to"
                  label={`Lớp ${c.name}`}
                  sub={`${c.memberCount} người học. Danh sách chốt khi giao; người vào lớp sau không nhận bài này.`}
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
              {classError && (
                <p className="sm muted" role="status">
                  Chưa tải được danh sách lớp. Bạn vẫn có thể giao bằng link.
                </p>
              )}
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
              <Button disabled={assigning} onClick={() => void assign()}>
                {assigning ? 'Đang giao bài…' : 'Giao bài'}
              </Button>
            </div>
          </Card>
        )}
        {!loading &&
          quiz &&
          (mode === 'live' || quiz.status !== 'PUBLISHED') && (
            <Card
              style={{
                padding: 24,
                display: 'flex',
                flexDirection: 'column',
                gap: 22,
              }}
            >
              <div>
                <h2 className="h3">{quiz.title}</h2>
                <p className="sm muted">
                  {quiz.questions.length} câu ·{' '}
                  {quiz.status === 'PUBLISHED' ? 'Đã xuất bản' : 'Bản nháp'}
                </p>
              </div>
              {quiz.status !== 'PUBLISHED' ? (
                <Notice tone="warning" title="Quiz chưa xuất bản">
                  Chỉ quiz đã xuất bản mới tạo được phiên live.
                </Notice>
              ) : (
                <>
                  <fieldset className="field" style={{ border: 0, padding: 0 }}>
                    <legend className="label">Đối tượng</legend>
                    <Radio
                      name="aud"
                      label="Mở bằng mã PIN"
                      sub="Ai có PIN cũng vào được, không cần tài khoản."
                      checked={audience === 'open'}
                      onChange={() => {
                        setAudience('open');
                        setFormDraft(null);
                      }}
                    />
                    {classes.map((item) => (
                      <Radio
                        key={item.id}
                        name="aud"
                        label={`Lớp ${item.name}`}
                        sub={`${item.memberCount} người học`}
                        checked={audience === item.id}
                        onChange={() => {
                          setAudience(item.id);
                          setFormDraft(null);
                        }}
                      />
                    ))}
                    {classError && (
                      <p className="sm muted" role="status">
                        {classError}
                      </p>
                    )}
                  </fieldset>
                  {audience !== 'open' && (
                    <div className="field">
                      <strong>Biểu mẫu vào live</strong>
                      <p className="sm muted">
                        Mặc định dùng mẫu của lớp. Có thể chỉnh riêng cho phiên
                        này.
                      </p>
                      {formDraft ? (
                        <>
                          <FormEditor
                            value={formDraft}
                            onChange={setFormDraft}
                          />
                          <Button
                            variant="ghost"
                            onClick={() => setFormDraft(null)}
                          >
                            Dùng mẫu lớp
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="secondary"
                          onClick={() =>
                            void api<ClassDetail>(`/classes/${audience}`).then(
                              (cls) =>
                                setFormDraft(
                                  structuredClone(
                                    cls.liveForm ?? { fields: [] },
                                  ),
                                ),
                              (cause) =>
                                setError(
                                  errorMessage(
                                    cause,
                                    'Không tải được biểu mẫu lớp.',
                                  ),
                                ),
                            )
                          }
                        >
                          Chỉnh riêng cho phiên này
                        </Button>
                      )}
                    </div>
                  )}
                  <fieldset className="field" style={{ border: 0, padding: 0 }}>
                    <legend className="label">Cách chuyển câu</legend>
                    <Radio
                      name="adv"
                      label="Giáo viên chuyển câu"
                      sub="Cả phòng cùng làm một câu; giáo viên bấm chuyển."
                      checked={advance === 'TEACHER'}
                      onChange={() => setAdvance('TEACHER')}
                    />
                    <Radio
                      name="adv"
                      label="Tự động theo người tham gia"
                      sub="Mỗi người tự chuyển sau khi trả lời hoặc hết giờ."
                      checked={advance === 'AUTO'}
                      onChange={() => setAdvance('AUTO')}
                    />
                  </fieldset>
                  <Notice
                    tone="info"
                    title={
                      advance === 'AUTO'
                        ? 'Mỗi người có tiến độ riêng'
                        : 'Cả phòng cùng một câu'
                    }
                  >
                    {advance === 'AUTO'
                      ? 'Mỗi câu có thời gian riêng. Trả lời hoặc hết giờ sẽ tự sang câu tiếp; người làm xong chờ cả phòng hoàn tất. Giáo viên vẫn có thể kết thúc sớm.'
                      : 'Hết giờ chỉ khóa nhận đáp án. Giáo viên bấm Chuyển câu để cả phòng sang câu tiếp.'}{' '}
                    Không đổi chế độ sau khi phiên bắt đầu.
                  </Notice>
                  <div style={{ maxWidth: 320 }}>
                    <TextField
                      label="Thời gian mỗi câu (giây)"
                      inputMode="numeric"
                      value={duration}
                      onChange={(event) => setDuration(event.target.value)}
                      error={
                        validDuration
                          ? undefined
                          : 'Nhập số từ 10 đến 300 giây.'
                      }
                    />
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'flex-end',
                      gap: 12,
                    }}
                  >
                    <Button variant="ghost" to={P.quizzes}>
                      Huỷ
                    </Button>
                    <Button
                      disabled={!validDuration || creating}
                      onClick={() => void create()}
                    >
                      {creating ? 'Đang tạo phiên…' : 'Tạo phiên'}
                    </Button>
                  </div>
                </>
              )}
            </Card>
          )}
      </div>
    </TeacherShell>
  );
}
