'use client';

import { useState } from 'react';
import { useNavigate } from '@/lib/router';
import { Plus, Play } from 'lucide-react';
import type { ActivityType, ActivityView, Paginated } from '@aquora/contracts';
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
import { api } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { Gate } from './Gate';
import { dayTime, liveModeLabel } from './format';

type Item = {
  id: string;
  title: string;
  mode: string;
  badge: BadgeKind;
  people: string;
  at: number;
  to: string;
};

const PAGE_SIZE = 20;

/** API chỉ lọc theo loại hoạt động (ActivityQuery.type), nên chip lọc theo loại thay cho trạng thái. */
const FILTERS: { id: ActivityType | 'all'; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'LIVE', label: 'Trực tiếp' },
  { id: 'ASSIGNMENT', label: 'Giao bài' },
];

const BADGE: Record<ActivityView['status'], BadgeKind> = {
  WAITING: 'live-waiting',
  RUNNING: 'live-running',
  ENDED: 'live-ended',
  OPEN: 'assign-open',
  CLOSED: 'assign-closed',
};

/**
 * Một dòng hoạt động. Liên kết dùng id gốc (UUID) của phiên hoặc bài giao; T-09 tự nhận loại từ API.
 * Live chưa kết thúc mở màn host; bài còn mở mở màn theo dõi T-08.
 */
function toItem(a: ActivityView): Item {
  if (a.type === 'LIVE')
    return {
      id: a.id,
      title: a.title,
      mode: `Trực tiếp · ${liveModeLabel(a.advanceMode === 'AUTO' ? 'auto' : 'teacher')}`,
      badge: BADGE[a.status],
      people: `${a.participantCount} người`,
      at: Date.parse(a.createdAt),
      to: a.status === 'ENDED' ? P.report(a.id) : P.host(a.id),
    };
  return {
    id: a.id,
    title: a.title,
    mode: 'Giao bài',
    badge: BADGE[a.status],
    people: `${a.participantCount}/${a.recipientCount ?? a.participantCount} đã nộp`,
    at: Date.parse(a.createdAt),
    to: a.status === 'CLOSED' ? P.report(a.id) : P.assignment(a.id),
  };
}

/** T-10 Danh sách hoạt động (live và bài giao của tôi), mới nhất trước, phân trang ở máy chủ. */
export default function Activities() {
  const nav = useNavigate();
  const [filter, setFilter] = useState<ActivityType | 'all'>('all');
  const [page, setPage] = useState(1);

  const q = useApiQuery(
    ['activities', filter, page],
    () =>
      api<Paginated<ActivityView>>('/activities', {
        query: {
          type: filter === 'all' ? undefined : filter,
          page,
          pageSize: PAGE_SIZE,
        },
      }),
    // Chỉ hiện trạng thái rỗng khi chưa có hoạt động nào; lọc ra rỗng thì báo trong bảng.
    { isEmpty: (d) => d.meta.total === 0 && filter === 'all' },
  );
  const shown = (q.data?.data ?? []).map(toItem);
  const pages = q.data
    ? Math.max(1, Math.ceil(q.data.meta.total / q.data.meta.pageSize))
    : 1;

  const chips = (
    <div
      style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
      role="group"
      aria-label="Lọc theo loại hoạt động"
    >
      {FILTERS.map((f) => (
        <Chip
          key={f.id}
          active={filter === f.id}
          onClick={() => {
            setFilter(f.id);
            setPage(1);
          }}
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
                    Không có hoạt động nào thuộc loại này.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {pages > 1 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 16px',
                borderTop: '1px solid var(--border)',
              }}
            >
              <span className="cap muted">
                Trang {page} / {pages}
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Trang trước
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page >= pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Trang sau
                </Button>
              </div>
            </div>
          )}
        </Card>
      </Gate>
    </TeacherShell>
  );
}
