'use client';

import { useRef, useState } from 'react';
import { Star } from 'lucide-react';
import { QUIZ_RATING_STARS, type QuizRatingState } from '@classail/contracts';
import { Button, Ic, toast } from '@classail/ui';
import { api, errorMessage } from '@classail/web-core/api';
import { tr, useLocaleTag, useT } from '@classail/web-core/i18n';
import { bPublic } from '@/lib/i18n/messages/b-public';

/** 4.6 → "4,6" (vi) hoặc "4.6" (en): luôn một chữ số thập phân như API làm tròn (RB-102). */
function useAvg() {
  const tag = useLocaleTag();
  return (n: number) =>
    n.toLocaleString(tag, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
}

/**
 * Sao trên thẻ quiz (BR-23, RB-102, AC-41): trung bình một chữ số thập phân và số lượt; dưới 3 lượt API trả
 * ratingAverage null thì hiện "Chưa đủ đánh giá". Không truyền thông tin bằng màu: có số và `aria-label` đầy đủ.
 */
export function QuizRatingBadge({
  average,
  count,
}: {
  average: number | null;
  count: number;
}) {
  const t = useT(bPublic);
  const fmt = useAvg();
  if (average === null)
    return (
      <span className="sm muted quiz-rating">
        <span aria-hidden="true" style={{ display: 'inline-flex' }}>
          <Ic i={Star} size={16} />
        </span>
        {t('rating.notEnough')}
      </span>
    );
  return (
    <span
      className="sm quiz-rating"
      role="img"
      aria-label={t('rating.label', { avg: fmt(average), count })}
    >
      <span className="quiz-rating-star" aria-hidden="true">
        <Ic i={Star} size={16} />
      </span>
      <span className="md" aria-hidden="true">
        {fmt(average)}
      </span>
      <span className="muted" aria-hidden="true">
        ({count})
      </span>
    </span>
  );
}

const STARS = Array.from(
  { length: QUIZ_RATING_STARS.max - QUIZ_RATING_STARS.min + 1 },
  (_, i) => QUIZ_RATING_STARS.min + i,
);

/**
 * Hỏi đánh giá ở màn kết quả tự chơi (không bắt buộc, RB-102). Chỉ tài khoản đã đăng nhập; máy chủ kiểm tra đã chơi
 * xong (lượt chơi ghi ở POST /plays, nên chờ `played` trước khi chấm), chủ quiz không chấm được (báo lỗi từ API).
 * Năm nút sao là một nhóm radio: mũi tên trái phải đổi số sao, Tab vào nút đang chọn.
 */
export function RateQuiz({
  quizId,
  initial,
  played,
}: {
  quizId: string;
  initial: QuizRatingState;
  played: Promise<unknown>;
}) {
  const t = useT(bPublic);
  const fmt = useAvg();
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const group = useRef<HTMLDivElement>(null);
  const mine = state.myRating;

  const send = async (stars: number | null) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await played.catch(() => undefined);
      const next = await api<QuizRatingState>(
        `/public-quizzes/${quizId}/rating`,
        stars === null
          ? { method: 'DELETE' }
          : { method: 'PUT', body: { stars } },
      );
      setState(next);
      // Gỡ xong thì nút Gỡ biến mất: đưa focus về nhóm sao để người dùng bàn phím không mất chỗ.
      if (stars === null)
        group.current?.querySelector<HTMLButtonElement>('[data-star]')?.focus();
      toast(tr(bPublic, stars === null ? 'rating.removed' : 'rating.saved'));
    } catch (e) {
      setError(errorMessage(e, tr(bPublic, 'rating.failed')));
    } finally {
      setBusy(false);
    }
  };

  const onKey = (e: React.KeyboardEvent, k: number) => {
    const delta =
      e.key === 'ArrowRight' || e.key === 'ArrowUp'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
          ? -1
          : 0;
    if (!delta) return;
    e.preventDefault();
    const target = Math.min(
      QUIZ_RATING_STARS.max,
      Math.max(QUIZ_RATING_STARS.min, k + delta),
    );
    const group = (e.currentTarget as HTMLElement).parentElement;
    group?.querySelector<HTMLButtonElement>(`[data-star="${target}"]`)?.focus();
    void send(target);
  };

  return (
    <section
      aria-labelledby="rate-quiz"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: 16,
        borderRadius: 16,
        background: 'var(--muted)',
      }}
    >
      <h2 id="rate-quiz" className="h3">
        {t('rating.ask')}
      </h2>
      <p className="sm muted">{t('rating.askHint')}</p>
      <div
        ref={group}
        role="radiogroup"
        aria-label={t('rating.group')}
        aria-busy={busy}
        className="rate-stars"
      >
        {STARS.map((k) => {
          const on = mine !== null && k <= mine;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              data-star={k}
              aria-checked={mine === k}
              aria-label={t('rating.star', { n: k })}
              tabIndex={mine === k || (mine === null && k === 1) ? 0 : -1}
              className={`rate-star${on ? ' is-on' : ''}`}
              onClick={() => void send(k)}
              onKeyDown={(e) => onKey(e, k)}
            >
              <Ic i={Star} size={28} />
            </button>
          );
        })}
      </div>
      <p className="sm" aria-live="polite">
        {mine !== null && <>{t('rating.yours', { n: mine })} </>}
        {state.ratingAverage !== null
          ? t('rating.summary', {
              avg: fmt(state.ratingAverage),
              count: state.ratingCount,
            })
          : t('rating.notEnough')}
      </p>
      {mine !== null && (
        <div>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => void send(null)}
          >
            {t('rating.remove')}
          </Button>
        </div>
      )}
      {error && (
        <p className="sm" role="alert" style={{ color: 'var(--danger)' }}>
          {error}
        </p>
      )}
    </section>
  );
}
