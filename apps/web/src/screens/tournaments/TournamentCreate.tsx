'use client';

import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type {
  ClassSummary,
  MemberView,
  Paginated,
  QuizSummary,
  TournamentDetail,
  TournamentRoundKind,
} from '@classail/contracts';
import {
  TOURNAMENT_DESCRIPTION_MAX_LENGTH,
  TOURNAMENT_MAX_HOSTS,
  TOURNAMENT_NAME_MAX_LENGTH,
} from '@classail/contracts';
import {
  Button,
  Card,
  Radio,
  Segmented,
  SelectField,
  TextArea,
  TextField,
  toast,
} from '@classail/ui';
import { api, errorMessage } from '@classail/web-core/api';
import { useT } from '@classail/web-core/i18n';
import { useApiQuery } from '@classail/web-core/query';
import { useNavigate, useSearchParams } from '@classail/web-core/router';
import { isAdminAccount, useMe } from '@classail/web-core/session';
import { P } from '../../routes';
import { gTournaments } from '../../lib/i18n/messages/g-tournaments';
import { TournamentFrame } from './common';
import s from './tournaments.module.css';

type DraftRound = { key: number; quizId: string; kind: TournamentRoundKind };

/**
 * Tạo giải (F61, RB-111, RB-112). Quản trị tổ chức tạo giải cấp tổ chức và chọn giảng viên dẫn giải (tài khoản quản trị
 * không soạn quiz nên không thêm vòng); giảng viên tạo giải cho một lớp mình dạy và thêm vòng từ quiz đã xuất bản của
 * mình.
 */
export default function TournamentCreate() {
  const t = useT(gTournaments);
  const nav = useNavigate();
  const me = useMe();
  const admin = isAdminAccount(me);
  const [params] = useSearchParams();
  const presetScope = params.get('scope');

  const classesQuery = useApiQuery(
    ['tournament-create-classes', me?.activeOrgId ?? ''],
    async () => {
      const page = await api<Paginated<ClassSummary>>('/classes', {
        query: { archived: false, pageSize: 100 },
      });
      // Giải đấu cấp lớp chỉ Chủ nhóm tạo được, Admin thì không (RB-142).
      return page.data.filter((c) => c.myRole !== 'ADMIN');
    },
    { enabled: !admin && !!me },
  );

  const teachersQuery = useApiQuery(
    ['tournament-create-teachers', me?.activeOrgId ?? ''],
    async () => {
      if (!me?.activeOrgId) return [];
      const page = await api<Paginated<MemberView>>(
        `/organizations/${me.activeOrgId}/members`,
        { query: { role: 'TEACHER', status: 'JOINED', pageSize: 100 } },
      );
      return page.data.filter(
        (m): m is MemberView & { accountId: string } =>
          typeof m.accountId === 'string',
      );
    },
    { enabled: admin && !!me?.activeOrgId },
  );

  const quizzesQuery = useApiQuery(
    ['tournament-create-quizzes'],
    async () => {
      const page = await api<Paginated<QuizSummary>>('/quizzes', {
        query: { status: 'PUBLISHED', pageSize: 100 },
      });
      return page.data;
    },
    { enabled: !admin },
  );

  const classes = classesQuery.data ?? [];
  const teachers = teachersQuery.data ?? [];
  const quizzes = quizzesQuery.data ?? [];

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [classId, setClassId] = useState('');
  const [hosts, setHosts] = useState<string[]>([]);
  const [rounds, setRounds] = useState<DraftRound[]>([]);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    hosts?: string;
    classId?: string;
  }>({});

  useEffect(() => {
    const list = classesQuery.data;
    if (admin || !list || list.length === 0 || classId) return;
    const preset = list.find((c) => c.id === presetScope);
    setClassId(preset?.id ?? list[0].id);
  }, [admin, classesQuery.data, classId, presetScope]);

  const kinds: { id: TournamentRoundKind; label: string }[] = [
    { id: 'LIVE', label: t('kind.LIVE') },
    { id: 'ASSIGNMENT', label: t('kind.ASSIGNMENT') },
  ];

  const toggleHost = (accountId: string) =>
    setHosts((cur) => {
      if (cur.includes(accountId)) return cur.filter((x) => x !== accountId);
      if (cur.length >= TOURNAMENT_MAX_HOSTS) return cur;
      return [...cur, accountId];
    });

  const addRound = () => {
    if (quizzes.length === 0) return;
    setRounds((cur) => [
      ...cur,
      {
        key: Math.max(0, ...cur.map((r) => r.key)) + 1,
        quizId: quizzes[0].id,
        kind: 'LIVE',
      },
    ]);
  };

  const updateRound = (key: number, patch: Partial<DraftRound>) =>
    setRounds((cur) =>
      cur.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const next = {
      name: name.trim() ? undefined : t('create.nameRequired'),
      hosts:
        admin && hosts.length === 0 ? t('create.hostsRequired') : undefined,
      classId: !admin && !classId ? t('create.classRequired') : undefined,
    };
    setErrors(next);
    if (next.name || next.hosts || next.classId) return;

    setBusy(true);
    try {
      const created = await api<TournamentDetail>('/tournaments', {
        method: 'POST',
        body: admin
          ? {
              scope: 'ORG',
              name: name.trim(),
              description: description.trim() || null,
              hostIds: hosts,
            }
          : {
              scope: 'CLASS',
              classId,
              name: name.trim(),
              description: description.trim() || null,
            },
      });
      if (!admin && rounds.length > 0) {
        let failedRound = false;
        for (const r of rounds) {
          try {
            await api(`/tournaments/${created.id}/rounds`, {
              method: 'POST',
              body: { quizId: r.quizId, kind: r.kind },
            });
          } catch {
            failedRound = true;
          }
        }
        toast(
          failedRound ? t('create.roundAddFailed') : t('create.done'),
          failedRound ? 'danger' : 'success',
        );
      } else {
        toast(t('create.done'));
      }
      nav(P.tournament(created.id));
    } catch (err) {
      toast(errorMessage(err, t('create.failed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <TournamentFrame title={t('create.title')} sub={t('create.sub')}>
      <form className={s.form} onSubmit={(e) => void submit(e)} noValidate>
        <Card as="section" className={s.section}>
          <TextField
            label={t('create.name')}
            placeholder={t('create.namePlaceholder')}
            hint={t('create.nameHint')}
            error={errors.name}
            value={name}
            maxLength={TOURNAMENT_NAME_MAX_LENGTH}
            onChange={(e) => setName(e.target.value)}
          />
          <TextArea
            label={t('create.description')}
            hint={t('create.descriptionHint')}
            value={description}
            maxLength={TOURNAMENT_DESCRIPTION_MAX_LENGTH}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Card>

        <Card as="section" className={s.section} aria-labelledby="tn-scope">
          <h2 className="h2" id="tn-scope">
            {t('create.scopeTitle')}
          </h2>
          {admin ? (
            <Radio
              name="scope"
              checked
              onChange={() => undefined}
              label={t('create.scopeOrg')}
              sub={t('create.scopeOrgSub')}
            />
          ) : (
            <>
              <Radio
                name="scope"
                checked
                onChange={() => undefined}
                label={t('create.scopeClass')}
                sub={t('create.scopeClassSub')}
              />
              {classes.length === 0 ? (
                <p className="sm muted">{t('create.noClasses')}</p>
              ) : (
                <SelectField
                  label={t('create.classLabel')}
                  value={classId}
                  error={errors.classId}
                  onChange={(e) => setClassId(e.target.value)}
                  options={classes.map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                />
              )}
            </>
          )}
        </Card>

        {admin && (
          <Card as="section" className={s.section} aria-labelledby="tn-hosts">
            <h2 className="h2" id="tn-hosts">
              {t('create.hostsTitle')}
            </h2>
            <p className="sm muted">{t('create.hostsSub')}</p>
            {teachers.length === 0 ? (
              <p className="sm muted">{t('create.noTeachers')}</p>
            ) : (
              <div
                className={s.checks}
                role="group"
                aria-labelledby="tn-hosts"
                aria-describedby={errors.hosts ? 'tn-hosts-err' : undefined}
              >
                {teachers.map((teacher) => (
                  <label key={teacher.accountId} className={s.check}>
                    <input
                      type="checkbox"
                      checked={hosts.includes(teacher.accountId)}
                      onChange={() => toggleHost(teacher.accountId)}
                    />
                    <span>{teacher.name}</span>
                  </label>
                ))}
              </div>
            )}
            {errors.hosts && (
              <p
                id="tn-hosts-err"
                className="sm"
                role="alert"
                style={{ color: 'var(--destructive)' }}
              >
                {errors.hosts}
              </p>
            )}
          </Card>
        )}

        <Card as="section" className={s.section} aria-labelledby="tn-rounds">
          <h2 className="h2" id="tn-rounds">
            {t('create.roundsTitle')}
          </h2>
          {admin ? (
            <p className="sm muted">{t('create.roundsByHost')}</p>
          ) : (
            <>
              <p className="sm muted">{t('create.roundsSub')}</p>
              {quizzes.length === 0 ? (
                <p className="sm muted">{t('create.noQuizzes')}</p>
              ) : (
                <>
                  {rounds.length === 0 ? (
                    <p className="sm muted">{t('create.noRounds')}</p>
                  ) : (
                    <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                      {rounds.map((r, i) => (
                        <li key={r.key} className={s.roundEdit}>
                          <span className={`label ${s.roundEditNo}`}>
                            {t('create.roundName', { n: i + 1 })}
                          </span>
                          <SelectField
                            label={t('create.quiz')}
                            value={r.quizId}
                            onChange={(e) =>
                              updateRound(r.key, { quizId: e.target.value })
                            }
                            options={quizzes.map((q) => ({
                              value: q.id,
                              label: q.title,
                            }))}
                          />
                          <Segmented
                            label={t('create.kind')}
                            options={kinds}
                            value={r.kind}
                            onChange={(kind) => updateRound(r.key, { kind })}
                          />
                          <Button
                            variant="ghost"
                            iconOnly
                            icon={X}
                            aria-label={t('create.removeRound', { n: i + 1 })}
                            onClick={() =>
                              setRounds((cur) =>
                                cur.filter((x) => x.key !== r.key),
                              )
                            }
                          />
                        </li>
                      ))}
                    </ol>
                  )}
                  <div>
                    <Button variant="secondary" icon={Plus} onClick={addRound}>
                      {t('create.addRound')}
                    </Button>
                  </div>
                </>
              )}
            </>
          )}
        </Card>

        <div className={s.formFooter}>
          <Button variant="secondary" to={P.tournaments()}>
            {t('create.cancel')}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? t('create.submitting') : t('create.submit')}
          </Button>
        </div>
      </form>
    </TournamentFrame>
  );
}
