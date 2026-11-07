'use client';

import { useMemo, useState } from 'react';
import { useNavigate } from '@/lib/router';
import { Plus, Play } from 'lucide-react';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  SkelTable,
  StatusBadge,
  type BadgeKind,
} from '../../ui';
import { P } from '../../routes';
import { useMe, useStore } from '../../mock/store';
import { useMockQuery } from '../../mock/demo';
import { activeParticipants } from '../../mock/live';
import { Gate } from './Gate';
import { dayTime, liveModeLabel } from './format';

type Item = {
  id: string;
  title: string;
  mode: string;
  badge: BadgeKind;
  status: 'waiting' | 'running' | 'ended' | 'open' | 'closed';
  people: string;
  at: number;
  to: string;
};

const FILTERS: { id: Item['status'] | 'all'; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'waiting', label: 'Đang chờ' },
  { id: 'running', label: 'Đang chạy' },
  { id: 'ended', label: 'Đã kết thúc' },
  { id: 'open', label: 'Đang mở' },
  { id: 'closed', label: 'Đã đóng' },
];

/** T-10 Danh sách hoạt động (live và bài giao của tôi). */
export default function Activities() {
  const nav = useNavigate();
  const me = useMe();
  const lives = useStore((s) => s.lives);
  const assignments = useStore((s) => s.assignments);
  const [filter, setFilter] = useState<Item['status'] | 'all'>('all');

  const items = useMemo<Item[]>(() => {
    const a: Item[] = lives
      .filter((l) => l.ownerId === me?.id)
      .map((l) => ({
        id: l.id,
        title: l.title,
        mode: `Trực tiếp · ${liveModeLabel(l.mode)}`,
        badge:
          l.status === 'waiting'
            ? 'live-waiting'
            : l.status === 'running'
              ? 'live-running'
              : 'live-ended',
        status: l.status,
        people: `${activeParticipants(l).length} người`,
        at: l.createdAt,
        to: l.status === 'ended' ? P.report(l.id) : P.host(l.id),
      }));
    const b: Item[] = assignments
      .filter((x) => x.ownerId === me?.id)
      .map((x) => {
        const done = Object.values(x.attempts).filter(
          (t) => t.status === 'submitted' || t.status === 'auto_closed',
        ).length;
        const total = x.roster.length || Object.keys(x.attempts).length;
        return {
          id: x.id,
          title: x.title,
          mode: 'Giao bài',
          badge: x.status === 'open' ? 'assign-open' : 'assign-closed',
          status: x.status,
          people: `${done}/${total} đã nộp`,
          at: x.createdAt,
          to: x.status === 'closed' ? P.report(x.id) : P.assignment(x.id),
        };
      });
    return [...a, ...b].sort((p, q) => q.at - p.at);
  }, [lives, assignments, me]);

  const q = useMockQuery(items, { isEmpty: (d) => d.length === 0 });
  const shown = items.filter((i) => filter === 'all' || i.status === filter);

  const chips = (
    <div
      style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
      role="group"
      aria-label="Lọc theo trạng thái"
    >
      {FILTERS.map((f) => (
        <Chip
          key={f.id}
          active={filter === f.id}
          onClick={() => setFilter(f.id)}
        >
          {f.label}
        </Chip>
      ))}
    </div>
  );

  return (
    <TeacherShell
      active="Hoạt động"
      title="Hoạt động"
      actions={
        <Button icon={Plus} to={P.quizzes}>
          Tổ chức quiz
        </Button>
      }
    >
      {chips}
      <Gate
        state={q.state}
        retry={q.retry}
        error={{ title: 'Không tải được danh sách hoạt động' }}
        loading={
          <SkelTable
            heads={['Quiz', 'Chế độ', 'Trạng thái', 'Tham gia', 'Bắt đầu', '']}
            rows={4}
          />
        }
        empty={
          <Card>
            <EmptyState
              icon={Play}
              title="Chưa có hoạt động nào"
              text="Chọn một quiz đã xuất bản rồi bấm Tổ chức để mở phiên trực tiếp hoặc giao bài."
              action={<Button to={P.quizzes}>Đến thư viện quiz</Button>}
            />
          </Card>
        }
      >
        <Card style={{ overflow: 'hidden' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Quiz</th>
                <th>Chế độ</th>
                <th>Trạng thái</th>
                <th>Tham gia</th>
                <th>Bắt đầu</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((i) => (
                <tr key={i.id}>
                  <td>
                    <a
                      className="md"
                      href={i.to}
                      onClick={(e) => {
                        e.preventDefault();
                        nav(i.to);
                      }}
                      style={{ color: 'var(--text)', textDecoration: 'none' }}
                    >
                      {i.title}
                    </a>
                  </td>
                  <td>{i.mode}</td>
                  <td>
                    <StatusBadge kind={i.badge} />
                  </td>
                  <td className="num">{i.people}</td>
                  <td className="muted num">{dayTime(i.at)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <Button size="sm" variant="secondary" to={i.to}>
                      Mở
                    </Button>
                  </td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="muted"
                    style={{ textAlign: 'center', height: 80 }}
                  >
                    Không có hoạt động nào ở trạng thái này.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </Gate>
    </TeacherShell>
  );
}
