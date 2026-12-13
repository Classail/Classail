'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { TournamentRoundKind } from '@aquora/contracts';
import {
  TOURNAMENT_DESCRIPTION_MAX_LENGTH,
  TOURNAMENT_NAME_MAX_LENGTH,
} from '@aquora/contracts';
import {
  Button,
  Card,
  Radio,
  Segmented,
  SelectField,
  TextArea,
  TextField,
  toast,
} from '@aquora/ui';
import { useSearchParams } from '@aquora/web-core/router';
import { tr, useT } from '@aquora/web-core/i18n';
import { common } from '@aquora/web-core/i18n/messages/common';
import { useSession } from '@aquora/web-core/session';
import { P } from '../../routes';
import { gTournaments } from '../../lib/i18n/messages/g-tournaments';
import {
  SAMPLE_CLASSES,
  SAMPLE_QUIZZES,
  SAMPLE_TEACHERS,
} from '../../mock/tournaments';
import { TournamentFrame } from './common';
import s from './tournaments.module.css';

type DraftRound = { key: number; quizId: string; kind: TournamentRoundKind };

/**
 * Tạo giải (F61, RB-111, RB-112). Quản trị tổ chức tạo giải cấp tổ chức và chọn giảng viên dẫn giải (tài khoản quản trị
 * không soạn quiz nên không thêm vòng); giảng viên tạo giải cho một lớp mình dạy và thêm vòng từ quiz đã xuất bản của
 * mình. KHUNG: chưa gọi API, bấm Tạo giải chỉ kiểm ô nhập rồi báo "Tính năng đang được phát triển".
 */
export default function TournamentCreate() {
  const t = useT(gTournaments);
  const mode = useSession((st) => st.mode);
  const admin = mode === 'admin';
  const [params] = useSearchParams();
  const preset = SAMPLE_CLASSES.find((c) => c.id === params.get('scope'));

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [classId, setClassId] = useState(preset?.id ?? SAMPLE_CLASSES[0].id);
  const [hosts, setHosts] = useState<string[]>([]);
  const [rounds, setRounds] = useState<DraftRound[]>([
    { key: 1, quizId: SAMPLE_QUIZZES[0].id, kind: 'LIVE' },
  ]);
  const [errors, setErrors] = useState<{ name?: string; hosts?: string }>({});

  const kinds: { id: TournamentRoundKind; label: string }[] = [
    { id: 'LIVE', label: t('kind.LIVE') },
    { id: 'ASSIGNMENT', label: t('kind.ASSIGNMENT') },
  ];

  const toggleHost = (h: string) =>
    setHosts((cur) =>
      cur.includes(h) ? cur.filter((x) => x !== h) : [...cur, h],
    );
  const addRound = () =>
    setRounds((cur) => [
      ...cur,
      {
        key: Math.max(0, ...cur.map((r) => r.key)) + 1,
        quizId: SAMPLE_QUIZZES[0].id,
        kind: 'LIVE',
      },
    ]);
  const updateRound = (key: number, patch: Partial<DraftRound>) =>
    setRounds((cur) =>
      cur.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = {
      name: name.trim() ? undefined : t('create.nameRequired'),
      hosts:
        admin && hosts.length === 0 ? t('create.hostsRequired') : undefined,
    };
    setErrors(next);
    if (next.name || next.hosts) return;
    toast(tr(common, 'inDevelopment'), 'info');
  };

  return (
    <TournamentFrame title={t('create.title')} sub={t('create.sub')}>
      <form className={s.form} onSubmit={submit} noValidate>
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
              <SelectField
                label={t('create.classLabel')}
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                options={SAMPLE_CLASSES.map((c) => ({
                  value: c.id,
                  label: t('scope.classLine', {
                    code: c.code,
                    name: c.name,
                    section: c.section,
                  }),
                }))}
              />
            </>
          )}
        </Card>

        {admin && (
          <Card as="section" className={s.section} aria-labelledby="tn-hosts">
            <h2 className="h2" id="tn-hosts">
              {t('create.hostsTitle')}
            </h2>
            <p className="sm muted">{t('create.hostsSub')}</p>
            <div
              className={s.checks}
              role="group"
              aria-labelledby="tn-hosts"
              aria-describedby={errors.hosts ? 'tn-hosts-err' : undefined}
            >
              {SAMPLE_TEACHERS.map((h) => (
                <label key={h} className={s.check}>
                  <input
                    type="checkbox"
                    checked={hosts.includes(h)}
                    onChange={() => toggleHost(h)}
                  />
                  <span>{h}</span>
                </label>
              ))}
            </div>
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
                        options={SAMPLE_QUIZZES.map((q) => ({
                          value: q.id,
                          label: `${q.title} (${q.courseCode})`,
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
                          setRounds((cur) => cur.filter((x) => x.key !== r.key))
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
        </Card>

        <div className={s.formFooter}>
          <Button variant="secondary" to={P.tournaments()}>
            {t('create.cancel')}
          </Button>
          <Button type="submit">{t('create.submit')}</Button>
        </div>
      </form>
    </TournamentFrame>
  );
}
