'use client';

import { useEffect, useState } from 'react';
import type {
  AssignmentSummary,
  ClassDetail,
  ClassSummary,
  Paginated,
} from '@classail/contracts';
import { Link, useNavigate, useSearchParams } from '@classail/web-core/router';
import { Plus } from 'lucide-react';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  SkelCards,
  StatusBadge,
  TextField,
  toast,
  IllNoClasses,
} from '@classail/ui';
import { P } from '../../routes';
import { api, errorMessage, fieldErrors } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { Gate } from './Gate';
import { ts } from './classApi';
import { common, useT } from '@classail/web-core/i18n';
import { eClass } from '../../lib/i18n/messages/e-class';

/** Khoá mục điều hướng của TeacherShell, không phải chữ hiển thị. */
const NAV = 'classes' as const;

type ClassesData = {
  classes: ClassSummary[];
  /** Số bài đã giao theo id lớp (API chưa cho lọc phiên trực tiếp theo lớp). */
  acts: Record<string, number>;
};

/** Lớp tôi dạy (gồm lớp lưu trữ, xếp sau lớp đang dùng) và số bài đã giao cho từng lớp. */
async function loadClasses(): Promise<ClassesData> {
  const [classes, assignments] = await Promise.all([
    api<Paginated<ClassSummary>>('/classes', { query: { pageSize: 100 } }),
    api<Paginated<AssignmentSummary>>('/assignments', {
      query: { pageSize: 100 },
    }),
  ]);
  const acts: Record<string, number> = {};
  for (const a of assignments.data)
    if (a.classId) acts[a.classId] = (acts[a.classId] ?? 0) + 1;
  return {
    classes: [...classes.data].sort(
      (a, b) =>
        Number(a.archived) - Number(b.archived) ||
        ts(b.createdAt) - ts(a.createdAt),
    ),
    acts,
  };
}

/** T-11 Danh sách lớp. */
export default function Classes() {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const t = useT(eClass);
  const tc = useT(common);

  const q = useApiQuery('teacher-classes', loadClasses, {
    isEmpty: (d) => d.classes.length === 0,
  });
  const mine = q.data?.classes ?? [];

  const submit = async () => {
    if (busy) return;
    if (!name.trim()) {
      setErr(t('list.nameRequired'));
      return;
    }
    setBusy(true);
    try {
      const created = await api<ClassDetail>('/classes', {
        method: 'POST',
        body: { name: name.trim() },
      });
      setOpen(false);
      setName('');
      toast(t('list.created'));
      nav(P.classDetail(created.id));
    } catch (e) {
      const fe = fieldErrors(e);
      if (fe.name) setErr(fe.name);
      else toast(errorMessage(e, t('list.createFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };
  const openDialog = () => {
    setErr('');
    setName('');
    setOpen(true);
  };
  // Mục "Tạo lớp" ở thanh bên dẫn tới `?new=1`: mở hộp tạo lớp rồi bỏ tham số để tải lại trang không mở lần nữa.
  const [params, setParams] = useSearchParams();
  const wantsNew = params.get('new') === '1';
  useEffect(() => {
    if (!wantsNew) return;
    openDialog();
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsNew]);

  return (
    <TeacherShell
      active={NAV}
      title={t('list.title')}
      actions={
        <Button icon={Plus} onClick={openDialog}>
          {t('list.create')}
        </Button>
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
              illustration={<IllNoClasses />}
              title={t('list.emptyTitle')}
              text={t('list.emptyText')}
              action={
                <Button variant="secondary" icon={Plus} onClick={openDialog}>
                  {t('list.create')}
                </Button>
              }
            />
          </Card>
        }
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 16,
          }}
        >
          {mine.map((c) => {
            const acts = q.data?.acts[c.id] ?? 0;
            return (
              <Link
                key={c.id}
                to={P.classDetail(c.id)}
                className="card"
                style={{
                  padding: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  textDecoration: 'none',
                  color: 'var(--ink)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                    alignItems: 'flex-start',
                  }}
                >
                  <span className="h3">{c.name}</span>
                  <StatusBadge
                    kind={c.archived ? 'class-archived' : 'class-active'}
                  />
                </div>
                <span className="sm muted">
                  {t('list.joinCode')}{' '}
                  <span className="num md" style={{ color: 'var(--text)' }}>
                    {c.archived ? '—' : c.code}
                  </span>
                </span>
                <div style={{ display: 'flex', gap: 16 }} className="sm muted">
                  <span>
                    <span className="md" style={{ color: 'var(--text)' }}>
                      {c.memberCount}
                    </span>{' '}
                    {t(c.memberCount === 1 ? 'learnerOne' : 'learnerMany')}
                  </span>
                  <span>
                    <span className="md" style={{ color: 'var(--text)' }}>
                      {acts}
                    </span>{' '}
                    {t(acts === 1 ? 'list.activityOne' : 'list.activityMany')}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </Gate>

      {open && (
        <Dialog
          title={t('list.create')}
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
            label={t('list.nameLabel')}
            value={name}
            placeholder={t('list.namePlaceholder')}
            error={err || undefined}
            hint={t('list.nameHint')}
            onChange={(e) => {
              setName(e.target.value);
              setErr('');
            }}
            onKeyDown={(e) => e.key === 'Enter' && void submit()}
          />
        </Dialog>
      )}
    </TeacherShell>
  );
}
