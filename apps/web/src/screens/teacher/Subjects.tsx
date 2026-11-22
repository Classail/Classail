'use client';

import { useState } from 'react';
import { Archive, BookOpen, Plus } from 'lucide-react';
import { Link, useNavigate } from '@/lib/router';
import { P } from '../../routes';
import { errorMessage, fieldErrors } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  SkelCards,
  TextField,
  toast,
} from '../../ui';
import { Gate } from './Gate';
import { subjectApi } from './subjectApi';

/** F10 — danh sách mã môn, lớp và số quiz trong kho. */
export default function Subjects() {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const q = useApiQuery(
    ['subjects', showArchived],
    () => subjectApi.list({ archived: showArchived }),
    {
      isEmpty: (items) => items.length === 0,
    },
  );

  const submit = async () => {
    if (busy) return;
    if (!code.trim() || !name.trim()) {
      setError('Nhập mã môn và tên môn.');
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
      toast('Đã tạo môn học');
      nav(P.subjectDetail(created.id));
    } catch (cause) {
      const errors = fieldErrors(cause);
      setError(
        errors.code ??
          errors.name ??
          errorMessage(cause, 'Chưa tạo được môn học.'),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <TeacherShell
      active="Môn học"
      title="Môn học của tôi"
      sub="Một kho quiz, nhiều lớp qua các năm học."
      actions={
        <div style={{ display: 'flex', gap: 8 }}>
          <Button
            variant="ghost"
            icon={Archive}
            onClick={() => setShowArchived((value) => !value)}
          >
            {showArchived ? 'Môn đang dùng' : 'Đã lưu trữ'}
          </Button>
          <Button
            icon={Plus}
            onClick={() => {
              setError('');
              setOpen(true);
            }}
          >
            Tạo môn
          </Button>
        </div>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        error={{ title: 'Không tải được danh sách môn học' }}
        loading={<SkelCards n={3} />}
        empty={
          <Card>
            <EmptyState
              icon={BookOpen}
              title="Chưa có môn học nào"
              text="Tạo môn để gom lớp theo từng năm học và dùng lại quiz đã soạn."
              action={
                <Button icon={Plus} onClick={() => setOpen(true)}>
                  Tạo môn đầu tiên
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
                {subject.archived && <span className="badge">Đã lưu trữ</span>}
              </div>
              <span className="h3">{subject.name}</span>
              <div className="sm muted" style={{ display: 'flex', gap: 16 }}>
                <span>
                  <strong className="num">{subject.classCount}</strong> lớp
                </span>
                <span>
                  <strong className="num">{subject.quizCount}</strong> quiz
                </span>
              </div>
            </Link>
          ))}
        </div>
      </Gate>

      {open && (
        <Dialog
          title="Tạo môn học"
          onClose={() => setOpen(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Huỷ
              </Button>
              <Button onClick={() => void submit()} disabled={busy}>
                Tạo môn
              </Button>
            </>
          }
        >
          <TextField
            label="Mã môn"
            value={code}
            placeholder="Ví dụ: CSC10003"
            error={error}
            onChange={(event) => {
              setCode(event.target.value);
              setError('');
            }}
          />
          <TextField
            label="Tên môn"
            value={name}
            placeholder="Ví dụ: Cơ sở dữ liệu"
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
