'use client';

import { useMemo, useState } from 'react';
import { Play, Search, Users } from 'lucide-react';
import { Button, Card, EmptyState, Ic, TextField } from '../../ui';
import { PublicShell } from '../../shells';
import { useStore } from '../../mock/store';
import type { Quiz } from '../../mock/types';
import { P } from '../../routes';

export type PublicQuiz = Quiz & { author: string };

/** Quiz đã xuất bản và công khai, nhiều lượt chơi trước. */
export function usePublicQuizzes(): PublicQuiz[] {
  const quizzes = useStore((s) => s.quizzes);
  const accounts = useStore((s) => s.accounts);
  return useMemo(
    () =>
      quizzes
        .filter(
          (q) =>
            q.visibility === 'public' &&
            q.status === 'published' &&
            !q.revisionOf,
        )
        .map((q) => ({
          ...q,
          author:
            accounts.find((a) => a.id === q.ownerId)?.name ?? 'Người dùng',
        }))
        .sort((a, b) => b.plays - a.plays),
    [quizzes, accounts],
  );
}

const fmt = (n: number) => n.toLocaleString('vi-VN');

export function PublicQuizCard({ quiz }: { quiz: PublicQuiz }) {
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
        {quiz.author} · {quiz.questions.length} câu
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
  const all = usePublicQuizzes();
  if (all.length === 0) return null;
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
        {all.length > limit && (
          <Button variant="secondary" size="sm" to={P.explore}>
            Xem tất cả ({all.length})
          </Button>
        )}
      </div>
      <div style={grid}>
        {all.slice(0, limit).map((q) => (
          <PublicQuizCard key={q.id} quiz={q} />
        ))}
      </div>
    </section>
  );
}

/** Khám phá: toàn bộ quiz công khai, tìm theo tên hoặc tác giả. */
export function ExplorePage() {
  const all = usePublicQuizzes();
  const [term, setTerm] = useState('');
  const t = term.trim().toLowerCase();
  const shown = all.filter(
    (q) =>
      !t ||
      q.title.toLowerCase().includes(t) ||
      q.author.toLowerCase().includes(t),
  );
  return (
    <PublicShell width={1600}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h1 className="h1">Quiz công khai</h1>
        <p className="muted" style={{ fontWeight: 700 }}>
          {all.length} quiz do giảng viên chia sẻ. Bấm Chơi thử để tự làm, đáp
          án hiện sau mỗi câu.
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
      {shown.length === 0 ? (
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
          {shown.map((q) => (
            <PublicQuizCard key={q.id} quiz={q} />
          ))}
        </div>
      )}
    </PublicShell>
  );
}

export default ExplorePage;
