'use client';

import { useState } from 'react';
import { CheckCheck, Megaphone, ScanLine } from 'lucide-react';
import type { EssayPageView } from '@classail/contracts';
import { useParams } from '@classail/web-core/router';
import { TeacherShell } from '../../shells';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Notice,
  SkelTable,
  Tabs,
  TextField,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { errorMessage, fieldErrors } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import {
  SCRIPT_STATUS,
  approveConfidentScripts,
  formatPoints,
  getEssayExam,
  listEssayPages,
  listEssayScripts,
  publishEssayExam,
  resolveEssayPage,
} from './essayApi';
import { ESSAY_STATUS } from './EssayExams';
import { common, tr, useT } from '@classail/web-core/i18n';
import { fEssay } from '@/lib/i18n/messages/f-essay';

type Tab = 'scripts' | 'pages';

/**
 * Bài làm và duyệt của một bài tự luận (F30, BRD v0.9 BR-TEA-15, RB-77 đến RB-82): danh sách bài làm theo MSSV, duyệt
 * hàng loạt bài chắc chắn, xử lý trang chờ (gán MSSV và số trang hoặc bỏ), công bố vào bảng điểm lớp.
 */
export default function EssayReview() {
  const { examId = '' } = useParams<{ examId: string }>();
  const t = useT(fEssay);
  const tc = useT(common);
  const exam = useApiQuery(['essay-exam', examId], () => getEssayExam(examId));
  const scripts = useApiQuery(['essay-scripts', examId], () =>
    listEssayScripts(examId),
  );
  const pages = useApiQuery(['essay-pages', examId, 'NEEDS_REVIEW'], () =>
    listEssayPages(examId, 'NEEDS_REVIEW'),
  );
  const [tab, setTab] = useState<Tab>('scripts');
  const [busy, setBusy] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [resolving, setResolving] = useState<EssayPageView | null>(null);

  const heads = [
    t('review.headStudentId'),
    t('review.headName'),
    t('review.headPages'),
    t('review.headStatus'),
    t('review.headScore'),
  ];

  if (exam.state === 'loading')
    return (
      <TeacherShell active="classes" title={t('review.shellTitle')}>
        <SkelTable heads={heads} />
      </TeacherShell>
    );
  if (exam.state === 'error' || !exam.data)
    return (
      <TeacherShell active="classes" title={t('review.shellTitle')}>
        <ErrorState title={t('loadFailed')} onRetry={exam.retry} />
      </TeacherShell>
    );

  const e = exam.data;
  const published = e.status === 'PUBLISHED';
  const list = scripts.data ?? [];
  const waiting = pages.data ?? [];
  const approved = list.filter((s) => s.status === 'APPROVED').length;
  const totalPoints = e.questions.reduce((s, q) => s + q.maxPoints, 0);

  const refresh = () => {
    scripts.retry();
    pages.retry();
  };

  const approveConfident = async () => {
    setBusy(true);
    try {
      const r = await approveConfidentScripts(e.id);
      toast(
        r.approvedCount
          ? tr(fEssay, 'review.approvedSome', {
              approved: r.approvedCount,
              skipped: r.skippedCount,
            })
          : tr(fEssay, 'review.approvedNone'),
      );
      refresh();
    } catch (err) {
      toast(errorMessage(err, tr(fEssay, 'review.approveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    setBusy(true);
    try {
      exam.setData(await publishEssayExam(e.id));
      setConfirmPublish(false);
      toast(tr(fEssay, 'review.published'));
    } catch (err) {
      toast(errorMessage(err, tr(fEssay, 'review.publishFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <TeacherShell
      active="classes"
      title={e.title}
      sub={t('review.sub', {
        className: e.className,
        count: list.length,
        approved,
        points: formatPoints(totalPoints),
      })}
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="ghost" to={P.essayExam(e.id)}>
            {t('review.examAndRubric')}
          </Button>
          {!published && (
            <>
              <Button
                variant="secondary"
                icon={CheckCheck}
                onClick={() => void approveConfident()}
                disabled={busy}
              >
                {t('review.approveConfident')}
              </Button>
              <Button
                variant="deep"
                icon={Megaphone}
                onClick={() => setConfirmPublish(true)}
                disabled={busy || list.length === 0}
              >
                {t('review.publish')}
              </Button>
            </>
          )}
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Badge bg={ESSAY_STATUS[e.status].bg}>
            {t(`status.${e.status}`)}
          </Badge>
          {!e.aiEnabled && (
            <span className="sm muted">{t('review.aiOff')}</span>
          )}
        </div>
        {published ? (
          <Notice tone="success" title={t('review.publishedTitle')}>
            {t('review.publishedText')}
          </Notice>
        ) : (
          <Notice tone="info" title={t('review.aiOnlyTitle')}>
            {t('review.aiOnlyText')}
          </Notice>
        )}

        <Tabs<Tab>
          label={t('review.tabsLabel')}
          value={tab}
          onChange={setTab}
          tabs={[
            {
              id: 'scripts',
              label: t('review.tabScripts', { count: list.length }),
            },
            {
              id: 'pages',
              label: t('review.tabPages', { count: waiting.length }),
            },
          ]}
        >
          {tab === 'scripts' &&
            (scripts.state === 'loading' ? (
              <SkelTable heads={heads} />
            ) : scripts.state === 'error' ? (
              <ErrorState
                title={t('scriptsLoadFailed')}
                onRetry={scripts.retry}
              />
            ) : list.length === 0 ? (
              <Card>
                <EmptyState
                  icon={ScanLine}
                  title={t('review.emptyTitle')}
                  text={t('review.emptyText')}
                />
              </Card>
            ) : (
              <Card style={{ padding: 0, overflowX: 'auto' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>{t('review.headStudentId')}</th>
                      <th>{t('review.headName')}</th>
                      <th>{t('review.headPages')}</th>
                      <th>{t('review.headStatus')}</th>
                      <th>{t('review.headGrade10')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((s) => (
                      <tr key={s.id}>
                        <td className="mono">{s.studentId ?? '—'}</td>
                        <td>{s.studentName ?? t('outsideRoster')}</td>
                        <td>
                          {s.pagesReceived}/{e.pageCount}
                        </td>
                        <td>
                          <Badge bg={SCRIPT_STATUS[s.status].bg}>
                            {t(`scriptStatus.${s.status}`)}
                          </Badge>
                        </td>
                        <td>
                          {s.grade10 === null ? '—' : formatPoints(s.grade10)}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <Button
                            size="sm"
                            variant="ghost"
                            to={P.essayScript(s.id)}
                          >
                            {s.status === 'APPROVED' || published
                              ? t('review.view')
                              : t('review.grade')}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            ))}

          {tab === 'pages' &&
            (pages.state === 'loading' ? (
              <SkelTable heads={heads} />
            ) : waiting.length === 0 ? (
              <Card>
                <EmptyState
                  icon={CheckCheck}
                  title={t('review.noPagesTitle')}
                  text={t('review.noPagesText')}
                />
              </Card>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gap: 16,
                  gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                }}
              >
                {waiting.map((p) => (
                  <Card
                    key={p.id}
                    style={{ padding: 12, display: 'grid', gap: 8 }}
                  >
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={t('review.pageImageAlt')}
                        style={{
                          width: '100%',
                          aspectRatio: '210 / 297',
                          objectFit: 'cover',
                          borderRadius: 12,
                          background: 'var(--muted)',
                        }}
                      />
                    ) : (
                      <span className="sm muted">
                        {t('review.imageDeleted')}
                      </span>
                    )}
                    <span className="sm">
                      {p.issues.map((i) => t(`pageIssue.${i}`)).join(' · ') ||
                        t('review.notGrouped')}
                    </span>
                    {!published && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setResolving(p)}
                      >
                        {t('review.resolve')}
                      </Button>
                    )}
                  </Card>
                ))}
              </div>
            ))}
        </Tabs>
      </div>

      {confirmPublish && (
        <Dialog
          title={t('review.publishTitle')}
          onClose={() => setConfirmPublish(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirmPublish(false)}>
                {tc('action.cancel')}
              </Button>
              <Button
                variant="deep"
                onClick={() => void publish()}
                disabled={busy}
              >
                {t('review.publishConfirm')}
              </Button>
            </>
          }
        >
          <p>{t('review.publishText', { approved })}</p>
        </Dialog>
      )}

      {resolving && (
        <ResolvePageDialog
          page={resolving}
          pageCount={e.pageCount}
          onClose={() => setResolving(null)}
          onDone={() => {
            setResolving(null);
            refresh();
          }}
        />
      )}
    </TeacherShell>
  );
}

/** Gán trang chờ cho MSSV và số trang, hoặc bỏ trang (RB-77). */
function ResolvePageDialog({
  page,
  pageCount,
  onClose,
  onDone,
}: {
  page: EssayPageView;
  pageCount: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [studentId, setStudentId] = useState(page.studentId ?? '');
  const [pageNo, setPageNo] = useState(String(page.page ?? 1));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const t = useT(fEssay);

  const submit = async (reject: boolean) => {
    setBusy(true);
    setErrors({});
    try {
      await resolveEssayPage(
        page.id,
        reject
          ? { reject: true }
          : { studentId: studentId.trim(), page: Number(pageNo) },
      );
      toast(
        reject ? tr(fEssay, 'resolve.rejected') : tr(fEssay, 'resolve.grouped'),
      );
      onDone();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err, tr(fEssay, 'resolve.failed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={t('resolve.title')}
      onClose={onClose}
      width={640}
      actions={
        <>
          <Button
            variant="ghost"
            onClick={() => void submit(true)}
            disabled={busy}
          >
            {t('resolve.reject')}
          </Button>
          <Button onClick={() => void submit(false)} disabled={busy}>
            {t('resolve.group')}
          </Button>
        </>
      }
    >
      <div style={{ display: 'grid', gap: 12 }}>
        {page.imageUrl && (
          <img
            src={page.imageUrl}
            alt={t('review.pageImageAlt')}
            style={{ width: '100%', borderRadius: 12 }}
          />
        )}
        <TextField
          label={t('resolve.studentId')}
          inputMode="numeric"
          value={studentId}
          error={errors.studentId}
          onChange={(ev) => setStudentId(ev.target.value)}
        />
        <TextField
          label={t('resolve.pageNo', { count: pageCount })}
          type="number"
          min={1}
          max={pageCount}
          value={pageNo}
          error={errors.page}
          onChange={(ev) => setPageNo(ev.target.value)}
        />
      </div>
    </Dialog>
  );
}
