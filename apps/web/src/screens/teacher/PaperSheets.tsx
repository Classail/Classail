'use client';

import { useState } from 'react';
import { ScanLine } from 'lucide-react';
import {
  PAPER_SHEET_STATUSES,
  type PaperExamDetail,
  type PaperSheetStatus,
} from '@classail/contracts';
import { Link } from '@classail/web-core/router';
import { useApiQuery } from '@classail/web-core/query';
import { useT } from '@classail/web-core/i18n';
import {
  Badge,
  Button,
  Chip,
  EmptyState,
  IllEmptyTray,
  SkelTable,
} from '@classail/ui';
import { P } from '../../routes';
import { fPaperScan } from '@/lib/i18n/messages/f-paper-scan';
import { Gate } from './Gate';
import { listPaperSheets } from './paperApi';
import { SHEET_TONE, formatGrade, issueText } from './paperSheetLabels';

const PAGE_SIZE = 50;

/** Danh sách phiếu đã quét của một bài (RB-50): lọc theo trạng thái, mở từng phiếu để xem lại. */
export function PaperSheets({ exam }: { exam: PaperExamDetail }) {
  const t = useT(fPaperScan);
  const [filter, setFilter] = useState<PaperSheetStatus | 'ALL'>(
    exam.needsReviewCount > 0 ? 'NEEDS_REVIEW' : 'ALL',
  );
  const [page, setPage] = useState(1);
  const q = useApiQuery(['paper-sheets', exam.id, filter, page], () =>
    listPaperSheets(exam.id, {
      status: filter === 'ALL' ? undefined : filter,
      page,
      pageSize: PAGE_SIZE,
    }),
  );
  const pages = Math.max(1, Math.ceil((q.data?.meta.total ?? 0) / PAGE_SIZE));
  const heads = [
    t('list.headStudentId'),
    t('list.headName'),
    t('list.headVersion'),
    t('list.headGrade'),
    t('list.headStatus'),
  ];

  if (exam.sheetCount === 0)
    return (
      <EmptyState
        illustration={<IllEmptyTray size={128} />}
        title={t('list.emptyTitle')}
        text={t('list.emptyText')}
        action={
          exam.status === 'SCANNING' && (
            <Button
              variant="secondary"
              icon={ScanLine}
              to={P.paperScan(exam.id)}
            >
              {t('scan.open')}
            </Button>
          )
        }
      />
    );

  return (
    <section style={{ display: 'grid', gap: 16 }}>
      <div
        role="group"
        aria-label={t('list.filterLabel')}
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
      >
        {(['ALL', ...PAPER_SHEET_STATUSES] as const).map((s) => (
          <Chip
            key={s}
            active={filter === s}
            onClick={() => {
              setFilter(s);
              setPage(1);
            }}
          >
            {s === 'ALL' ? t('list.all') : t(`status.${s}`)}
            {s === 'NEEDS_REVIEW' &&
              exam.needsReviewCount > 0 &&
              ` (${exam.needsReviewCount})`}
          </Chip>
        ))}
      </div>
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        loading={<SkelTable heads={heads} rows={5} />}
        error={{ title: t('list.loadFailed') }}
      >
        {q.data?.data.length === 0 ? (
          <p className="muted">{t('list.emptyFilter')}</p>
        ) : (
          <table className="table table-stack table-bare">
            <thead>
              <tr>
                {heads.map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
                <th scope="col">
                  <span className="sr-only">{t('list.headAction')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {q.data?.data.map((s) => (
                <tr key={s.id}>
                  <td className="num">
                    <Link to={P.paperSheet(s.id)} className="md">
                      {s.studentId ?? t('sheet.noStudentId')}
                    </Link>
                  </td>
                  <td>
                    {s.studentName ?? (s.studentId ? t('list.outside') : '—')}
                  </td>
                  <td className="num">{s.versionCode ?? '—'}</td>
                  <td className="num">
                    {s.result ? formatGrade(s.result.grade10) : '—'}
                  </td>
                  <td>
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        gap: 4,
                      }}
                    >
                      <Badge tone={SHEET_TONE[s.status]}>
                        {t(`status.${s.status}`)}
                      </Badge>
                      {s.status === 'NEEDS_REVIEW' && s.issues.length > 0 && (
                        <span className="sm muted">{issueText(s)}</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', justifyContent: 'end' }}>
                      <Button
                        size="sm"
                        variant="secondary"
                        to={P.paperSheet(s.id)}
                      >
                        {s.status === 'NEEDS_REVIEW'
                          ? t('scan.reviewOne')
                          : t('list.open')}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {pages > 1 && (
          <div className="page-section-head">
            <span className="sm muted">{t('list.page', { page, pages })}</span>
            <div className="gtools">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                {t('list.prev')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= pages}
                onClick={() => setPage(page + 1)}
              >
                {t('list.next')}
              </Button>
            </div>
          </div>
        )}
      </Gate>
    </section>
  );
}
