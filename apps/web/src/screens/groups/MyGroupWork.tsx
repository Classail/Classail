'use client';

import { ClipboardList } from 'lucide-react';
import type {
  GradebookCell,
  GradebookColumn,
  MyAssignmentView,
  MyClassView,
  MyGradesView,
} from '@classail/contracts';
import {
  Button,
  EmptyState,
  ErrorState,
  IllNoAssignments,
  SkelTable,
  StatusBadge,
} from '@classail/ui';
import { api } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import { useLocaleTag, useT } from '@classail/web-core/i18n';
import { activityLabel } from '../../lib/gradebook';
import { DueText } from '../../components/DueDate';
import { dueClosedText } from '../../lib/dueDate';
import { eDue } from '../../lib/i18n/messages/e-due';
import { useIsMobile } from '../../lib/useIsMobile';
import { cLearner } from '../../lib/i18n/messages/c-learner';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { P } from '../../routes';
import {
  badgeOf,
  cardTarget,
  dm,
  fetchMyAssignments,
  inClass,
  phaseOf,
} from '../learner/data';

/** Một dòng: bài được giao, hoặc live, bài giấy đã công bố (chỉ có ở bảng điểm). */
type Row = {
  id: string;
  title: string;
  type: GradebookColumn['type'];
  publishedAt: string | null;
  assignment: MyAssignmentView | null;
  cell: GradebookCell | null;
};

/** Ghép bài được giao với cột điểm cùng id; bài còn phải làm đứng đầu, phần đã công bố mới nhất trước. */
export function toMyWork(
  assignments: MyAssignmentView[],
  grades: MyGradesView['classes'][number] | undefined,
): Row[] {
  const columns = (grades?.columns ?? []).map((column, i) => ({
    column,
    cell: grades?.cells[i] ?? null,
  }));
  const own = new Set(assignments.map((a) => a.id));
  const published = (r: Row) =>
    r.publishedAt ? Date.parse(r.publishedAt) : Infinity;
  return [
    ...assignments.map((a) => {
      const hit = columns.find((c) => c.column.activityId === a.id);
      return {
        id: a.id,
        title: a.title,
        type: 'ASSIGNMENT' as const,
        publishedAt: hit?.column.publishedAt ?? null,
        assignment: a,
        cell: hit?.cell ?? null,
      };
    }),
    ...columns
      // Bài giao trước khi mình vào nhóm (không được giao, không có điểm) không phải bài mình bỏ lỡ.
      .filter(
        (c) =>
          !own.has(c.column.activityId) &&
          (c.column.type !== 'ASSIGNMENT' || c.cell),
      )
      .map(({ column, cell }) => ({
        id: column.activityId,
        title: column.title,
        type: column.type,
        publishedAt: column.publishedAt,
        assignment: null,
        cell,
      })),
    // Chưa công bố giữ thứ tự của máy chủ: đang làm, chưa làm, chờ công bố.
  ].sort((a, b) => {
    const [x, y] = [published(a), published(b)];
    return x === y ? 0 : y - x;
  });
}

/** Tab Bài và điểm của Thành viên (NH-13): chỉ bài và điểm của chính mình (RB-142). */
export function MyGroupWork({ group }: { group: MyClassView }) {
  const me = useMe();
  const phone = useIsMobile(768);
  const localeTag = useLocaleTag();
  const t = useT(eGroups);
  const td = useT(eDue);
  const tl = useT(cLearner);
  const q = useApiQuery(
    ['my-group-work', me?.id, group.id],
    async () => {
      const [assignments, grades] = await Promise.all([
        fetchMyAssignments(),
        api<MyGradesView>('/me/grades'),
      ]);
      const mine = grades.classes.find((c) => c.classId === group.id);
      return {
        rows: toMyWork(
          assignments.filter((r) => inClass(r, group)),
          mine,
        ),
        average: mine?.average10 ?? null,
        graded: mine?.cells.filter((c) => c !== null).length ?? 0,
      };
    },
    { enabled: !!me },
  );
  // Máy chủ chưa có hạn nộp thì thiếu `dueAt` ở mọi bài: bảng giữ các cột như trước.
  const dated = !!q.data?.rows.some((r) => r.assignment?.dueAt !== undefined);
  const heads = [
    t('work.col.title'),
    t('work.col.type'),
    ...(dated ? [td('label')] : []),
    t('work.col.status'),
    t('mine.grade'),
    '',
  ];
  if (q.state === 'loading') return <SkelTable heads={heads} rows={4} />;
  if (q.state === 'error' || !q.data)
    return <ErrorState title={t('mine.loadFailed')} onRetry={q.retry} />;
  const { rows, average, graded } = q.data;
  const num = (v: number) => v.toLocaleString(localeTag);

  const typeOf = (r: Row) => {
    const label =
      r.type === 'LIVE' || r.type === 'ASSIGNMENT'
        ? t(`work.type.${r.type}`)
        : activityLabel[r.type];
    return r.publishedAt
      ? t('mine.published', { type: label, date: dm(r.publishedAt) })
      : label;
  };
  const dueOf = (r: Row) => {
    const a = r.assignment;
    if (!a) return phone ? null : td('live');
    if (a.status === 'CLOSED')
      return a.closedAt ? dueClosedText(a.closedAt) : null;
    if (!a.dueAt) return phone ? null : td('none');
    return <DueText dueAt={a.dueAt} prefixed={phone} />;
  };
  const statusOf = (r: Row) => {
    const a = r.assignment;
    if (!a)
      return (
        <span className="muted">{t(r.cell ? 'mine.took' : 'mine.missed')}</span>
      );
    return (
      <span className="gtools">
        <StatusBadge kind={badgeOf(a)} />
        {phaseOf(a) === 'doing' && (
          <span className="sm muted num">
            {a.answeredCount}/{a.questionCount}
          </span>
        )}
      </span>
    );
  };
  const actionOf = (r: Row) => {
    const a = r.assignment;
    if (!a)
      // Live không có trang kết quả riêng cho người chơi.
      return r.type === 'ESSAY_EXAM' && r.cell
        ? { to: P.myEssayResult(r.id), label: tl('card.viewResult') }
        : null;
    const phase = phaseOf(a);
    return {
      to: cardTarget(a),
      label:
        phase === 'doing'
          ? t('home.resume')
          : phase === 'todo'
            ? t('home.start')
            : tl(
                phase === 'closed' && a.attemptId
                  ? 'card.viewResult'
                  : 'card.viewDetails',
              ),
      main: phase === 'doing' || phase === 'todo',
    };
  };

  if (rows.length === 0)
    return (
      <EmptyState
        illustration={<IllNoAssignments size={140} />}
        icon={ClipboardList}
        title={t('mine.emptyTitle')}
        text={t('mine.empty')}
      />
    );
  return (
    <>
      {average !== null && (
        <p className="my-average">
          <span>{t('mine.average')}</span>
          <strong className="num">{num(average)}</strong>
          <span>{t('mine.averageOf', { count: graded })}</span>
        </p>
      )}
      <table className="table table-stack table-bare">
        <thead>
          <tr>
            {heads.map((h, i) => (
              <th key={i} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const go = actionOf(r);
            const due = dated ? dueOf(r) : null;
            return (
              <tr key={r.id}>
                <td className="md">{r.title}</td>
                <td className="muted">{typeOf(r)}</td>
                {dated && (!phone || due) && <td className="muted">{due}</td>}
                <td>{statusOf(r)}</td>
                <td className="num">
                  {r.cell ? (
                    <strong>
                      {phone
                        ? t('mine.gradeOf', { grade: num(r.cell.grade10) })
                        : num(r.cell.grade10)}
                    </strong>
                  ) : (
                    <span className="muted">{t('mine.noGrade')}</span>
                  )}
                </td>
                <td>
                  {go && (
                    <div style={{ display: 'flex', justifyContent: 'end' }}>
                      <Button
                        size="sm"
                        variant={go.main ? 'secondary' : 'ghost'}
                        to={go.to}
                      >
                        {go.label}
                      </Button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="sm muted">{t('mine.privacy')}</p>
    </>
  );
}
