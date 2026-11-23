'use client';

import { useMemo, useState } from 'react';
import { useNavigate } from '@/lib/router';
import { BookOpen, Copy, Plus, Search, Trash2 } from 'lucide-react';
import type { QuizSummary } from '@aquora/contracts';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  Ic,
  SkelTable,
  StatusBadge,
  TextField,
  toast,
} from '../../ui';
import { P } from '../../routes';
import { errorMessage } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { Gate } from './Gate';
import { ago } from './format';
import { ImportQuestionsDialog } from './ImportQuestionsDialog';
import { quizApi } from './quizApi';
import { common, tr, useT } from '../../lib/i18n';
import { dQuizLibrary } from '../../lib/i18n/messages/d-quiz-library';
import { moderation } from '../../lib/i18n/messages/moderation';

/** T-01 Thư viện quiz: GET /quizzes, tạo, nhân bản, xoá, mở. */
export default function QuizLibrary() {
  const nav = useNavigate();
  const [term, setTerm] = useState('');
  const [dup, setDup] = useState<QuizSummary | null>(null);
  const [dupName, setDupName] = useState('');
  const [del, setDel] = useState<QuizSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const t = useT(dQuizLibrary);
  const tm = useT(moderation);
  const tc = useT(common);

  // API chỉ trả quiz của mình; bản sửa nằm trong quiz gốc (hasRevision), không hiện như một quiz riêng.
  const q = useApiQuery(['quizzes'], quizApi.list, {
    isEmpty: (d) => d.length === 0,
  });
  const shown = useMemo(
    () =>
      (q.data ?? []).filter((x) =>
        x.title.toLowerCase().includes(term.trim().toLowerCase()),
      ),
    [q.data, term],
  );

  const create = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const quiz = await quizApi.create();
      nav(P.quizEdit(quiz.id));
    } catch (e) {
      toast(errorMessage(e, tr(dQuizLibrary, 'createFailed')), 'danger');
      setBusy(false);
    }
  };
  const openDup = (quiz: QuizSummary) => {
    setDup(quiz);
    setDupName(t('copyName', { title: quiz.title }));
  };
  const confirmDup = async () => {
    if (!dup || busy) return;
    setBusy(true);
    try {
      const copy = await quizApi.duplicate(dup.id, {
        title: dupName.trim() || undefined,
      });
      setDup(null);
      toast(tr(dQuizLibrary, 'duplicated'));
      nav(P.quizEdit(copy.id));
    } catch (e) {
      toast(errorMessage(e, tr(dQuizLibrary, 'duplicateFailed')), 'danger');
      setBusy(false);
    }
  };
  const confirmDel = async () => {
    if (!del || busy) return;
    const target = del;
    setBusy(true);
    try {
      await quizApi.remove(target.id);
      q.setData((cur) => (cur ?? []).filter((x) => x.id !== target.id));
      toast(tr(dQuizLibrary, 'deleted'));
    } catch (e) {
      toast(errorMessage(e, tr(dQuizLibrary, 'deleteFailed')), 'danger');
    } finally {
      setDel(null);
      setBusy(false);
    }
  };

  return (
    <TeacherShell
      active="quiz"
      title={t('title')}
      actions={
        <>
          <Button variant="secondary" onClick={() => setShowImport(true)}>
            {t('importFromFile')}
          </Button>
          <Button icon={Plus} onClick={create} disabled={busy}>
            {t('createQuiz')}
          </Button>
        </>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        error={{
          title: t('loadFailed.title'),
          text: t('loadFailed.text'),
        }}
        loading={
          <>
            <SearchRow term={term} setTerm={setTerm} />
            <SkelTable
              heads={[
                t('col.name'),
                t('col.status'),
                t('col.questions'),
                t('col.updated'),
                '',
              ]}
              rows={4}
            />
          </>
        }
        empty={
          <Card>
            <EmptyState
              icon={BookOpen}
              title={t('empty.title')}
              text={t('empty.text')}
              action={
                <Button icon={Plus} onClick={create} disabled={busy}>
                  {t('createQuiz')}
                </Button>
              }
            />
          </Card>
        }
      >
        <SearchRow term={term} setTerm={setTerm} count={shown.length} />
        <Card style={{ overflow: 'hidden' }}>
          <table className="table">
            <thead>
              <tr>
                <th>{t('col.name')}</th>
                <th>{t('col.status')}</th>
                <th>{t('col.questions')}</th>
                <th>{t('col.updated')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((quiz) => {
                const published = quiz.status === 'PUBLISHED';
                return (
                  <tr key={quiz.id}>
                    <td>
                      <a
                        className="md"
                        href={P.quizEdit(quiz.id)}
                        onClick={(e) => {
                          e.preventDefault();
                          nav(P.quizEdit(quiz.id));
                        }}
                        style={{ color: 'var(--text)', textDecoration: 'none' }}
                      >
                        {quiz.title}
                      </a>
                    </td>
                    <td>
                      <span
                        style={{
                          display: 'inline-flex',
                          gap: 6,
                          flexWrap: 'wrap',
                        }}
                      >
                        <StatusBadge
                          kind={published ? 'quiz-published' : 'quiz-draft'}
                        />
                        {quiz.visibility === 'PENDING_REVIEW' && (
                          <span className="badge tone-warning">
                            {tm('pendingBadge')}
                          </span>
                        )}
                        {quiz.visibility === 'PUBLIC' && (
                          <span
                            className="badge"
                            style={{
                              background: 'var(--info-bg)',
                              color: 'var(--ink)',
                            }}
                          >
                            {t('public')}
                          </span>
                        )}
                        {quiz.hasRevision && (
                          <span
                            className="badge"
                            style={{
                              background: 'var(--warning-bg)',
                              color: 'var(--ink)',
                            }}
                          >
                            {t('hasRevision')}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="num">
                      {quiz.questionCount === 1
                        ? t('questionOne')
                        : t('questionCount', { n: quiz.questionCount })}
                    </td>
                    <td className="muted">{ago(Date.parse(quiz.updatedAt))}</td>
                    <td>
                      <div
                        style={{
                          display: 'flex',
                          gap: 8,
                          justifyContent: 'flex-end',
                        }}
                      >
                        <Button
                          size="sm"
                          to={P.quizHost(quiz.id)}
                          disabled={!published}
                        >
                          {t('host')}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          to={P.quizEdit(quiz.id)}
                        >
                          {tc('action.open')}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          iconOnly
                          icon={Copy}
                          aria-label={t('duplicateAria', { title: quiz.title })}
                          onClick={() => openDup(quiz)}
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          iconOnly
                          icon={Trash2}
                          aria-label={t('deleteAria', { title: quiz.title })}
                          style={{ color: 'var(--danger)' }}
                          onClick={() => setDel(quiz)}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {shown.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="muted"
                    style={{ textAlign: 'center', height: 80 }}
                  >
                    {t('noMatch', { term })}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </Gate>

      {dup && (
        <Dialog
          title={t('dupDialog.title', { title: dup.title })}
          onClose={() => setDup(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDup(null)}>
                {tc('action.cancel')}
              </Button>
              <Button onClick={confirmDup} disabled={busy}>
                {t('dupDialog.confirm')}
              </Button>
            </>
          }
        >
          <p className="sm" style={{ marginBottom: 12 }}>
            {t('dupDialog.text', { count: dup.questionCount })}
          </p>
          <TextField
            label={t('dupDialog.nameLabel')}
            value={dupName}
            maxLength={120}
            onChange={(e) => setDupName(e.target.value)}
          />
        </Dialog>
      )}
      {del && (
        <Dialog
          title={t('delDialog.title', { title: del.title })}
          onClose={() => setDel(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDel(null)}>
                {tc('action.cancel')}
              </Button>
              <Button variant="danger" onClick={confirmDel} disabled={busy}>
                {t('delDialog.confirm')}
              </Button>
            </>
          }
        >
          {del.runs > 0 ? t('delDialog.hasRuns') : t('delDialog.noRuns')}
        </Dialog>
      )}
      {showImport && (
        <ImportQuestionsDialog
          onClose={() => setShowImport(false)}
          onImported={(quiz) => {
            setShowImport(false);
            nav(P.quizEdit(quiz.id));
          }}
        />
      )}
    </TeacherShell>
  );
}

function SearchRow({
  term,
  setTerm,
  count,
}: {
  term: string;
  setTerm: (v: string) => void;
  count?: number;
}) {
  const t = useT(dQuizLibrary);
  return (
    <div
      style={{
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        flexWrap: 'wrap',
      }}
    >
      <label
        htmlFor="q"
        style={{ position: 'relative', flex: 1, maxWidth: 360 }}
      >
        <span
          style={{
            position: 'absolute',
            left: 12,
            top: 10,
            color: 'var(--muted-foreground)',
          }}
        >
          <Ic i={Search} size={18} />
        </span>
        <input
          id="q"
          className="input"
          type="text"
          placeholder={t('search')}
          aria-label={t('search')}
          style={{ paddingLeft: 36 }}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      </label>
      {count !== undefined && (
        <span className="sm muted" style={{ marginLeft: 'auto' }}>
          {t('quizCount', { count })}
        </span>
      )}
    </div>
  );
}
