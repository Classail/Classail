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
import { localeTag, useT } from '@/lib/i18n';
import { bPublic } from '@/lib/i18n/messages/b-public';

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

const fmt = (n: number) => n.toLocaleString(localeTag());

export function PublicQuizCard({ quiz }: { quiz: PublicQuizSummary }) {
  const t = useT(bPublic);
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
      <p className="sm muted">
        {quiz.authorName} ·{' '}
        {t('quizzes.questions', { count: quiz.questionCount })}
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
          {t('quizzes.plays', { count: fmt(quiz.plays) })}
        </span>
        <Button size="sm" icon={Play} to={P.practice(quiz.id)}>
          {t('quizzes.tryIt')}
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
  const t = useT(bPublic);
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
            {t('quizzes.title')}
          </h2>
          <p className="sm muted">{t('quizzes.sectionHint')}</p>
        </div>
        {total > limit && (
          <Button variant="secondary" size="sm" to={P.explore}>
            {t('quizzes.seeAll', { total })}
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
  const tl = useT(bPublic);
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
        <h1 className="h1">{tl('quizzes.title')}</h1>
        <p className="muted" style={{ fontWeight: 600 }}>
          {q.state === 'loading' || q.state === 'error'
            ? tl('quizzes.shared')
            : tl('quizzes.sharedCount', { total })}{' '}
          {tl('quizzes.howTo')}
        </p>
      </div>
      <div style={{ maxWidth: 480 }}>
        <TextField
          label={tl('quizzes.search')}
          placeholder={tl('quizzes.searchPlaceholder')}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      </div>
      {q.state === 'loading' ? (
        <div aria-busy="true" aria-label={tl('quizzes.loading')} style={grid}>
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
          title={tl('quizzes.loadFailed')}
          text={tl('quizzes.serverDown')}
          onRetry={q.retry}
        />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={Search}
          title={all.length === 0 ? tl('quizzes.none') : tl('quizzes.noMatch')}
          text={
            all.length === 0
              ? tl('quizzes.noneText')
              : tl('quizzes.noMatchText')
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
