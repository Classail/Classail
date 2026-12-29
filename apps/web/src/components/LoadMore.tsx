'use client';

import { Button } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { bPublic } from '../lib/i18n/messages/b-public';
import { useIsMobile } from '../lib/useIsMobile';
import type { PagedQuery } from '@classail/web-core/paged-query';

/** Nút Tải thêm của `usePagedQuery`; ẩn khi đã hiện hết. */
export function LoadMore<T>({ list }: { list: PagedQuery<T> }) {
  const t = useT(bPublic);
  const phone = useIsMobile(768);
  if (list.items.length >= list.total) return null;
  return (
    <div className="load-more">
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
          : t('quizzes.loadMore', {
              shown: list.items.length,
              total: list.total,
            })}
      </Button>
    </div>
  );
}
