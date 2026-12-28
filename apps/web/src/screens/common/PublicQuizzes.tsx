'use client';

import { useEffect, useState } from 'react';
import { Search, Users } from 'lucide-react';
import type { Paginated, PublicQuizSummary } from '@classail/contracts';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Ic,
  IllNoResults,
  Skel,
  TextField,
} from '@classail/ui';
import { AccountAvatar } from '../../components/AccountAvatar';
import { PublicShell } from '../../shells';
import { api } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { Link, useNavigate, useSearchParams } from '@classail/web-core/router';
import { useMe } from '@classail/web-core/session';
import { P } from '../../routes';
import { useIsMobile } from '../../lib/useIsMobile';
import { localeTag, useT } from '@classail/web-core/i18n';
import { QuizCover } from './QuizCover';
import { QuizRatingBadge } from './QuizRating';
import { PlayQuizActions } from './PlayPublicQuiz';
import { bPublic } from '@/lib/i18n/messages/b-public';

/** Số quiz mỗi lần tải ở trang Cộng đồng; nút Tải thêm lấy trang tiếp theo. */
const EXPLORE_PAGE_SIZE = 24;
/** Chờ người dùng ngừng gõ rồi mới gửi `q` lên API. */
const SEARCH_DEBOUNCE_MS = 350;

const fetchPublicQuizzes = (query: {
  q?: string;
  page?: number;
  pageSize: number;
}) =>
  api<Paginated<PublicQuizSummary>>('/public-quizzes', {
    auth: false,
    query: { ...query, sort: '-plays' },
  });

/** Quiz đã xuất bản và công khai, nhiều lượt chơi trước (GET /public-quizzes, route mở). */
export function usePublicQuizzes(pageSize: number) {
  return useApiQuery(
    ['public-quizzes', pageSize],
    () => fetchPublicQuizzes({ pageSize }),
    { isEmpty: (d) => d.data.length === 0 },
  );
}

const fmt = (n: number) => n.toLocaleString(localeTag());

/**
 * Thẻ quiz công khai (Quiz công khai, Trang chủ người học, Landing): ảnh bìa (RB-101), tên, tác giả, số câu, lượt chơi,
 * đánh giá. Thẻ không hiện mô tả quiz; mô tả xem ở trang tự chơi. Rê chuột hoặc Tab vào thẻ thì nội dung mờ đi và hai
 * nút hiện trên lớp phủ (BR-42, RB-129): **Chơi** mở phòng live chơi cùng bạn bè, **Tự chơi** tới trang tự chơi; màn
 * cảm ứng không rê được nên hai nút nằm sẵn ở đáy thẻ (`PlayQuizActions`). `onGone`: quiz vừa thôi
 * công khai khi bấm Chơi, nơi chứa thẻ tải lại danh sách. Kiểu ở `.quiz-card` trong `styles/app.css`.
 */
export function PublicQuizCard({
  quiz,
  onGone,
}: {
  quiz: PublicQuizSummary;
  onGone?: () => void;
}) {
  const t = useT(bPublic);
  return (
    <Card className="quiz-card" style={{ minWidth: 0 }}>
      <div className="quiz-card-body">
        <QuizCover id={quiz.id} title={quiz.title} url={quiz.coverImageUrl} />
        <div className="quiz-card-text">
          <h3 className="h3" style={{ overflowWrap: 'anywhere' }}>
            {quiz.title}
          </h3>
          <p className="sm person quiz-card-author">
            <AccountAvatar
              avatar={quiz.authorAvatar}
              name={quiz.authorName}
              size={24}
            />
            <span>{quiz.authorName}</span>
          </p>
          <div className="quiz-card-stats">
            <span className="sm muted">
              {t('quizzes.questions', { count: quiz.questionCount })}
            </span>
            <span
              className="sm muted"
              style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
            >
              <Ic i={Users} size={16} />
              {t('quizzes.plays', { count: fmt(quiz.plays) })}
            </span>
            <QuizRatingBadge
              average={quiz.ratingAverage}
              count={quiz.ratingCount}
            />
          </div>
        </div>
      </div>
      <PlayQuizActions quizId={quiz.id} title={quiz.title} onGone={onGone} />
    </Card>
  );
}

const grid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
  gap: 16,
};

/** Điện thoại: thẻ quiz xếp một cột, cách nhau 12px. */
const phoneList: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
};

/**
 * Khối "Từ Cộng đồng" ở trang vào: ô tìm quiz (BR-GST-06) gửi từ khoá sang trang Cộng đồng, vài quiz nhiều lượt chơi
 * nhất và nút Xem tất cả khi còn quiz chưa hiện. Ô tìm hiện ngay cả lúc đang tải (API staging khởi động nguội mất cả
 * phút); lỗi hay chưa có quiz nào thì ẩn cả khối, không chắn ô PIN.
 */
export function PublicQuizSection({ limit = 6 }: { limit?: number }) {
  const t = useT(bPublic);
  const q = usePublicQuizzes(limit);
  // Điện thoại (C-01 · 360, chốt 16/12/2026): không có ô tìm, nút Xem tất cả trải ngang dưới các thẻ.
  const phone = useIsMobile(768);
  if (q.state === 'error' || q.state === 'empty') return null;
  const page = q.state === 'ready' ? q.data : undefined;
  const total = page?.meta.total ?? 0;
  return (
    <section
      aria-labelledby="public-quizzes"
      aria-busy={q.state === 'loading' || undefined}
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
            {t('quizzes.fromCommunity')}
          </h2>
          <p className="sm muted">{t('quizzes.sectionHint')}</p>
        </div>
        {!phone && total > limit && (
          <Link to={P.explore} className="tap-link">
            {t('quizzes.seeAll', { total })}
          </Link>
        )}
      </div>
      {!phone && <PublicQuizSearch />}
      {page && (
        <div style={phone ? phoneList : grid}>
          {page.data.slice(0, limit).map((quiz) => (
            <PublicQuizCard key={quiz.id} quiz={quiz} onGone={q.retry} />
          ))}
        </div>
      )}
      {phone && total > limit && (
        <Button variant="secondary" full to={P.explore}>
          {t('quizzes.seeAll', { total })}
        </Button>
      )}
    </section>
  );
}

/**
 * Ô tìm ở trang vào: Enter hoặc nút Tìm mở trang Cộng đồng với `?q=`; ô trống thì mở Cộng đồng không lọc. Màn hẹp
 * (dưới 480px) nút Tìm chỉ còn icon để ô nhập đủ chỗ cho chữ gợi ý.
 */
function PublicQuizSearch() {
  const t = useT(bPublic);
  const nav = useNavigate();
  const narrow = useIsMobile(480);
  const [term, setTerm] = useState('');
  return (
    <form
      role="search"
      aria-label={t('quizzes.search')}
      className="quiz-search"
      onSubmit={(e) => {
        e.preventDefault();
        nav(P.exploreSearch(term.trim()));
      }}
      style={{
        display: 'flex',
        alignItems: 'flex-end',
        gap: 8,
        width: '100%',
        maxWidth: 560,
      }}
    >
      <TextField
        type="search"
        enterKeyHint="search"
        label={t('quizzes.search')}
        placeholder={t('quizzes.searchPlaceholder')}
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        className="min-w-0 flex-1"
      />
      {narrow ? (
        <Button
          type="submit"
          variant="secondary"
          icon={Search}
          iconOnly
          aria-label={t('quizzes.searchSubmit')}
        />
      ) : (
        <Button type="submit" variant="secondary" icon={Search}>
          {t('quizzes.searchSubmit')}
        </Button>
      )}
    </form>
  );
}

/** Giá trị trễ `ms` sau lần đổi cuối (ô tìm kiếm gửi API khi người dùng ngừng gõ). */
function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

/**
 * Danh sách quiz công khai theo từ khoá, dùng ở Cộng đồng và Quiz › Thư viện: tìm trên máy chủ theo tên quiz, mô tả,
 * tác giả (không phân biệt dấu, GET /public-quizzes?q=), Tải thêm theo trang. Đổi từ khoá thì tải lại từ trang 1.
 */
export function usePublicQuizList(term: string) {
  const search = useDebounced(term.trim(), SEARCH_DEBOUNCE_MS);
  const q = useApiQuery(['public-quizzes', 'explore', search], () =>
    fetchPublicQuizzes({
      q: search || undefined,
      page: 1,
      pageSize: EXPLORE_PAGE_SIZE,
    }),
  );
  // Các trang sau trang 1 của đúng từ khoá đang hiện; đổi từ khoá thì bỏ.
  const [more, setMore] = useState<{
    search: string;
    items: PublicQuizSummary[];
    page: number;
  }>({ search: '', items: [], page: 1 });
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const extra = more.search === search ? more : { items: [], page: 1 };

  return {
    search,
    state: q.state,
    retry: q.retry,
    shown: [...(q.data?.data ?? []), ...extra.items],
    total: q.data?.meta.total ?? 0,
    loadingMore,
    moreFailed,
    /** Quiz vừa thôi công khai (bấm Chơi nhận QUIZ_NOT_PUBLIC): bỏ các trang đã tải thêm, tải lại từ trang 1. */
    reload() {
      setMore({ search, items: [], page: 1 });
      q.retry();
    },
    async loadMore() {
      setLoadingMore(true);
      setMoreFailed(false);
      try {
        const next = await fetchPublicQuizzes({
          q: search || undefined,
          page: extra.page + 1,
          pageSize: EXPLORE_PAGE_SIZE,
        });
        setMore({
          search,
          items: [...extra.items, ...next.data],
          page: extra.page + 1,
        });
      } catch {
        setMoreFailed(true);
      } finally {
        setLoadingMore(false);
      }
    },
  };
}

/** Lưới thẻ của `usePublicQuizList`, gồm trạng thái đang tải, lỗi, rỗng và nút Tải thêm. */
export function PublicQuizList({
  list,
}: {
  list: ReturnType<typeof usePublicQuizList>;
}) {
  const t = useT(bPublic);
  const phone = useIsMobile(768);
  const { search, shown, total } = list;
  if (list.state === 'loading')
    return (
      <div aria-busy="true" aria-label={t('quizzes.loading')} style={grid}>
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
    );
  if (list.state === 'error')
    return (
      <ErrorState
        title={t('quizzes.loadFailed')}
        text={t('quizzes.serverDown')}
        onRetry={list.retry}
      />
    );
  if (shown.length === 0)
    return (
      <EmptyState
        illustration={<IllNoResults size={120} />}
        icon={Search}
        title={search ? t('quizzes.noMatch') : t('quizzes.none')}
        text={search ? t('quizzes.noMatchText') : t('quizzes.noneText')}
      />
    );
  return (
    <>
      {search && (
        <p className="sm muted" aria-live="polite">
          {t('quizzes.found', { total })}
        </p>
      )}
      <div style={phone ? phoneList : grid}>
        {shown.map((quiz) => (
          <PublicQuizCard key={quiz.id} quiz={quiz} onGone={list.reload} />
        ))}
      </div>
      {shown.length < total && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
          }}
        >
          {list.moreFailed && (
            <p className="sm" role="alert">
              {t('quizzes.loadMoreFailed')}
            </p>
          )}
          <Button
            variant="secondary"
            full={phone}
            onClick={() => void list.loadMore()}
            disabled={list.loadingMore}
            aria-busy={list.loadingMore}
          >
            {list.loadingMore
              ? t('quizzes.loadingMore')
              : t('quizzes.loadMore', { shown: shown.length, total })}
          </Button>
        </div>
      )}
    </>
  );
}

/** Cộng đồng: quiz công khai cho mọi người, kể cả khách. */
export function ExplorePage() {
  const tl = useT(bPublic);
  const phone = useIsMobile(768);
  const me = useMe();
  // Từ khoá gửi từ ô tìm ở trang vào (`/explore?q=`).
  const [sp] = useSearchParams();
  const [term, setTerm] = useState(() => sp.get('q') ?? '');
  const list = usePublicQuizList(term);

  return (
    <PublicShell width={1200}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h1 className="h1">{tl('quizzes.title')}</h1>
        <p className="muted" style={{ fontWeight: 600 }}>
          {list.state === 'loading' || list.state === 'error' || list.search
            ? tl('quizzes.shared')
            : tl('quizzes.sharedCount', { total: list.total })}{' '}
          {tl('quizzes.howTo')}
        </p>
      </div>
      <div style={{ maxWidth: 480 }}>
        <TextField
          type="search"
          enterKeyHint="search"
          label={tl('quizzes.search')}
          placeholder={tl('quizzes.searchPlaceholder')}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      </div>
      <PublicQuizList list={list} />
      {/* Điện thoại: lối đăng nhập trong ☰ không quay lại trang này, nên khách có thêm một lối ở cuối danh sách. */}
      {phone && !me && (
        <p className="sm muted" style={{ textAlign: 'center' }}>
          {tl('landing.haveAccount')}{' '}
          <Link to={P.login(P.explore)} className="tap-link">
            {tl('landing.signIn')}
          </Link>
          {' · '}
          <Link to={P.registerFor(P.explore)} className="tap-link">
            {tl('landing.signUp')}
          </Link>
        </p>
      )}
    </PublicShell>
  );
}

export default ExplorePage;
