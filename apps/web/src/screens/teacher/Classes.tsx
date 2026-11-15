'use client';

import { useState } from 'react';
import type {
  AssignmentSummary,
  ClassDetail,
  ClassSummary,
  Paginated,
} from '@aquora/contracts';
import { Link, useNavigate } from '@/lib/router';
import { Plus, Users } from 'lucide-react';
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
} from '../../ui';
import { P } from '../../routes';
import { api, errorMessage, fieldErrors } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { Gate } from './Gate';
import { ts } from './classApi';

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

  const q = useApiQuery('teacher-classes', loadClasses, {
    isEmpty: (d) => d.classes.length === 0,
  });
  const mine = q.data?.classes ?? [];

  const submit = async () => {
    if (busy) return;
    if (!name.trim()) {
      setErr('Nhập tên lớp, ví dụ CSC10004 · Nhóm 2.');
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
      toast('Đã tạo lớp');
      nav(P.classDetail(created.id));
    } catch (e) {
      const fe = fieldErrors(e);
      if (fe.name) setErr(fe.name);
      else toast(errorMessage(e, 'Không tạo được lớp.'), 'danger');
    } finally {
      setBusy(false);
    }
  };
  const openDialog = () => {
    setErr('');
    setName('');
    setOpen(true);
  };

  return (
    <TeacherShell
      active="Lớp"
      title="Lớp"
      actions={
        <Button icon={Plus} onClick={openDialog}>
          Tạo lớp
        </Button>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        error={{ title: 'Không tải được danh sách lớp' }}
        loading={<SkelCards n={3} />}
        empty={
          <Card>
            <EmptyState
              icon={Users}
              title="Chưa có lớp nào"
              text="Tạo lớp để có mã tham gia, giao bài cho đúng người học và xem báo cáo theo lớp."
              action={
                <Button icon={Plus} onClick={openDialog}>
                  Tạo lớp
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
                  Mã tham gia{' '}
                  <span className="num md" style={{ color: 'var(--text)' }}>
                    {c.archived ? '—' : c.code}
                  </span>
                </span>
                <div style={{ display: 'flex', gap: 16 }} className="sm muted">
                  <span>
                    <span className="md" style={{ color: 'var(--text)' }}>
                      {c.memberCount}
                    </span>{' '}
                    người học
                  </span>
                  <span>
                    <span className="md" style={{ color: 'var(--text)' }}>
                      {acts}
                    </span>{' '}
                    hoạt động
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </Gate>

      {open && (
        <Dialog
          title="Tạo lớp"
          onClose={() => setOpen(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Huỷ
              </Button>
              <Button onClick={() => void submit()} disabled={busy}>
                Tạo lớp
              </Button>
            </>
          }
        >
          <TextField
            label="Tên lớp"
            value={name}
            placeholder="Ví dụ: CSC10004 · Nhóm 2"
            error={err || undefined}
            hint="Lớp mới có mã tham gia riêng để người học vào lớp."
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
