'use client';

import { KeyRound, Plus } from 'lucide-react';
import { Button, ErrorState, SkelCards } from '@classail/ui';
import { Link } from '@classail/web-core/router';
import { useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { P } from '../../routes';
import { dueListText, useNow } from '../../lib/dueDate';
import { eDue } from '../../lib/i18n/messages/e-due';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { GroupRow } from '../groups/GroupRow';
import { isTodo, loadGroups, type GroupItem } from '../groups/data';
import { phaseOf } from '../learner/data';
import { ago } from '../teacher/format';
import { quizApi } from '../teacher/quizApi';

/** Mỗi khối ở Trang chủ chỉ là vài dòng gần nhất, xem hết ở trang riêng. */
const TODO_ROWS = 4;
const REQUEST_ROWS = 2;
const OPEN_ROWS = 3;
const WORK_ROWS = 4;
const GROUP_ROWS = 6;

const hasWork = (g: GroupItem) => g.open > 0 || g.pending > 0;

/**
 * Trang chủ của người đã đăng nhập (NH-01, RB-149): bài mình cần làm, việc mình đang quản lý (người xin vào nhóm, bài
 * đang mở, quiz soạn dở) và nhóm của mình. Người vừa dạy vừa học thấy cả ba trong một trang.
 */
export function HomeWork() {
  const me = useMe();
  const t = useT(eGroups);
  const td = useT(eDue);
  const now = useNow();
  const dueHint = (dueAt: string | null | undefined) =>
    dueAt ? [td('inline', { text: dueListText(Date.parse(dueAt), now) })] : [];
  const q = useApiQuery(
    ['home-work', me?.id],
    async () => {
      const [groups, quizzes] = await Promise.all([
        loadGroups(),
        quizApi.list(),
      ]);
      return { ...groups, quizzes };
    },
    { enabled: !!me },
  );
  if (q.state === 'error')
    return <ErrorState title={t('home.loadFailed')} onRetry={q.retry} />;
  if (!q.data)
    return (
      <div aria-busy="true">
        <SkelCards n={3} />
      </div>
    );

  const todo = q.data.myAssignments.filter(isTodo).slice(0, TODO_ROWS);
  // Người chờ duyệt lâu nhất lên trước.
  const requests = q.data.managed
    .filter((g) => g.pending > 0)
    .sort(
      (a, b) =>
        Date.parse(a.pendingSince ?? '') - Date.parse(b.pendingSince ?? ''),
    )
    .slice(0, REQUEST_ROWS);
  const open = q.data.openAssignments.slice(
    0,
    Math.min(OPEN_ROWS, WORK_ROWS - requests.length),
  );
  const drafts = q.data.quizzes
    .filter((quiz) => quiz.status !== 'PUBLISHED')
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, WORK_ROWS - requests.length - open.length);
  // Nhóm có việc lên trước, xen cả nhóm quản lý lẫn nhóm tham gia.
  const groups = [...q.data.managed, ...q.data.joined]
    .filter((g) => !g.archived)
    .sort((a, b) => Number(hasWork(b)) - Number(hasWork(a)))
    .slice(0, GROUP_ROWS);

  return (
    <>
      <div className="home-grid">
        <Section
          id="home-todo"
          title={t('home.todo')}
          more={{ to: P.myAssignments, label: t('home.allTodo') }}
        >
          {todo.length === 0 ? (
            <p className="muted">{t('home.todoEmpty')}</p>
          ) : (
            <ul className="rows">
              {todo.map((r) => {
                const doing = phaseOf(r) === 'doing';
                return (
                  <WorkRow
                    key={r.id}
                    title={r.title}
                    hint={[
                      r.className ?? t('home.viaLink'),
                      doing
                        ? t('home.progress', {
                            done: r.answeredCount,
                            total: r.questionCount,
                          })
                        : t('home.notStarted', { total: r.questionCount }),
                      ...dueHint(r.dueAt),
                    ].join(', ')}
                    to={P.attempt(r.id)}
                    action={t(doing ? 'home.resume' : 'home.start')}
                  />
                );
              })}
            </ul>
          )}
        </Section>
        <Section
          id="home-managed"
          title={t('home.work')}
          more={{ to: P.activities, label: t('home.allWork') }}
        >
          {requests.length + open.length + drafts.length === 0 ? (
            <div className="section-empty">
              <p className="muted">{t('home.workEmpty')}</p>
              <Button to={P.quizzes} variant="secondary" icon={Plus}>
                {t('home.createQuiz')}
              </Button>
            </div>
          ) : (
            <ul className="rows">
              {requests.map((g) => (
                <WorkRow
                  key={g.id}
                  title={t('home.requests', { count: g.pending })}
                  hint={
                    g.pendingSince
                      ? t('home.requestsSince', {
                          name: g.name,
                          when: ago(
                            Date.parse(g.pendingSince),
                          ).toLocaleLowerCase(),
                        })
                      : g.name
                  }
                  to={P.group(g.id, 'members')}
                  action={t('requests.approve')}
                />
              ))}
              {open.map((a) => (
                <WorkRow
                  key={a.id}
                  title={a.title}
                  hint={[
                    a.className ?? t('home.viaLink'),
                    t('home.submitted', {
                      done: a.submittedCount,
                      total: a.recipientCount,
                    }),
                    ...dueHint(a.dueAt),
                  ].join(', ')}
                  to={P.assignment(a.id)}
                  action={t('home.track')}
                />
              ))}
              {drafts.map((quiz) => (
                <WorkRow
                  key={quiz.id}
                  title={quiz.title}
                  hint={t('home.draft', {
                    count: quiz.questionCount,
                    when: ago(Date.parse(quiz.updatedAt)).toLocaleLowerCase(),
                  })}
                  to={P.quizEdit(quiz.id)}
                  action={t('home.write')}
                />
              ))}
            </ul>
          )}
        </Section>
      </div>
      <Section
        id="home-groups"
        title={t('home.groups')}
        more={{ to: P.groups, label: t('home.allGroups') }}
      >
        {groups.length === 0 ? (
          <div className="section-empty">
            <p className="muted">{t('home.groupsEmpty')}</p>
            <span className="page-actions">
              <Button to={P.groupNew} variant="secondary" icon={Plus}>
                {t('create')}
              </Button>
              <Button to={P.joinClass()} variant="secondary" icon={KeyRound}>
                {t('join')}
              </Button>
            </span>
          </div>
        ) : (
          <ul className="rows two">
            {groups.map((g) => (
              <li key={g.id}>
                <GroupRow group={g} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function Section({
  id,
  title,
  more,
  children,
}: {
  id: string;
  title: string;
  more: { to: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <section className="page-section" aria-labelledby={id}>
      <div className="page-section-head">
        <h2 id={id} className="h2">
          {title}
        </h2>
        <Link to={more.to} className="tap-link">
          {more.label}
        </Link>
      </div>
      {children}
    </section>
  );
}

function WorkRow({
  title,
  hint,
  to,
  action,
}: {
  title: string;
  hint: string;
  to: string;
  action: string;
}) {
  return (
    <li className="row">
      <span className="row-text">
        <span className="row-title">{title}</span>
        <span className="sm muted">{hint}</span>
      </span>
      <Button
        to={to}
        size="sm"
        variant="secondary"
        aria-label={`${action}: ${title}`}
      >
        {action}
      </Button>
    </li>
  );
}
