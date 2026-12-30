'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AssignmentDetail,
  ClassSummary,
  ClassDetail,
  CreateAssignmentRequest,
  LiveForm,
  QuizDetail,
} from '@classail/contracts';
import { CLASS_POST_MAX_LENGTH, validateLiveForm } from '@classail/contracts';
import FormEditor from '../live/FormEditor';
import { ClipboardList, Play } from 'lucide-react';
import { api, errorMessage } from '@classail/web-core/api';
import {
  useNavigate,
  useParams,
  useSearchParams,
} from '@classail/web-core/router';
import { canTeachClasses, useMe } from '@classail/web-core/session';
import { PageShell } from '../../shells';
import { useFeedReady } from '../groups/GroupFeed';
import { ModerationNotice } from './ModerationNotice';
import { DueDateField } from '../../components/DueDate';
import { isDueUnsupported, NO_DUE, parseDue } from '../../lib/dueDate';
import { AssignmentSettingsFields } from './AssignmentSettingsFields';
import {
  DEFAULT_ASSIGNMENT_SETTINGS,
  toAssignmentSettings,
} from './assignmentSettings';
import {
  Button,
  Card,
  Ic,
  Notice,
  Radio,
  Switch,
  TextArea,
  TextField,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { ProChip } from '../../components/ProChip';
import { usePlan, usePlanDialog } from '../../lib/plan';
import { liveApi, liveErrorText } from '../live/api';
import { isApiError } from '@classail/web-core/api';
import { common, tr, useT } from '@classail/web-core/i18n';
import { dQuizHost } from '../../lib/i18n/messages/d-quiz-host';
import { usePageName } from '@/lib/pageTitle';

type HostMode = 'live' | 'assign';

/**
 * T-04: tổ chức một quiz đã xuất bản. Quiz trực tiếp tạo phiên live (POST /live-sessions);
 * Giao bài tạo bài giao cho lớp hoặc bằng link (POST /assignments). Live lớp và chống gian lận theo gói (RB-134).
 */
export default function QuizHost() {
  const { quizId = '' } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const me = useMe();
  const canTeach = canTeachClasses(me);
  const { allows } = usePlan();
  const introduce = usePlanDialog((s) => s.open);
  const [mode, setMode] = useState<HostMode>(
    sp.get('mode') === 'assign' && canTeach ? 'assign' : 'live',
  );
  const [assignTo, setAssignTo] = useState<string>(sp.get('class') ?? 'open');
  const [assigning, setAssigning] = useState(false);
  const [assignSettings, setAssignSettings] = useState(
    DEFAULT_ASSIGNMENT_SETTINGS,
  );
  const [showAssignErrors, setShowAssignErrors] = useState(false);
  const [due, setDue] = useState(NO_DUE);
  const [note, setNote] = useState('');
  const canNote = useFeedReady(
    mode === 'assign' && assignTo !== 'open' ? assignTo : null,
  );
  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  usePageName(quiz?.title);
  const [loadedClasses, setClasses] = useState<ClassSummary[] | null>(null);
  const classes = loadedClasses ?? [];
  // Mở từ trang nhóm (`?class=`): chọn sẵn nhóm đó khi gói cho live lớp, không thì mở bằng PIN.
  const wantedClass = sp.get('class');
  const [pickedAudience, setAudience] = useState<string | null>(null);
  const audience =
    pickedAudience ??
    classes.find((c) => c.id === wantedClass && allows('CLASS_LIVE', c))?.id ??
    'open';
  const [formDraft, setFormDraft] = useState<LiveForm | null>(null);
  const [advance, setAdvance] = useState<'TEACHER' | 'AUTO'>('TEACHER');
  const [duration, setDuration] = useState('30');
  const [speedScoring, setSpeedScoring] = useState(false);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [classError, setClassError] = useState('');
  /** Đang chờ danh sách lớp để biết có chọn sẵn được nhóm hay không: chưa cho mở, tránh mở nhầm phòng công khai. */
  const audiencePending =
    !!wantedClass &&
    canTeach &&
    pickedAudience === null &&
    loadedClasses === null &&
    !classError;
  const creatingRef = useRef(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const t = useT(dQuizHost);
  const tc = useT(common);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setQuiz(await liveApi.quiz(quizId));
      setError('');
      setNeedsLogin(false);
    } catch (cause) {
      setNeedsLogin(isApiError(cause) && cause.status === 401);
      setError(liveErrorText(cause, tr(dQuizHost, 'loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [quizId]);
  useEffect(() => {
    void load();
  }, [load]);
  // Tài khoản quản trị tổ chức không dạy lớp nên không gọi GET /classes (máy chủ trả REGULAR_ACCOUNT_ONLY, RB-43),
  // nếu gọi thì lỗi đó hiện thành "chưa tải được danh sách lớp" dù không có gì để tải.
  useEffect(() => {
    if (!canTeach) {
      setClasses([]);
      setClassError('');
      return;
    }
    liveApi.classes().then(
      (page) => {
        setClasses(page.data);
        setClassError('');
      },
      () => setClassError(tr(dQuizHost, 'classesFailed')),
    );
  }, [canTeach]);

  // Bài giao bằng link theo gói của người giao; bài giao cho lớp theo gói của lớp đó.
  const antiCheatAllowed = allows(
    'ANTI_CHEAT',
    classes.find((c) => c.id === assignTo),
  );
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
        speedScoring,
        ...(audience !== 'open' && formDraft ? { form: formDraft } : {}),
      });
      nav(P.host(session.id));
    } catch (cause) {
      setNeedsLogin(isApiError(cause) && cause.status === 401);
      setError(liveErrorText(cause, tr(dQuizHost, 'createFailed')));
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  const assign = async () => {
    if (!quiz || assigning) return;
    const settings = toAssignmentSettings({
      ...assignSettings,
      antiCheatOn: assignSettings.antiCheatOn && antiCheatAllowed,
    });
    const parsedDue = parseDue(due);
    if (!settings || 'error' in parsedDue) {
      setShowAssignErrors(true);
      return;
    }
    setAssigning(true);
    try {
      const body: CreateAssignmentRequest = {
        quizId: quiz.id,
        classId: assignTo === 'open' ? null : assignTo,
        ...settings,
        ...(parsedDue.dueAt ? { dueAt: parsedDue.dueAt } : {}),
        ...(canNote && note.trim() ? { note: note.trim() } : {}),
      };
      const created = await api<AssignmentDetail>('/assignments', {
        method: 'POST',
        body,
      });
      toast(tr(dQuizHost, 'assigned'));
      nav(P.assignment(created.id));
    } catch (cause) {
      if (isDueUnsupported(cause)) toast(tr(common, 'inDevelopment'), 'info');
      else toast(errorMessage(cause, tr(dQuizHost, 'assignFailed')), 'danger');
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
    <PageShell parent="quiz" title={t('title')} sub={quiz?.title}>
      <div
        style={{
          maxWidth: 820,
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        }}
      >
        {loading && <p>{t('loading')}</p>}
        {quiz && <ModerationNotice quiz={quiz} />}
        {error && (
          <Notice tone="warning" title={t('notDone')}>
            {error}{' '}
            {needsLogin ? (
              <Button
                size="sm"
                variant="secondary"
                to={P.login(P.quizHost(quizId))}
              >
                {t('signIn')}
              </Button>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => void load()}>
                {tc('action.retry')}
              </Button>
            )}
          </Notice>
        )}
        {!loading && (!quiz || quiz.status !== 'PUBLISHED') && (
          <Button variant="ghost" to={P.quizzes}>
            {t('backToQuizzes')}
          </Button>
        )}
        {!loading && quiz?.status === 'PUBLISHED' && canTeach && (
          <div
            style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}
            role="radiogroup"
            aria-label={t('modeGroup')}
          >
            {modeCard('live', t('liveMode.title'), t('liveMode.text'), Play)}
            {modeCard(
              'assign',
              t('assignMode.title'),
              t('assignMode.text'),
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
            <h2 className="h3">{t('assignSetup')}</h2>
            <div className="field" role="radiogroup" aria-label={t('assignTo')}>
              <span className="label">{t('assignTo')}</span>
              {classes.map((c) => (
                <Radio
                  key={c.id}
                  name="to"
                  label={t('className', { name: c.name })}
                  sub={t('classAssignSub', { count: c.memberCount })}
                  checked={assignTo === c.id}
                  onChange={() => setAssignTo(c.id)}
                />
              ))}
              <Radio
                name="to"
                label={t('openLink')}
                sub={t('openLinkSub')}
                checked={assignTo === 'open'}
                onChange={() => setAssignTo('open')}
              />
              {classError && (
                <p className="sm muted" role="status">
                  {t('classesFailedAssign')}
                </p>
              )}
            </div>
            {canNote && (
              <TextArea
                label={t('note')}
                hint={t('noteHint')}
                value={note}
                maxLength={CLASS_POST_MAX_LENGTH}
                counter
                rows={3}
                onChange={(e) => setNote(e.target.value)}
              />
            )}
            <DueDateField
              value={due}
              onChange={setDue}
              showError={showAssignErrors}
            />
            <AssignmentSettingsFields
              dueSet={!!due.date}
              value={assignSettings}
              onChange={setAssignSettings}
              antiCheatAllowed={antiCheatAllowed}
              showErrors={showAssignErrors}
            />
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <Button variant="ghost" to={P.quizzes}>
                {tc('action.cancel')}
              </Button>
              <Button disabled={assigning} onClick={() => void assign()}>
                {assigning ? t('assigning') : t('assign')}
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
                  {t('questionCount', { n: quiz.questions.length })} ·{' '}
                  {quiz.status === 'PUBLISHED' ? t('published') : t('draft')}
                </p>
              </div>
              {quiz.status !== 'PUBLISHED' ? (
                <Notice tone="warning" title={t('notPublished.title')}>
                  {t('notPublished.text')}
                </Notice>
              ) : (
                <>
                  <fieldset className="field" style={{ border: 0, padding: 0 }}>
                    <legend className="label">{t('audience')}</legend>
                    <Radio
                      name="aud"
                      label={t('openPin')}
                      sub={t('openPinSub')}
                      checked={audience === 'open'}
                      onChange={() => {
                        setAudience('open');
                        setFormDraft(null);
                      }}
                    />
                    {classes
                      .filter((item) => allows('CLASS_LIVE', item))
                      .map((item) => (
                        <Radio
                          key={item.id}
                          name="aud"
                          label={t('className', { name: item.name })}
                          sub={t('learnerCount', { count: item.memberCount })}
                          checked={audience === item.id}
                          onChange={() => {
                            setAudience(item.id);
                            setFormDraft(null);
                          }}
                        />
                      ))}
                    {canTeach && !allows('CLASS_LIVE') && (
                      <p className="sm muted">
                        <ProChip /> {t('classLivePro')}{' '}
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => introduce('CLASS_LIVE')}
                        >
                          {t('classLiveMore')}
                        </button>
                      </p>
                    )}
                    {classError && (
                      <p className="sm muted" role="status">
                        {classError}
                      </p>
                    )}
                  </fieldset>
                  {audience !== 'open' && (
                    <div className="field">
                      <strong>{t('joinForm')}</strong>
                      <p className="sm muted">{t('joinFormHint')}</p>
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
                            {t('useClassForm')}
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
                                    tr(dQuizHost, 'classFormFailed'),
                                  ),
                                ),
                            )
                          }
                        >
                          {t('customizeForm')}
                        </Button>
                      )}
                    </div>
                  )}
                  <fieldset className="field" style={{ border: 0, padding: 0 }}>
                    <legend className="label">{t('advanceMode')}</legend>
                    <Radio
                      name="adv"
                      label={t('teacherPaced')}
                      sub={t('teacherPacedSub')}
                      checked={advance === 'TEACHER'}
                      onChange={() => setAdvance('TEACHER')}
                    />
                    <Radio
                      name="adv"
                      label={t('selfPaced')}
                      sub={t('selfPacedSub')}
                      checked={advance === 'AUTO'}
                      onChange={() => setAdvance('AUTO')}
                    />
                  </fieldset>
                  <Notice
                    tone="info"
                    title={
                      advance === 'AUTO'
                        ? t('selfPacedTitle')
                        : t('teacherPacedTitle')
                    }
                  >
                    {advance === 'AUTO'
                      ? t('selfPacedText')
                      : t('teacherPacedText')}{' '}
                    {t('modeLocked')}
                  </Notice>
                  <div style={{ maxWidth: 320 }}>
                    <TextField
                      label={t('duration')}
                      inputMode="numeric"
                      value={duration}
                      onChange={(event) => setDuration(event.target.value)}
                      error={validDuration ? undefined : t('durationError')}
                    />
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      gap: 16,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                      }}
                    >
                      <span className="label">{t('speedScoring')}</span>
                      <span className="sm muted">{t('speedScoringHint')}</span>
                    </div>
                    <Switch
                      checked={speedScoring}
                      onChange={setSpeedScoring}
                      label={t('speedScoring')}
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
                      {tc('action.cancel')}
                    </Button>
                    <Button
                      disabled={!validDuration || creating || audiencePending}
                      onClick={() => void create()}
                    >
                      {creating ? t('creating') : t('create')}
                    </Button>
                  </div>
                </>
              )}
            </Card>
          )}
      </div>
    </PageShell>
  );
}
