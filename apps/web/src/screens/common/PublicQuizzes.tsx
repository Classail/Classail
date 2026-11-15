'use client';

import { useState } from 'react';
import { Play, Search, Users } from 'lucide-react';
import type { Paginated, PublicQuizSummary } from '@aquora/contracts';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Ic,
  Skel,
  TextField,
} from '../../ui';
import { PublicShell } from '../../shells';
import { api } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { P } from '../../routes';

/** Số quiz tối đa một trang của API (rest-api.md mục 1); trang Khám phá lọc tại chỗ trong số này. */
const EXPLORE_PAGE_SIZE = 100;

/** Quiz đã xuất bản và công khai, nhiều lượt chơi trước (GET /public-quizzes, route mở). */
export function usePublicQuizzes(pageSize: number) {
  return useApiQuery(
    ['public-quizzes', pageSize],
    () =>
      api<Paginated<PublicQuizSummary>>('/public-quizzes', {
        auth: false,
        query: { pageSize, sort: '-plays' },
      }),
    { isEmpty: (d) => d.data.length === 0 },
  );
}

const fmt = (n: number) => n.toLocaleString('vi-VN');

export function PublicQuizCard({ quiz }: { quiz: PublicQuizSummary }) {
  return (
    <Card
      style={{
        padding: 20,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        minWidth: 0,
      }}
    >
      <h3 className="h3" style={{ overflowWrap: 'anywhere' }}>
        {quiz.title}
      </h3>
      <p className="sm muted" style={{ fontWeight: 700 }}>
        {quiz.authorName} · {quiz.questionCount} câu
      </p>
      {quiz.description && <p className="sm">{quiz.description}</p>}
      <div
        style={{
          marginTop: 'auto',
          paddingTop: 6,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <span
          className="sm muted"
          style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
        >
          <Ic i={Users} size={16} />
          {fmt(quiz.plays)} lượt chơi
        </span>
        <Button size="sm" icon={Play} to={P.practice(quiz.id)}>
          Chơi thử
        </Button>
      </div>
    </Card>
  );
}

const grid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
  gap: 16,
};

/** Khối "Quiz công khai" ở trang vào: vài quiz nhiều lượt chơi nhất và lối sang trang Khám phá. */
export function PublicQuizSection({ limit = 6 }: { limit?: number }) {
  const q = usePublicQuizzes(limit);
  // Khối phụ ở trang vào: đang tải, lỗi hay chưa có quiz thì ẩn, không chắn ô PIN.
  if (q.state !== 'ready' || !q.data) return null;
  const shown = q.data.data;
  const total = q.data.meta.total;
  return (
    <section
      aria-labelledby="public-quizzes"
      style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div>
          <h2 id="public-quizzes" className="h2">
            Quiz công khai
          </h2>
          <p className="sm muted" style={{ fontWeight: 700 }}>
            Do giảng viên chia sẻ. Tự chơi một mình, không cần tài khoản.
          </p>
        </div>
        {total > limit && (
          <Button variant="secondary" size="sm" to={P.explore}>
            Xem tất cả ({total})
          </Button>
        )}
      </div>
      <div style={grid}>
        {shown.slice(0, limit).map((quiz) => (
          <PublicQuizCard key={quiz.id} quiz={quiz} />
        ))}
      </div>
    </section>
  );
}

/** Khám phá: toàn bộ quiz công khai, tìm theo tên hoặc tác giả. */
export function ExplorePage() {
  const q = usePublicQuizzes(EXPLORE_PAGE_SIZE);
  const [term, setTerm] = useState('');
  const t = term.trim().toLowerCase();
  const all = q.data?.data ?? [];
  const total = q.data?.meta.total ?? 0;
  const shown = all.filter(
    (quiz) =>
      !t ||
      quiz.title.toLowerCase().includes(t) ||
      quiz.authorName.toLowerCase().includes(t),
  );
  return (
    <PublicShell width={1600}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h1 className="h1">Quiz công khai</h1>
        <p className="muted" style={{ fontWeight: 700 }}>
          {q.state === 'loading' || q.state === 'error'
            ? 'Quiz do giảng viên chia sẻ.'
            : `${total} quiz do giảng viên chia sẻ.`}{' '}
          Bấm Chơi thử để tự làm, đáp án hiện sau mỗi câu.
        </p>
      </div>
      <div style={{ maxWidth: 480 }}>
        <TextField
          label="Tìm quiz"
          placeholder="Tên quiz hoặc tác giả"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      </div>
      {q.state === 'loading' ? (
        <div aria-busy="true" aria-label="Đang tải" style={grid}>
          {[180, 150, 200].map((w, i) => (
            <Card
              key={i}
              style={{
                padding: 20,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <Skel w={w} />
              <Skel w="60%" />
              <Skel w="90%" />
            </Card>
          ))}
        </div>
      ) : q.state === 'error' ? (
        <ErrorState
          title="Không tải được quiz công khai"
          text="Máy chủ không phản hồi. Kiểm tra mạng rồi bấm Thử lại."
          onRetry={q.retry}
        />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={Search}
          title={
            all.length === 0
              ? 'Chưa có quiz công khai'
              : 'Không thấy quiz phù hợp'
          }
          text={
            all.length === 0
              ? 'Khi giảng viên bật Công khai lúc xuất bản, quiz sẽ hiện ở đây.'
              : 'Thử từ khoá khác, ví dụ tên môn học hoặc tên giảng viên.'
          }
        />
      ) : (
        <div style={grid}>
          {shown.map((quiz) => (
            <PublicQuizCard key={quiz.id} quiz={quiz} />
          ))}
        </div>
      )}
    </PublicShell>
  );
}

export default ExplorePage;
