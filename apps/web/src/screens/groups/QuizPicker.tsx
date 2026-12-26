'use client';

import type { Paginated, QuizSummary } from '@classail/contracts';
import { Button, Dialog, ErrorState, Skel } from '@classail/ui';
import { api } from '@classail/web-core/api';
import { useNavigate } from '@classail/web-core/router';
import { useApiQuery } from '@classail/web-core/query';
import { common, useT } from '@classail/web-core/i18n';
import { eClass } from '../../lib/i18n/messages/e-class';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { P } from '../../routes';

export type PickerMode = 'assign' | 'live';

/** Chọn quiz đã xuất bản của mình để giao cho nhóm hoặc mở live, rồi sang màn tổ chức quiz với nhóm chọn sẵn. */
export function QuizPicker({
  classId,
  mode,
  onClose,
}: {
  classId: string;
  mode: PickerMode;
  onClose: () => void;
}) {
  const nav = useNavigate();
  const t = useT(eGroups);
  const tk = useT(eClass);
  const tc = useT(common);
  // Bản sửa luôn là nháp nên không lọt vào danh sách này.
  const q = useApiQuery('published-quizzes', () =>
    api<Paginated<QuizSummary>>('/quizzes', {
      query: { status: 'PUBLISHED', pageSize: 100 },
    }),
  );
  const quizzes = q.data?.data ?? [];
  return (
    <Dialog
      title={t(`picker.${mode}`)}
      onClose={onClose}
      actions={
        <Button variant="ghost" onClick={onClose}>
          {tc('action.cancel')}
        </Button>
      }
    >
      {q.state === 'loading' ? (
        <Skel w="60%" />
      ) : q.state === 'error' ? (
        <ErrorState title={t('picker.loadFailed')} onRetry={q.retry} />
      ) : quizzes.length === 0 ? (
        <div className="section-empty">
          <p>{t('picker.empty')}</p>
          <Button variant="secondary" to={P.quizzes}>
            {t('picker.toQuizzes')}
          </Button>
        </div>
      ) : (
        <ul style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {quizzes.map((x) => (
            <li key={x.id}>
              <button
                type="button"
                className="btn btn-secondary btn-full pick-row"
                onClick={() => nav(P.quizHostFor(x.id, mode, classId))}
              >
                <span>{x.title}</span>
                <span className="muted num">
                  {tk(
                    x.questionCount === 1
                      ? 'detail.picker.questionOne'
                      : 'detail.picker.questionMany',
                    { count: x.questionCount },
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
