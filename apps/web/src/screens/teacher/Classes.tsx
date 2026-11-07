'use client';

import { useMemo, useState } from 'react';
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
import { useMe, useStore } from '../../mock/store';
import { useMockQuery } from '../../mock/demo';
import { Gate } from './Gate';

/** T-11 Danh sách lớp. */
export default function Classes() {
  const nav = useNavigate();
  const me = useMe();
  const classes = useStore((s) => s.classes);
  const lives = useStore((s) => s.lives);
  const assignments = useStore((s) => s.assignments);
  const createClass = useStore((s) => s.createClass);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');

  const mine = useMemo(
    () =>
      [...classes.filter((c) => c.ownerId === me?.id)].sort(
        (a, b) =>
          Number(a.archived) - Number(b.archived) || b.createdAt - a.createdAt,
      ),
    [classes, me],
  );
  const q = useMockQuery(mine, { isEmpty: (d) => d.length === 0 });

  const submit = () => {
    if (!name.trim()) {
      setErr('Nhập tên lớp, ví dụ CSC10004 · Nhóm 2.');
      return;
    }
    const id = createClass(name);
    setOpen(false);
    setName('');
    toast('Đã tạo lớp');
    nav(P.classDetail(id));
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
            const acts =
              assignments.filter((a) => a.classId === c.id).length +
              lives.filter((l) => l.classId === c.id).length;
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
                      {c.members.length}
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
              <Button onClick={submit}>Tạo lớp</Button>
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
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </Dialog>
      )}
    </TeacherShell>
  );
}
