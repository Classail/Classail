'use client';

import { useState } from 'react';
import { Archive, BookOpen, Plus } from 'lucide-react';
import { Link, useNavigate } from '@classail/web-core/router';
import { P } from '../../routes';
import { errorMessage, fieldErrors } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  IllModeAuthor,
  SkelCards,
  TextField,
  toast,
} from '@classail/ui';
import { Gate } from './Gate';
import { subjectApi } from './subjectApi';
import { ProChip } from '../../components/ProChip';
import { usePlan, usePlanDialog } from '../../lib/plan';
import { common, useT } from '@classail/web-core/i18n';
import { eSubject } from '../../lib/i18n/messages/e-subject';

/** Khoá mục điều hướng của TeacherShell, không phải chữ hiển thị. */
const NAV = 'subjects' as const;

/** F10 — danh sách mã môn, lớp và số quiz trong kho. */
export default function Subjects() {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const canEdit = usePlan().allows('SUBJECTS');
  const introduce = usePlanDialog((s) => s.open);
  const t = useT(eSubject);
  const tc = useT(common);
  const q = useApiQuery(
    ['subjects', showArchived],
    () => subjectApi.list({ archived: showArchived }),
    {
      isEmpty: (items) => items.length === 0,
    },
  );

  /** Gói chưa có môn học (RB-134): giới thiệu gói thay vì mở hộp tạo rồi báo lỗi. */
  const openCreate = () => {
    if (!canEdit) {
      introduce('SUBJECTS');
      return;
    }
    setError('');
    setOpen(true);
  };
  const submit = async () => {
    if (busy) return;
    if (!code.trim() || !name.trim()) {
      setError(t('list.required'));
      return;
    }
    setBusy(true);
    try {
      const created = await subjectApi.create({
        code: code.trim().toUpperCase(),
        name: name.trim(),
      });
      q.setData((items) => [created, ...(items ?? [])]);
      setOpen(false);
      setCode('');
      setName('');
      toast(t('list.created'));
      nav(P.subjectDetail(created.id));
    } catch (cause) {
      const errors = fieldErrors(cause);
      setError(
        errors.code ??
          errors.name ??
          errorMessage(cause, t('list.createFailed')),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <TeacherShell
      active={NAV}
      title={t('list.title')}
      sub={t('list.sub')}
      actions={
        <div style={{ display: 'flex', gap: 8 }}>
          <Button
            variant="ghost"
            icon={Archive}
            onClick={() => setShowArchived((value) => !value)}
          >
            {showArchived ? t('list.showActive') : t('list.showArchived')}
          </Button>
          <Button
            icon={Plus}
            variant={canEdit ? 'primary' : 'secondary'}
            onClick={openCreate}
          >
            {t('list.create')}
            {!canEdit && <ProChip />}
          </Button>
        </div>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        error={{ title: t('list.loadFailed') }}
        loading={<SkelCards n={3} />}
        empty={
          <Card>
            <EmptyState
              illustration={<IllModeAuthor size={120} />}
              icon={BookOpen}
              title={t('list.emptyTitle')}
              text={t('list.emptyText')}
              action={
                <Button variant="secondary" icon={Plus} onClick={openCreate}>
                  {t('list.createFirst')}
                  {!canEdit && <ProChip />}
                </Button>
              }
            />
          </Card>
        }
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: 16,
          }}
        >
          {(q.data ?? []).map((subject) => (
            <Link
              key={subject.id}
              to={P.subjectDetail(subject.id)}
              className="card"
              style={{
                padding: 20,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                textDecoration: 'none',
                color: 'var(--ink)',
                borderColor: subject.archived ? 'var(--muted)' : undefined,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <span
                  className="num"
                  style={{ color: 'var(--primary)', fontWeight: 600 }}
                >
                  {subject.code}
                </span>
                {subject.archived && (
                  <span className="badge">{t('list.archived')}</span>
                )}
              </div>
              <span className="h3">{subject.name}</span>
              <div className="sm muted" style={{ display: 'flex', gap: 16 }}>
                <span>
                  <strong className="num">{subject.classCount}</strong>{' '}
                  {t(subject.classCount === 1 ? 'classOne' : 'classMany')}
                </span>
                <span>
                  <strong className="num">{subject.quizCount}</strong>{' '}
                  {t(subject.quizCount === 1 ? 'quizOne' : 'quizMany')}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </Gate>

      {open && (
        <Dialog
          title={t('list.dialogTitle')}
          onClose={() => setOpen(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                {tc('action.cancel')}
              </Button>
              <Button onClick={() => void submit()} disabled={busy}>
                {t('list.create')}
              </Button>
            </>
          }
        >
          <TextField
            label={t('list.codeLabel')}
            value={code}
            placeholder={t('list.codePlaceholder')}
            error={error}
            onChange={(event) => {
              setCode(event.target.value);
              setError('');
            }}
          />
          <TextField
            label={t('list.nameLabel')}
            value={name}
            placeholder={t('list.namePlaceholder')}
            onChange={(event) => {
              setName(event.target.value);
              setError('');
            }}
            onKeyDown={(event) => event.key === 'Enter' && void submit()}
          />
        </Dialog>
      )}
    </TeacherShell>
  );
}
